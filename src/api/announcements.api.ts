import { authedApiRequest } from './client'

export type AnnouncementTone = 'INFO' | 'SUCCESS' | 'WARNING' | 'URGENT'
export type AnnouncementAudience = 'USERS' | 'CUSTOMERS'

export interface Announcement {
  id: string
  title: string | null
  message: string
  tone: AnnouncementTone
  audience?: AnnouncementAudience
  active: boolean
  createdBy: string
  createdAt: string
  updatedBy: string
  updatedAt: string
}

export interface AnnouncementInput {
  title?: string | null
  message: string
  tone: AnnouncementTone
  audience: AnnouncementAudience
  active?: boolean
}

const ADMIN_BASE = '/api/auth/admin/announcements'

export const ACTIVE_ANNOUNCEMENTS_QUERY_KEY = ['announcements', 'active'] as const
export const ADMIN_ANNOUNCEMENTS_QUERY_KEY = ['announcements', 'admin'] as const

interface ApiEnvelope<T> {
  data: T
}

export async function fetchActiveAnnouncements(): Promise<Announcement[]> {
  const response = await authedApiRequest<ApiEnvelope<Announcement[]>>('/api/announcements/active')
  return Array.isArray(response?.data) ? response.data : []
}

export async function fetchAdminAnnouncements(): Promise<Announcement[]> {
  const response = await authedApiRequest<ApiEnvelope<Announcement[]>>(ADMIN_BASE)
  return Array.isArray(response?.data) ? response.data : []
}

export async function createAnnouncement(input: AnnouncementInput): Promise<Announcement> {
  const response = await authedApiRequest<ApiEnvelope<Announcement>>(ADMIN_BASE, {
    method: 'POST',
    body: JSON.stringify(input),
  })
  return response.data
}

export async function updateAnnouncement(id: string, input: AnnouncementInput): Promise<Announcement> {
  const response = await authedApiRequest<ApiEnvelope<Announcement>>(`${ADMIN_BASE}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  })
  return response.data
}

export async function toggleAnnouncementActive(id: string, active: boolean): Promise<Announcement> {
  const response = await authedApiRequest<ApiEnvelope<Announcement>>(`${ADMIN_BASE}/${id}/active`, {
    method: 'PATCH',
    body: JSON.stringify({ active }),
  })
  return response.data
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await authedApiRequest<ApiEnvelope<null>>(`${ADMIN_BASE}/${id}`, {
    method: 'DELETE',
  })
}
