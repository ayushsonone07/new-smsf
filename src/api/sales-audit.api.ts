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
  /** Percent of the company information the customer needed that they were told. */
  coverage?: number | null
  mistakeCount: number
  errorMessage?: string | null
  /** Written down from a phone recording, not pasted by the agent. */
  fromRecording?: boolean
  /** A meeting, not a phone call. */
  meeting?: boolean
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

/** One fact about the company or its packages, and what the agent should say about it. */
export interface SalesAuditTopic {
  topic: string
  result: 'TOLD' | 'PARTIAL' | 'WRONG' | 'NOT_TOLD'
  said?: string | null
  shouldSay?: string | null
}

export interface AuditPoint {
  title: string
  count: number
  /** What to say instead; only for mistakes. */
  advice?: string | null
}

/** The audited calls and meetings of one person. */
export interface AuditPoints {
  agentEmail: string
  agentName?: string | null
  calls: number
  meetings: number
  score?: number | null
  callScore?: number | null
  meetingScore?: number | null
  coverage?: number | null
  mistakes: number
  /** Mails about mistakes. */
  warnings: number
  good: AuditPoint[]
  bad: AuditPoint[]
}

export interface SalesAuditDetail {
  audit: SalesAuditRow
  transcript: string
  transcriptEnglish?: string | null
  analysis?: {
    summary?: string | null
    strengths: string[]
    improvements: string[]
    checks: SalesAuditCheck[]
    /** Missing in older audits. */
    topics?: SalesAuditTopic[] | null
    disposition?: string | null
    onDataset?: boolean | null
    language?: string | null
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
  /** LEAD: many mistakes in the call and meeting of one lead. */
  kind: 'REPEATED' | 'LEAD'
  leadName?: string | null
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
  /** The same mistake on so many different days is reported too. */
  repeatDays: number
  /** More mistakes than this in the call and meeting of one lead are reported. */
  leadMistakeLimit: number
  coachingEnabled: boolean
  /** Hour of the day in India, 0-23. */
  coachingHour: number
}

export interface SalesAuditProblem {
  kind: 'RECORDING' | 'AUDIT'
  id: number
  leadName?: string | null
  agentEmail: string
  message?: string | null
  /** It will be tried again without anyone doing anything. */
  retrying: boolean
  createdAt: string
}

export interface SalesAuditHealth {
  recordingsEnabled: boolean
  speechServiceSet: boolean
  minSeconds: number
  dailyLimit: number
  usedToday: number
  days: number
  recordings: Record<string, number>
  audits: Record<string, number>
  lastTranscriptAt?: string | null
  lastAuditAt?: string | null
  coachingSentToday: number
  coachingFailedToday: number
  problems: SalesAuditProblem[]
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

export const submitTranscript = (leadId: string, transcript: string, meeting: boolean) =>
  call<SalesAuditRow>(`/leads/${encodeURIComponent(leadId)}/transcripts`, 'POST', { transcript, meeting })

/** The text of a voice recording. It is not saved: read it first, then submit it. */
export async function writeDownVoice(leadId: string, file: File): Promise<string> {
  const body = new FormData()
  body.append('file', file)
  return (await authedApiRequest<{ data: string }>(`${BASE}/leads/${encodeURIComponent(leadId)}/voice`, { method: 'POST', body })).data
}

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

/** The English text, or null while it is still being made: ask again after a few seconds. */
export const translateAudit = (id: number) => call<string | null>(`/audits/${id}/translate`, 'POST')

/** `ai`: its key is set. `phoneCalls`: recorded calls become text by themselves. `voice`: a voice file can become text. */
export const fetchAuditSetup = () => call<{ ai: boolean; phoneCalls: boolean; voice: boolean }>('/setup')

export function fetchAuditPoints({ from, to }: { from?: string; to?: string }) {
  const query = new URLSearchParams()
  if (from) query.set('from', from)
  if (to) query.set('to', to)
  return call<AuditPoints[]>(`/points?${query}`)
}

export const fetchAuditHealth = () => call<SalesAuditHealth>('/health')

export const retryRecording = (id: number) => call<null>(`/recordings/${id}/retry`, 'POST')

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

export interface CallIntelligenceConfig {
  dispositions: string
  analysisPrompt: string
}

export const fetchCallIntelligence = () => call<CallIntelligenceConfig>('/intelligence')

export const saveCallIntelligence = (input: CallIntelligenceConfig) =>
  call<CallIntelligenceConfig>('/intelligence', 'PUT', input)

export const backfillRecentCalls = () => call<{ queued: number }>('/backfill', 'POST')

export const sendTodayReport = () => call<{ sent: number }>('/send-report', 'POST')
