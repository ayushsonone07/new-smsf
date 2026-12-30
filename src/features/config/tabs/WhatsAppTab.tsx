import { useState, useEffect } from 'react'
import { AlertTriangle, MessageSquare, Plus, Trash2, Save, RefreshCw, Send } from 'lucide-react'
import {
  clearWhatsAppBalanceStatus,
  getWhatsAppBalanceStatus,
  getWhatsAppConfigs,
  saveWhatsAppConfigs,
  getWhatsAppMetaTemplates,
  saveWhatsAppMetaTemplates,
  testWhatsAppMetaTemplate,
  type WhatsAppBalanceStatus,
  type WhatsAppMetaTemplateItem,
} from '../../../api/config.api'
import { LoadFailed } from './TabState'

interface WhatsAppTabProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void
}

interface FlowOption {
  key: string
  label: string
  placeholder: string
  apiKey: string
}

const FLOW_OPTIONS: FlowOption[] = [
  { key: 'registrationFlow', label: 'Registration Flow ID', placeholder: 'e.g. 1742814359026', apiKey: 'REGISTRATION_FLOW' },
  { key: 'onboardingConfirmationFlow', label: 'Onboarding Confirmation Flow ID', placeholder: 'e.g. 1742814359027', apiKey: 'ONBOARDING_CONFIRMATION_FLOW' },
  { key: 'motivationalPostWelcomeFlow', label: 'Motivational Post Welcome Flow ID', placeholder: 'e.g. 1742814359028', apiKey: 'MOTIVATIONAL_POST_WELCOME_FLOW' },
  { key: 'inputCollectionFlow', label: 'Input Collection Flow ID', placeholder: 'e.g. 1742814359029', apiKey: 'INPUT_COLLECTION_FLOW' },
  { key: 'detailsCollectionReminderFlow', label: 'Details Collection Reminder Flow ID', placeholder: 'e.g. 1742814359030', apiKey: 'DETAILS_COLLECTION_REMINDER_FLOW' },
  { key: 'thankYouFlow', label: 'Thank You Flow ID', placeholder: 'e.g. 1742814359031', apiKey: 'THANK_YOU_FLOW' },
  { key: 'serviceStatusFlow', label: 'Service Status Flow ID', placeholder: 'e.g. 1743436290760', apiKey: 'SERVICE_STATUS_FLOW' },
  { key: 'reviewReplyFlow', label: 'Review Reply Flow ID', placeholder: 'e.g. 1771923672772', apiKey: 'REVIEW_REPLY_FLOW' },
  { key: 'subServiceApprovalFlow', label: 'Sub Service Approval Flow ID', placeholder: 'e.g. 1771923672773', apiKey: 'SUB_SERVICE_APPROVAL' },
  { key: 'serviceDeliveryFlow', label: 'Service Delivery Flow ID', placeholder: 'e.g. 1771923672774', apiKey: 'SERVICE_DELIVERY_FLOW' },
]

interface FlowRow {
  id: string
  typeKey: string
  value: string
}

export function WhatsAppTab({ onNotify }: WhatsAppTabProps) {
  const [rows, setRows] = useState<FlowRow[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)

  const [metaTemplates, setMetaTemplates] = useState<WhatsAppMetaTemplateItem[]>([])
  const [loadingMeta, setLoadingMeta] = useState(true)
  const [failedMeta, setFailedMeta] = useState(false)
  const [savingMeta, setSavingMeta] = useState(false)
  const [testPhone, setTestPhone] = useState('')
  const [testTemplateKey, setTestTemplateKey] = useState('REGISTRATION')
  const [testingMeta, setTestingMeta] = useState(false)
  const [balanceStatus, setBalanceStatus] = useState<WhatsAppBalanceStatus | null>(null)
  const [clearingBalance, setClearingBalance] = useState(false)

  const loadBalanceStatus = async () => {
    try {
      const status = await getWhatsAppBalanceStatus()
      setBalanceStatus(status)
    } catch {
      // Ignore if endpoint is temporarily unavailable
    }
  }

  const loadMetaTemplates = async () => {
    setLoadingMeta(true)
    try {
      const items = await getWhatsAppMetaTemplates()
      setFailedMeta(false)
      setMetaTemplates(items)
      if (items.length > 0 && !items.some((i) => i.key === testTemplateKey)) {
        setTestTemplateKey(items[0].key)
      }
    } catch {
      setFailedMeta(true)
      onNotify('Failed to load WhatsApp Meta templates', 'error')
    } finally {
      setLoadingMeta(false)
    }
  }

  const loadFlows = async () => {
    setLoading(true)
    try {
      const data = await getWhatsAppConfigs()
      setFailed(false)
      const initialRows: FlowRow[] = []

      FLOW_OPTIONS.forEach((opt, idx) => {
        const val = data[opt.key] || data[opt.apiKey]
        if (val) {
          initialRows.push({
            id: `row-${idx}`,
            typeKey: opt.key,
            value: String(val),
          })
        }
      })

      if (initialRows.length === 0) {
        setRows([
          { id: 'row-0', typeKey: FLOW_OPTIONS[0].key, value: '' },
        ])
      } else {
        setRows(initialRows)
      }
    } catch {
      setFailed(true)
      onNotify('Failed to load WhatsApp configurations', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadFlows()
    loadMetaTemplates()
    loadBalanceStatus()
  }, [])

  const handleSaveMetaTemplates = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingMeta(true)
    try {
      const saved = await saveWhatsAppMetaTemplates(
        metaTemplates.map((t) => ({
          key: t.key,
          templateName: t.templateName.trim() || t.defaultTemplateName,
          enabled: t.enabled,
          minutes: t.minutes,
        })),
      )
      setMetaTemplates(saved)
      onNotify('WhatsApp Meta templates saved successfully', 'success')
    } catch {
      onNotify('Failed to save WhatsApp Meta templates', 'error')
    } finally {
      setSavingMeta(false)
    }
  }

  const handleTestMetaTemplate = async () => {
    const cleanPhone = testPhone.replace(/\D/g, '').slice(-10)
    if (!/^\d{10}$/.test(cleanPhone)) {
      onNotify('Please enter a valid 10-digit mobile number for test send', 'error')
      return
    }
    const selected = metaTemplates.find((t) => t.key === testTemplateKey)
    setTestingMeta(true)
    try {
      const msg = await testWhatsAppMetaTemplate({
        phone: cleanPhone,
        templateKey: testTemplateKey,
        templateName: selected?.templateName,
      })
      onNotify(msg, 'success')
      void loadBalanceStatus()
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to send test WhatsApp template'
      onNotify(msg, 'error')
      void loadBalanceStatus()
    } finally {
      setTestingMeta(false)
    }
  }

  const handleClearBalanceAlert = async () => {
    setClearingBalance(true)
    try {
      const next = await clearWhatsAppBalanceStatus()
      setBalanceStatus(next)
      onNotify('WhatsApp balance alert cleared', 'success')
    } catch {
      onNotify('Failed to clear balance alert', 'error')
    } finally {
      setClearingBalance(false)
    }
  }

  const handleAddRow = () => {
    // find next unused option
    const usedKeys = new Set(rows.map((r) => r.typeKey))
    const nextUnused = FLOW_OPTIONS.find((opt) => !usedKeys.has(opt.key)) || FLOW_OPTIONS[0]

    setRows([
      ...rows,
      {
        id: `row-${Date.now()}`,
        typeKey: nextUnused.key,
        value: '',
      },
    ])
  }

  const handleRemoveRow = (id: string) => {
    if (rows.length <= 1) {
      setRows([{ id: `row-${Date.now()}`, typeKey: FLOW_OPTIONS[0].key, value: '' }])
      return
    }
    setRows(rows.filter((r) => r.id !== id))
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)

    const payload: Record<string, string> = {}
    rows.forEach((row) => {
      if (row.typeKey && row.value.trim()) {
        payload[row.typeKey] = row.value.trim()
        const opt = FLOW_OPTIONS.find((o) => o.key === row.typeKey)
        if (opt) {
          payload[opt.apiKey] = row.value.trim()
        }
      }
    })

    try {
      await saveWhatsAppConfigs(payload)
      onNotify('WhatsApp Flow IDs saved successfully', 'success')
      loadFlows()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save WhatsApp configurations'
      onNotify(msg, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="w-full space-y-6">
      {balanceStatus?.balanceExhausted &&
        balanceStatus.errorCode === 'INSUFFICIENT_MESSAGING_BALANCE' && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-5 py-4 shadow-sm"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-xl bg-rose-100 p-2 text-rose-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-rose-900">
                  WhatsApp Messaging Balance Exhausted (Recharge Required)
                </h4>
                <p className="mt-0.5 text-xs text-rose-800">
                  {balanceStatus.message || 'Insufficient messaging balance to send WhatsApp templates.'}{' '}
                  Please recharge your wallet on <span className="font-semibold">consolewebwhatsapp.digitalmbg.com</span>.
                </p>
                <p className="mt-1 text-[11px] text-rose-700">
                  Code: <code className="font-mono font-semibold">{balanceStatus.errorCode}</code>
                  {balanceStatus.templateName ? ` · Template: ${balanceStatus.templateName}` : ''}
                  {balanceStatus.detectedAt ? ` · Detected: ${new Date(balanceStatus.detectedAt).toLocaleString()}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearBalanceAlert}
              disabled={clearingBalance}
              className="shrink-0 cursor-pointer rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
            >
              {clearingBalance ? 'Clearing...' : 'Mark Recharged'}
            </button>
          </div>
        )}

      {/* Analytics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Meta Templates</span>
          <div className="mt-1 text-2xl font-bold text-slate-900">{metaTemplates.length}</div>
          <span className="text-[11px] text-emerald-600 font-medium">
            {metaTemplates.filter((t) => t.enabled).length} enabled
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Configured Names</span>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {metaTemplates.filter((t) => Boolean(t.templateName?.trim())).length}
          </div>
          <span className="text-[11px] text-slate-500">
            {metaTemplates.filter((t) => !t.templateName?.trim()).length} missing name
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">WhatsApp Flows</span>
          <div className="mt-1 text-2xl font-bold text-slate-900">{rows.length}</div>
          <span className="text-[11px] text-slate-500">Flow rows</span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Active Flows</span>
          <div className="mt-1 text-2xl font-bold text-emerald-700">
            {rows.filter((r) => Boolean(r.typeKey && r.value?.trim())).length}
          </div>
          <span className="text-[11px] text-slate-500">With Flow ID set</span>
        </div>
      </div>

      {/* Meta Templates (/whatsapp/send_meta_templet) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">WhatsApp Meta Templates</h3>
              <p className="text-xs text-slate-500">
                Manage approved Meta template names, enable/disable triggers, and test-send via /whatsapp/send_meta_templet
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadMetaTemplates}
            disabled={loadingMeta}
            className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            title="Reload Templates"
          >
            <RefreshCw className={`w-4 h-4 ${loadingMeta ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {loadingMeta ? (
            <div className="py-6 text-center text-sm text-slate-500">Loading Meta templates...</div>
          ) : failedMeta ? (
            <LoadFailed what="The WhatsApp templates" onRetry={() => void loadMetaTemplates()} />
          ) : (
            <form onSubmit={handleSaveMetaTemplates} className="space-y-4">
              <div className="space-y-2.5">
                {metaTemplates.map((tpl) => (
                  <div
                    key={tpl.key}
                    className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70"
                  >
                    <div className="md:col-span-4">
                      <div className="text-xs font-bold text-slate-800">{tpl.label}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{tpl.variablesHint}</div>
                    </div>

                    <div className="md:col-span-5">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Meta Template Name
                      </label>
                      <input
                        type="text"
                        value={tpl.templateName}
                        placeholder={tpl.defaultTemplateName}
                        onChange={(e) =>
                          setMetaTemplates((prev) =>
                            prev.map((item) =>
                              item.key === tpl.key ? { ...item, templateName: e.target.value } : item,
                            ),
                          )
                        }
                        className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white font-mono focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                    </div>

                    <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-3 pt-1 md:pt-4">
                      {tpl.minutes != null && (
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                          <input
                            type="number"
                            min={5}
                            max={1440}
                            aria-label={`${tpl.label}: minutes before`}
                            value={tpl.minutes}
                            onChange={(e) => setMetaTemplates((prev) => prev.map((item) => (item.key === tpl.key ? { ...item, minutes: Number(e.target.value) } : item)))}
                            className="w-16 px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                          />
                          min before
                        </label>
                      )}
                      <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={tpl.enabled}
                          onChange={(e) =>
                            setMetaTemplates((prev) =>
                              prev.map((item) =>
                                item.key === tpl.key ? { ...item, enabled: e.target.checked } : item,
                              ),
                            )
                          }
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span>{tpl.enabled ? 'Active' : 'Paused'}</span>
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={savingMeta}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition-colors disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingMeta ? 'Saving...' : 'Save Meta Templates'}
                </button>
              </div>
            </form>
          )}

          {/* Test Meta Template Send */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="text-xs font-bold text-slate-800">Test Meta Template Send</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Template</label>
                <select
                  value={testTemplateKey}
                  onChange={(e) => setTestTemplateKey(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {metaTemplates.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label} ({t.templateName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Recipient Mobile (10 digits)
                </label>
                <input
                  type="text"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <button
                type="button"
                disabled={testingMeta}
                onClick={handleTestMetaTemplate}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {testingMeta ? 'Sending...' : 'Send Test'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">WhatsApp Flow Configurations</h3>
            <p className="text-xs text-slate-500">
              Link automated WhatsApp bot interactive flow IDs for customer lifecycle messaging
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadFlows}
          disabled={loading}
          className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Main card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        {loading ? (
          <div className="p-12 text-center">
            <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm text-slate-600 font-medium">Loading WhatsApp flows...</p>
          </div>
        ) : failed ? (
          <LoadFailed what="The WhatsApp flows" onRetry={() => void loadFlows()} />
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-3">
              {rows.map((row) => {
                const opt = FLOW_OPTIONS.find((o) => o.key === row.typeKey)
                return (
                  <div
                    key={row.id}
                    className="flex flex-col sm:flex-row sm:items-center gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200"
                  >
                    <div className="w-full sm:w-1/2">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Flow Type</label>
                      <select
                        value={row.typeKey}
                        onChange={(e) =>
                          setRows(rows.map((r) => (r.id === row.id ? { ...r, typeKey: e.target.value } : r)))
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      >
                        {FLOW_OPTIONS.map((o) => (
                          <option key={o.key} value={o.key}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="w-full sm:flex-1">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Flow ID</label>
                      <input
                        type="text"
                        placeholder={opt?.placeholder || 'e.g. 1742814359026'}
                        value={row.value}
                        onChange={(e) =>
                          setRows(rows.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r)))
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-mono"
                      />
                    </div>

                    <div className="sm:pt-5 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(row.id)}
                        className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                        title="Remove Flow"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Another Flow ID
              </button>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition-colors disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Flow Configurations'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
