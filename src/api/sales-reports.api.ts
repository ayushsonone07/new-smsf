import { authedApiRequest } from './client'
import type { MyLeadStatus } from './my-leads.api'

export type TeamRole = 'AGENT' | 'MANAGER' | 'CITY_HEAD'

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
  cities: string[]
  leadTypes: string[]
  managers: Array<{ email: string; name: string }>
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
  role?: TeamRole | null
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
  role: TeamRole
  reportsTo?: string | null
  target?: number | null
  salary?: number | null
}

export type TeamMemberSettings = Pick<TeamMember, 'city' | 'role' | 'reportsTo' | 'target' | 'salary'>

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
export const fetchSalesReport = (filter: ReportFilter) => request<SalesReport>(search(filter))
export const fetchPendingLeads = ({ city, leadType, manager }: ReportFilter, page: number) =>
  request<PendingPage>(`/pending${search({ city, leadType, manager, page })}`)
export const fetchMyMonth = () => request<MyMonth>('/me')
export const fetchSalesTeam = () => request<TeamMember[]>('/team')
export const saveTeamMember = (email: string, settings: TeamMemberSettings) =>
  request<TeamMember>(`/team/${encodeURIComponent(email)}`, { method: 'PUT', body: JSON.stringify(settings) })
