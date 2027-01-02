import { useEffect, useState } from 'react'
import { useLiveTopic } from '../../../app/realtime/useLiveTopic'
import { usePoll } from '../../../app/realtime/usePoll'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, MessageSquare, Send, Loader2, CheckCircle2, FileSpreadsheet, BarChart3, ChevronDown, ChevronRight } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { PageLayout } from '../../../components/layout/PageLayout'
import { Card } from '../../../components/ui/Card'
import { Button } from '../../../components/ui/Button'
import { LoadingState } from '../../../components/ui/LoadingState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { notify } from '../../../components/ui/Toaster'
import {
  fetchDeptDailyReportConfig,
  fetchDeptDailyReportPreview,
  saveDeptDailyReportConfig,
  sendDeptDailyReportNow,
  sendDeptDailyReportToMe,
  type DepartmentSummary,
  type DeptDailyReportConfig,
  type StatusCounts,
} from '../../../api/dept-daily-report.api'

const CONFIG_KEY = ['dept-daily-report-config']

const todayIso = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

const splitValues = (text: string): string[] =>
  text
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)

function KpiRow({ counts }: { counts: StatusCounts }) {
  const items = [
    { label: 'Total Customers', value: counts.total, bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
    { label: 'Pending', value: counts.pending, bg: '#fffbeb', color: '#b45309', border: '#fde68a' },
    { label: 'In Progress', value: counts.inProgress, bg: '#eef2ff', color: '#4338ca', border: '#c7d2fe' },
    { label: 'Completed', value: counts.completed, bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' },
    { label: 'Follow-up (Today)', value: counts.followUpToday, bg: '#fdf2f8', color: '#be185d', border: '#fbcfe8' },
  ]
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-xl border px-4 py-3"
          style={{ backgroundColor: item.bg, borderColor: item.border, color: item.color }}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{item.label}</div>
          <div className="mt-1 text-2xl font-bold">{item.value}</div>
        </div>
      ))}
    </div>
  )
}

function DepartmentBreakdownWithAnalytics({ dept }: { dept: DepartmentSummary }) {
  const userChartData = dept.users.map((u) => ({
    name: u.name,
    Completed: u.counts.completed,
    'In Progress': u.counts.inProgress,
    Pending: u.counts.pending,
    'Follow-up': u.counts.followUpToday,
  }))
  const o = dept.overall
  const statusTotal = o.completed + o.inProgress + o.pending
  const completionPct = statusTotal > 0 ? Math.round((o.completed / statusTotal) * 100) : 0
  const pieData = [
    { name: 'Completed', value: o.completed, color: '#10b981' },
    { name: 'In Progress', value: o.inProgress, color: '#6366f1' },
    { name: 'Pending', value: o.pending, color: '#f59e0b' },
  ].filter((x) => x.value > 0)

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 lg:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              {dept.departmentName} — User Workload &amp; Status
            </span>
            <span className="text-[11px] text-slate-500">{dept.users.length} users</span>
          </div>
          {dept.users.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-xs text-slate-400">
              No active users in this department
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={userChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Completed" stackId="a" fill="#10b981" />
                  <Bar dataKey="In Progress" stackId="a" fill="#6366f1" />
                  <Bar dataKey="Pending" stackId="a" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Follow-up" fill="#ec4899" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/40 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Completion Rate</span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
              {completionPct}%
            </span>
          </div>
          <div className="h-40 w-full">
            {pieData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No status data
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={38}
                    outerRadius={60}
                    paddingAngle={2}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-3 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> {o.completed}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-indigo-500" /> {o.inProgress}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-500" /> {o.pending}
            </span>
          </div>
        </div>
      </div>

      {dept.users.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">User</th>
                <th className="px-4 py-2.5 text-right">Total</th>
                <th className="px-4 py-2.5 text-right">Pending</th>
                <th className="px-4 py-2.5 text-right">In Progress</th>
                <th className="px-4 py-2.5 text-right">Completed</th>
                <th className="px-4 py-2.5 text-right">Follow-up (Today)</th>
                <th className="px-4 py-2.5">Completion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dept.users.map((u) => {
                const pct = u.counts.total > 0 ? Math.round((u.counts.completed / u.counts.total) * 100) : 0
                return (
                  <tr key={u.userId} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-medium text-slate-800">{u.name}</td>
                    <td className="px-4 py-2.5 text-right font-semibold">{u.counts.total}</td>
                    <td className="px-4 py-2.5 text-right text-amber-700">{u.counts.pending}</td>
                    <td className="px-4 py-2.5 text-right text-indigo-700">{u.counts.inProgress}</td>
                    <td className="px-4 py-2.5 text-right text-emerald-700">{u.counts.completed}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-pink-700">{u.counts.followUpToday}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-xs font-semibold tabular-nums text-slate-600">{pct}%</span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const DEPT_PAGE_SIZE = 10

export function AdminDailyReportPage() {
  const queryClient = useQueryClient()
  const [form, setForm] = useState<DeptDailyReportConfig | null>(null)
  const [founderEmailsText, setFounderEmailsText] = useState('')
  const [founderPhonesText, setFounderPhonesText] = useState('')
  const [otherEmailsText, setOtherEmailsText] = useState('')
  const [otherPhonesText, setOtherPhonesText] = useState('')
  const [previewDay, setPreviewDay] = useState(todayIso)
  const [previewDept, setPreviewDept] = useState('')
  const [expandedDept, setExpandedDept] = useState<string | null>(null)
  const [visibleDepts, setVisibleDepts] = useState(DEPT_PAGE_SIZE)
  const [deptSentinel, setDeptSentinel] = useState<HTMLDivElement | null>(null)

  const configQuery = useQuery({
    queryKey: CONFIG_KEY,
    queryFn: fetchDeptDailyReportConfig,
    staleTime: 30_000,
  })

  useEffect(() => {
    if (configQuery.data && !form) {
      setForm(configQuery.data)
      setFounderEmailsText(configQuery.data.founderEmails.join(', '))
      setFounderPhonesText(configQuery.data.founderPhones.join(', '))
      setOtherEmailsText(configQuery.data.otherEmails.join(', '))
      setOtherPhonesText(configQuery.data.otherPhones.join(', '))
    }
  }, [configQuery.data, form])

  const pollMs = usePoll(60_000)
  const previewQuery = useQuery({
    queryKey: ['dept-daily-report-preview', previewDay, previewDept],
    queryFn: () => fetchDeptDailyReportPreview(previewDay, previewDept || undefined),
    enabled: Boolean(configQuery.data),
    refetchInterval: pollMs,
  })

  // Admin-only signal: a department service changed, so the numbers may have changed.
  useLiveTopic('/topic/reports/dept-daily', () => {
    void previewQuery.refetch()
  }, 3_000)

  const saveMutation = useMutation({
    mutationFn: (payload: DeptDailyReportConfig) => saveDeptDailyReportConfig(payload),
    onSuccess: (saved) => {
      queryClient.setQueryData(CONFIG_KEY, saved)
      setForm(saved)
      setFounderEmailsText(saved.founderEmails.join(', '))
      setFounderPhonesText(saved.founderPhones.join(', '))
      setOtherEmailsText(saved.otherEmails.join(', '))
      setOtherPhonesText(saved.otherPhones.join(', '))
      void queryClient.invalidateQueries({ queryKey: ['dept-daily-report-preview'] })
      notify.success(saved.enabled ? `Department Daily Report enabled for ${saved.at}` : 'Department Daily Report settings saved')
    },
    onError: (err: Error) => notify.error(err.message || 'Failed to save settings'),
  })

  const testMutation = useMutation({
    mutationFn: () => sendDeptDailyReportToMe(previewDay, previewDept || undefined),
    onSuccess: (email) => notify.success(`Test report sent to ${email}`),
    onError: (err: Error) => notify.error(err.message || 'Failed to send test report'),
  })

  const sendNowMutation = useMutation({
    mutationFn: () => sendDeptDailyReportNow(previewDay),
    onSuccess: (res) =>
      notify.success(
        `Report dispatched — Emails sent: ${res.emailsSent}${res.emailsFailed ? `, Failed: ${res.emailsFailed}` : ''}, WhatsApp sent: ${res.whatsAppSent}`,
      ),
    onError: (err: Error) => notify.error(err.message || 'Failed to dispatch report'),
  })

  const totalDepts = previewQuery.data?.report?.departments.length ?? 0

  useEffect(() => {
    setVisibleDepts(DEPT_PAGE_SIZE)
  }, [previewDay, previewDept])

  useEffect(() => {
    if (!deptSentinel || visibleDepts >= totalDepts) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleDepts((n) => Math.min(n + DEPT_PAGE_SIZE, totalDepts))
        }
      },
      { rootMargin: '200px' },
    )
    observer.observe(deptSentinel)
    return () => observer.disconnect()
  }, [deptSentinel, visibleDepts, totalDepts])

  const handleSave = () => {
    if (!form) return
    saveMutation.mutate({
      ...form,
      founderEmails: splitValues(founderEmailsText),
      founderPhones: splitValues(founderPhonesText),
      otherEmails: splitValues(otherEmailsText),
      otherPhones: splitValues(otherPhonesText),
    })
  }

  if (configQuery.isLoading || !form) {
    return (
      <PageLayout>
        <LoadingState message="Loading department daily report settings..." />
      </PageLayout>
    )
  }

  if (configQuery.isError) {
    return (
      <PageLayout>
        <ErrorState
          title="Unable to load Daily Report settings"
          message={configQuery.error.message}
          onRetry={() => configQuery.refetch()}
        />
      </PageLayout>
    )
  }

  const report = previewQuery.data?.report
  const selectedDeptSummary = previewDept
    ? report?.departments.find((d) => d.departmentCode === previewDept)
    : undefined

  return (
    <PageLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Department Daily Report</h1>
            <p className="text-sm text-slate-500">
              Automated &amp; on-demand customer status and user performance reports across all active departments
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              disabled={sendNowMutation.isPending}
              onClick={() => sendNowMutation.mutate()}
            >
              {sendNowMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Send Report Now
            </Button>
            <Button disabled={saveMutation.isPending} onClick={handleSave}>
              {saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Save Settings
            </Button>
          </div>
        </div>
        {/* Schedule & Channel Toggles */}
        <Card>
          <div className="space-y-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    checked={form.enabled}
                    onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                  />
                  Enable Daily Automated Report
                </label>
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <span>Send at</span>
                  <input
                    type="time"
                    value={form.at}
                    onChange={(e) => setForm({ ...form, at: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-800"
                  />
                </div>
              </div>
              <div className="text-xs text-slate-500">
                {form.lastDay
                  ? `Last sent: ${form.lastDay} · Sent today: ${form.sentToday}${form.failedToday ? ` · Failed: ${form.failedToday}` : ''}`
                  : 'Not auto-sent yet'}
              </div>
            </div>

            {/* Channel Toggles */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Delivery Channels</h3>
              <div className="mt-2.5 flex flex-wrap gap-4">
                <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    checked={form.sendEmail}
                    onChange={(e) => setForm({ ...form, sendEmail: e.target.checked })}
                  />
                  <Mail className="h-4 w-4 text-blue-600" />
                  Send via Email
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                    checked={form.sendWhatsApp}
                    onChange={(e) => setForm({ ...form, sendWhatsApp: e.target.checked })}
                  />
                  <MessageSquare className="h-4 w-4 text-emerald-600" />
                  Send via WhatsApp
                </label>
              </div>
              {form.sendWhatsApp && !form.whatsAppTemplateOn && (
                <p className="mt-2 text-xs text-amber-700">
                  Note: WhatsApp template <code>daily_department_report</code> is currently turned off in Communication &gt; WhatsApp, so only Emails will be delivered until it is enabled.
                </p>
              )}
            </div>

            {/* Hierarchy & Recipients */}
            <div className="grid gap-5 border-t border-slate-100 pt-4 md:grid-cols-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Recipients &amp; Hierarchy
                </h3>
                <div className="mt-3 space-y-2.5">
                  <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-800">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                      checked={form.toDepartmentHead}
                      onChange={(e) => setForm({ ...form, toDepartmentHead: e.target.checked })}
                    />
                    <span>
                      <strong className="font-semibold">Department Head</strong>
                      <span className="block text-xs text-slate-500">
                        Each department head gets their department summary + user-wise counts
                      </span>
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-800">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                      checked={form.toSuperadmin}
                      onChange={(e) => setForm({ ...form, toSuperadmin: e.target.checked })}
                    />
                    <span>
                      <strong className="font-semibold">Superadmin</strong>
                      <span className="block text-xs text-slate-500">
                        Gets overall department summary + department user performance breakdown
                      </span>
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-800">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                      checked={form.toFounder}
                      onChange={(e) => setForm({ ...form, toFounder: e.target.checked })}
                    />
                    <span>
                      <strong className="font-semibold">Founder</strong>
                      <span className="block text-xs text-slate-500">
                        Gets the overall report + user performance across departments
                      </span>
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-800">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                      checked={form.toOther}
                      onChange={(e) => setForm({ ...form, toOther: e.target.checked })}
                    />
                    <span>
                      <strong className="font-semibold">Other (Custom Recipients)</strong>
                      <span className="block text-xs text-slate-500">
                        Optional extra email addresses or WhatsApp numbers
                      </span>
                    </span>
                  </label>
                </div>

                {form.toFounder && (
                  <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Founder Email(s)</label>
                      <input
                        type="text"
                        placeholder="founder@company.com, cofounder@company.com"
                        value={founderEmailsText}
                        onChange={(e) => setFounderEmailsText(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Founder WhatsApp Number(s)</label>
                      <input
                        type="text"
                        placeholder="9876543210, 9123456789"
                        value={founderPhonesText}
                        onChange={(e) => setFounderPhonesText(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                )}

                {form.toOther && (
                  <div className="mt-3 grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Other Email(s)</label>
                      <input
                        type="text"
                        placeholder="ops@company.com, manager@company.com"
                        value={otherEmailsText}
                        onChange={(e) => setOtherEmailsText(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Other WhatsApp Number(s)</label>
                      <input
                        type="text"
                        placeholder="10-digit numbers separated by comma"
                        value={otherPhonesText}
                        onChange={(e) => setOtherPhonesText(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Active Departments */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Included Departments (Dynamic)
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Select which departments are included in the daily report.
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {form.departments.map((dept) => (
                    <label
                      key={dept.code}
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
                    >
                      <span className="inline-flex items-center gap-2 font-medium text-slate-800">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-300 text-blue-600"
                          checked={dept.included}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              departments: form.departments.map((d) =>
                                d.code === dept.code ? { ...d, included: e.target.checked } : d,
                              ),
                            })
                          }
                        />
                        {dept.name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          dept.active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                      >
                        {dept.active ? 'Active' : 'Inactive'}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* Live Report Preview */}
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-blue-600" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Report Preview</h2>
                <p className="text-xs text-slate-500">
                  View overall Superadmin/Founder report or a specific Department Head view
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={previewDept}
                onChange={(e) => setPreviewDept(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800"
              >
                <option value="">All Departments (Superadmin / Founder View)</option>
                {form.departments
                  .filter((d) => d.included)
                  .map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.name} (Department Head View)
                    </option>
                  ))}
              </select>
              <input
                type="date"
                value={previewDay}
                max={todayIso()}
                onChange={(e) => e.target.value && setPreviewDay(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800"
              />
              <Button
                variant="secondary"
                disabled={testMutation.isPending || previewQuery.isFetching}
                onClick={() => testMutation.mutate()}
              >
                {testMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                Send Test to Me
              </Button>
            </div>
          </div>

          <div className="space-y-5 p-5">
            {previewQuery.isLoading ? (
              <LoadingState message="Generating report preview..." />
            ) : previewQuery.isError ? (
              <ErrorState
                title="Unable to load preview"
                message={previewQuery.error.message}
                onRetry={() => previewQuery.refetch()}
              />
            ) : report ? (
              selectedDeptSummary ? (
                <div className="space-y-5">
                  <KpiRow counts={selectedDeptSummary.overall} />
                  <div>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      {selectedDeptSummary.departmentName} — User Breakdown
                    </h3>
                    {selectedDeptSummary.users.length === 0 ? (
                      <p className="text-sm text-slate-500">No active users in this department.</p>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                              <th className="px-4 py-2.5">User</th>
                              <th className="px-4 py-2.5 text-right">Total</th>
                              <th className="px-4 py-2.5 text-right">Pending</th>
                              <th className="px-4 py-2.5 text-right">In Progress</th>
                              <th className="px-4 py-2.5 text-right">Completed</th>
                              <th className="px-4 py-2.5 text-right">Follow-up (Today)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selectedDeptSummary.users.map((u) => (
                              <tr key={u.userId} className="hover:bg-slate-50/60">
                                <td className="px-4 py-2.5 font-medium text-slate-800">{u.name}</td>
                                <td className="px-4 py-2.5 text-right font-semibold">{u.counts.total}</td>
                                <td className="px-4 py-2.5 text-right text-amber-700">{u.counts.pending}</td>
                                <td className="px-4 py-2.5 text-right text-indigo-700">{u.counts.inProgress}</td>
                                <td className="px-4 py-2.5 text-right text-emerald-700">{u.counts.completed}</td>
                                <td className="px-4 py-2.5 text-right font-semibold text-pink-700">{u.counts.followUpToday}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  <KpiRow counts={report.grandTotal} />

                  {/* Department Overall Summary Analytics */}
                  {report.departments.length > 0 && (() => {
                    const barData = report.departments.map((d) => ({
                      name: d.departmentName,
                      Pending: d.overall.pending,
                      'In Progress': d.overall.inProgress,
                      Completed: d.overall.completed,
                      'Follow-up': d.overall.followUpToday,
                    }))
                    const g = report.grandTotal
                    const statusTotal = g.completed + g.inProgress + g.pending
                    const completionPct = statusTotal > 0 ? Math.round((g.completed / statusTotal) * 100) : 0
                    const pieData = [
                      { name: 'Completed', value: g.completed, color: '#10b981' },
                      { name: 'In Progress', value: g.inProgress, color: '#6366f1' },
                      { name: 'Pending', value: g.pending, color: '#f59e0b' },
                    ].filter((x) => x.value > 0)

                    return (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <BarChart3 className="h-4 w-4 text-blue-600" />
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            Department Overall Analytics
                          </h3>
                        </div>
                        <div className="grid gap-4 lg:grid-cols-3">
                          <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 lg:col-span-2">
                            <div className="mb-3 flex items-center justify-between">
                              <span className="text-xs font-semibold text-slate-700">
                                Workload &amp; Status by Department
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {report.departments.length} departments
                              </span>
                            </div>
                            <div className="h-64 w-full">
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={barData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                  <XAxis
                                    dataKey="name"
                                    tick={{ fontSize: 11, fill: '#475569' }}
                                    axisLine={false}
                                    tickLine={false}
                                  />
                                  <YAxis
                                    tick={{ fontSize: 11, fill: '#64748b' }}
                                    axisLine={false}
                                    tickLine={false}
                                  />
                                  <Tooltip
                                    contentStyle={{
                                      borderRadius: 10,
                                      border: '1px solid #e2e8f0',
                                      fontSize: 12,
                                    }}
                                  />
                                  <Legend wrapperStyle={{ fontSize: 11 }} />
                                  <Bar dataKey="Completed" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                                  <Bar dataKey="In Progress" stackId="a" fill="#6366f1" />
                                  <Bar dataKey="Pending" stackId="a" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                                  <Bar dataKey="Follow-up" fill="#ec4899" radius={[4, 4, 0, 0]} />
                                </BarChart>
                              </ResponsiveContainer>
                            </div>
                          </div>

                          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/40 p-4">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-slate-700">
                                Overall Completion Rate
                              </span>
                              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                                {completionPct}%
                              </span>
                            </div>
                            <div className="h-44 w-full">
                              {pieData.length === 0 ? (
                                <div className="flex h-full items-center justify-center text-xs text-slate-400">
                                  No status data
                                </div>
                              ) : (
                                <ResponsiveContainer width="100%" height="100%">
                                  <PieChart>
                                    <Pie
                                      data={pieData}
                                      dataKey="value"
                                      nameKey="name"
                                      cx="50%"
                                      cy="50%"
                                      innerRadius={44}
                                      outerRadius={68}
                                      paddingAngle={2}
                                    >
                                      {pieData.map((entry) => (
                                        <Cell key={entry.name} fill={entry.color} />
                                      ))}
                                    </Pie>
                                    <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                                  </PieChart>
                                </ResponsiveContainer>
                              )}
                            </div>
                            <div className="flex flex-wrap justify-center gap-3 text-[11px] text-slate-600">
                              <span className="inline-flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Completed ({g.completed})
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-indigo-500" /> In Progress ({g.inProgress})
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-amber-500" /> Pending ({g.pending})
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })()}

                  <div>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      Department Overall Summary
                    </h3>
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                          <tr>
                            <th className="px-4 py-2.5">Department</th>
                            <th className="px-4 py-2.5 text-right">Total</th>
                            <th className="px-4 py-2.5 text-right">Pending</th>
                            <th className="px-4 py-2.5 text-right">In Progress</th>
                            <th className="px-4 py-2.5 text-right">Completed</th>
                            <th className="px-4 py-2.5 text-right">Follow-up (Today)</th>
                            <th className="px-4 py-2.5">Completion</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {report.departments.map((d) => {
                            const pct = d.overall.total > 0
                              ? Math.round((d.overall.completed / d.overall.total) * 100)
                              : 0
                            return (
                              <tr key={d.departmentCode} className="hover:bg-slate-50/60">
                                <td className="px-4 py-2.5 font-semibold text-slate-800">{d.departmentName}</td>
                                <td className="px-4 py-2.5 text-right font-semibold">{d.overall.total}</td>
                                <td className="px-4 py-2.5 text-right text-amber-700">{d.overall.pending}</td>
                                <td className="px-4 py-2.5 text-right text-indigo-700">{d.overall.inProgress}</td>
                                <td className="px-4 py-2.5 text-right text-emerald-700">{d.overall.completed}</td>
                                <td className="px-4 py-2.5 text-right font-semibold text-pink-700">{d.overall.followUpToday}</td>
                                <td className="px-4 py-2.5">
                                  <div className="flex items-center gap-2">
                                    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                                      <div
                                        className="h-full rounded-full bg-emerald-500"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                    <span className="text-xs font-semibold tabular-nums text-slate-600">{pct}%</span>
                                  </div>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Department User Performance (Click a department to view analytics &amp; report)
                    </h3>
                    <div className="space-y-3">
                      {report.departments.slice(0, visibleDepts).map((d) => {
                        const isOpen = expandedDept === d.departmentCode
                        return (
                          <div
                            key={d.departmentCode}
                            className={`relative overflow-hidden rounded-2xl border bg-white shadow-sm transition-all duration-200 hover:shadow-md ${
                              isOpen ? 'border-blue-200 ring-1 ring-blue-100' : 'border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setExpandedDept(isOpen ? null : d.departmentCode)}
                              className={`flex w-full cursor-pointer flex-col gap-3 px-5 py-4 text-left transition-colors ${
                                isOpen ? 'bg-blue-50/40' : 'hover:bg-slate-50'
                              }`}
                            >
                              <span className="flex w-full items-center justify-between gap-3">
                              <span className="inline-flex items-center gap-3 text-sm font-bold text-slate-800">
                                <span
                                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold uppercase ${
                                    isOpen ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {d.departmentName.slice(0, 2)}
                                </span>
                                {d.departmentName}
                              </span>
                              <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-500">
                                <span className="rounded-full bg-slate-100 px-2.5 py-1">
                                  Total: <strong className="text-slate-800">{d.overall.total}</strong>
                                </span>
                                <span className="rounded-full bg-slate-100 px-2.5 py-1">
                                  Users: <strong className="text-slate-800">{d.users.length}</strong>
                                </span>
                                {isOpen ? (
                                  <ChevronDown className="h-4 w-4 text-blue-600" />
                                ) : (
                                  <ChevronRight className="h-4 w-4 text-slate-400" />
                                )}
                              </span>
                              </span>
                              {(() => {
                                const o = d.overall
                                const segs = [
                                  { label: 'Completed', value: o.completed, color: 'bg-emerald-500' },
                                  { label: 'In Progress', value: o.inProgress, color: 'bg-indigo-500' },
                                  { label: 'Pending', value: o.pending, color: 'bg-amber-500' },
                                ]
                                const pct = o.total > 0 ? Math.round((o.completed / o.total) * 100) : 0
                                return (
                                  <span className="flex w-full items-center gap-3">
                                    <span className="relative flex h-2.5 flex-1 rounded-full bg-slate-100">
                                      {o.total > 0 &&
                                        segs.map((s) =>
                                          s.value > 0 ? (
                                            <span
                                              key={s.label}
                                              className={`group/seg relative h-full first:rounded-l-full last:rounded-r-full ${s.color} transition-opacity hover:opacity-80`}
                                              style={{ width: `${(s.value / o.total) * 100}%` }}
                                            >
                                              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity group-hover/seg:opacity-100">
                                                {s.label}: {s.value}
                                              </span>
                                            </span>
                                          ) : null,
                                        )}
                                    </span>
                                    <span className="w-10 text-right text-xs font-semibold tabular-nums text-slate-600">
                                      {pct}%
                                    </span>
                                  </span>
                                )
                              })()}
                            </button>
                            {isOpen && (
                              <div className="border-t border-slate-100 bg-white p-4">
                                <DepartmentBreakdownWithAnalytics dept={d} />
                              </div>
                            )}
                          </div>
                        )
                      })}
                      {visibleDepts < report.departments.length && (
                        <div
                          ref={setDeptSentinel}
                          className="flex items-center justify-center gap-2 py-3 text-xs text-slate-400"
                        >
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading more...
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            ) : null}
          </div>
        </Card>
      </div>
    </PageLayout>
  )
}
