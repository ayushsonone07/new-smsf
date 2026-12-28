import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Clock, X } from 'lucide-react'
import {
  fetchCustomerUpdateRequests,
  updateCustomerUpdateRequestStatus,
} from '../../../api/customer-update-requests.api'
import { getSession } from '../../../app/auth/session'

interface CustomerUpdateRequestsCardProps {
  customerId?: string | number | null
  phone?: string | null
}

function formatDateTime(value?: string | null) {
  if (!value) return ''
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function CustomerUpdateRequestsCard({
  customerId,
  phone,
}: CustomerUpdateRequestsCardProps) {
  const queryClient = useQueryClient()
  const session = getSession()
  const role = (session?.user?.role ?? '').toUpperCase()
  const department = (session?.user?.departmentType ?? '').toUpperCase()
  const canResolve =
    role === 'SUPERADMIN' || role === 'ADMIN' || department === 'ONBOARDING_DEPARTMENT'

  const requestsQuery = useQuery({
    queryKey: ['customer-update-requests', customerId ?? '', phone ?? ''],
    queryFn: () => fetchCustomerUpdateRequests({ customerId, phone }),
    enabled: Boolean(customerId || phone),
    staleTime: 20_000,
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'RESOLVED' | 'REJECTED' }) =>
      updateCustomerUpdateRequestStatus(id, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['customer-update-requests'] })
      void queryClient.invalidateQueries({ queryKey: ['customer-update-request-pending-ids'] })
    },
  })

  const pending = (requestsQuery.data ?? []).filter((item) => item.status === 'PENDING')
  if (pending.length === 0) return null

  return (
    <div
      className="cl-drawer__card"
      style={{
        borderColor: '#f7dc94',
        background: 'var(--color-amber-50)',
      }}
    >
      <div className="cl-drawer__card-head" style={{ marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '999px',
              background: 'var(--color-amber-600)',
              display: 'inline-block',
              flexShrink: 0,
            }}
          />
          <h3 style={{ color: 'var(--color-amber-800)', margin: 0 }}>
            Customer update requested ({pending.length})
          </h3>
        </div>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '2px 8px',
            borderRadius: '999px',
            background: 'var(--color-amber-100)',
            border: '1px solid var(--color-amber-300)',
            color: 'var(--color-amber-800)',
            fontSize: '12px',
            fontWeight: 700,
          }}
        >
          <Clock size={12} />
          Pending
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {pending.map((req) => (
          <div
            key={req.id}
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              background: '#ffffff',
              border: '1px solid var(--color-amber-200)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '10px',
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-slate-900)' }}>
                  {req.fieldLabel}
                </div>
                <div style={{ marginTop: '4px', fontSize: '12px', color: '#475569', wordBreak: 'break-word' }}>
                  <span style={{ color: '#64748b' }}>Current: </span>
                  <span>{req.currentValue || '—'}</span>
                  <span style={{ margin: '0 6px', color: '#94a3b8' }}>→</span>
                  <span style={{ color: '#64748b' }}>Requested: </span>
                  <strong style={{ color: 'var(--color-blue-900)' }}>{req.requestedValue || '—'}</strong>
                </div>
                {req.message ? (
                  <p
                    style={{
                      margin: '6px 0 0',
                      fontSize: '12px',
                      fontWeight: 500,
                      color: '#334155',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                    }}
                  >
                    “{req.message}”
                  </p>
                ) : null}
                <div style={{ marginTop: '6px', fontSize: '11px', color: '#64748b' }}>
                  {formatDateTime(req.createdAt)}
                  {req.requestedBy ? ` · ${req.requestedBy}` : ''}
                </div>
              </div>

              {canResolve ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                  <button
                    type="button"
                    disabled={statusMutation.isPending}
                    onClick={() => statusMutation.mutate({ id: req.id, status: 'RESOLVED' })}
                    title="Mark update as done"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '5px 9px',
                      borderRadius: '7px',
                      border: '1px solid var(--color-green-200)',
                      background: 'var(--color-green-50)',
                      color: 'var(--color-green-700)',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Check size={13} />
                    Done
                  </button>
                  <button
                    type="button"
                    disabled={statusMutation.isPending}
                    onClick={() => statusMutation.mutate({ id: req.id, status: 'REJECTED' })}
                    title="Dismiss request"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '28px',
                      height: '28px',
                      borderRadius: '7px',
                      border: '1px solid #e2e8f0',
                      background: '#f8fafc',
                      color: '#64748b',
                      cursor: 'pointer',
                    }}
                  >
                    <X size={13} />
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
