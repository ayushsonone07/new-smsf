export const PAYMENT_LINK_TTL_MS = 24 * 60 * 60 * 1000
const STORAGE_KEY = 'buy_plan_active_links_v1'

export interface CachedPaymentLink {
  paymentLink: string
  expiresAt: number
  amount?: number
  packageKey?: string
  packageLabel?: string
}

function readAll(): Record<string, CachedPaymentLink> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, CachedPaymentLink>) : {}
  } catch {
    return {}
  }
}

function writeAll(map: Record<string, CachedPaymentLink>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

/**
 * Returns the cached active payment link for a lead if it has not expired yet.
 */
export function getActiveCachedPaymentLink(leadId?: string | null): CachedPaymentLink | null {
  if (!leadId) return null
  const all = readAll()
  const entry = all[leadId]
  if (!entry || !entry.paymentLink || typeof entry.expiresAt !== 'number') return null
  if (entry.expiresAt <= Date.now()) {
    delete all[leadId]
    writeAll(all)
    return null
  }
  return entry
}

/**
 * Saves an active payment link for a lead so it can be reused and timed across refreshes.
 */
export function saveActiveCachedPaymentLink(leadId: string, entry: CachedPaymentLink): void {
  if (!leadId || !entry.paymentLink) return
  const all = readAll()
  all[leadId] = entry
  writeAll(all)
}

export function clearCachedPaymentLink(leadId?: string | null): void {
  if (!leadId) return
  const all = readAll()
  if (leadId in all) {
    delete all[leadId]
    writeAll(all)
  }
}

export function isLeadPaymentPaid(lead: {
  isPaymentDone?: boolean | string | null
  paymentStatus?: string | null
}): boolean {
  if (lead.isPaymentDone === true || String(lead.isPaymentDone).toLowerCase() === 'true') {
    return true
  }
  const status = String(lead.paymentStatus || '').trim().toUpperCase()
  return status === 'PAID' || status === 'SUCCESS' || status === 'CAPTURED'
}

/**
 * Resolves the active payment link and expiry timestamp (ms) from either lead fields or local cache.
 */
export function resolveLeadPaymentLinkState(lead: {
  leadId: string
  paymentLink?: string | null
  paymentLinkExpire?: string | null
  isPaymentDone?: boolean | string | null
  paymentStatus?: string | null
}, now: number = Date.now()): { paymentLink: string | null; expiresAt: number | null; isExpired: boolean; isPaid: boolean } {
  if (isLeadPaymentPaid(lead)) {
    clearCachedPaymentLink(lead.leadId)
    return {
      paymentLink: lead.paymentLink || null,
      expiresAt: null,
      isExpired: false,
      isPaid: true,
    }
  }

  const cached = getActiveCachedPaymentLink(lead.leadId)
  const rawExpireMs = lead.paymentLinkExpire ? Date.parse(lead.paymentLinkExpire) : NaN
  const leadExpireMs = Number.isFinite(rawExpireMs) ? rawExpireMs : null

  if (lead.paymentLink) {
    const expiresAt = leadExpireMs ?? cached?.expiresAt ?? null
    const isExpired = expiresAt !== null ? expiresAt <= now : false
    return { paymentLink: lead.paymentLink, expiresAt, isExpired, isPaid: false }
  }

  if (cached) {
    return {
      paymentLink: cached.paymentLink,
      expiresAt: cached.expiresAt,
      isExpired: cached.expiresAt <= now,
      isPaid: false,
    }
  }

  return { paymentLink: null, expiresAt: null, isExpired: false, isPaid: false }
}

/**
 * Formats a remaining duration in milliseconds as HHh MMm SSs (or Dd HHh MMm SSs).
 */
export function formatLinkRemainingTime(ms: number): string {
  if (ms <= 0) return 'Expired'
  const totalSeconds = Math.floor(ms / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  if (days > 0) {
    return `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
  }
  return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
}
