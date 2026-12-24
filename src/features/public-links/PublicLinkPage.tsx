import type { ReactNode } from 'react'

/** Card layout of the pages a customer opens from a link; same look as the payment result pages. */
export function PublicLinkPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-[#f5f8fc] flex items-center justify-center p-3 font-sans">
      <section className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <img src="/mbg-card-logo.svg" alt="MBG Card" className="h-8 mx-auto" />
        <h1 className="text-lg font-bold text-slate-900 text-center">{title}</h1>
        {children}
      </section>
    </main>
  )
}

const TONES = {
  error: 'border-red-200 bg-red-50 text-red-700',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
}

export function LinkNotice({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return (
    <p className={`rounded-lg border px-3 py-2 text-sm ${TONES[tone]}`} role={tone === 'success' ? 'status' : 'alert'}>
      {children}
    </p>
  )
}

/** Label and value rows; a row without a value is left out. */
export function LinkDetails({ rows }: { rows: Array<{ label: string; value: string }> }) {
  return (
    <dl className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-sm space-y-1.5">
      {rows.filter((row) => row.value).map((row) => (
        <div key={row.label} className="flex justify-between gap-4">
          <dt className="text-slate-500 shrink-0">{row.label}</dt>
          <dd className="font-semibold text-slate-900 text-right break-words min-w-0">{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}
