import type { ReactNode } from 'react'
import { Download } from 'lucide-react'
import { LINK } from '../utils/formStyles'
import { downloadCsv } from '../utils/leadImport'

const SHOWN_ROWS = 50

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-xs font-semibold text-slate-700">
      <span className="mb-1 block">{label}</span>
      {children}
      {hint && <span className="mt-1 block font-normal text-slate-500">{hint}</span>}
    </label>
  )
}

export function Numbers({ items }: { items: Array<{ label: string; value: number }> }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-xl border border-slate-200 px-3 py-2.5">
          <dt className="text-xs text-slate-500">{item.label}</dt>
          <dd className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">{item.value.toLocaleString('en-IN')}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Rows({ title, head, rows, fileName }: {
  title: string
  head: string[]
  rows: Array<Array<string | number | null | undefined>>
  fileName: string
}) {
  if (rows.length === 0) return null
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h4 className="text-xs font-bold text-slate-900">{title}</h4>
        <button type="button" className={LINK} onClick={() => downloadCsv(fileName, [head, ...rows])}>
          <Download className="h-3.5 w-3.5" /> Download list
        </button>
      </div>
      <div className="max-h-56 overflow-auto rounded-xl border border-slate-200">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-slate-50 text-left text-slate-500">
            <tr>{head.map((name) => <th key={name} className="px-3 py-2 font-semibold">{name}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {rows.slice(0, SHOWN_ROWS).map((row, index) => (
              <tr key={index}>
                {row.map((value, column) => <td key={column} className="px-3 py-2">{value ?? '—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > SHOWN_ROWS && (
        <p className="mt-1 text-xs text-slate-500">Showing {SHOWN_ROWS} of {rows.length}. Download the list to see all.</p>
      )}
    </section>
  )
}
