/**
 * Intent-named notification emitters.
 *
 * Thin, one-line helpers over the global store (`notify`) so CRUD call
 * sites stay readable. Department events fan out to the acting department
 * (heads/users) and, because super admins see everything, to the Admin
 * Portal as well.
 */

import { getSession } from '../app/auth/session'
import { queryClient } from '../app/queryClient'
import type { AuthUser } from '../features/auth/types/auth.types'
import { createNotificationEvent } from './notifications.api'
import type { NotificationKind, SuperAdminNotification } from './superadmin-notifications.api'

function actor(): AuthUser | null {
  return getSession()?.user ?? null
}

function actorLabel(): string {
  const user = actor()
  return user?.name || user?.email || 'Someone'
}

interface EmitOptions {
  kind: NotificationKind
  title: string
  message: string
  link?: string
  /** Department scope; defaults to the acting user's department. */
  departmentId?: string
  departmentType?: string
  /** When set, the notification is scoped to this customer. */
  customerId?: string
  /** Audience override; department events default to `DEPARTMENT`. */
  audience?: SuperAdminNotification['audience']
}

function emitScoped(options: EmitOptions): void {
  const user = actor()
  const audience = options.audience ?? 'DEPARTMENT'
  const scope = {
    departmentId: options.departmentId ?? user?.departmentId,
    departmentType: options.departmentType ?? user?.departmentType,
    customerId: options.customerId,
  }
  const eventId = `${options.kind}:${crypto.randomUUID()}`
  createNotificationEvent({
    eventId,
    kind: options.kind,
    title: options.title,
    message: options.message,
    link: options.link,
    audience,
    scope,
    channels: ['IN_APP'],
  })
    // Add the event to an already-loaded drawer and update the lightweight badge cache.
    .then((created) => {
      // The customer's own copy is for the customer portal, not the staff bell.
      if (created.audience === 'CUSTOMER') return
      queryClient.setQueryData<SuperAdminNotification[]>(['notifications', 'latest'], (items) =>
        items ? [created, ...items.filter((item) => item.id !== created.id)] : items)
      queryClient.setQueryData<number>(['notifications', 'unread-count'], (count = 0) => count + 1)
    })
    .catch((error) => console.error('Failed to persist notification event', error))
}

interface CustomerRef {
  id?: string | number | null
  name?: string | null
  businessName?: string | null
}

function customerLabel(customer: CustomerRef): string {
  return (
    customer.name ||
    customer.businessName ||
    (customer.id != null ? `Customer #${customer.id}` : 'Customer')
  )
}

export function notifyCustomerAssigned(
  customer: CustomerRef,
  assignee: string,
  departmentLabel?: string,
): void {
  return emitScoped({
    kind: 'customer-assigned',
    title: 'Customer assigned',
    message: `${actorLabel()} assigned ${customerLabel(customer)} to ${assignee}${
      departmentLabel ? ` (${departmentLabel})` : ''
    }.`,
    customerId: customer.id != null ? String(customer.id) : undefined,
  })
}

export function notifyCustomerTransferred(
  fromUserEmail: string,
  toUserEmail: string,
  count?: number,
  countNoun: 'customer' | 'assignment' = 'customer',
): void {
  const scope = count != null ? ` (${count} ${countNoun}${count === 1 ? '' : 's'})` : ''
  return emitScoped({
    kind: 'customer-transferred',
    title: 'Customers transferred',
    message: `${actorLabel()} transferred customers from ${fromUserEmail} to ${toUserEmail}${scope}.`,
  })
}

export function notifyUserCreated(name: string, email: string): void {
  return emitScoped({
    kind: 'user-created',
    title: 'Team member added',
    message: `${actorLabel()} added ${name || email} to the department.`,
  })
}

export function notifyUserUpdated(name: string, email: string): void {
  return emitScoped({
    kind: 'user-updated',
    title: 'Team member updated',
    message: `${actorLabel()} updated ${name || email}.`,
  })
}

export function notifyUserDeleted(name: string, email: string): void {
  return emitScoped({
    kind: 'user-deleted',
    title: 'Team member removed',
    message: `${actorLabel()} removed ${name || email} from the department.`,
  })
}

export function notifyHeadCreated(name: string, email: string): void {
  return emitScoped({
    kind: 'head-created',
    title: 'Department created',
    message: `${actorLabel()} created department head ${name || email}.`,
    audience: 'ALL',
  })
}

export function notifyHeadDeleted(name: string, email: string): void {
  return emitScoped({
    kind: 'head-deleted',
    title: 'Department removed',
    message: `${actorLabel()} removed department head ${name || email}.`,
    audience: 'ALL',
  })
}

export function notifyCustomerDeleted(customer: CustomerRef): void {
  return emitScoped({
    kind: 'customer-deleted',
    title: 'Customer deleted',
    message: `${actorLabel()} deleted ${customerLabel(customer)}.`,
    customerId: customer.id != null ? String(customer.id) : undefined,
  })
}

export function notifyBillGenerated(customer: CustomerRef): void {
  const id = customer.id != null ? String(customer.id) : undefined
  // Visible to the department and (when scoped) to the customer.
  emitScoped({
    kind: 'bill-generated',
    title: 'Bill generated',
    message: `Bill generated for ${customerLabel(customer)}.`,
    customerId: id,
  })
  if (id) {
    emitScoped({
      kind: 'bill-generated',
      title: 'Bill generated',
      message: `Your bill for ${customerLabel(customer)} is ready.`,
      audience: 'CUSTOMER',
      customerId: id,
    })
  }
}

function formatDepartmentLabel(dept?: string): string {
  if (!dept) return ''
  return dept
    .replace(/_DEPARTMENT$/i, '')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

export function notifyTicketSLAExceeded(
  ticketNumber: string,
  status: string,
  exceedType: 'resolve' | 'followup',
  departmentType?: string,
): void {
  const title = exceedType === 'resolve'
    ? `Ticket ${ticketNumber} SLA Breach: Resolve Time exceeded`
    : `Ticket ${ticketNumber} SLA Breach: Follow-up Time exceeded`
  const message = exceedType === 'resolve'
    ? `Ticket ${ticketNumber} was not resolved within the configured resolve time.`
    : `Ticket ${ticketNumber} follow-up is overdue beyond the configured follow-up time.`

  emitScoped({
    kind: 'ticket-sla-breach',
    title,
    message,
    departmentType,
  })
}

export function notifyServiceCompleted(
  customer: CustomerRef,
  serviceName?: string,
  departmentType?: string,
): void {
  const id = customer.id != null ? String(customer.id) : undefined
  const deptLabel = formatDepartmentLabel(departmentType)
  const serviceDetail = serviceName ? (deptLabel ? `${serviceName} • ${deptLabel}` : serviceName) : deptLabel
  const suffix = serviceDetail ? ` (${serviceDetail})` : ''
  const displayTitle = deptLabel && serviceName
    ? `${deptLabel}: ${serviceName} Completed`
    : deptLabel
    ? `${deptLabel} Service Completed`
    : serviceName
    ? `${serviceName} Completed`
    : 'Service completed'

  emitScoped({
    kind: 'service-completed',
    title: displayTitle,
    message: `Service completed for ${customerLabel(customer)}${suffix}.`,
    customerId: id,
    departmentType,
  })
  if (id) {
    emitScoped({
      kind: 'service-completed',
      title: displayTitle,
      message: `${serviceName ? `Your ${serviceName} (${deptLabel || 'Service'})` : deptLabel ? `Your ${deptLabel} service` : 'Your service'} for ${customerLabel(customer)} has been completed.`,
      audience: 'CUSTOMER',
      customerId: id,
      departmentType,
    })
  }
}
