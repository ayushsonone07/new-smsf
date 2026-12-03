/*
 * UI standard: Field Sales used its own indigo buttons ~22px tall with 9px text. They now use the
 * CRM brand blue, 36px height (40px on touch via ui-standards.css) and 13px text, matching
 * components/ui/Button. Class names are unchanged, so no component code had to change.
 */
export const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 rounded-lg min-h-9 bg-brand px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60'
export const btnSecondary =
  'inline-flex items-center justify-center gap-1.5 rounded-lg min-h-9 border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'
export const btnDanger =
  'inline-flex items-center justify-center gap-1.5 rounded-lg min-h-9 border border-rose-300 bg-white px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60'
export const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white min-h-10 px-3 py-2 text-sm text-slate-800 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20'
export const thClass =
  'whitespace-nowrap px-3 py-2 text-left text-xs font-bold uppercase tracking-wide text-slate-500'
export const tdClass = 'whitespace-nowrap px-3 py-2 text-sm text-slate-700'

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'Request failed'
}
