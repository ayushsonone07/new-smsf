import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Check, Copy, Loader2, Pencil, Plus, RefreshCw, Ticket, Trash2, X } from 'lucide-react'
import { PageLayout } from '../../../components/layout/PageLayout'
import { createCoupon, deleteCoupon, fetchCoupons, updateCoupon, type CouponCode } from '../../../api/coupons.api'
import { formatApiDate } from '../../../utils/displayDate'

function generateCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = new Uint8Array(8)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes)
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  return 'MBG-' + Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('')
}

const STATUS = {
  ACTIVE: { label: 'Active', className: 'bg-emerald-50 text-emerald-700' },
  EXPIRED: { label: 'Expired', className: 'bg-rose-50 text-rose-700' },
  LIMIT_REACHED: { label: 'Limit reached', className: 'bg-amber-50 text-amber-800' },
} as const

/** Today in India as YYYY-MM-DD, the day the server checks validity against. */
const todayInIndia = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())

export function CouponsPage() {
  const [coupons, setCoupons] = useState<CouponCode[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [busyCouponId, setBusyCouponId] = useState<string | null>(null)
  const [editingCoupon, setEditingCoupon] = useState<CouponCode | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState(generateCode)
  const [discount, setDiscount] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [maxUses, setMaxUses] = useState('')

  const loadCoupons = useCallback(async () => {
    setLoading(true)
    setError(null)
    try { setCoupons(await fetchCoupons()) }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load coupons.') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { void loadCoupons() }, [loadCoupons])

  const resetForm = () => {
    setName('')
    setCode(generateCode())
    setDiscount('')
    setValidUntil('')
    setMaxUses('')
  }

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setNotice(null)
    const percent = Number(discount)
    if (!name.trim()) return setNotice({ message: 'Coupon name is required.', error: true })
    if (!code.trim()) return setNotice({ message: 'Coupon code is required.', error: true })
    if (!Number.isFinite(percent) || percent <= 0 || percent > 100) return setNotice({ message: 'Discount must be between 0.01% and 100%.', error: true })

    if (!validUntil) return setNotice({ message: 'Validity date is required.', error: true })
    const limit = maxUses.trim() ? Number(maxUses) : null
    if (limit !== null && (!Number.isInteger(limit) || limit < 1)) return setNotice({ message: 'Usage limit must be 1 or more, or empty for no limit.', error: true })

    setSubmitting(true)
    try {
      const payload = { name: name.trim(), code: code.trim().toUpperCase(), discountPercent: percent, validUntil, maxUses: limit }
      const coupon = editingCoupon
        ? await updateCoupon(editingCoupon.id, payload)
        : await createCoupon(payload)
      setCoupons((current) => editingCoupon
        ? current.map((item) => item.id === coupon.id ? coupon : item)
        : [coupon, ...current])
      setDialogOpen(false)
      resetForm()
      setEditingCoupon(null)
      setNotice({ message: editingCoupon ? `Coupon ${coupon.code} updated.` : `Coupon ${coupon.code} generated successfully.`, error: false })
    } catch (err) { setNotice({ message: err instanceof Error ? err.message : 'Could not save coupon.', error: true }) }
    finally { setSubmitting(false) }
  }

  const openEdit = (coupon: CouponCode) => {
    setNotice(null)
    setEditingCoupon(coupon)
    setName(coupon.name)
    setCode(coupon.code)
    setDiscount(String(coupon.discountPercent))
    setValidUntil(coupon.validUntil ?? '')
    setMaxUses(coupon.maxUses === null ? '' : String(coupon.maxUses))
    setDialogOpen(true)
  }

  const handleDelete = async (coupon: CouponCode) => {
    if (!window.confirm(`Delete coupon "${coupon.name}" (${coupon.code})?`)) return
    setBusyCouponId(coupon.id)
    setNotice(null)
    try {
      await deleteCoupon(coupon.id)
      setCoupons((current) => current.filter((item) => item.id !== coupon.id))
      setNotice({ message: `Coupon ${coupon.code} deleted.`, error: false })
    } catch (err) {
      setNotice({ message: err instanceof Error ? err.message : 'Could not delete coupon.', error: true })
    } finally { setBusyCouponId(null) }
  }

  const copyCode = async (value: string) => {
    try { await navigator.clipboard.writeText(value); setNotice({ message: 'Coupon code copied.', error: false }) }
    catch { setNotice({ message: 'Could not copy the coupon code.', error: true }) }
  }

  return (
    <PageLayout>
      <div className="flex h-[calc(100dvh-86px)] min-h-[480px] w-full flex-col gap-5 rounded-[1.15rem] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-xs text-slate-500">Admin / Management / Coupons</p>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><Ticket className="h-6 w-6 text-blue-600" />Coupons</h1>
            <p className="mt-1 text-sm text-slate-500">Set the discount, the last valid date, and how many times each coupon can be used.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => void loadCoupons()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700"><RefreshCw className="h-4 w-4" />Refresh</button>
            <button type="button" onClick={() => { setNotice(null); setEditingCoupon(null); resetForm(); setDialogOpen(true) }} className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white"><Plus className="h-4 w-4" />Create coupon</button>
          </div>
        </div>

        {notice && <div role="status" className={`flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${notice.error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}><span>{notice.message}</span><button type="button" aria-label="Dismiss" onClick={() => setNotice(null)}><X className="h-4 w-4" /></button></div>}
        {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}

        <div className="min-h-0 flex-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="h-full overflow-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Coupon name</th><th className="px-4 py-3">Coupon code</th><th className="px-4 py-3">Discount</th><th className="px-4 py-3">Valid until</th><th className="px-4 py-3">Used</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Created</th><th className="px-4 py-3">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Loading coupons…</td></tr>
                  : coupons.length === 0 ? <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-500">No coupons generated yet.</td></tr>
                    : coupons.map((coupon) => <tr key={coupon.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{coupon.name}</td>
                      <td className="px-4 py-3"><button type="button" onClick={() => void copyCode(coupon.code)} className="inline-flex items-center gap-2 font-bold text-blue-700">{coupon.code}<Copy className="h-3.5 w-3.5" /></button></td>
                      <td className="px-4 py-3 font-semibold text-emerald-700">{coupon.discountPercent}%</td>
                      <td className="px-4 py-3 text-slate-700">{coupon.validUntil ? formatApiDate(coupon.validUntil) : 'Not set'}</td>
                      <td className="px-4 py-3 text-slate-700">{coupon.usedCount} / {coupon.maxUses ?? 'No limit'}</td>
                      <td className="px-4 py-3"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[coupon.status].className}`}>{STATUS[coupon.status].label}</span></td>
                      <td className="px-4 py-3 text-xs text-slate-600">{new Date(coupon.createdAt).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3"><div className="flex items-center gap-2"><button type="button" onClick={() => openEdit(coupon)} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Pencil className="h-3.5 w-3.5" />Edit</button><button type="button" disabled={busyCouponId === coupon.id} onClick={() => void handleDelete(coupon)} className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />{busyCouponId === coupon.id ? 'Deleting…' : 'Delete'}</button></div></td>
                    </tr>)}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {dialogOpen && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) setDialogOpen(false) }}>
        <section role="dialog" aria-modal="true" aria-labelledby="coupon-dialog-title" className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
          <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 id="coupon-dialog-title" className="font-bold text-slate-900">{editingCoupon ? 'Edit coupon' : 'Generate coupon'}</h2><p className="text-xs text-slate-500">Enter its name, code, discount, and limits.</p></div><button type="button" onClick={() => setDialogOpen(false)} aria-label="Close" className="rounded-md p-1 text-slate-500"><X className="h-5 w-5" /></button></header>
          <form onSubmit={(event) => void handleSave(event)} className="space-y-4 p-5">
            <div><label htmlFor="coupon-name" className="mb-1 block text-xs font-semibold text-slate-700">Coupon name</label><input id="coupon-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm" placeholder="e.g. Diwali Offer" required /></div>
            <div><label htmlFor="coupon-code" className="mb-1 block text-xs font-semibold text-slate-700">Coupon code</label><div className="flex gap-2"><input id="coupon-code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} maxLength={40} className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm" required /><button type="button" onClick={() => setCode(generateCode())} className="rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700">Generate code</button></div></div>
            <div><label htmlFor="coupon-discount" className="mb-1 block text-xs font-semibold text-slate-700">Discount percentage</label><div className="relative"><input id="coupon-discount" type="number" min="0.01" max="100" step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} className="h-10 w-full rounded-lg border border-slate-200 px-3 pr-9 text-sm" placeholder="e.g. 10" required /><span className="absolute right-3 top-2.5 text-sm text-slate-400">%</span></div></div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div><label htmlFor="coupon-valid-until" className="mb-1 block text-xs font-semibold text-slate-700">Valid until</label><input id="coupon-valid-until" type="date" min={editingCoupon ? undefined : todayInIndia()} value={validUntil} onChange={(event) => setValidUntil(event.target.value)} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm" required /><p className="mt-1 text-xs text-slate-500">Works through the end of this day.</p></div>
              <div><label htmlFor="coupon-max-uses" className="mb-1 block text-xs font-semibold text-slate-700">Usage limit</label><input id="coupon-max-uses" type="number" min="1" step="1" value={maxUses} onChange={(event) => setMaxUses(event.target.value)} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm" placeholder="e.g. 50" /><p className="mt-1 text-xs text-slate-500">{editingCoupon ? `Used ${editingCoupon.usedCount} so far. ` : ''}Empty means no limit.</p></div>
            </div>
            {notice?.error && <p role="alert" className="text-sm text-rose-700">{notice.message}</p>}
            <footer className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" disabled={submitting} onClick={() => { setDialogOpen(false); setEditingCoupon(null) }} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700">Cancel</button><button type="submit" disabled={submitting} className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white disabled:opacity-50">{submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{editingCoupon ? 'Save changes' : 'Generate'}</button></footer>
          </form>
        </section>
      </div>}
    </PageLayout>
  )
}
