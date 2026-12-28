import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { assignLeadToUser } from '../../../api/leads.api'
import type { LateLead, LeadTimeRule } from '../../../api/lead-time.api'
import { fetchMyTeam, type MyTeam } from '../../../api/org.api'
import { LeadCallButton } from '../components/LeadCalls'
import { formatDue } from '../utils/myLeads'
import { StatusBadge, Table, type Col } from './parts'

const WHAT: Record<LeadTimeRule, string> = {
  NEW_LEAD: 'First call',
  FOLLOW_UP: 'Follow-up',
  MEETING_RESULT: 'Meeting result',
  NEXT_DATE: 'Next date',
}

const DID_NOT: Record<LeadTimeRule, string> = {
  NEW_LEAD: 'Did not make the first call',
  FOLLOW_UP: 'Did not do the follow-up',
  MEETING_RESULT: 'Did not write the meeting result',
  NEXT_DATE: 'Did not set a next date',
}

const LEAD: Col<LateLead> = {
  key: 'lead', label: 'Lead', cell: (row) => <><b>{row.business || row.name || row.contact || 'No name'}</b><small>{row.business && row.name}</small></>,
}

/** The leads that wait longer than the admin allows. */
export function LateLeadTable({ rows, own, myPhone, empty, onOpen }: {
  rows: LateLead[]
  /** Only the own leads, so no name is needed. */
  own: boolean
  myPhone?: string | null
  empty: string
  onOpen: (lead: LateLead) => void
}) {
  const cols: Array<Col<LateLead>> = [
    LEAD,
    { key: 'what', label: 'Missing', sort: (row) => WHAT[row.rule], cell: (row) => WHAT[row.rule] },
    { key: 'due', label: 'Waits since', sort: (row) => row.dueAt, cell: (row) => <span className="is-late">{formatDue(row.dueAt)}</span> },
    { key: 'status', label: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    ...(own ? [] : [{ key: 'agent', label: 'Our person', sort: (row: LateLead) => row.agent, cell: (row: LateLead) => <>{row.agent}<small>{row.office}</small></> }]),
    { key: 'told', label: 'Told', cell: (row) => (row.told.length ? row.told.map((name) => <span key={name} className="block">{name}</span>) : 'Nobody yet') },
    {
      key: 'call', label: 'Call',
      cell: (row) => row.contact ? <LeadCallButton lead={{ ownerName: row.name, businessName: row.business, contact: row.contact }} myPhone={myPhone} /> : 'No number',
    },
    { key: 'open', label: 'Result', cell: (row) => <button type="button" className="sp-btn" onClick={() => onOpen(row)}>{own ? 'Write result' : 'Open'}</button> },
  ]
  return <Table rows={rows} cols={cols} rowKey={(row) => `${row.leadId} ${row.rule}`} empty={empty} />
}

function GiveTo({ lead, people, onGiven }: { lead: LateLead; people: MyTeam['people']; onGiven: () => void }) {
  const [email, setEmail] = useState('')
  const give = useMutation({ mutationFn: () => assignLeadToUser(lead.leadId, email), onSuccess: onGiven })
  const title = lead.business || lead.name || lead.contact || 'this lead'
  return (
    <>
      <span className="sp-row" style={{ flexWrap: 'nowrap' }}>
        <select aria-label={`Give ${title} to`} value={email} onChange={(event) => setEmail(event.target.value)}>
          <option value="">Choose a person</option>
          {people.filter((person) => person.email.toLowerCase() !== lead.holderEmail).map((person) => (
            <option key={person.email} value={person.email}>{person.name}{person.email.toLowerCase() === lead.agentEmail ? ' (had it before)' : ''}</option>
          ))}
        </select>
        <button type="button" className="sp-btn" disabled={!email || give.isPending} onClick={() => give.mutate()}>Give</button>
      </span>
      {give.error && <small role="alert" className="is-late">{give.error.message}</small>}
    </>
  )
}

/** Leads that were taken back because nobody worked on them, for the leader to give on. */
export function CameBackTable({ rows, myPhone, empty, onOpen, onGiven }: {
  rows: LateLead[]
  myPhone?: string | null
  empty: string
  onOpen: (lead: LateLead) => void
  onGiven: () => void
}) {
  const { data: team } = useQuery({ queryKey: ['org', 'my-team'], queryFn: fetchMyTeam })
  const cols: Array<Col<LateLead>> = [
    LEAD,
    { key: 'why', label: 'Why it came back', sort: (row) => row.agent, cell: (row) => <><b>{row.agent}</b><small>{DID_NOT[row.rule]}</small></> },
    { key: 'due', label: 'Waits since', sort: (row) => row.dueAt, cell: (row) => <span className="is-late">{formatDue(row.dueAt)}</span> },
    { key: 'back', label: 'Came back', sort: (row) => row.backAt, cell: (row) => <>{row.backAt && formatDue(row.backAt)}<small>to {row.holder}</small></> },
    { key: 'status', label: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    ...(team?.mayAssign ? [{ key: 'give', label: 'Give to', cell: (row: LateLead) => <GiveTo lead={row} people={team.people} onGiven={onGiven} /> }] : []),
    {
      key: 'call', label: 'Call',
      cell: (row) => row.contact ? <LeadCallButton lead={{ ownerName: row.name, businessName: row.business, contact: row.contact }} myPhone={myPhone} /> : 'No number',
    },
    { key: 'open', label: 'Lead', cell: (row) => <button type="button" className="sp-btn" onClick={() => onOpen(row)}>Open</button> },
  ]
  return <Table rows={rows} cols={cols} rowKey={(row) => row.leadId} empty={empty} />
}
