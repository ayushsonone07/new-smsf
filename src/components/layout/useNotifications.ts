import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { HeadNotification } from '../../features/departments/head/types/head.types'
import type { SuperAdminNotification } from '../../api/superadmin-notifications.api'
import { getSession } from '../../app/auth/session'
import { isSalesFamilyDepartment } from '../../utils/departmentFamilies'
import { fetchNotifications, fetchUnreadNotificationCount, markAllNotificationsRead, markNotificationRead } from '../../api/notifications.api'

/** Each role has the page at its own address, so the bell opens it below the one that is open now. */
const page = (path: string) => `/${window.location.pathname.split('/')[1]}/${path}`
const PAGES: Record<string, string> = { 'lead-time': 'follow-ups?show=late', 'lead-back': 'follow-ups?show=back', 'lead-given': 'manage-leads' }

/** Team members have a bell only in Sales, and it holds only what is meant for them. */
export function bellOf(user?: { role: string; departmentType?: string | null } | null): 'NONE' | 'PERSONAL' | 'ALL' {
  if (user?.role !== 'USER') return 'ALL'
  return isSalesFamilyDepartment(user.departmentType) ? 'PERSONAL' : 'NONE'
}

function toHeadNotification(item: SuperAdminNotification): HeadNotification {
  return {
    id: item.id,
    text: item.title ? `${item.title} — ${item.message}` : item.message,
    timeLabel: formatTime(item.createdAt),
    unread: !item.read,
    link: item.kind && PAGES[item.kind] ? page(PAGES[item.kind]) : item.link,
    kind: item.kind,
  }
}

function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString()
}

/**
 * Feeds the shared NotificationCenter with the notifications visible to the
 * signed-in user (role- and department-scoped). Super admins see everything but
 * what is meant for one other person.
 */
export function useNotifications() {
  const queryClient = useQueryClient()
  const bell = bellOf(getSession()?.user)
  const personal = bell === 'PERSONAL'
  const latestQuery = useQuery({
    queryKey: ['notifications', 'latest'],
    queryFn: () => fetchNotifications(10, personal),
    enabled: false,
    staleTime: 45_000,
  })
  const { data: unreadCount = 0 } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => fetchUnreadNotificationCount(personal),
    enabled: bell !== 'NONE',
    refetchInterval: 45_000,
    staleTime: 45_000,
    refetchOnWindowFocus: false,
  })

  const items = useMemo(
    () => (latestQuery.data ?? []).map(toHeadNotification),
    [latestQuery.data],
  )

  function markAllRead() {
    queryClient.setQueryData<number>(['notifications', 'unread-count'], 0)
    queryClient.setQueryData<SuperAdminNotification[]>(['notifications', 'latest'], (items = []) =>
      items.map((item) => ({ ...item, read: true })))
    void markAllNotificationsRead().catch(() =>
      queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] }))
  }

  function markRead(id: string) {
    queryClient.setQueryData<SuperAdminNotification[]>(['notifications', 'latest'], (items = []) =>
      items.map((item) => item.id === id ? { ...item, read: true } : item))
    queryClient.setQueryData<number>(['notifications', 'unread-count'], (count = 0) => Math.max(0, count - 1))
    void markNotificationRead(id).catch(() =>
      queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] }))
  }

  return { items, unreadCount, loadLatest: latestQuery.refetch, markAllRead, markRead }
}
