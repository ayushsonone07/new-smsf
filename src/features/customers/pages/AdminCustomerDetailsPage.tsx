import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Copy, ExternalLink, Search, UserRoundSearch } from 'lucide-react'
import { getAdminCustomers, type AdminCustomer } from '../../../api/admin-customers.api'
import { getCustomerFormUrl } from '../../../utils/urlEncryption'
import { PageLayout } from '../../../components/layout/PageLayout'
import { PageHeader } from '../../../components/layout/PageHeader'
import { Card } from '../../../components/ui/Card'
import { Button } from '../../../components/ui/Button'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { LoadingState } from '../../../components/ui/LoadingState'

function customerName(customer: AdminCustomer): string {
  return String(customer.businessName || customer.companyName || customer.business || customer.ownerName || customer.customerName || customer.name || `Customer #${customer.id ?? '—'}`)
}

function customerContact(customer: AdminCustomer): string {
  return String(customer.phoneNumber || customer.phone || customer.contact || '').trim()
}

function customerEmail(customer: AdminCustomer): string {
  return String(customer.email || '').trim()
}

function customerFormPath(customer: AdminCustomer): string {
  return getCustomerFormUrl(
    customerContact(customer),
    Boolean(customer.isLinkedBusiness || customer.parentCustomerId),
    customer.id,
  )
}

export function AdminCustomerDetailsPage() {
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [copiedCustomerId, setCopiedCustomerId] = useState('')

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => window.clearTimeout(timeout)
  }, [search])

  const customersQuery = useQuery({
    queryKey: ['admin-customer-details', debouncedSearch],
    queryFn: () => getAdminCustomers(0, 50, debouncedSearch),
    staleTime: 30_000,
  })

  const customers = useMemo(
    () => (customersQuery.data?.data ?? []).filter((customer) => Boolean(customer.id)),
    [customersQuery.data?.data],
  )

  function openForm(customer: AdminCustomer) {
    const path = customerFormPath(customer)
    if (path) window.open(path, '_blank', 'noopener,noreferrer')
  }

  async function copyFormLink(customer: AdminCustomer) {
    const path = customerFormPath(customer)
    if (!path) return
    await navigator.clipboard.writeText(new URL(path, window.location.origin).toString())
    const id = String(customer.id)
    setCopiedCustomerId(id)
    window.setTimeout(() => setCopiedCustomerId((current) => current === id ? '' : current), 2000)
  }

  return (
    <PageLayout>
      <div className="space-y-5">
        <PageHeader
          breadcrumb="Administration / Customer Details"
          title="Customer Details Forms"
          description="Search for a customer, open their onboarding details form, or copy the secure customer-specific link."
          actions={
            <Button variant="secondary" onClick={() => void customersQuery.refetch()} disabled={customersQuery.isFetching}>
              {customersQuery.isFetching ? 'Refreshing…' : '↻ Refresh'}
            </Button>
          }
        />

        <Card className="overflow-hidden p-0">
          <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Select a customer</h2>
              <p className="mt-1 text-sm text-slate-500">{customersQuery.data?.totalElements ?? 0} customer accounts available</p>
            </div>
            <label className="flex h-11 w-full items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-slate-500 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/15 sm:max-w-md">
              <Search className="h-4 w-4 shrink-0" />
              <span className="sr-only">Search customers</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, email, phone or business"
                className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                autoComplete="off"
              />
            </label>
          </div>

          {customersQuery.isPending ? (
            <LoadingState message="Loading customers..." />
          ) : customersQuery.isError ? (
            <ErrorState title="Unable to load customers" message={customersQuery.error.message} onRetry={() => customersQuery.refetch()} />
          ) : customers.length === 0 ? (
            <EmptyState
              icon="♙"
              title="No customers found"
              description={debouncedSearch ? `No customer matches “${debouncedSearch}”.` : 'Customer accounts will appear here after registration.'}
            />
          ) : (
            <div className="divide-y divide-slate-200">
              {customers.map((customer) => {
                const id = String(customer.id)
                const formAvailable = Boolean(customerFormPath(customer))
                const isLinked = Boolean(customer.isLinkedBusiness || customer.parentCustomerId)
                return (
                  <div key={id} className="flex flex-col gap-4 p-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                        <UserRoundSearch className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate font-semibold text-slate-900">{customerName(customer)}</p>
                          {isLinked ? <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">Linked business</span> : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          ID {id} · {customerContact(customer) || 'No phone'}{customerEmail(customer) ? ` · ${customerEmail(customer)}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 sm:justify-end">
                      <Button variant="secondary" disabled={!formAvailable} onClick={() => void copyFormLink(customer)}>
                        {copiedCustomerId === id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        {copiedCustomerId === id ? 'Copied' : 'Copy Link'}
                      </Button>
                      <Button disabled={!formAvailable} onClick={() => openForm(customer)}>
                        <ExternalLink className="h-4 w-4" />
                        Open Form
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Card>
      </div>
    </PageLayout>
  )
}
