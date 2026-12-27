import { getSession } from '../app/auth/session'
import { isSalesFamilyDepartment } from '../utils/departmentFamilies'
import { authedApiRequest } from './client'
import type { DynamicRouteResponse } from './dynamic-permission.api'
import type { LeadStatusSetting } from './lead-statuses.api'
import type { FollowUpsToday, ReportSetup } from './sales-reports.api'

interface Start {
  routes: DynamicRouteResponse[] | null
  statuses: LeadStatusSetting[] | null
  followUps: FollowUpsToday | null
  setup: ReportSetup | null
}

/** Only for opening the website. Later each part is read alone, so it is never old. */
const FRESH_MS = 20_000
let opened: { token: string; at: number; answer: Promise<Partial<Start>>; used: Set<keyof Start> } | null = null

/**
 * Every sales page needs these parts when it opens. The first one that is asked for reads all of them in one request;
 * `alone` reads a part by itself, also when the shared request did not have it.
 */
export async function atSalesStart<K extends keyof Start>(part: K, alone: () => Promise<NonNullable<Start[K]>>): Promise<NonNullable<Start[K]>> {
  const session = getSession()
  const department = session?.user?.departmentType
  if (!session?.token || !department || !isSalesFamilyDepartment(department)) return alone()
  if (opened?.token !== session.token) {
    opened = {
      token: session.token,
      at: Date.now(),
      used: new Set(),
      answer: authedApiRequest<{ data?: Start }>(`/api/sales-start?departmentType=${encodeURIComponent(department)}`).then((res) => res?.data ?? {}, () => ({})),
    }
  }
  if (opened.used.has(part) || Date.now() - opened.at > FRESH_MS) return alone()
  opened.used.add(part)
  return ((await opened.answer)[part] as NonNullable<Start[K]> | null | undefined) ?? alone()
}
