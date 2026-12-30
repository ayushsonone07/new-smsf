import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowDown, ArrowUp, Check, ChevronsUpDown, ClipboardCheck, Copy, Eye, Mail, Loader2, MoreHorizontal, Pencil, Phone, Plus,
  ShoppingBag, Trash2, Users,
} from 'lucide-react'
import type { LeadInfo, LeadSort } from '../../../api/leads.api'
import type { SalesAuditRow } from '../../../api/sales-audit.api'
import { useAirtelCallCooldown } from '../../../api/airtel.api'
import { Badge, scoreTone, type Tone } from '../pipeline/parts'
import { formatLeadPrice, webinarText } from '../utils/leadImport'
import { known, leadNames, leadPayment, nextCall, phoneText, shortDate } from '../utils/leadRow'
import { statusChoices, statusLabel } from '../utils/myLeads'
import { formatLinkRemainingTime } from '../utils/paymentLinkCache'
import { useLeadCall } from './LeadCalls'
import { FADED, MyNumberDialog, NUMBER_NEEDED, useNumberMissing } from './MyNumber'
import { AuditStatusBadge } from './SalesAuditResult'
import './LeadsTable.css'

export interface LeadRowActions {
  /** Missing when this person may not do it: the server lets only the assigned person change the status. */
  onStatus?: (lead: LeadInfo, status: string) => void
  /** A leader sees leads of others too. Missing: all of them are this person's own. */
  isOwn?: (lead: LeadInfo) => boolean
  onAudit: (lead: LeadInfo) => void
  onName: (lead: LeadInfo) => void
  onDetails: (lead: LeadInfo) => void
  onProposal: (lead: LeadInfo) => void
  onBuyPlan: (lead: LeadInfo) => void
  /** These two also only when allowed. */
  onTransfer?: (lead: LeadInfo) => void
  onDelete?: (lead: LeadInfo) => void
  onMessage: (message: string, type: 'success' | 'error') => void
}

const STATUS_TINT: Record<string, Tone> = {
  PENDING: 'amber', NOT_CONNECTED: 'amber', CONNECTED: 'blue', FOLLOW_UP: 'blue', MEETING_SCHEDULED_AT: 'blue', DONE: 'green',
}

/** The status opens its form: a follow-up needs a date, a sale its amounts. It changes only after saving there. */
export function StatusSelect({ lead, onStatus, isOwn }: { lead: LeadInfo } & Pick<LeadRowActions, 'onStatus' | 'isOwn'>) {
  const status = lead.leadStatus || 'PENDING'
  const tint = `lt-pick--${STATUS_TINT[status] ?? 'grey'}`
  if (!onStatus || isOwn?.(lead) === false) return <span className={`lt-chip ${tint}`} title="The assigned person changes the status">{statusLabel(status)}</span>
  return (
    <select
      aria-label={`Status of ${leadNames(lead).title}`}
      className={`lt-pick ${tint}`}
      value={status}
      onChange={(event) => onStatus(lead, event.target.value)}
    >
      {statusChoices(status).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
  )
}

/** A click on the free space of a row or card opens the lead; buttons and fields in it keep their own work. */
export const openOnClick = (lead: LeadInfo, open: (lead: LeadInfo) => void) => (event: MouseEvent<HTMLElement>) => {
  if ((event.target as HTMLElement).closest('a, button, input, select, label')) return
  // Someone is marking text to copy it.
  if (window.getSelection()?.toString()) return
  open(lead)
}

export function Customer({ lead, onName, onDetails, onMessage }: { lead: LeadInfo } & Pick<LeadRowActions, 'onName' | 'onDetails' | 'onMessage'>) {
  const { title, business, unnamed } = leadNames(lead)
  const phone = phoneText(lead.contact)
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(lead.contact ?? '')
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    } catch {
      onMessage('The number could not be copied.', 'error')
    }
  }
  const copyButton = phone && (
    <button type="button" className="lt-copy" aria-label={copied ? 'Number copied' : `Copy ${phone}`} onClick={() => void copy()}>
      {copied ? <Check size={14} /> : <Copy size={14} />}
    </button>
  )
  return (
    <div className="lt-who">
      <div className="lt-line"><button type="button" className="lt-open" title={title} onClick={() => onDetails(lead)}>{title}</button>{unnamed && copyButton}</div>
      {business && <small title={business}>{business}</small>}
      {unnamed
        ? <button type="button" className="lt-link" onClick={() => onName(lead)}><Pencil size={13} /> Add name</button>
        : phone && <div className="lt-line"><small>{phone}</small>{copyButton}</div>}
    </div>
  )
}

function Funnel({ lead }: { lead: LeadInfo }) {
  const price = formatLeadPrice(lead.leadPrice)
  // The group usually repeats the price (999), so it is shown only when it says something else.
  const group = lead.leadGroup && lead.leadGroup !== String(lead.leadPrice ?? '') ? lead.leadGroup : ''
  const more = [price, group, webinarText(lead)].filter(Boolean).join(' · ')
  return (
    <div>
      <span className="lt-chip" title={lead.funnelType}>{known(lead.funnelType) || 'General'}</span>
      <small>{[shortDate(lead.addedAt), known(lead.city)].filter(Boolean).join(', ')}</small>
      {more && <small>{more}</small>}
    </div>
  )
}

export function NextCall({ lead }: { lead: LeadInfo }) {
  const next = nextCall(lead)
  return <div><span className={next.late ? 'is-late' : undefined}>{next.text}</span>{next.note && <small>{next.note}</small>}</div>
}

function Audit({ lead, audit, onAudit }: { lead: LeadInfo; audit?: SalesAuditRow } & Pick<LeadRowActions, 'onAudit'>) {
  if (audit) {
    const scored = audit.status === 'DONE' && audit.score != null
    return (
      <button type="button" className="lt-score" aria-label="View result" onClick={() => onAudit(lead)}>
        {scored ? <span className={`lt-score--${scoreTone(audit.score!)}`}><b>{audit.score}</b>/100</span> : <AuditStatusBadge audit={audit} />}
        {audit.status === 'DONE' && <small>{audit.mistakeCount} {audit.mistakeCount === 1 ? 'mistake' : 'mistakes'}</small>}
      </button>
    )
  }
  if ((lead.leadStatus || 'PENDING') === 'PENDING') return <small>After the call</small>
  return <button type="button" className="lt-link" aria-label="Add transcript" onClick={() => onAudit(lead)}><Plus size={14} /> Transcript</button>
}

export function Payment({ lead, paidLinks, now, onProposal }: { lead: LeadInfo; paidLinks: Set<string>; now: number } & Pick<LeadRowActions, 'onProposal'>) {
  const pay = leadPayment(lead, paidLinks, now)
  const send = <button type="button" className="lt-link" onClick={() => onProposal(lead)}><Mail size={14} /> Send proposal</button>
  const received = pay.received ? `₹${pay.received.toLocaleString('en-IN')} received` : ''
  const [head, note]: [ReactNode, string] = {
    PAID: [<Badge tone="green">Payment done</Badge>, pay.pack],
    RECEIVED: [<Badge tone="green">{received}</Badge>, pay.pack],
    PART: [<Badge tone="amber">Part paid</Badge>, received],
    PENDING: [<Badge tone="amber">Payment pending</Badge>, pay.pack],
    LINK: [
      <a href={pay.link ?? undefined} target="_blank" rel="noopener noreferrer" title="Open the payment link"><Badge tone="blue">Link sent</Badge></a>,
      pay.endsAt ? `Ends in ${formatLinkRemainingTime(pay.endsAt - now)}` : pay.pack,
    ],
    EXPIRED: [send, 'Old link has ended'],
    NONE: [send, pay.pack],
  }[pay.kind] as [ReactNode, string]
  return <div>{head}{note && <small title={note}>{note}</small>}</div>
}

/** The call button and the menu with everything else that can be done with a lead. */
export function RowActions({ lead, audit, showAudit, calls, onMenu }: {
  lead: LeadInfo
  audit?: SalesAuditRow
  showAudit?: boolean
  calls: ReturnType<typeof useRowCalls>
  onMenu: ReturnType<typeof useRowMenu>['open']
}) {
  const { title } = leadNames(lead)
  const calling = calls.pendingId === lead.leadId
  return (
    <div className="lt-actions">
      <button
        type="button" className={`lt-icon ${calls.noNumber ? FADED : ''}`} disabled={!known(lead.contact) || calls.busy} aria-label={`Call ${title}`}
        title={calls.noNumber ? NUMBER_NEEDED : calls.wait > 0 ? `Wait ${calls.wait} s for the next call` : 'Call'} onClick={() => calls.call(lead)}
      >
        {calling ? <Loader2 size={16} className="animate-spin" /> : <Phone size={16} />}
      </button>
      <button
        type="button" className="lt-icon" aria-haspopup="menu" aria-label={`More for ${title}`}
        onClick={(event) => onMenu(lead, event.currentTarget, Boolean(showAudit), Boolean(audit))}
      >
        <MoreHorizontal size={16} />
      </button>
    </div>
  )
}

export function useRowCalls(myPhone: string | null | undefined, onMessage: LeadRowActions['onMessage']) {
  const wait = useAirtelCallCooldown()
  const start = useLeadCall(myPhone)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const noNumber = useNumberMissing()
  const [asking, setAsking] = useState(false)
  return {
    wait,
    noNumber,
    /** Has to be on the page; it asks for the own number when it is missing. */
    dialog: asking && <MyNumberDialog onClose={() => setAsking(false)} />,
    pendingId,
    busy: start.isPending || wait > 0,
    call: (lead: LeadInfo) => {
      if (noNumber) {
        setAsking(true)
        return
      }
      const names = leadNames(lead)
      setPendingId(lead.leadId)
      start.mutate({ ownerName: names.unnamed ? '' : names.title, businessName: names.business, contact: lead.contact ?? null }, {
        onSuccess: () => onMessage('Your phone will ring first.', 'success'),
        onError: (error) => onMessage(error.message, 'error'),
        onSettled: () => setPendingId(null),
      })
    },
  }
}

const MENU_WIDTH = 210
const MENU_ROW = 38

/** One menu for all rows. It lies over the page, so that a scrolling table does not cut it. */
export function useRowMenu(actions: LeadRowActions) {
  const [at, setAt] = useState<{ lead: LeadInfo; from: HTMLElement; showAudit: boolean; hasAudit: boolean } | null>(null)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!at) return
    menu.current?.querySelector('button')?.focus({ preventScroll: true })
    const top = at.from.getBoundingClientRect().top
    const close = () => setAt(null)
    // The scroll that brought the button into view can still be ending.
    const onScroll = () => {
      if (Math.abs(at.from.getBoundingClientRect().top - top) > 8) close()
    }
    const onDown = (event: globalThis.MouseEvent) => {
      if (!menu.current?.contains(event.target as Node)) close()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Tab') {
        event.preventDefault()
        at.from.focus()
        close()
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      event.preventDefault()
      const items = [...(menu.current?.querySelectorAll('button') ?? [])]
      const step = event.key === 'ArrowDown' ? 1 : -1
      items[(items.indexOf(document.activeElement as HTMLButtonElement) + step + items.length) % items.length]?.focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', close)
    }
  }, [at])

  const open = (lead: LeadInfo, from: HTMLElement, showAudit: boolean, hasAudit: boolean) => setAt({ lead, from, showAudit, hasAudit })
  if (!at) return { open, menu: null }

  const { lead, showAudit, hasAudit } = at
  const items: Array<{ label: string; icon: ReactNode; run: (lead: LeadInfo) => void; danger?: boolean }> = [
    { label: 'View details', icon: <Eye size={16} />, run: actions.onDetails },
    { label: 'Edit name', icon: <Pencil size={16} />, run: actions.onName },
    ...(showAudit ? [{ label: hasAudit ? 'View audit' : 'Add meeting', icon: <ClipboardCheck size={16} />, run: actions.onAudit }] : []),
    { label: 'Send proposal mail', icon: <Mail size={16} />, run: actions.onProposal },
    { label: 'Buy plan', icon: <ShoppingBag size={16} />, run: actions.onBuyPlan },
    ...(actions.onTransfer ? [{ label: 'Give to someone else', icon: <Users size={16} />, run: actions.onTransfer }] : []),
    ...(actions.onDelete ? [{ label: 'Delete', icon: <Trash2 size={16} />, run: actions.onDelete, danger: true }] : []),
  ]
  const box = at.from.getBoundingClientRect()
  const height = items.length * MENU_ROW + 12
  const below = box.bottom + 4 + height < window.innerHeight
  return {
    open,
    menu: createPortal(
      <div
        ref={menu} role="menu" aria-label={`Actions for ${leadNames(lead).title}`} className="lt-menu"
        style={{ width: MENU_WIDTH, top: below ? box.bottom + 4 : Math.max(8, box.top - height - 4), left: Math.max(8, box.right - MENU_WIDTH) }}
      >
        {items.map((item) => (
          <button key={item.label} type="button" role="menuitem" className={item.danger ? 'is-danger' : undefined} onClick={() => { setAt(null); item.run(lead) }}>
            {item.icon}{item.label}
          </button>
        ))}
      </div>,
      document.body,
    ),
  }
}

export interface LeadsTableProps extends LeadRowActions {
  leads: LeadInfo[]
  selected: string[]
  onSelect: (leadId: string) => void
  onSelectAll: () => void
  audits: Map<string, SalesAuditRow>
  showAudit: boolean
  paidLinks: Set<string>
  /** Ticks while a payment link is open. */
  now: number
  myPhone?: string | null
  sort?: { by: LeadSort; down: boolean }
  onSort: (by: LeadSort) => void
  assigned: (lead: LeadInfo) => ReactNode
}

/** The leads as a table; where it has no room for its columns, each lead is a card. */
export function LeadsTable({
  leads, selected, onSelect, onSelectAll, audits, showAudit, paidLinks, now, myPhone, sort, onSort, assigned, ...actions
}: LeadsTableProps) {
  const calls = useRowCalls(myPhone, actions.onMessage)
  const menu = useRowMenu(actions)
  const chosen = new Set(selected)
  const all = leads.every((lead) => chosen.has(lead.leadId))
  const head = (label: string, by: LeadSort) => {
    const on = sort?.by === by
    return (
      <th aria-sort={on ? (sort.down ? 'descending' : 'ascending') : undefined}>
        <button type="button" onClick={() => onSort(by)}>
          {label}{!on ? <ChevronsUpDown size={13} /> : sort.down ? <ArrowDown size={13} /> : <ArrowUp size={13} />}
        </button>
      </th>
    )
  }
  return (
    <div className="lt">
      <table>
        <thead>
          <tr>
            <th className="lt-check">
              <label><input type="checkbox" checked={all} onChange={onSelectAll} aria-label="Select all on this page" /><span>Select all on this page</span></label>
            </th>
            {head('Customer', 'NAME')}
            {head('Funnel type', 'FUNNEL')}
            {head('Status', 'STATUS')}
            {head('Next call', 'NEXT_CALL')}
            {showAudit && <th>Sales audit</th>}
            {head('Assigned to', 'ASSIGNED')}
            <th>Payment</th>
            <th><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {leads.map((lead) => {
            const audit = audits.get(lead.leadId)
            return (
              <tr key={lead.leadId} className={chosen.has(lead.leadId) ? 'is-on' : undefined} onClick={openOnClick(lead, actions.onDetails)}>
                <td className="lt-check">
                  <input type="checkbox" checked={chosen.has(lead.leadId)} onChange={() => onSelect(lead.leadId)} aria-label={`Select ${leadNames(lead).title}`} />
                </td>
                <td className="lt-customer"><Customer lead={lead} {...actions} /></td>
                <td data-label="Funnel type"><Funnel lead={lead} /></td>
                <td data-label="Status"><StatusSelect lead={lead} {...actions} /></td>
                <td data-label="Next call"><NextCall lead={lead} /></td>
                {showAudit && <td data-label="Sales audit"><Audit lead={lead} audit={audit} {...actions} /></td>}
                <td data-label="Assigned to">{assigned(lead)}</td>
                <td data-label="Payment"><Payment lead={lead} paidLinks={paidLinks} now={now} {...actions} /></td>
                <td className="lt-end"><RowActions lead={lead} audit={audit} showAudit={showAudit} calls={calls} onMenu={menu.open} /></td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {menu.menu}
      {calls.dialog}
    </div>
  )
}
