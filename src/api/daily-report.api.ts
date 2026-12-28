import { authedApiRequest } from './client'

export interface DailyReportConfig {
  enabled: boolean
  /** "09:00" */
  at: string
  levels: Array<{ code: string; name: string; gets: boolean }>
  toHeads: boolean
  founderEmails: string[]
  founderPhones: string[]
  /** counts: its services must be finished before an account counts as delivered. */
  departments: Array<{ code: string; counts: boolean }>
  /** Only for reading, as the rest below. Turned on in the WhatsApp settings. */
  whatsAppOn: boolean
  lastDay?: string | null
  sent: number
  failed: number
}

export interface DailyReportPreview {
  /** The leaders who get a report about their team. */
  readers: Array<{ email: string; name: string; team: string }>
  subject: string
  html: string
  /** As it goes out on WhatsApp. */
  line: string
}

const PATH = '/api/daily-report'
const query = (day: string, person: string) => `?${new URLSearchParams({ ...(day && { day }), ...(person && { person }) })}`

export const fetchDailyReport = async () => (await authedApiRequest<{ data: DailyReportConfig }>(PATH)).data
export const saveDailyReport = async (config: DailyReportConfig) =>
  (await authedApiRequest<{ data: DailyReportConfig }>(PATH, { method: 'PUT', body: JSON.stringify(config) })).data
/** person: empty for the report of the founders. */
export const fetchDailyReportPreview = async (day: string, person: string) =>
  (await authedApiRequest<{ data: DailyReportPreview }>(`${PATH}/preview${query(day, person)}`)).data
export const sendDailyReportToMe = async (day: string, person: string) =>
  (await authedApiRequest<{ data: string }>(`${PATH}/send-to-me${query(day, person)}`, { method: 'POST' })).data
