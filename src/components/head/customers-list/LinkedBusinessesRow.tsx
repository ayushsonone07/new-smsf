import { useQuery } from '@tanstack/react-query'
import { FileText } from 'lucide-react'
import {
  getDuplicateCustomerSummaries,
  type DuplicateCustomerSummaryItem,
} from '../../../api/department-users.api'
import { formatApiDate } from '../../../utils/displayDate'
import { getCustomerFormUrl } from '../../../utils/urlEncryption'
import './LinkedBusinessesRow.css'

/* The summary's own type only lists what the drawer first needed. */
type Business = Omit<DuplicateCustomerSummaryItem, 'services'> & {
  duplicateCustomerId?: string
  ownerName?: string
  contact?: string
  phoneNumber?: string
  email?: string
  createdAt?: unknown
  serviceExpiration?: unknown
  services?: Array<{ serviceType?: string; status?: string; serviceExpiration?: unknown }>
}

const label = (value?: string) => {
  const text = (value || '').replace(/_/g, ' ').trim().toLowerCase()
  return text ? (text.charAt(0).toUpperCase() + text.slice(1)).replace(/^Seo\b/, 'SEO') : '—'
}

const statusClass = (status?: string) => {
  const s = (status || '').toUpperCase()
  if (s.includes('COMPLETE')) return 'is-done'
  if (s.includes('PROGRESS')) return 'is-progress'
  return 'is-pending'
}

const date = (value: unknown) => (value ? formatApiDate(value) : '—')

/**
 * The customer's other businesses, opened under the customer's own row: each with its form, dates and
 * the status of every service.
 */
export function LinkedBusinessesRow({
  customerId,
  departmentType,
  colSpan,
  showContact = true,
  showServices = true,
}: {
  customerId: number | string
  departmentType?: string | null
  colSpan: number
  /** A column that is switched off for this team stays hidden here too. */
  showContact?: boolean
  showServices?: boolean
}) {
  const id = String(customerId)
  const dept = departmentType || 'ONBOARDING_DEPARTMENT'
  const query = useQuery({
    queryKey: ['duplicate-customer-summaries', id, dept],
    queryFn: () => getDuplicateCustomerSummaries(id, dept),
    staleTime: 60_000,
  })
  const businesses = (query.data ?? []) as Business[]

  return (
    <tr className="cl-linked-row">
      <td colSpan={colSpan}>
        {query.isLoading ? (
          <p className="cl-linked__note" role="status">Loading other businesses…</p>
        ) : businesses.length === 0 ? (
          <p className="cl-linked__note">
            The other businesses could not be loaded.{' '}
            <button type="button" onClick={() => void query.refetch()}>Try again</button>
          </p>
        ) : (
          <ul className="cl-linked" aria-label="Other businesses of this customer">
            {businesses.map((business, index) => {
              const businessId = business.duplicateCustomerId || business.customerId || String(index)
              const phone = business.contact || business.phoneNumber || business.customerDetails?.phoneNumber || ''
              const email = business.email || business.customerDetails?.email
              const services = business.services ?? []
              const expires = business.serviceExpiration || services.find((s) => s.serviceExpiration)?.serviceExpiration
              const formUrl = getCustomerFormUrl(phone, true, businessId)
              return (
                <li key={String(businessId)} className="cl-linked__item">
                  <div className="cl-linked__who">
                    <b>{business.businessName || business.customerDetails?.businessName || 'Business'}</b>
                    <span>{business.ownerName || business.customerDetails?.ownerName || '—'}</span>
                    {formUrl && (
                      <a href={formUrl} target="_blank" rel="noreferrer" className="cl-form-pill">
                        <FileText size={11} aria-hidden="true" /> Form
                      </a>
                    )}
                  </div>
                  <dl className="cl-linked__facts">
                    {showContact && (
                      <div><dt>Contact</dt><dd>{phone || '—'}{email ? <span>{email}</span> : null}</dd></div>
                    )}
                    <div><dt>Created</dt><dd>{business.createdAt ? formatApiDate(business.createdAt, true) : '—'}</dd></div>
                    <div><dt>Expires</dt><dd>{date(expires)}</dd></div>
                  </dl>
                  {showServices && (
                    <ul className="cl-linked__services" aria-label="Services">
                      {services.length === 0 && <li className="cl-linked__none">No services</li>}
                      {services.map((service, i) => (
                        <li key={`${service.serviceType}-${i}`}>
                          <span>{label(service.serviceType)}</span>
                          <em className={statusClass(service.status)}>{label(service.status || 'PENDING')}</em>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </td>
    </tr>
  )
}
