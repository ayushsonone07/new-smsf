import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import type { LeadInfo } from '../../../api/leads.api'
import type { MyLead, MyLeadStatus } from '../../../api/my-leads.api'
import { Drawer } from '../../../components/ui/Drawer'
import { known, leadNames, nextCall, phoneText } from '../utils/leadRow'
import { needsDate } from '../utils/myLeads'
import { Payment, type LeadRowActions } from './LeadsTable'
import { LeadDetail } from './MyLeadPanel'

/** A lead of the table in the form that the lead's details use. */
export function toMyLead(lead: LeadInfo): MyLead {
  const { title, business, unnamed } = leadNames(lead)
  const status = (lead.leadStatus || 'PENDING') as MyLeadStatus
  return {
    leadId: lead.leadId,
    ownerName: unnamed ? '' : title,
    businessName: business,
    contact: known(lead.contact),
    email: known(lead.businessEmail),
    city: known(lead.city),
    category: known(lead.category),
    leadType: known(lead.leadType),
    leadGroup: known(lead.leadGroup),
    leadPrice: lead.leadPrice,
    funnelType: known(lead.funnelType),
    status,
    remark: known(lead.description),
    interest: known(lead.interest),
    webinarAttended: lead.webinarAttended,
    webinarMinutes: lead.webinarMinutes,
    webinarWatchPct: lead.webinarWatchPct,
    // An old date on a lead that no longer waits for a call is not a task.
    followUpAt: needsDate(status) ? lead.latestFollowUpCall : null,
    statusSince: '',
    createdAt: lead.addedAt ?? '',
    late: status !== 'PENDING' && Boolean(nextCall(lead).late),
    stuck: false,
  }
}

interface LeadDrawerProps extends LeadRowActions {
  lead: LeadInfo
  /** The name of the person who has the lead. */
  person: string
  myPhone?: string | null
  showAudit: boolean
  paidLinks: Set<string>
  now: number
  /** Another window lies over this one, so Escape belongs to that one. */
  covered: boolean
  onSaved: (lead: MyLead) => void
  onClose: () => void
}

/** Everything about one lead at the side of the table: call, status, history and transcripts. */
export function LeadDrawer({
  lead, person, myPhone, showAudit, paidLinks, now, covered, onSaved, onClose, ...actions
}: LeadDrawerProps) {
  const latest = useRef({ covered, onClose })
  useEffect(() => { latest.current.onClose = onClose })
  useEffect(() => {
    if (covered) {
      latest.current.covered = true
      return
    }
    // Later: the Escape that has just closed the other window is still on its way to this one.
    const timer = window.setTimeout(() => { latest.current.covered = false })
    return () => window.clearTimeout(timer)
  }, [covered])
  // Always the same function: with a new one the drawer would take the focus back, out of the field being typed in.
  const close = useCallback(() => {
    if (!latest.current.covered) latest.current.onClose()
  }, [])
  const { title, business, unnamed } = leadNames(lead)
  const more: Array<[string, ReactNode]> = [
    ['Phone', phoneText(lead.contact)],
    ['Assigned to', person || 'Nobody'],
    ['Telecaller', known(lead.telecallerAssigned)],
    // Money that was written down when the sale was won; the payment link has a card of its own.
    ['Received', lead.leadStatus === 'DONE' && <Payment lead={lead} paidLinks={paidLinks} now={now} onProposal={actions.onProposal} />],
    ['Amount paid', known(lead.amountPaid)],
    ['Last remark', known(lead.description)],
  ]
  return (
    <Drawer open onClose={close} width={620} title={<>{title}{business && <small className="lt-drawer-sub">{business}</small>}</>}>
      <div className="sp lt-drawer">
        <LeadDetail
          key={lead.leadId} lead={toMyLead(lead)} myPhone={myPhone} showAudit={showAudit} more={more}
          onSaved={onSaved}
          onSaleWon={actions.onStatus && actions.isOwn?.(lead) !== false ? () => actions.onStatus!(lead, 'DONE') : undefined}
          onProposal={() => actions.onProposal(lead)}
          onBuyPlan={() => actions.onBuyPlan(lead)}
        >
          <button type="button" className="sp-btn" onClick={() => actions.onName(lead)}>{unnamed ? 'Add name' : 'Edit name'}</button>
          {actions.onTransfer && <button type="button" className="sp-btn" onClick={() => actions.onTransfer!(lead)}>Give to someone else</button>}
        </LeadDetail>
      </div>
    </Drawer>
  )
}
