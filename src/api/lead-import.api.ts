import { authedApiRequest, authedFileRequest } from './client'

const BASE = '/api/lead-imports'

/** The empty lead sheet as Excel, with the team, lead types and funnels to pick from. */
export const fetchLeadSheet = async () => (await authedFileRequest(`${BASE}/sheet`)).blob

export type LeadAssignMode = 'FILE' | 'AGENT' | 'AUTO'

export interface LeadImportOptions {
  mode: LeadAssignMode
  agentEmail?: string
  leadType?: string
  funnelType?: string
  leadGroup?: string
  leadPrice?: string
}

export interface LeadImportIssue {
  row: number
  name?: string | null
  phone?: string | null
  kind: 'DUPLICATE' | 'ERROR'
  reason: string
}

export interface LeadImportResult {
  saved: boolean
  totalRows: number
  ready: number
  duplicates: number
  rejected: number
  unassigned: number
  shares: Array<{ agentEmail: string; agentName?: string | null; leads: number }>
  unassignedReasons: Array<{ reason: string; leads: number }>
  issues: LeadImportIssue[]
}

export interface AttendanceResult {
  saved: boolean
  people: number
  attended: number
  leadsUpdated: number
  leadsAbsent: number
  skippedRows: number
  notFound: Array<{
    row: number
    name?: string | null
    email?: string | null
    phone?: string | null
    minutes?: number | null
  }>
}

export interface OldSheetResult {
  saved: boolean
  totalRows: number
  added: number
  updated: number
  same: number
  /** Changed in TaskCRM since the last import, so the sheet does not overwrite them. */
  changedHere: number
  alreadyThere: number
  rejected: number
  /** Of the whole file, to compare with the sheet. */
  sales: number
  revenue: number
  agents: Array<{
    name: string
    email?: string | null
    matchedName?: string | null
    leads: number
    open: number
    sales: number
  }>
  issues: LeadImportIssue[]
}

export interface LeadAgent {
  email: string
  name?: string | null
  phone?: string | null
  department?: string | null
  available: boolean
  autoAssign: boolean
  cities: string[]
  leadGroups: string[]
  dailyLimit?: number | null
  leadsToday: number
  target?: number
  /** Won leads in percent of the target. */
  achieved?: number
}

export interface LeadImportLog {
  id: number
  kind: 'LEADS' | 'ATTENDANCE' | 'OLD_SHEET'
  fileName?: string | null
  uploadedBy: string
  totalRows: number
  savedRows: number
  duplicateRows: number
  rejectedRows: number
  unassignedRows: number
  createdAt: string
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await authedApiRequest<{ data: T }>(`${BASE}${path}`, options)
  return res.data
}

function form(file: File, fields: Record<string, string | number | boolean | undefined>): FormData {
  const data = new FormData()
  data.append('file', file)
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== '') data.append(key, String(value))
  }
  return data
}

/** With `preview` nothing is saved: the result shows what the import would do. */
export const importLeads = (file: File, options: LeadImportOptions, preview: boolean) =>
  request<LeadImportResult>('', { method: 'POST', body: form(file, { ...options, preview }) })

export const importAttendance = (
  file: File,
  options: { funnelType?: string; webinarMinutes?: string },
  preview: boolean,
) => request<AttendanceResult>('/attendance', { method: 'POST', body: form(file, { ...options, preview }) })

/** `agents`: name in the sheet to the email of the agent who takes over the leads. */
export const importOldSheet = (
  file: File,
  options: { funnelType?: string; agents: Record<string, string> },
  preview: boolean,
) =>
  request<OldSheetResult>('/old-sheet', {
    method: 'POST',
    body: form(file, { funnelType: options.funnelType, agents: JSON.stringify(options.agents), preview }),
  })

export const fetchLeadChoices = () => request<{ cities: string[]; leadGroups: string[] }>('/choices')

/** Everyone for an admin or a head; a leader gets the own team. */
export const fetchLeadAgents = () => request<LeadAgent[]>('/agents')

export const fetchLeadImports = () => request<LeadImportLog[]>('')

export const saveLeadAgent = (
  email: string,
  settings: Pick<LeadAgent, 'autoAssign' | 'cities' | 'leadGroups' | 'dailyLimit'>,
) =>
  request<LeadAgent>(`/agents/${encodeURIComponent(email)}`, { method: 'PUT', body: JSON.stringify(settings) })
