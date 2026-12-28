import { authedApiRequest } from './client'
import type { MyLeadStatus } from './my-leads.api'

export interface LeadArchive {
  id: number
  addedBefore: string
  keepWon: boolean
  leads: number
  movedBy: string
  movedAt: string
  backAt?: string | null
}

export interface LeadArchivePreview {
  leads: number
  byStatus: Partial<Record<MyLeadStatus, number>>
  /** Older leads that stay, because of a sale or a payment. */
  kept: number
}

const request = async <T>(path: string, init?: RequestInit) => (await authedApiRequest<{ data: T }>(`/api/lead-archives${path}`, init)).data

export const fetchLeadArchives = () => request<LeadArchive[]>('')
export const previewLeadArchive = (before: string, keepWon: boolean) => request<LeadArchivePreview>(`/preview?before=${before}&keepWon=${keepWon}`)
/** `leads`: the number the admin has seen and confirmed. */
export const archiveLeads = (before: string, keepWon: boolean, leads: number) =>
  request<LeadArchive[]>(`?before=${before}&keepWon=${keepWon}&leads=${leads}`, { method: 'POST' })
export const bringBackLeads = (id: number) => request<LeadArchive[]>(`/${id}/back`, { method: 'POST' })
