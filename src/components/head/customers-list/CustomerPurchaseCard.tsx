import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getCustomerPurchases, type CustomerPurchase } from '../../../api/customer-purchases.api'
import { formatApiDate } from '../../../utils/displayDate'

const rupees = (value: number | string | null) => {
  const amount = Number(value)
  return value === null || value === '' || !Number.isFinite(amount)
    ? ''
    : `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

const months = (count: number | null) =>
  count ? `${count} ${count === 1 ? 'month' : 'months'}` : ''

function Item({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div className="cl-drawer__field">
      <div className="cl-drawer__field-label">{label}</div>
      <div className="cl-drawer__field-value">{children || '—'}</div>
    </div>
  )
}

function Purchase({ purchase }: { purchase: CustomerPurchase }) {
  return (
    <div className="cl-drawer__fields">
      <Item label="Plan">{purchase.planName}</Item>
      <Item label="Duration">{months(purchase.serviceMonths)}</Item>
      <Item label="Purchased on">{formatApiDate(purchase.paidAt, true)}</Item>
      <Item label="Plan period">
        {purchase.planStartAt && purchase.planExpiresAt
          ? `${formatApiDate(purchase.planStartAt)} to ${formatApiDate(purchase.planExpiresAt)}`
          : ''}
      </Item>
      <Item label="Base price">{rupees(purchase.baseAmount)}</Item>
      <Item label="Coupon">
        {purchase.couponCode
          ? `${purchase.couponCode} (−${rupees(purchase.discountAmount)})`
          : 'Not used'}
      </Item>
      <Item label="GST">{rupees(purchase.totalGst)}</Item>
      <Item label="Amount paid">{rupees(purchase.finalPayable)}</Item>
      <Item label="Sold by">{purchase.salesPersonName}</Item>
      <Item label="Sales person number">{purchase.salesPersonPhone}</Item>
      <Item label="Employee ID">{purchase.salesEmployeeId}</Item>
      <Item label="Invoice / payment ID">
        {[purchase.invoiceNumber, purchase.paymentId].filter(Boolean).join(' · ')}
      </Item>
    </div>
  )
}

/** Who sold what, when, for how much and until when. Admin only: it holds internal sales data. */
export function CustomerPurchaseCard({ customerId }: { customerId: string | number }) {
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['customer-purchases', String(customerId)],
    queryFn: () => getCustomerPurchases(customerId),
    staleTime: 60_000,
  })

  return (
    <div className="cl-drawer__card">
      <div className="cl-drawer__card-head">
        <h3>Purchase details</h3>
      </div>
      {isPending ? (
        <p className="text-sm text-slate-500">Loading purchase details…</p>
      ) : isError ? (
        <p role="alert" className="text-sm text-rose-700">{error.message}</p>
      ) : data.purchases.length > 0 ? (
        <div className="space-y-5">
          {data.purchases.map((purchase) => (
            <Purchase key={purchase.draftId} purchase={purchase} />
          ))}
        </div>
      ) : (
        <>
          <div className="cl-drawer__fields">
            <Item label="Plan">{data.planName}</Item>
            <Item label="Sold by">{data.salesPersonName}</Item>
            <Item label="Registered on">{formatApiDate(data.registeredAt, true)}</Item>
            <Item label="Plan runs until">{formatApiDate(data.currentExpiry)}</Item>
            <Item label="Amount paid">{rupees(data.amountPaid)}</Item>
            <Item label="Amount pending">{rupees(data.amountPending)}</Item>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            This customer was not registered through online checkout, so there is no coupon, sales
            number or employee ID on record.
          </p>
        </>
      )}
    </div>
  )
}
