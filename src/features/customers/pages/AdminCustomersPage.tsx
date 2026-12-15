import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarClock, MoreVertical, Pencil } from 'lucide-react'
import {
  getAdminCustomers,
  type AdminCustomer,
} from '../../../api/admin-customers.api'
import { PageHeader } from '../../../components/layout/PageHeader'
import { PageLayout } from '../../../components/layout/PageLayout'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { LoadingState } from '../../../components/ui/LoadingState'
import { Icon } from '../../../components/head/shared'
import { CustomersListModal } from '../../../components/head/customers-list/CustomersListModal'
import type {
  OnboardingCustomer,
  OnboardingStatus,
} from '../../../components/head/customers-list/CustomersList'
import '../../../components/head/customers-list/CustomersList.css'
import './AdminCustomersPage.css'
import { businessFamilyRole } from '../businessFamily'
import {
  EditAdminCustomerDialog,
  ManagePlanDurationDialog,
} from '../components/AdminCustomerDialogs'

/**
 * Main / linked badge under the customer's name. Clicking it searches the owner's email: linked
 * businesses share it, so the main business and all its duplicates are listed together.
 */
function FamilyBadge({ customer, onShowFamily }: { customer: AdminCustomer; onShowFamily: (query: string) => void }) {
  const role = businessFamilyRole(customer)
  if (role.kind === 'single') return null

  const familyQuery = customer.email || customer.phoneNumber || customer.phone || ''
  const label = role.kind === 'linked'
    ? `Linked → ${role.parentName}`
    : `Main · ${role.duplicateCount} linked`
  const title = role.kind === 'linked'
    ? `Duplicate business linked to ${role.parentName}. Click to show the whole family.`
    : [
        `Main business with ${role.duplicateCount} duplicate${role.duplicateCount === 1 ? '' : 's'}.`,
        role.oldDuplicateNames.length ? `Old-style duplicates: ${role.oldDuplicateNames.join(', ')}.` : '',
        'Click to show the whole family.',
      ].filter(Boolean).join(' ')

  return (
    <button
      type="button"
      className={`admin-customer-family admin-customer-family--${role.kind}`}
      title={title}
      aria-label={title}
      disabled={!familyQuery}
      onClick={() => familyQuery && onShowFamily(familyQuery)}
    >
      {label}
    </button>
  )
}

function displayName(customer: AdminCustomer): string {
  const personalName = [customer.firstName, customer.lastName]
    .filter(Boolean)
    .join(' ')

  return (
    customer.customerName ||
    customer.fullName ||
    customer.contactName ||
    customer.contactPersonName ||
    customer.clientName ||
    customer.leadName ||
    customer.ownerName ||
    personalName ||
    customer.name ||
    customer.username ||
    customer.email?.split('@')[0] ||
    'Customer'
  )
}

function displayDate(value?: string): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString()
}

function valueOf(customer: AdminCustomer, key: string): string {
  const value = customer[key]
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : ''
}

function customerActionKey(customer: AdminCustomer): string {
  return String(
    customer.id ??
    customer.customerId ??
    customer.email ??
    customer.phoneNumber ??
    customer.phone ??
    customer.businessName ??
    '',
  )
}

function customerStatus(customer: AdminCustomer): OnboardingStatus {
  const status = String(customer.onboardingStatus || customer.status || '').toLowerCase()
  if (status === 'completed') return 'completed'
  if (status === 'in-progress' || status === 'in_progress') return 'in-progress'
  return 'pending'
}

function toOnboardingCustomer(customer: AdminCustomer): OnboardingCustomer {
  return {
    id: String(customer.id ?? valueOf(customer, 'customerId')),
    rowIndex: 0,
    businessName: customer.businessName || customer.companyName || customer.business || '',
    contactName: displayName(customer),
    contactDate: customer.createdAt || valueOf(customer, 'createdDate'),
    email: customer.email || '',
    phone: customer.phoneNumber || customer.phone || customer.contact || '',
    status: customerStatus(customer),
    assigneeId: null,
    remark: valueOf(customer, 'remark'),
    address: valueOf(customer, 'address'),
    gstNumber: valueOf(customer, 'gstNumber'),
    packageName: valueOf(customer, 'packageName') || valueOf(customer, 'plan'),
    serviceMonths: valueOf(customer, 'serviceExpiration') || valueOf(customer, 'serviceExpiry'),
    salesPerson: valueOf(customer, 'salesPerson'),
    serviceType: valueOf(customer, 'serviceType'),
    services: Array.isArray(customer.customerServices)
      ? (customer.customerServices as any[]).map((cs) => ({
          name: cs.serviceType || cs.name || 'Service',
          status: (String(cs.status || '').toLowerCase() === 'completed'
            ? 'completed'
            : String(cs.status || '').toLowerCase() === 'in_progress' || String(cs.status || '').toLowerCase() === 'in-progress'
              ? 'in-progress'
              : 'pending') as OnboardingStatus,
        }))
      : undefined,
    duplicateCount: Number(customer.duplicateCount || 0),
    // The backend sends hasDuplicateCustomers (plural).
    hasDuplicateCustomer: Boolean(customer.hasDuplicateCustomers ?? customer.hasDuplicateCustomer),
    duplicateCustomers: Array.isArray(customer.duplicateCustomers)
      ? customer.duplicateCustomers
      : [],
    rawCustomer: customer,
  }
}

const buildBaseColumns = (onShowFamily: (query: string) => void): DataTableColumn<AdminCustomer>[] => [
  {
    key: 'customer',
    title: 'CUSTOMER',
    render: (customer) => (
      <div className="admin-customer-identity">
        <span className="admin-customer-avatar">
          {displayName(customer).charAt(0).toUpperCase()}
        </span>
        <div>
          <strong>{displayName(customer)}</strong>
          <span>{customer.username || 'Customer account'}</span>
          <FamilyBadge customer={customer} onShowFamily={onShowFamily} />
        </div>
      </div>
    ),
  },
  {
    key: 'email',
    title: 'EMAIL',
    render: (customer) => customer.email || '—',
  },
  {
    key: 'phone',
    title: 'PHONE',
    render: (customer) => customer.phoneNumber || customer.phone || customer.contact || '—',
  },
  {
    key: 'business',
    title: 'BUSINESS',
    render: (customer) => customer.businessName || customer.companyName || customer.business || '—',
  },
  {
    key: 'status',
    title: 'STATUS',
    render: (customer) => (
      <span className={`admin-customer-status admin-customer-status--${String(customer.status || 'active').toLowerCase()}`}>
        {customer.status || 'ACTIVE'}
      </span>
    ),
  },
  {
    key: 'created',
    title: 'CREATED',
    render: (customer) => displayDate(customer.createdAt),
  },
]

export function AdminCustomersPage() {
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(10)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState<AdminCustomer | null>(null)
  const [editingCustomer, setEditingCustomer] = useState<AdminCustomer | null>(null)
  const [planCustomer, setPlanCustomer] = useState<AdminCustomer | null>(null)
  const [openActions, setOpenActions] = useState<string | null>(null)

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(0)
    }, 300)

    return () => window.clearTimeout(timeout)
  }, [search])

  const customersQuery = useQuery({
    queryKey: ['admin-customers', page, size, debouncedSearch],
    queryFn: () => getAdminCustomers(page, size, debouncedSearch),
    staleTime: 30_000,
    refetchInterval: 5_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
  })

  const result = customersQuery.data
  const modalCustomer = selectedCustomer
    ? toOnboardingCustomer(selectedCustomer)
    : null
  const totalPages = Math.max(1, result?.totalPage ?? 1)
  const start = (result?.totalElements ?? 0) === 0 ? 0 : page * size + 1
  const end = Math.min((page + 1) * size, result?.totalElements ?? 0)
  const columns: DataTableColumn<AdminCustomer>[] = [
    // Typing into the search box already resets to page 0 after the debounce.
    ...buildBaseColumns(setSearch),
    {
      key: 'actions',
      title: 'ACTIONS',
      className: 'actions-heading',
      render: (customer) => {
        const actionKey = customerActionKey(customer)
        return (
        <div className="admin-customer-actions">
          <button
            type="button"
            className="admin-customer-view-button"
            onClick={() => setSelectedCustomer(customer)}
            title={`View ${displayName(customer)}`}
            aria-label={`View details for ${displayName(customer)}`}
          >
            <Icon name="eye" size={17} />
          </button>
          <button
            type="button"
            className="admin-customer-view-button"
            onClick={() => setOpenActions((value) => value === actionKey ? null : actionKey)}
            title="Customer actions"
            aria-label={`Actions for ${displayName(customer)}`}
            aria-expanded={openActions === actionKey}
          >
            <MoreVertical size={17} />
          </button>
          {openActions === actionKey && (
            <div className="admin-customer-actions__menu">
              <button type="button" onClick={() => { setEditingCustomer(customer); setOpenActions(null) }}>
                <Pencil size={15} /> Edit customer details
              </button>
              <button type="button" onClick={() => { setPlanCustomer(customer); setOpenActions(null) }}>
                <CalendarClock size={15} /> Manage Plan Duration
              </button>
            </div>
          )}
        </div>
        )
      },
    },
  ]

  return (
    <PageLayout>
      <div className="admin-customers-page">
        <PageHeader
          breadcrumb="Administration / Customers"
          title="Customer Accounts"
          description="View all customer accounts registered across departments."
          actions={
            <Button
              variant="secondary"
              onClick={() => void customersQuery.refetch()}
              disabled={customersQuery.isFetching}
            >
              {customersQuery.isFetching ? 'Refreshing…' : '↻ Refresh'}
            </Button>
          }
        />

        <Card className="admin-customers-card">
          <div className="admin-customers-card__heading">
            <div>
              <h2>Customers</h2>
              <p>{result?.totalElements ?? 0} customer accounts</p>
            </div>
            <label className="admin-customers-search">
              <Icon name="search" size={18} />
              <span className="sr-only">Search customers</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, email, phone or business"
                autoComplete="off"
              />
            </label>
          </div>

          {customersQuery.isPending ? (
            <LoadingState message="Loading customers..." />
          ) : customersQuery.isError ? (
            <ErrorState
              title="Unable to load customers"
              message={customersQuery.error.message}
              onRetry={() => customersQuery.refetch()}
            />
          ) : (
            <>
              <DataTable
                columns={columns}
                rows={result?.data ?? []}
                rowKey={(customer, index) => String(customer.id ?? customer.email ?? index)}
                emptyState={
                  <EmptyState
                    icon="♙"
                    title="No customers found"
                    description={debouncedSearch
                      ? `No customer matches “${debouncedSearch}”.`
                      : 'Customer accounts will appear here when they are registered.'}
                  />
                }
              />

              <div className="admin-customers-pagination">
                <label>
                  Rows per page
                  <select
                    value={size}
                    onChange={(event) => {
                      setSize(Number(event.target.value))
                      setPage(0)
                    }}
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </label>
                <div className="admin-customers-pagination__buttons">
                  <Button variant="secondary" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>
                    ← Previous
                  </Button>
                  <span>Page {page + 1} of {totalPages}</span>
                  <Button variant="secondary" disabled={page + 1 >= totalPages} onClick={() => setPage((value) => value + 1)}>
                    Next →
                  </Button>
                </div>
                <span>Showing {start}–{end} of {result?.totalElements ?? 0}</span>
              </div>
            </>
          )}
        </Card>

        <CustomersListModal
          customer={modalCustomer}
          assignees={[]}
          departmentType=""
          showStatus
          showAssignTo={false}
          onClose={() => setSelectedCustomer(null)}
        />
        <EditAdminCustomerDialog
          customer={editingCustomer}
          onClose={() => setEditingCustomer(null)}
          onUpdated={() => void customersQuery.refetch()}
        />
        <ManagePlanDurationDialog
          customer={planCustomer}
          onClose={() => setPlanCustomer(null)}
          onUpdated={() => void customersQuery.refetch()}
        />
      </div>
    </PageLayout>
  )
}
