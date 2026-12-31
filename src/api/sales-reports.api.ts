import { authedApiRequest } from './client'
import type { OrgLevel } from './org.api'
import type { MyLeadStatus } from './my-leads.api'


export interface ReportFilter {
  from?: string
  to?: string
  city?: string
  leadType?: string
  manager?: string
}

export interface ReportSetup {
  /** ALL: admin or sales head. TEAM: city head or manager. The others do not get the dashboard. */
  scope: 'ALL' | 'TEAM' | 'OWN' | 'NONE'
  seesSalary: boolean
  /** A leader who adds people below. */
  addsPeople?: boolean
  cities: string[]
  leadTypes: string[]
  managers: Array<{ email: string; name: string }>
  /** The own number, which Airtel rings first. Empty: none is saved. Missing: it does not say. */
  myPhone?: string | null
}

/** Leads that came in the period, and what became of them. */
export interface ReportLine {
  name: string
  agent?: string | null
  leads: number
  won: number
  /** Won with an amount. */
  priced: number
  revenue: number
}

/** Sales won in the period. */
export interface ReportSale {
  name: string
  agent: string
  won: number
  revenue: number
}

export interface TeamRow {
  email?: string | null
  name: string
  city?: string | null
  role?: OrgLevel | null
  reportsTo?: string | null
  active: boolean
  leads: number
  won: number
  stages: Record<MyLeadStatus, number>
  sales: number
  priced: number
  revenue: number
  target?: number | null
  salary?: number | null
  untouched: number
  late: number
  auditScore?: number | null
}

export interface SalesReport {
  summary: {
    totalLeads: number
    totalRevenue: number
    leads: number
    won: number
    sales: number
    priced: number
    revenue: number
    target?: number | null
    untouched: number
    late: number
  }
  stages: Record<MyLeadStatus, number>
  aging: Array<{ status: MyLeadStatus; fresh: number; waiting: number; late: number }>
  team: TeamRow[]
  byType: ReportLine[]
  byCity: ReportLine[]
  byGroup: ReportLine[]
  byAgent: ReportLine[]
  byTypeAndAgent: ReportLine[]
  byGroupAndAgent: ReportLine[]
  salesByType: ReportSale[]
  salesByPackage: ReportSale[]
  withoutPackage: number
}

export interface PendingLead {
  leadId: string
  name: string
  contact?: string | null
  agent: string
  manager?: string | null
  city: string
  leadType: string
  leadPrice?: number | null
  status: MyLeadStatus
  days: number
  followUpAt?: string | null
  /** A call or meeting whose time has passed; otherwise nobody has called for a week. */
  late: boolean
}

export interface PendingPage {
  leads: PendingLead[]
  total: number
  page: number
  size: number
}

export interface MyMonth {
  sales: number
  priced: number
  revenue: number
  target?: number | null
  totalLeads: number
  totalWon: number
}

export interface TeamMember {
  email: string
  name: string
  department: string
  /** Head of the whole department. */
  head: boolean
  city?: string | null
  role: OrgLevel
  reportsTo?: string | null
  target?: number | null
  salary?: number | null
}

/** `role`: the code of the level. */
export type TeamMemberSettings = Pick<TeamMember, 'city' | 'reportsTo' | 'target' | 'salary'> & { role: string }

export type AlertBasis = 'LEAD_AGE' | 'IN_STATUS' | 'CALL_LATE'

export interface AlertRule {
  enabled: boolean
  name: string
  /** Nothing: every open lead. */
  status?: MyLeadStatus | null
  basis: AlertBasis
  days: number
  toAgent: boolean
  toManager: boolean
  toCityHead: boolean
  extraEmails?: string | null
}

export interface AlertConfig {
  enabled: boolean
  /** Hour of the day in India, 0-23. */
  hour: number
  rules: AlertRule[]
  sentToday: number
  failedToday: number
}

export interface AlertPreview {
  rules: Array<{ rule: string; leads: number }>
  people: Array<{ name: string; email: string; leads: number }>
}

/**
 * One lead type, funnel, agent and status. `came` to `won`: the leads that came in the period and how far they
 * got. `now`, `late` and `today`: as it is now. `sales`, `revenue` and `meetings`: done in the period.
 */
export interface PipelineCell {
  type: string
  funnel: string
  /** Empty: not given to anyone. */
  agent: string
  status: MyLeadStatus
  came: number
  called: number
  talked: number
  met: number
  won: number
  now: number
  late: number
  today: number
  sales: number
  priced: number
  revenue: number
  meetings: number
  /** Of the sales: the ones with money that came in, and how much. */
  paid: number
  received: number
  /** Of the sales: the ones with money still to come, and how much. */
  unpaid: number
  due: number
}

export interface PipelinePerson {
  email: string
  name: string
  office?: string | null
  active: boolean
  /** Sale value for a month. */
  target?: number | null
  auditScore?: number | null
  /** Name of their level, such as Manager. */
  level?: string | null
  /** Emails of the leaders who have this person in their team. */
  leaders?: string[]
  /** Airtel calls; missing while they are not known. */
  calls?: number
  answered?: number
  talkMs?: number
  missed?: number
  recorded?: number
  incoming?: number
}

export interface PersonCalls {
  email: string
  calls: number
  answered: number
  talkMs: number
  missed: number
  /** Calls with a recording. */
  recorded: number
  /** Calls from customers. The others were made by the team. */
  incoming: number
}

/** `complete` is false when the calls of some people could not be read; those are left out. */
export interface SalesCalls {
  complete: boolean
  people: PersonCalls[]
}

export interface PipelineDay {
  /** The day, or the Monday of its week when `byWeek`. */
  day: string
  agent: string
  type: string
  funnel: string
  came: number
  sales: number
  revenue: number
}

export interface LeadTarget {
  leadType: string
  monthly: number
}

export interface Pipeline {
  scope: ReportSetup['scope']
  cells: PipelineCell[]
  people: PipelinePerson[]
  days: PipelineDay[]
  byWeek: boolean
  targets: LeadTarget[]
}

/** As it is sent: numbers that are zero are left out. */
export type Sent<T extends { type: string; funnel: string; agent: string }> =
  Pick<T, Extract<keyof T, 'type' | 'funnel' | 'agent' | 'status' | 'day'>> & Partial<T>

export interface PipelineCounts extends Omit<Pipeline, 'cells' | 'days' | 'byWeek'> {
  /** `called`, `talked` and `met` only by the status of now. */
  cells: Array<Sent<PipelineCell>>
}

export interface PipelineTrend {
  byWeek: boolean
  days: Array<Sent<PipelineDay>>
}

export type LeadView = 'DUE_TODAY' | 'FROM_BEFORE' | 'LATER' | 'OPEN' | 'TODO' | 'NEW' | 'LATE' | 'TODAY' | 'FOLLOW_UP' | 'MEETING' | 'TALKING' | 'WON' | 'ALL' | 'LOST'

export interface PipelineLead {
  leadId: string
  name?: string | null
  business?: string | null
  contact?: string | null
  type: string
  funnel: string
  city?: string | null
  agentEmail: string
  agent: string
  office?: string | null
  status: MyLeadStatus
  /** Days since the status changed. */
  days: number
  followUpAt?: string | null
  late: boolean
  group: string
  category?: string | null
  /** Money that came in; only for a sale. */
  received?: number | null
  /** Of the last audited call and the last audited meeting. */
  callScore?: number | null
  meetingScore?: number | null
}

/** Of all leads the filters leave, whatever the view and the search. */
export interface LeadNumbers {
  views: Record<LeadView, number>
  received: number
  due: number
}

export interface PipelineLeadPage {
  numbers?: LeadNumbers | null
  leads: PipelineLead[]
  total: number
  page: number
  size: number
}

export interface FollowUpPerson {
  email: string
  name: string
  office?: string | null
  /** Still to do today. */
  left: number
  done: number
  /** From the days before; not part of `left`. */
  late: number
}

/** A follow-up or meeting that got a result today. */
export interface FollowUpDone {
  leadId: string
  name?: string | null
  business?: string | null
  contact?: string | null
  agentEmail: string
  agent: string
  at: string
  result?: MyLeadStatus | null
  remark?: string | null
}

export interface FollowUpsToday {
  scope: 'ALL' | 'TEAM' | 'OWN'
  people: FollowUpPerson[]
  done: FollowUpDone[]
}

export interface SalesMeeting {
  leadId: string
  name?: string | null
  business?: string | null
  contact?: string | null
  agentEmail: string
  agent: string
  office?: string | null
  at?: string | null
  /** The status after the meeting; nothing while it has not been entered. */
  result?: MyLeadStatus | null
  remark?: string | null
  link?: string | null
}

export interface SalesMeetings {
  comingUp: SalesMeeting[]
  /** The time has passed and nobody has written what happened. */
  waiting: SalesMeeting[]
  done: SalesMeeting[]
  /** The totals count all, the lists have an end. */
  comingUpTotal: number
  waitingTotal: number
  doneTotal: number
  /** Meetings that became a sale right away. */
  wonTotal: number
}

/** HELD: Zoho has a recording, or at least two people came. ALONE: only one came. NOT_KNOWN: Zoho told nothing. */
export type MeetingState = 'COMING' | 'NOW' | 'CHECKING' | 'HELD' | 'ALONE' | 'NOT_KNOWN' | 'CANCELLED'

/** One Zoho meeting, what became of it and how well it was held. */
export interface ReportMeeting {
  id: number
  leadId: string
  customer?: string | null
  contact?: string | null
  agentEmail: string
  agent: string
  office?: string | null
  startsAt: string
  endsAt: string
  state: MeetingState
  /** How long people were in it, or the length of the recordings. */
  seconds: number
  /** The next status of the lead; nothing while nobody has written it. */
  result?: MyLeadStatus | null
  /** Only of a sale. */
  revenue?: number | null
  score?: number | null
  /** Percent of the needed company information that the customer was told. */
  coverage?: number | null
  mistakes?: number | null
}

export interface MeetingReport {
  /** False: there are more meetings than one answer holds. */
  complete: boolean
  meetings: ReportMeeting[]
}

export interface PeopleFilter {
  office?: string
  /** This person and everyone below. */
  leader?: string
  agent?: string
}

export interface GroupFilter {
  group?: string
  category?: string
}

export interface LeadListFilter extends PeopleFilter, GroupFilter {
  /** When the leads came in; nothing for all. */
  from?: string
  to?: string
  /** Also send the numbers. */
  numbers?: boolean
  view: LeadView
  search?: string
  type?: string
  funnel?: string
  page: number
  size: number
}

const BASE = '/api/sales-reports'

async function request<T>(path = '', init?: RequestInit): Promise<T> {
  return (await authedApiRequest<{ data: T }>(`${BASE}${path}`, init)).data
}

function search(values: object): string {
  const query = new URLSearchParams()
  Object.entries(values).forEach(([name, value]) => {
    if (value !== undefined && value !== '') query.set(name, String(value))
  })
  const text = query.toString()
  return text ? `?${text}` : ''
}

export const fetchReportSetup = () => request<ReportSetup>('/setup')
export const fetchSalesReport = (filter: ReportFilter & GroupFilter) => request<SalesReport>(search(filter))
export const fetchPendingLeads = ({ city, leadType, manager }: ReportFilter, page: number) =>
  request<PendingPage>(`/pending${search({ city, leadType, manager, page })}`)
export const fetchMyMonth = () => request<MyMonth>('/me')
export const fetchPipeline = (dates: Pick<ReportFilter, 'from' | 'to'> & GroupFilter) => request<PipelineCounts>(`/pipeline${search(dates)}`)
/** Leads that once got further than their status says. Added to the cells they give how far the leads ever got. */
export const fetchFurther = (dates: Pick<ReportFilter, 'from' | 'to'> & GroupFilter) => request<Array<Sent<PipelineCell>>>(`/pipeline/further${search(dates)}`)
export const fetchTrend = (dates: Pick<ReportFilter, 'from' | 'to'> & GroupFilter) => request<PipelineTrend>(`/pipeline/trend${search(dates)}`)
export const fetchSalesCalls = (dates: Pick<ReportFilter, 'from' | 'to'>) => request<SalesCalls>(`/calls${search(dates)}`)
export const fetchPipelineLeads = (filter: LeadListFilter) => request<PipelineLeadPage>(`/leads${search(filter)}`)
export const fetchFollowUps = () => request<FollowUpsToday>('/follow-ups')
export const fetchSalesMeetings = (
  filter: Pick<ReportFilter, 'from' | 'to'> & PeopleFilter & { limit?: number },
) => request<SalesMeetings>(`/meetings${search(filter)}`)
export const fetchMeetingReport = (filter: Pick<ReportFilter, 'from' | 'to'> & PeopleFilter) =>
  request<MeetingReport>(`/meetings/report${search(filter)}`)
/** Zero takes the target away. */
export const saveLeadTarget = (target: LeadTarget) =>
  request<LeadTarget[]>('/lead-targets', { method: 'PUT', body: JSON.stringify(target) })
export const fetchSalesTeam = () => request<TeamMember[]>('/team')
export const saveTeamMember = (email: string, settings: TeamMemberSettings) =>
  request<TeamMember>(`/team/${encodeURIComponent(email)}`, { method: 'PUT', body: JSON.stringify(settings) })

export const fetchAlerts = () => request<AlertConfig>('/alerts')
export const saveAlerts = (config: Pick<AlertConfig, 'enabled' | 'hour' | 'rules'>) =>
  request<AlertConfig>('/alerts', { method: 'PUT', body: JSON.stringify(config) })
export const previewAlerts = (rules: AlertRule[]) =>
  request<AlertPreview>('/alerts/preview', { method: 'POST', body: JSON.stringify(rules) })
/** Goes to the logged-in person only, with the saved rules. */
export const sendTestAlert = () => request<number>('/alerts/test', { method: 'POST' })
