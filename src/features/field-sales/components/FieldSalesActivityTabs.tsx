import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, UserPlus } from 'lucide-react'
import { Modal } from '../../../components/ui/Modal'
import {
  getFieldSalesContacts,
  getFieldSalesCustomers,
  getFieldSalesLiveLocation,
  importFieldSalesContactAsLead,
  type FieldSalesContactDetail,
  type FieldSalesContactsItem,
  type ImportContactLeadPayload,
} from '../../../api/field-sales.api'
import { fetchAssignableUsers } from '../../../api/leads.api'
import { getSession } from '../../../app/auth/session'
import { formatDateTime, safeHttpUrl } from '../fieldSalesUtils'
import { MapLink, SectionEmpty, SectionError, SectionLoading } from './FieldSalesUi'
import { btnPrimary, btnSecondary, errorMessage, inputClass, tdClass, thClass } from './fieldSalesStyles'

type Notify = (message: string, tone?: 'success' | 'error') => void

/** Shown when a Lystloc API isn't enabled for this key and the data is built from check-ins instead. */
function CheckinSourceNote({ what }: { what: string }) {
  return (
    <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
      {what} is built from field check-ins, because this Lystloc API key doesn't have the matching API enabled.
      Ask Lystloc support to enable it for live data.
    </div>
  )
}

// ── Live location ─────────────────────────────────────────────────────────────

export function LiveLocationTab({ empId }: { empId?: string }) {
  const query = useQuery({
    queryKey: ['field-sales', 'live-location', empId ?? ''],
    queryFn: () => getFieldSalesLiveLocation(empId),
    staleTime: 30_000,
  })

  if (query.isPending) return <SectionLoading message="Loading live locations..." />
  if (query.isError) return <SectionError message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
  if (query.data.length === 0) return <SectionEmpty message="No live locations reported yet." />
  const fromCheckins = query.data.some((row) => row.source === 'checkins')

  return (
    <div className="space-y-3">
    {fromCheckins ? <CheckinSourceNote what="Location (latest check-in or login point, today or yesterday)" /> : null}
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-100">
        <thead className="bg-slate-50">
          <tr>
            <th className={thClass}>Employee</th>
            <th className={thClass}>Emp ID</th>
            <th className={thClass}>Address</th>
            <th className={thClass}>Last seen</th>
            <th className={thClass}>Map</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {query.data.map((row, idx) => (
            <tr key={`${row.emp_id ?? 'emp'}-${idx}`}>
              <td className={`${tdClass} font-semibold text-slate-900`}>{row.name || '—'}</td>
              <td className={tdClass}>{row.emp_id || '—'}</td>
              <td className="max-w-md px-3 py-2 text-sm text-slate-700">
                <div>{row.short_address || '—'}</div>
                {row.long_address && row.long_address !== row.short_address ? (
                  <div className="text-xs text-slate-500">{row.long_address}</div>
                ) : null}
              </td>
              <td className={tdClass}>{formatDateTime(row.last_seen_utc, row.source !== 'checkins')}</td>
              <td className={tdClass}>
                <MapLink lat={row.latitude} lng={row.longitude} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </div>
  )
}

// ── Customers visited ─────────────────────────────────────────────────────────

export function CustomersVisitedTab({ date, empId }: { date: string; empId?: string }) {
  // The parent remounts this tab (via `key`) when date / employee change, resetting the page.
  const [page, setPage] = useState(1)

  const query = useQuery({
    queryKey: ['field-sales', 'customers', date, empId ?? '', page],
    queryFn: () => getFieldSalesCustomers({ date, empId, page }),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  })

  if (query.isPending) return <SectionLoading message="Loading customers visited..." />
  if (query.isError) return <SectionError message={errorMessage(query.error)} onRetry={() => void query.refetch()} />

  const rows = query.data.items.flatMap((item) =>
    (Array.isArray(item.customer_details) ? item.customer_details : []).map((customer) => ({
      employee: item.name,
      empId: item.emp_id,
      customer,
    })),
  )
  const totalPages = Math.max(1, query.data.meta.total_pages ?? 1)
  const fromCheckins = query.data.meta.source === 'checkins'

  return (
    <div className="space-y-3">
      {fromCheckins ? <CheckinSourceNote what="This visit list (business name, contact and number from visit notes)" /> : null}
      <div className="text-xs text-slate-500">
        {query.data.meta.total_customers ?? rows.length} customers
        {query.data.meta.total_users !== undefined ? ` · ${query.data.meta.total_users} employees` : ''}
      </div>
      {rows.length === 0 ? (
        <SectionEmpty message="No customers visited on this date." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-100">
            <thead className="bg-slate-50">
              <tr>
                <th className={thClass}>Employee</th>
                <th className={thClass}>Customer</th>
                <th className={thClass}>{fromCheckins ? 'Contact' : 'Code'}</th>
                <th className={thClass}>Address</th>
                <th className={thClass}>{fromCheckins ? 'Interested in' : 'Contacts'}</th>
                <th className={thClass}>{fromCheckins ? 'Visit time' : 'Date'}</th>
                <th className={thClass}>Map</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, idx) => (
                <tr key={`${row.empId ?? 'emp'}-${row.customer.customer_id ?? idx}-${idx}`}>
                  <td className={tdClass}>
                    <div className="font-semibold text-slate-900">{row.employee || '—'}</div>
                    <div className="text-xs text-slate-500">{row.empId || ''}</div>
                  </td>
                  <td className={`${tdClass} font-semibold text-slate-900`}>
                    <div className="flex items-center gap-2">
                      {safeHttpUrl(row.customer.image_url) ? (
                        <a href={safeHttpUrl(row.customer.image_url)!} target="_blank" rel="noreferrer noopener">
                          <img src={safeHttpUrl(row.customer.image_url)!} alt="" className="h-9 w-9 rounded object-cover" loading="lazy" onError={(e) => { const link = e.currentTarget.parentElement; if (link) link.style.display = 'none' }} />
                        </a>
                      ) : null}
                      <span>{row.customer.customer_name || '—'}</span>
                    </div>
                  </td>
                  <td className={tdClass}>
                    {fromCheckins ? (
                      <>
                        <div>{row.customer.contact_name || '—'}</div>
                        <div className="text-xs text-slate-500">{row.customer.contact_phone || ''}</div>
                      </>
                    ) : (
                      row.customer.customer_code || '—'
                    )}
                  </td>
                  <td className="max-w-sm px-3 py-2 text-sm text-slate-700">{row.customer.customer_address || '—'}</td>
                  <td className={tdClass}>{fromCheckins ? row.customer.interested_in || '—' : row.customer.no_of_contacts ?? 0}</td>
                  <td className={tdClass}>
                    {fromCheckins
                      ? `${formatDateTime(row.customer.check_in ?? undefined)}${row.customer.check_out ? ` – ${formatDateTime(row.customer.check_out)}` : ''}`
                      : row.customer.date || '—'}
                  </td>
                  <td className={tdClass}>
                    <MapLink lat={row.customer.latitude} lng={row.customer.longitude} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          className={btnSecondary}
          disabled={page <= 1 || query.isFetching}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </button>
        <span className="text-xs text-slate-600">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          className={btnSecondary}
          disabled={page >= totalPages || query.isFetching}
          onClick={() => setPage((p) => p + 1)}
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

// ── Contacts collected ────────────────────────────────────────────────────────

interface ImportTarget {
  item: FieldSalesContactsItem
  contact: FieldSalesContactDetail
}

function ImportLeadModal({
  target,
  onClose,
  onNotify,
}: {
  target: ImportTarget | null
  onClose: () => void
  onNotify: Notify
}) {
  const queryClient = useQueryClient()
  // The parent remounts this modal (via `key`) per contact, so the form starts from the selected contact.
  const [form, setForm] = useState<ImportContactLeadPayload>(() => ({
    contactName: target?.contact.contact_name || '',
    contactPhone: target?.contact.contact_phone || '',
    contactEmail: target?.contact.contact_email || '',
    businessName: target?.contact.customer_name || '',
    address: target?.contact.contact_address || '',
    empId: target?.item.emp_id || undefined,
    assignToEmail: '',
  }))

  const usersQuery = useQuery({
    queryKey: ['field-sales', 'assignable-users'],
    queryFn: () => fetchAssignableUsers(),
    enabled: Boolean(target),
    staleTime: 5 * 60_000,
  })

  const mutation = useMutation({
    mutationFn: (payload: ImportContactLeadPayload) => importFieldSalesContactAsLead(payload),
    onSuccess: (lead) => {
      onNotify(`Lead created${lead?.leadId ? ` (${lead.leadId})` : ''}.`, 'success')
      void queryClient.invalidateQueries({ queryKey: ['field-sales', 'dashboard'] })
      onClose()
    },
    onError: (error) => onNotify(errorMessage(error), 'error'),
  })

  const set = (key: keyof ImportContactLeadPayload) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  // A field person keeps the lead when nobody is chosen; an admin or head has to choose.
  const mayKeep = getSession()?.user.role === 'USER'
  const canSubmit = form.contactName.trim() !== '' && form.contactPhone.trim() !== '' && (mayKeep || Boolean(form.assignToEmail)) && !mutation.isPending

  function submit() {
    if (!canSubmit) return
    const payload: ImportContactLeadPayload = {
      contactName: form.contactName.trim(),
      contactPhone: form.contactPhone.trim(),
    }
    if (form.contactEmail?.trim()) payload.contactEmail = form.contactEmail.trim()
    if (form.businessName?.trim()) payload.businessName = form.businessName.trim()
    if (form.address?.trim()) payload.address = form.address.trim()
    if (form.empId) payload.empId = form.empId
    if (form.assignToEmail) payload.assignToEmail = form.assignToEmail
    mutation.mutate(payload)
  }

  return (
    <Modal
      open={Boolean(target)}
      onClose={() => {
        if (!mutation.isPending) onClose()
      }}
      title="Add contact as lead"
      description="Creates a CRM lead from this Lystloc contact."
      size="md"
    >
      <form
        className="space-y-3 p-1"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-600">
            Contact name *
            <input className={inputClass} value={form.contactName} onChange={(e) => set('contactName')(e.target.value)} required />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Contact phone *
            <input className={inputClass} value={form.contactPhone} onChange={(e) => set('contactPhone')(e.target.value)} required />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Email
            <input className={inputClass} type="email" value={form.contactEmail ?? ''} onChange={(e) => set('contactEmail')(e.target.value)} />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Business name
            <input className={inputClass} value={form.businessName ?? ''} onChange={(e) => set('businessName')(e.target.value)} />
          </label>
        </div>
        <label className="block text-xs font-semibold text-slate-600">
          Address
          <input className={inputClass} value={form.address ?? ''} onChange={(e) => set('address')(e.target.value)} />
        </label>
        <label className="block text-xs font-semibold text-slate-600">
          Assign to{mayKeep ? '' : ' *'}
          <select
            className={inputClass}
            value={form.assignToEmail ?? ''}
            onChange={(e) => set('assignToEmail')(e.target.value)}
            disabled={usersQuery.isPending}
          >
            <option value="">{usersQuery.isPending ? 'Loading users...' : mayKeep ? 'Me' : 'Choose a person'}</option>
            {(usersQuery.data ?? [])
              .filter((u) => u.email && (!u.departmentType || ['SALES_DEPARTMENT', 'FIELD_SALES_DEPARTMENT'].includes(u.departmentType)))
              .map((u) => (
                <option key={u.email} value={u.email}>
                  {u.username || u.email} ({u.email})
                  {u.departmentType ? ` · ${u.departmentType.replace(/_DEPARTMENT$/, '').replace(/_/g, ' ')}` : ''}
                </option>
              ))}
          </select>
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={btnSecondary} onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={!canSubmit}>
            {mutation.isPending ? 'Creating...' : 'Create lead'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function ContactsCollectedTab({
  date,
  empId,
  onNotify,
}: {
  date: string
  empId?: string
  onNotify: Notify
}) {
  const [importTarget, setImportTarget] = useState<ImportTarget | null>(null)
  const [importKey, setImportKey] = useState(0)
  const query = useQuery({
    queryKey: ['field-sales', 'contacts', date, empId ?? ''],
    queryFn: () => getFieldSalesContacts({ date, empId }),
    staleTime: 30_000,
  })

  if (query.isPending) return <SectionLoading message="Loading contacts collected..." />
  if (query.isError) return <SectionError message={errorMessage(query.error)} onRetry={() => void query.refetch()} />

  const rows = query.data.flatMap((item) =>
    (Array.isArray(item.contact_details) ? item.contact_details : []).map((contact) => ({ item, contact })),
  )
  const fromCheckins = query.data.some((item) => item.source === 'checkins')

  return (
    <>
      {fromCheckins ? (
        <div className="mb-3">
          <CheckinSourceNote what="This contact list (contact name and number from visit notes)" />
        </div>
      ) : null}
      {rows.length === 0 ? (
        <SectionEmpty message="No contacts collected on this date." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-100">
            <thead className="bg-slate-50">
              <tr>
                <th className={thClass}>Collected by</th>
                <th className={thClass}>Customer</th>
                <th className={thClass}>Contact</th>
                <th className={thClass}>Phone</th>
                <th className={thClass}>{fromCheckins ? 'Interested in' : 'Email'}</th>
                <th className={thClass}>Address</th>
                <th className={thClass}>{fromCheckins ? 'Photo' : 'Card'}</th>
                <th className={thClass}>Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ item, contact }, idx) => {
                const cardUrl = safeHttpUrl(contact.business_card_img)
                const website = safeHttpUrl(contact.contact_website)
                return (
                  <tr key={`${item.emp_id ?? 'emp'}-${idx}`}>
                    <td className={tdClass}>
                      <div className="font-semibold text-slate-900">{item.name || '—'}</div>
                      <div className="text-xs text-slate-500">
                        {contact.visited_at ? formatDateTime(contact.visited_at) : item.date || ''}
                      </div>
                    </td>
                    <td className={tdClass}>
                      <div>{contact.customer_name || '—'}</div>
                      {website ? (
                        <a href={website} target="_blank" rel="noopener noreferrer" className="text-xs text-indigo-600 hover:underline">
                          Website
                        </a>
                      ) : null}
                    </td>
                    <td className={`${tdClass} font-semibold text-slate-900`}>{contact.contact_name || '—'}</td>
                    <td className={tdClass}>{contact.contact_phone || '—'}</td>
                    <td className={tdClass}>{fromCheckins ? contact.interested_in || '—' : contact.contact_email || '—'}</td>
                    <td className="max-w-xs px-3 py-2 text-sm text-slate-700">{contact.contact_address || '—'}</td>
                    <td className={tdClass}>
                      {cardUrl ? (
                        <a href={cardUrl} target="_blank" rel="noopener noreferrer">
                          <img src={cardUrl} alt="Business card" loading="lazy" className="h-10 w-16 rounded border border-slate-200 object-cover" onError={(e) => { const link = e.currentTarget.parentElement; if (link) link.style.display = 'none' }} />
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={tdClass}>
                      <button
                        type="button"
                        className={btnPrimary}
                        onClick={() => {
                          setImportKey((k) => k + 1)
                          setImportTarget({ item, contact })
                        }}
                        disabled={!contact.contact_name && !contact.contact_phone}
                      >
                        <UserPlus className="h-3.5 w-3.5" /> Add as lead
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <ImportLeadModal key={importKey} target={importTarget} onClose={() => setImportTarget(null)} onNotify={onNotify} />
    </>
  )
}
