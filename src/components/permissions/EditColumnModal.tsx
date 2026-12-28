import { useEffect, useState, type FormEvent } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import type {
  DynamicColumnResponse,
  DynamicRouteResponse,
} from '../../api/dynamic-permission.api'
import {
  useDynamicRoutes,
  useUpdateDynamicColumn,
} from '../../features/permissions/hooks/useDynamicPermissions'

interface EditColumnModalProps {
  open: boolean
  onClose: () => void
  column: DynamicColumnResponse | null
  departmentType?: string
  routes?: DynamicRouteResponse[]
}

export function EditColumnModal({
  open,
  onClose,
  column,
  departmentType,
  routes: providedRoutes,
}: EditColumnModalProps) {
  const updateColumnMutation = useUpdateDynamicColumn()
  const routesQuery = useDynamicRoutes(departmentType, open && !providedRoutes)
  const routes = providedRoutes || routesQuery.data || []

  const [columnName, setColumnName] = useState<string>('')
  const [selectedRouteId, setSelectedRouteId] = useState<string>('')
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  useEffect(() => {
    if (column) {
      setColumnName(column.columnName || '')
      setSelectedRouteId(column.routeId || column.routesType || '')
      setSuccessMessage(null)
      updateColumnMutation.reset()
    }
  }, [column])

  if (!column) return null

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!columnName.trim() || !column) return

    setSuccessMessage(null)
    updateColumnMutation.mutate(
      {
        columnId: column.columnId,
        payload: {
          columnName: columnName.trim(),
          routesType: selectedRouteId || undefined,
          routeId: selectedRouteId || undefined,
          departmentType,
        },
      },
      {
        onSuccess: (res) => {
          setSuccessMessage(
            `Column updated to "${res.columnName || columnName.trim()}" successfully!`,
          )
          setTimeout(() => {
            setSuccessMessage(null)
            onClose()
          }, 1200)
        },
      },
    )
  }

  const handleModalClose = () => {
    setSuccessMessage(null)
    updateColumnMutation.reset()
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={handleModalClose}
      title="Edit Dynamic Column"
      description={`Update column configuration for column ID: ${column.columnId}`}
      size="md"
    >
      <form
        className="dynamic-permission-form"
        onSubmit={handleSubmit}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
          marginTop: '0.75rem',
        }}
      >
        {successMessage && (
          <div
            style={{
              padding: '0.75rem 1rem',
              backgroundColor: '#e6f4f7',
              border: '1px solid #0e7490',
              borderRadius: '8px',
              color: '#134e5e',
              fontSize: 'max(0.875rem, 11px)',
            }}
          >
            ✓ {successMessage}
          </div>
        )}

        {updateColumnMutation.isError && (
          <div
            style={{
              padding: '0.75rem 1rem',
              backgroundColor: '#eef0fd',
              border: '1px solid #4338ca',
              borderRadius: '8px',
              color: '#312e81',
              fontSize: 'max(0.875rem, 11px)',
            }}
          >
            {updateColumnMutation.error?.message || 'Failed to update column'}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label
            style={{
              fontSize: 'max(0.875rem, 11px)',
              fontWeight: 600,
              color: 'var(--text-color, var(--color-slate-700))',
            }}
          >
            Column ID
          </label>
          <input
            type="text"
            value={column.columnId}
            disabled
            style={{
              padding: '0.625rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color, var(--color-slate-300))',
              backgroundColor: 'var(--color-slate-100)',
              color: 'var(--color-slate-500)',
              fontSize: 'max(0.875rem, 11px)',
              cursor: 'not-allowed',
            }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label
            style={{
              fontSize: 'max(0.875rem, 11px)',
              fontWeight: 600,
              color: 'var(--text-color, var(--color-slate-700))',
            }}
          >
            Column Name
          </label>
          <input
            type="text"
            placeholder="e.g. Email, Mobile, Lead Status"
            value={columnName}
            onChange={(e) => setColumnName(e.target.value)}
            disabled={updateColumnMutation.isPending}
            required
            autoFocus
            style={{
              padding: '0.625rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color, var(--color-slate-300))',
              backgroundColor: 'var(--bg-surface, #ffffff)',
              color: 'var(--text-color, var(--color-slate-800))',
              fontSize: 'max(0.875rem, 11px)',
            }}
          />
          <span style={{ fontSize: 'max(0.75rem, 11px)', color: 'var(--color-slate-500)' }}>
            Enter the updated column display name in <code>access_customer_columns</code>.
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label
            style={{
              fontSize: 'max(0.875rem, 11px)',
              fontWeight: 600,
              color: 'var(--text-color, var(--color-slate-700))',
            }}
          >
            Linked Target Route (Route UUID)
          </label>
          <select
            value={selectedRouteId}
            onChange={(e) => setSelectedRouteId(e.target.value)}
            disabled={updateColumnMutation.isPending}
            style={{
              padding: '0.625rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color, var(--color-slate-300))',
              backgroundColor: 'var(--bg-surface, #ffffff)',
              color: 'var(--text-color, var(--color-slate-800))',
              fontSize: 'max(0.875rem, 11px)',
            }}
          >
            <option value="">-- No Route Assigned --</option>
            {routes.map((r) => (
              <option key={r.routeId} value={r.routeId}>
                {r.routeName} ({r.routeId})
              </option>
            ))}
          </select>
          <span style={{ fontSize: 'max(0.75rem, 11px)', color: 'var(--color-slate-500)' }}>
            Route ID where this column should appear.
          </span>
        </div>

        <div
          className="dynamic-permission-form__actions"
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '0.75rem',
            marginTop: '1rem',
          }}
        >
          <Button
            type="button"
            variant="secondary"
            onClick={handleModalClose}
            disabled={updateColumnMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={updateColumnMutation.isPending || !columnName.trim()}
          >
            {updateColumnMutation.isPending ? 'Updating...' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

