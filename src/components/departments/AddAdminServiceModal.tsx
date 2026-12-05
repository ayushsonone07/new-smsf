import { useMemo, useState } from 'react'
import {
  normalizeServiceTypeName,
  type AdminServiceItem,
} from '../../api/admin-services.api'
import { normalizeDepartmentTypeName } from '../../api/dynamic-permission.api'
import {
  useAddAdminService,
  useManageAdminService,
} from '../../features/departments/hooks/useAdminServices'
import { useDepartmentTypes } from '../../features/permissions/hooks/useDynamicPermissions'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { ScrollableSelect } from '../ui/ScrollableSelect'

interface AddAdminServiceModalProps {
  open: boolean
  editingService?: AdminServiceItem | null
  onClose: () => void
  onCreated?: (service: AdminServiceItem) => void
  embedded?: boolean
}

export function AddAdminServiceModal({
  open,
  editingService = null,
  onClose,
  onCreated,
  embedded = false,
}: AddAdminServiceModalProps) {
  const { data: departmentTypes = [] } = useDepartmentTypes(open)
  const addMutation = useAddAdminService()
  const manageMutation = useManageAdminService()

  const isEdit = Boolean(editingService)

  const [serviceType, setServiceType] = useState('')
  const [deptMode, setDeptMode] = useState<'existing' | 'custom'>('existing')
  const [selectedDeptType, setSelectedDeptType] = useState(
    'WEBSITE_DEPARTMENT',
  )
  const [customDeptType, setCustomDeptType] = useState('')
  const [isServiceActive, setIsServiceActive] = useState(true)
  const [wasOpen, setWasOpen] = useState(open)

  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      addMutation.reset()
      manageMutation.reset()
      if (editingService) {
        setServiceType(editingService.serviceType)
        setSelectedDeptType(editingService.departmentType)
        setCustomDeptType(editingService.departmentType)
        setDeptMode('existing')
        setIsServiceActive(Boolean(editingService.isServiceActive))
      } else {
        setServiceType('')
        setCustomDeptType('')
        setDeptMode('existing')
        setSelectedDeptType(departmentTypes[0] || 'WEBSITE_DEPARTMENT')
        setIsServiceActive(true)
      }
    }
  }

  const resolvedDepartmentType = useMemo(() => {
    if (deptMode === 'custom') {
      return normalizeDepartmentTypeName(customDeptType)
    }
    return normalizeDepartmentTypeName(selectedDeptType)
  }, [deptMode, customDeptType, selectedDeptType])

  const normalizedServiceType = useMemo(
    () => normalizeServiceTypeName(serviceType),
    [serviceType],
  )

  const isSubmitting = addMutation.isPending || manageMutation.isPending
  const mutationError = addMutation.error || manageMutation.error

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!normalizedServiceType || !resolvedDepartmentType) return

    if (isEdit && editingService) {
      manageMutation.mutate(
        {
          serviceId: editingService.id,
          serviceType: normalizedServiceType,
          departmentType: resolvedDepartmentType,
          isServiceActive,
          previousServiceType: editingService.serviceType,
          action: 'edit',
        },
        {
          onSuccess: (updated) => {
            if (updated && onCreated) {
              onCreated(updated)
            }
            onClose()
          },
        },
      )
      return
    }

    addMutation.mutate(
      {
        serviceType: normalizedServiceType,
        departmentType: resolvedDepartmentType,
        isServiceActive,
      },
      {
        onSuccess: (created) => {
          if (onCreated) {
            onCreated(created)
          }
          onClose()
        },
      },
    )
  }

  const formElement = (
    <form onSubmit={handleSubmit}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
          }}
        >
          {/* Service Type Name */}
          <div>
            <label
              htmlFor="service-type-input"
              style={{
                display: 'block',
                fontSize: 'max(0.875rem, 11px)',
                fontWeight: 600,
                color: '#1b2738',
                marginBottom: '0.35rem',
              }}
            >
              Service Type Name <span style={{ color: '#4338ca' }}>*</span>
            </label>
            <input
              id="service-type-input"
              type="text"
              required
              value={serviceType}
              onChange={(e) => {
                const val = e.target.value.toUpperCase().replace(/\s+/g, '_')
                setServiceType(val)
                if (
                  deptMode === 'custom' &&
                  (!customDeptType ||
                    customDeptType === serviceType ||
                    customDeptType === `${serviceType}_DEPARTMENT`)
                ) {
                  setCustomDeptType(val)
                }
              }}
              placeholder="e.g. AI_AUTOMATION or SEO_OPTIMIZATION"
              disabled={isSubmitting}
              style={{
                width: '100%',
                padding: '0.625rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid #cfd9e6',
                fontSize: 'max(0.875rem, 11px)',
                color: '#0f1b2d',
                backgroundColor: '#fff',
              }}
            />
            <span
              style={{
                display: 'block',
                marginTop: '0.25rem',
                fontSize: 'max(0.75rem, 11px)',
                color: '#5f6f84',
              }}
            >
              Spaces automatically convert to underscores (e.g.{' '}
              <code>{normalizedServiceType || 'NEW_SERVICE'}</code>)
            </span>
          </div>

          {/* Department Type Selection / New Department Name */}
          <div
            style={{
              padding: '0.85rem',
              borderRadius: '10px',
              backgroundColor: '#f5f8fc',
              border: '1px solid #e3e9f2',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.65rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.4rem',
              }}
            >
              <label
                style={{
                  fontSize: 'max(0.875rem, 11px)',
                  fontWeight: 600,
                  color: '#1b2738',
                }}
              >
                Department Type <span style={{ color: '#4338ca' }}>*</span>
              </label>

              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  className="service-modal__mode-button"
                  type="button"
                  onClick={() => setDeptMode('custom')}
                  style={{
                    padding: '0.5rem 1.25rem',
                    fontSize: 'max(0.75rem, 11px)',
                    fontWeight: 600,
                    borderRadius: '6px',
                    border:
                      deptMode === 'custom'
                        ? '1px solid #2563eb'
                        : '1px solid #cfd9e6',
                    backgroundColor:
                      deptMode === 'custom' ? '#eaf1fe' : '#ffffff',
                    color: deptMode === 'custom' ? '#1d4ed8' : '#4a5a6f',
                    cursor: 'pointer',
                  }}
                >
                  + New Department Type
                </button>
                <button
                  className="service-modal__mode-button"
                  type="button"
                  onClick={() => setDeptMode('existing')}
                  style={{
                    padding: '0.5rem 1.25rem',
                    fontSize: 'max(0.75rem, 11px)',
                    fontWeight: 600,
                    borderRadius: '6px',
                    border:
                      deptMode === 'existing'
                        ? '1px solid #2563eb'
                        : '1px solid #cfd9e6',
                    backgroundColor:
                      deptMode === 'existing' ? '#eaf1fe' : '#ffffff',
                    color: deptMode === 'existing' ? '#1d4ed8' : '#4a5a6f',
                    cursor: 'pointer',
                  }}
                >
                  Select Existing
                </button>
              </div>
            </div>

            {deptMode === 'custom' ? (
              <div>
                <input
                  type="text"
                  required={deptMode === 'custom'}
                  value={customDeptType}
                  onChange={(e) => setCustomDeptType(e.target.value)}
                  placeholder="e.g. AI_DEPARTMENT or CLOUD_DEPARTMENT"
                  disabled={isSubmitting}
                  style={{
                    width: '100%',
                    padding: '0.625rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cfd9e6',
                    fontSize: 'max(0.875rem, 11px)',
                    color: '#0f1b2d',
                    backgroundColor: '#fff',
                  }}
                />
                {resolvedDepartmentType ? (
                  <span
                    style={{
                      display: 'block',
                      marginTop: '0.3rem',
                      fontSize: 'max(0.75rem, 11px)',
                      color: '#155e75',
                      fontWeight: 600,
                    }}
                  >
                    Department Type: <code>{resolvedDepartmentType}</code>
                  </span>
                ) : (
                  <span
                    style={{
                      display: 'block',
                      marginTop: '0.3rem',
                      fontSize: 'max(0.75rem, 11px)',
                      color: '#5f6f84',
                    }}
                  >
                    Will be formatted as <code>NAME_DEPARTMENT</code>
                  </span>
                )}
              </div>
            ) : (
              <ScrollableSelect
                value={selectedDeptType}
                onChange={(val) => setSelectedDeptType(val)}
                options={
                  departmentTypes.includes(selectedDeptType)
                    ? departmentTypes
                    : [selectedDeptType, ...departmentTypes].filter(Boolean)
                }
                disabled={isSubmitting}
                searchable={true}
                maxHeight={200}
                width="100%"
              />
            )}
          </div>

          {/* Service Active Toggle */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.75rem 0.875rem',
              borderRadius: '8px',
              backgroundColor: '#f5f8fc',
              border: '1px solid #e3e9f2',
            }}
          >
            <div>
              <span
                style={{
                  display: 'block',
                  fontSize: 'max(0.875rem, 11px)',
                  fontWeight: 600,
                  color: '#1b2738',
                }}
              >
                Service Active Status
              </span>
              <span style={{ fontSize: 'max(0.75rem, 11px)', color: '#5f6f84' }}>
                {isServiceActive
                  ? 'Service is active and available for department creation'
                  : 'Service is currently inactive'}
              </span>
            </div>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: 'max(0.85rem, 11px)',
                color: isServiceActive ? '#155e75' : '#5f6f84',
              }}
            >
              <input
                type="checkbox"
                checked={isServiceActive}
                onChange={(e) => setIsServiceActive(e.target.checked)}
                disabled={isSubmitting}
                style={{ width: '18px', height: '18px', cursor: 'pointer' }}
              />
              {isServiceActive ? 'Active' : 'Inactive'}
            </label>
          </div>

          {mutationError ? (
            <div className="form-error">{mutationError.message}</div>
          ) : null}

          <div className="modal-actions">
            <Button
              className="service-modal__action-button"
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              className="service-modal__action-button"
              type="submit"
              disabled={
                isSubmitting ||
                !normalizedServiceType ||
                !resolvedDepartmentType
              }
            >
              {isSubmitting
                ? isEdit
                  ? 'Updating...'
                  : 'Adding Service...'
                : isEdit
                  ? 'Update Service'
                  : 'Add Service'}
            </Button>
          </div>
        </div>
      </form>
  )

  if (embedded) {
    return (
      <div className="add-admin-service-embedded">
        <div style={{ marginBottom: '1.25rem' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f1b2d', margin: '0 0 0.35rem' }}>
            {isEdit ? 'Edit Service' : 'Step 1: Add New Service'}
          </h2>
          <p style={{ fontSize: 'max(0.875rem, 11px)', color: '#5f6f84', margin: 0 }}>
            {isEdit
              ? 'Update the service type, department type, or active status.'
              : 'Create a Service and link it to a Department Type before creating the Department Head login.'}
          </p>
        </div>
        {formElement}
      </div>
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      className="service-modal"
      size="md"
      title={isEdit ? 'Edit Service' : 'Step 1: Add New Service'}
      description={
        isEdit
          ? 'Update the service type, department type, or active status.'
          : 'Create a Service and link it to a Department Type before creating the Department Head login.'
      }
    >
      {formElement}
    </Modal>
  )
}

