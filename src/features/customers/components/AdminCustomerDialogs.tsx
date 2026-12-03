import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Modal } from '../../../components/ui/Modal'
import { Button } from '../../../components/ui/Button'
import {
  updateAdminCustomer,
  updateAdminCustomerPlanExpiration,
  type AdminCustomer,
  type UpdateAdminCustomerPayload,
} from '../../../api/admin-customers.api'

const customerId = (customer: AdminCustomer) => String(customer.id ?? customer.customerId ?? '')
const text = (customer: AdminCustomer, key: string) => {
  const value = customer[key]
  return value == null ? '' : String(value)
}

const FIELDS: Array<{ key: keyof UpdateAdminCustomerPayload; label: string; type?: string }> = [
  { key: 'ownerName', label: 'Owner Name' },
  { key: 'businessName', label: 'Business Name' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'phoneNumber', label: 'Phone Number', type: 'tel' },
  { key: 'salesPerson', label: 'Sales Person' },
  { key: 'zipCode', label: 'Zip Code' },
  { key: 'whatsappLink', label: 'WhatsApp Link' },
  { key: 'amountPaid', label: 'Amount Paid', type: 'number' },
  { key: 'amountPending', label: 'Amount Pending', type: 'number' },
  { key: 'customerSegmentation', label: 'Customer Segmentation' },
  { key: 'address', label: 'Address' },
  { key: 'remark', label: 'Remark' },
]

function initialForm(customer: AdminCustomer): UpdateAdminCustomerPayload {
  return {
    customerId: customerId(customer),
    ownerName: customer.ownerName || customer.clientName || customer.customerName || '',
    businessName: customer.businessName || customer.companyName || customer.business || '',
    email: customer.email || '',
    phoneNumber: customer.phoneNumber || customer.phone || customer.contact || '',
    address: text(customer, 'address'),
    zipCode: text(customer, 'zipCode'),
    salesPerson: text(customer, 'salesPerson'),
    remark: text(customer, 'remark'),
    customerSegmentation: text(customer, 'customerSegmentation'),
    whatsappLink: text(customer, 'whatsappLink'),
    amountPaid: text(customer, 'amountPaid'),
    amountPending: text(customer, 'amountPending'),
  }
}

export function EditAdminCustomerDialog({ customer, onClose, onUpdated }: {
  customer: AdminCustomer | null
  onClose: () => void
  onUpdated: () => void
}) {
  const [form, setForm] = useState<UpdateAdminCustomerPayload | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setForm(customer ? initialForm(customer) : null)
    setError('')
  }, [customer])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!form) return
    setSaving(true)
    setError('')
    try {
      await updateAdminCustomer(form)
      onUpdated()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update customer')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={Boolean(customer)} onClose={() => !saving && onClose()} title="Update Customer" size="lg" className="admin-customer-dialog">
      {form && (
        <form onSubmit={submit}>
          <div className="admin-customer-form-grid">
            {FIELDS.map((field) => (
              <label key={field.key}>
                <span>{field.label}</span>
                <input
                  type={field.type || 'text'}
                  value={form[field.key] ?? ''}
                  maxLength={field.key === 'phoneNumber' ? 10 : undefined}
                  onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}
                />
              </label>
            ))}
          </div>
          {error && <p className="admin-customer-dialog__error">{error}</p>}
          <div className="admin-customer-dialog__footer">
            <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Updating…' : 'Update'}</Button>
          </div>
        </form>
      )}
    </Modal>
  )
}

function toInputDate(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function addMonths(date: Date, months: number) {
  const result = new Date(date)
  result.setMonth(result.getMonth() + months)
  return result
}

export function ManagePlanDurationDialog({ customer, onClose, onUpdated }: {
  customer: AdminCustomer | null
  onClose: () => void
  onUpdated: () => void
}) {
  const currentValue = customer ? text(customer, 'expirationDate') || text(customer, 'serviceExpiration') : ''
  const [expiration, setExpiration] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const minimum = useMemo(() => toInputDate(new Date()), [])

  useEffect(() => {
    const parsed = currentValue ? new Date(currentValue) : null
    setExpiration(parsed && !Number.isNaN(parsed.getTime()) ? toInputDate(parsed) : '')
    setError('')
  }, [customer, currentValue])

  function extend(months: number) {
    const current = currentValue ? new Date(currentValue) : null
    const base = current && !Number.isNaN(current.getTime()) && current > new Date() ? current : new Date()
    setExpiration(toInputDate(addMonths(base, months)))
  }

  async function save() {
    if (!customer || !expiration) return setError('Choose a new expiration date and time.')
    if (new Date(expiration).getTime() <= Date.now()) return setError('Expiration must be in the future.')
    setSaving(true)
    setError('')
    try {
      await updateAdminCustomerPlanExpiration(customerId(customer), expiration)
      onUpdated()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update plan duration')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={Boolean(customer)} onClose={() => !saving && onClose()} title="Manage Plan Duration" description={`${customer?.businessName || 'Customer'} — updates the expiration for the customer and all their services.`} size="md" className="admin-customer-dialog">
      <div className="plan-duration-current"><span>Current expiration:</span> <strong>{currentValue ? new Date(currentValue).toLocaleString() : '—'}</strong></div>
      <div className="plan-duration-section">
        <strong>Quick extend</strong>
        <div className="plan-duration-presets">
          {[[3, '+3 months'], [6, '+6 months'], [12, '+1 year'], [24, '+2 years']].map(([months, label]) => (
            <button key={months} type="button" onClick={() => extend(Number(months))} disabled={saving}>{label}</button>
          ))}
        </div>
      </div>
      <label className="plan-duration-section">
        <strong>New expiration date &amp; time</strong>
        <input type="datetime-local" min={minimum} value={expiration} onChange={(event) => setExpiration(event.target.value)} disabled={saving} />
        <small>The plan expires at the exact date and time selected.</small>
      </label>
      {error && <p className="admin-customer-dialog__error">{error}</p>}
      <div className="admin-customer-dialog__footer">
        <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
        <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Update Duration'}</Button>
      </div>
    </Modal>
  )
}
