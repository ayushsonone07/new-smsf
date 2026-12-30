import { useEffect, useMemo, useState } from 'react'
import { Check, Copy, FileText, Loader2, RotateCw, X } from 'lucide-react'
import {
  fetchDailyExecutiveSummary,
  type DailyExecutiveSummary,
} from '../../../api/help-center.api'

interface DailyExecutiveSummaryModalProps {
  open: boolean
  scope: 'admin' | 'department'
  userEmail?: string
  onClose: () => void
}

function formatWhatsAppReport(summary: DailyExecutiveSummary): string {
  const scopeTitle =
    summary.scope === 'ADMIN'
      ? 'All Departments'
      : summary.departmentName || 'Department'

  const lines: string[] = [
    `📊 *Help Center Daily Summary — ${summary.date}*`,
    `🏷️ Scope: *${scopeTitle}*`,
    '',
    `🆕 Created Today: *${summary.createdToday}*`,
    `✅ Resolved Today: *${summary.resolvedToday}*`,
    `📌 Total Active: *${summary.totalActive}* (Unassigned: ${summary.unassignedActive})`,
    `⏱️ Expiring Soon (<2h): *${summary.expiringSoon}*`,
    `🚨 Overdue / Breached: *${summary.overdue}*`,
  ]

  if (summary.breakdown && summary.breakdown.length > 0) {
    lines.push('')
    lines.push(
      summary.scope === 'ADMIN'
        ? '🏢 *Department Breakdown:*'
        : '👤 *Agent Breakdown:*'
    )
    for (const row of summary.breakdown.slice(0, 12)) {
      lines.push(
        `• *${row.name}*: ${row.active} active | ${row.resolvedToday} resolved | ${row.expiringSoon} expiring | ${row.overdue} overdue`
      )
    }
  }

  return lines.join('\n')
}

export function DailyExecutiveSummaryModal({
  open,
  scope,
  userEmail,
  onClose,
}: DailyExecutiveSummaryModalProps) {
  const [summary, setSummary] = useState<DailyExecutiveSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    if (!open) return undefined
    const controller = new AbortController()
    setLoading(true)
    setError(null)

    const role = scope === 'admin' ? 'SUPERADMIN' : 'HEAD'
    fetchDailyExecutiveSummary(userEmail, role, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setSummary(data)
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err?.response?.data?.message || 'Could not load daily summary.')
          setSummary(null)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [open, scope, userEmail, refreshTick])

  const whatsappText = useMemo(
    () => (summary ? formatWhatsAppReport(summary) : ''),
    [summary]
  )

  const handleCopy = async () => {
    if (!whatsappText) return
    await navigator.clipboard.writeText(whatsappText)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[2px] transition-opacity"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl h-full overflow-hidden border-l border-slate-200 bg-white shadow-2xl flex flex-col animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/20">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold tracking-tight">
                Daily Executive Summary
              </h3>
              <p className="text-xs text-blue-100">
                {summary
                  ? `${summary.date} · ${summary.scope === 'ADMIN' ? 'All Departments' : summary.departmentName || 'Department'}`
                  : 'Live ticket & SLA snapshot for today'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              disabled={loading}
              className="grid h-8 w-8 place-items-center rounded-lg bg-white/15 hover:bg-white/25 transition-colors disabled:opacity-50"
              title="Refresh summary"
            >
              <RotateCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-lg bg-white/15 hover:bg-white/25 transition-colors"
              title="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 bg-slate-50/70">
          {loading && !summary ? (
            <div className="flex items-center justify-center py-12 text-xs font-medium text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
              Generating today&apos;s executive summary...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-center text-xs font-semibold text-rose-700">
              {error}
            </div>
          ) : summary ? (
            <>
              {/* Top 4 KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                    Created Today
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-slate-900">
                    {summary.createdToday}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Active total: {summary.totalActive}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
                    Resolved Today
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-slate-900">
                    {summary.resolvedToday}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Unassigned: {summary.unassignedActive}
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 shadow-2xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                    Expiring Soon
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-amber-800">
                    {summary.expiringSoon}
                  </div>
                  <div className="mt-0.5 text-[11px] text-amber-700">
                    Breaching in &lt; 2h
                  </div>
                </div>

                <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5 shadow-2xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                    Overdue / Breached
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-rose-800">
                    {summary.overdue}
                  </div>
                  <div className="mt-0.5 text-[11px] text-rose-700">
                    Needs immediate action
                  </div>
                </div>
              </div>

              {/* Breakdown Table */}
              {summary.breakdown.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
                  <div className="border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
                    <h4 className="text-xs font-extrabold text-slate-900">
                      {summary.scope === 'ADMIN'
                        ? 'Department-wise Breakdown'
                        : 'Agent-wise Breakdown'}
                    </h4>
                    <span className="text-[11px] font-medium text-slate-500">
                      {summary.breakdown.length} total
                    </span>
                  </div>
                  <div className="overflow-x-auto max-h-52">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 sticky top-0">
                        <tr>
                          <th className="px-4 py-2">
                            {summary.scope === 'ADMIN' ? 'Department' : 'Agent'}
                          </th>
                          <th className="px-3 py-2 text-right">Active</th>
                          <th className="px-3 py-2 text-right">Created</th>
                          <th className="px-3 py-2 text-right">Resolved</th>
                          <th className="px-3 py-2 text-right">Expiring</th>
                          <th className="px-4 py-2 text-right">Overdue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {summary.breakdown.map((row) => (
                          <tr key={row.name} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2 font-semibold text-slate-800">
                              {row.name}
                            </td>
                            <td className="px-3 py-2 text-right font-medium text-slate-700">
                              {row.active}
                            </td>
                            <td className="px-3 py-2 text-right text-blue-600 font-semibold">
                              {row.createdToday}
                            </td>
                            <td className="px-3 py-2 text-right text-emerald-600 font-semibold">
                              {row.resolvedToday}
                            </td>
                            <td className="px-3 py-2 text-right text-amber-700 font-semibold">
                              {row.expiringSoon}
                            </td>
                            <td className="px-4 py-2 text-right text-rose-700 font-bold">
                              {row.overdue}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* WhatsApp Text Preview */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-extrabold text-slate-900">
                    WhatsApp / Report Preview
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-colors"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Summary
                      </>
                    )}
                  </button>
                </div>
                <pre className="whitespace-pre-wrap rounded-lg border border-slate-100 bg-slate-50 p-3 font-sans text-xs text-slate-700 leading-relaxed">
                  {whatsappText}
                </pre>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-white px-6 py-3">
          <span className="text-[11px] text-slate-500">
            100% live counts from Help Center database
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
