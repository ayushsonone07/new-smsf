import { authedApiRequest } from './client'

export interface SendProblem {
  id: number
  channel: 'MAIL' | 'WHATSAPP' | 'APP'
  recipient: string
  subject: string
  reason: string
  times: number
  firstAt: string
  lastAt: string
  /** It went out later. */
  solvedAt?: string | null
}

export interface SendProblems {
  /** Who gets a mail about them. */
  emails: string[]
  /** Of the last 7 days, the newest first. */
  problems: SendProblem[]
}

export const fetchSendProblems = async () => (await authedApiRequest<{ data: SendProblems }>('/api/send-problems')).data
export const saveSendProblemEmails = async (emails: string[]) =>
  (await authedApiRequest<{ data: SendProblems }>('/api/send-problems/emails', { method: 'PUT', body: JSON.stringify(emails) })).data
