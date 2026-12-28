import { AlertCircle, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'

const CARD = 'rounded-2xl border border-slate-200 bg-white p-6 shadow-sm'

/** The server did not answer. An empty list or an empty form here would look as if nothing was saved. */
export function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" className={`${CARD} text-center`}>
      <AlertCircle className="mx-auto mb-2 h-6 w-6 text-rose-500" />
      <h4 className="text-sm font-bold text-slate-700">{what} could not be loaded</h4>
      <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">Nothing was changed. Try again in a moment.</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Try again
      </button>
    </div>
  )
}

/** No data yet: what has to be done, in order, until this page can show something. */
export function NextSteps({ icon, title, note, steps, children }: {
  icon?: ReactNode
  title: string
  note: string
  steps: string[]
  children?: ReactNode
}) {
  return (
    <div className={CARD}>
      <div className="flex items-start gap-3">
        {icon && <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">{icon}</span>}
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-800">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{note}</p>
        </div>
      </div>
      <ol className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
        {steps.map((step, index) => (
          <li key={step} className="flex items-start gap-2.5 text-xs text-slate-700">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-600">{index + 1}</span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
      {children}
    </div>
  )
}
