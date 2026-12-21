import { authedApiRequest } from './client'

const BASE = '/api/sales-audit'

export type AuditStatus = 'PENDING' | 'PROCESSING' | 'DONE' | 'NOT_A_CALL' | 'FAILED'
export type CheckResult = 'FOLLOWED' | 'PARTIAL' | 'MISSED' | 'NOT_APPLICABLE'
export type Severity = 'HIGH' | 'MEDIUM' | 'LOW'

export interface SalesAuditRow {
  id: number
  leadId: string
  leadName?: string | null
  agentEmail: string
  agentName?: string | null
  agentDepartment?: string | null
  submittedBy: string
  status: AuditStatus
  score?: number | null
  mistakeCount: number
  errorMessage?: string | null
  createdAt: string
  analyzedAt?: string | null
}

export interface SalesAuditCheck {
  ruleId: number
  title: string
  severity: Severity
  result: CheckResult
  evidence?: string | null
  suggestion?: string | null
}

export interface SalesAuditDetail {
  audit: SalesAuditRow
  transcript: string
  analysis?: {
    summary?: string | null
    strengths: string[]
    improvements: string[]
    checks: SalesAuditCheck[]
  } | null
}

export interface SalesAuditAgent {
  agentEmail: string
  agentName?: string | null
  department?: string | null
  calls: number
  averageScore?: number | null
  mistakes: number
  lastCallAt?: string | null
  topMistakes: Array<{ title: string; count: number }>
}

export interface SalesAuditAlert {
  id: number
  auditId: number
  ruleTitle: string
  agentEmail: string
  agentName?: string | null
  agentDepartment?: string | null
  managerEmail?: string | null
  mistakeCount: number
  windowDays: number
  emailStatus: 'PENDING' | 'SENDING' | 'SENT' | 'FAILED' | 'NO_RECIPIENT'
  createdAt: string
}

export interface SalesAuditMemory {
  id: number
  kind: 'RULE' | 'KNOWLEDGE'
  title: string
  content: string
  severity: Severity
  active: boolean
}

export type SalesAuditMemoryInput = Omit<SalesAuditMemory, 'id'>

export interface SalesAuditSettings {
  founderEmails?: string | null
  repeatLimit: number
  windowDays: number
}

export interface PageOf<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
}

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await authedApiRequest<{ data: T }>(`${BASE}${path}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  return res.data
}

/** The AI is still working on it, so the screen should look again soon. */
export const isAuditRunning = (audit?: Pick<SalesAuditRow, 'status'> | null) =>
  audit?.status === 'PENDING' || audit?.status === 'PROCESSING'

export const submitTranscript = (leadId: string, transcript: string) =>
  call<SalesAuditRow>(`/leads/${encodeURIComponent(leadId)}/transcripts`, 'POST', { transcript })

export const fetchLeadAudits = (leadId: string) =>
  call<SalesAuditRow[]>(`/leads/${encodeURIComponent(leadId)}`)

export const fetchLatestAudits = (leadIds: string[]) =>
  call<SalesAuditRow[]>(`/leads/latest?leadIds=${leadIds.map(encodeURIComponent).join(',')}`)

export const fetchAudits = (params: { agent?: string; page: number; size?: number }) => {
  const query = new URLSearchParams({ page: String(params.page), size: String(params.size ?? 20) })
  if (params.agent) query.set('agent', params.agent)
  return call<PageOf<SalesAuditRow>>(`/audits?${query}`)
}

export const fetchAudit = (id: number) => call<SalesAuditDetail>(`/audits/${id}`)

export const retryAudit = (id: number) => call<SalesAuditRow>(`/audits/${id}/retry`, 'POST')

/** Admin only: the agent can then add a new transcript to the lead. */
export const removeAudit = (id: number) => call<null>(`/audits/${id}`, 'DELETE')

export const fetchAuditAgents = (days: number) => call<SalesAuditAgent[]>(`/agents?days=${days}`)

export const fetchAuditAlerts = (page: number) =>
  call<PageOf<SalesAuditAlert>>(`/alerts?page=${page}&size=20`)

export const fetchAuditMemory = () => call<SalesAuditMemory[]>('/memory')

export const saveAuditMemory = (input: SalesAuditMemoryInput, id?: number) =>
  id === undefined
    ? call<SalesAuditMemory>('/memory', 'POST', input)
    : call<SalesAuditMemory>(`/memory/${id}`, 'PUT', input)

export const fetchAuditSettings = () => call<SalesAuditSettings>('/settings')

export const saveAuditSettings = (input: SalesAuditSettings) =>
  call<SalesAuditSettings>('/settings', 'PUT', input)
