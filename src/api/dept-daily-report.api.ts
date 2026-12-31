import { authedApiRequest } from './client'

export interface DepartmentOption {
  code: string
  name: string
  active: boolean
  included: boolean
}

export interface DeptDailyReportConfig {
  enabled: boolean
  at: string
  sendEmail: boolean
  sendWhatsApp: boolean
  toDepartmentHead: boolean
  toSuperadmin: boolean
  toFounder: boolean
  toOther: boolean
  founderEmails: string[]
  founderPhones: string[]
  otherEmails: string[]
  otherPhones: string[]
  departments: DepartmentOption[]
  whatsAppTemplateOn: boolean
  lastDay: string | null
  sentToday: number
  failedToday: number
}

export interface StatusCounts {
  total: number
  pending: number
  inProgress: number
  completed: number
  followUpToday: number
}

export interface UserReportRow {
  userId: number
  name: string
  email: string | null
  phone: string | null
  counts: StatusCounts
}

export interface HeadRecipient {
  name: string
  email: string | null
  phone: string | null
}

export interface DepartmentSummary {
  departmentCode: string
  departmentName: string
  active: boolean
  overall: StatusCounts
  users: UserReportRow[]
  heads: HeadRecipient[]
}

export interface OverallReport {
  reportDate: string
  grandTotal: StatusCounts
  departments: DepartmentSummary[]
  superadmins: HeadRecipient[]
}

export interface DeptDailyReportPreview {
  report: OverallReport
  subject: string
  html: string
  whatsAppLine: string
}

export interface DeptDailyReportSendResult {
  emailsSent: number
  emailsFailed: number
  whatsAppSent: number
}

interface ApiEnvelope<T> {
  status?: string
  message?: string
  data: T
  success?: boolean
}

export async function fetchDeptDailyReportConfig(): Promise<DeptDailyReportConfig> {
  const res = await authedApiRequest<ApiEnvelope<DeptDailyReportConfig>>('/api/dept-daily-report')
  return res.data
}

export async function saveDeptDailyReportConfig(
  config: DeptDailyReportConfig,
): Promise<DeptDailyReportConfig> {
  const res = await authedApiRequest<ApiEnvelope<DeptDailyReportConfig>>('/api/dept-daily-report', {
    method: 'PUT',
    body: JSON.stringify(config),
  })
  return res.data
}

export async function fetchDeptDailyReportPreview(
  day?: string,
  department?: string,
): Promise<DeptDailyReportPreview> {
  const params = new URLSearchParams()
  if (day) params.set('day', day)
  if (department) params.set('department', department)
  const qs = params.toString()
  const res = await authedApiRequest<ApiEnvelope<DeptDailyReportPreview>>(
    `/api/dept-daily-report/preview${qs ? `?${qs}` : ''}`,
  )
  return res.data
}

export async function sendDeptDailyReportToMe(
  day?: string,
  department?: string,
): Promise<string> {
  const params = new URLSearchParams()
  if (day) params.set('day', day)
  if (department) params.set('department', department)
  const qs = params.toString()
  const res = await authedApiRequest<ApiEnvelope<string>>(
    `/api/dept-daily-report/send-to-me${qs ? `?${qs}` : ''}`,
    { method: 'POST' },
  )
  return res.data
}

export async function sendDeptDailyReportNow(
  day?: string,
): Promise<DeptDailyReportSendResult> {
  const params = new URLSearchParams()
  if (day) params.set('day', day)
  const qs = params.toString()
  const res = await authedApiRequest<ApiEnvelope<DeptDailyReportSendResult>>(
    `/api/dept-daily-report/send-now${qs ? `?${qs}` : ''}`,
    { method: 'POST' },
  )
  return res.data
}
