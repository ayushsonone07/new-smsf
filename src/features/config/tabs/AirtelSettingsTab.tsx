import { useEffect, useRef, useState } from 'react'
import {
  PhoneOutgoing,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Upload,
  FileAudio,
  Sliders,
  Clock,
  Power,
  Save,
  Plus,
  Pencil,
  Trash2,
  Zap,
  Check,
  ArrowLeft,
  X,
  ChevronDown,
} from 'lucide-react'
import {
  getAirtelObdConfig,
  updateAirtelObdConfig,
  uploadAirtelObdAudio,
  type AirtelObdConfig,
  type AirtelPurposeAudioRule,
} from '../../../api/voice-campaign.api'
import { prepareAirtelWavFile } from '../../../utils/wavConverter'
import { initiateAirtelClickToCall, useAirtelCallCooldown } from '../../../api/airtel.api'
import { getCurrentPhoneNumber } from '../../../app/auth/session'
import { LoadFailed } from './TabState'
import { AirtelCampaignLaunchForm } from './AirtelCampaignLaunchForm'
import { CustomerFeedbackTestForm } from './CustomerFeedbackTestForm'

interface AirtelSettingsTabProps {
  onNotify?: (msg: string, type?: 'success' | 'error') => void
  onBack?: () => void
}

/** Only written when the admin presses Reset Defaults; never shown as if it was saved. */
const DEFAULT_PURPOSE_RULES: AirtelPurposeAudioRule[] = [
  {
    id: 'rule-ticket-created',
    eventKey: 'TICKET_CREATED',
    label: 'Ticket Creation',
    source: 'HELP_CENTER',
    enabled: true,
    mode: 'DTMF',
    allowedInput: '1,2',
    cooldownMinutes: 10,
    audioUrl: '',
  },
  {
    id: 'rule-ticket-status',
    eventKey: 'TICKET_STATUS_UPDATED',
    label: 'Ticket Status Update',
    source: 'HELP_CENTER',
    enabled: false,
    mode: 'AUDIO',
    allowedInput: '1,2',
    cooldownMinutes: 2,
    audioUrl: '',
  },
  {
    id: 'rule-sop-update',
    eventKey: 'SOP_SUB_SERVICE_COMPLETE',
    label: 'SOP Update',
    source: 'SMSB',
    enabled: false,
    mode: 'AUDIO',
    allowedInput: '1,2',
    cooldownMinutes: 10,
    audioUrl: '',
  },
  {
    id: 'rule-main-status',
    eventKey: 'DEPARTMENT_MAIN_STATUS_COMPLETE',
    label: 'Main Status Update',
    source: 'SMSB',
    enabled: false,
    mode: 'AUDIO',
    allowedInput: '1,2',
    cooldownMinutes: 10,
    audioUrl: '',
  },
  {
    id: 'rule-customer-feedback',
    eventKey: 'CUSTOMER_FEEDBACK',
    label: 'Customer Feedback',
    source: 'CUSTOM',
    enabled: false,
    mode: 'DTMF',
    allowedInput: '1,2',
    cooldownMinutes: 10,
    audioUrl: '',
  },
]

function normalizePurposeRules(rules: AirtelPurposeAudioRule[]): AirtelPurposeAudioRule[] {
  const hasCustomerFeedback = rules.some(
    (rule) => rule.eventKey.trim().toUpperCase() === 'CUSTOMER_FEEDBACK',
  )
  if (hasCustomerFeedback) return rules

  return rules.map((rule) => (
    rule.eventKey.trim().toUpperCase() === 'FEEDBACK_CALLS'
      ? {
          ...rule,
          id: 'rule-customer-feedback',
          eventKey: 'CUSTOMER_FEEDBACK',
          label: 'Customer Feedback',
          cooldownMinutes: rule.cooldownMinutes || 10,
        }
      : rule
  ))
}

const RETENTION_DAYS = 60

function resolveUploadTimestamp(audioUploadedAt?: string, audioUrl?: string): Date | null {
  if (audioUploadedAt) {
    const parsed = new Date(audioUploadedAt)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  if (audioUrl) {
    const match = audioUrl.match(/\/(\d{2})-(\d{2})-(\d{4})\//)
    if (match) {
      const [, dd, mm, yyyy] = match
      const parsed = new Date(`${yyyy}-${mm}-${dd}T00:00:00Z`)
      if (!Number.isNaN(parsed.getTime())) return parsed
    }
  }
  return null
}

function getRetentionStatus(audioUploadedAt?: string, audioUrl?: string) {
  const uploadedDate = resolveUploadTimestamp(audioUploadedAt, audioUrl)
  if (!uploadedDate) {
    return {
      tone: 'neutral' as const,
      label: 'Upload date unknown — Airtel keeps prompt URLs for ~60 days',
    }
  }
  const diffDays = Math.floor((Date.now() - uploadedDate.getTime()) / (1000 * 60 * 60 * 24))
  if (diffDays < 0) {
    return {
      tone: 'good' as const,
      label: `Prompt date ${uploadedDate.toLocaleDateString()} · Valid (${RETENTION_DAYS}-day Airtel TTL)`,
    }
  }
  const daysLeft = RETENTION_DAYS - diffDays
  if (daysLeft <= 0) {
    return {
      tone: 'expired' as const,
      label: `Uploaded ${diffDays}d ago — Expired (>60 days). Re-upload .wav now`,
    }
  }
  if (daysLeft <= 10) {
    return {
      tone: 'warning' as const,
      label: `Expiring soon: ~${daysLeft} day${daysLeft === 1 ? '' : 's'} left of 60 days`,
    }
  }
  return {
    tone: 'good' as const,
    label: `Uploaded ${uploadedDate.toLocaleDateString()} · ~${daysLeft} days left (60-day TTL)`,
  }
}

export function AirtelSettingsTab({ onNotify, onBack }: AirtelSettingsTabProps) {
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  const [enabled, setEnabled] = useState(true)
  const [dtmfEnabled, setDtmfEnabled] = useState(true)
  const [defaultAudioUrl, setDefaultAudioUrl] = useState('')
  const [configuredAudioUrl, setConfiguredAudioUrl] = useState('')
  const [defaultAudioFileName, setDefaultAudioFileName] = useState('')
  const [audioUploadedAt, setAudioUploadedAt] = useState<string | undefined>(undefined)
  const [allowedInput, setAllowedInput] = useState('1,2')
  const [cooldownMinutes, setCooldownMinutes] = useState(2)
  const [testFromPhone, setTestFromPhone] = useState(() => getCurrentPhoneNumber() || '')
  const [testToPhone, setTestToPhone] = useState('')
  const [testingC2C, setTestingC2C] = useState(false)
  const [testC2CResult, setTestC2CResult] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const c2cCooldownSeconds = useAirtelCallCooldown()
  const [updatedBy, setUpdatedBy] = useState<string | undefined>(undefined)
  const [updatedAt, setUpdatedAt] = useState<string | undefined>(undefined)

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [saveMsg, setSaveMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Purpose-wise Audio Rules (synced with backend AirtelObdConfig.purposeRules)
  const [purposeRules, setPurposeRules] = useState<AirtelPurposeAudioRule[]>([])
  const [defaultConfigExpanded, setDefaultConfigExpanded] = useState(false)
  const [manualConfigExpanded, setManualConfigExpanded] = useState(false)
  const [testCallsExpanded, setTestCallsExpanded] = useState(false)
  const [selectedTestObdRuleId, setSelectedTestObdRuleId] = useState('')
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null)
  const [testRuleId, setTestRuleId] = useState<string | null>(null)
  const [uploadingRuleId, setUploadingRuleId] = useState<string | null>(null)
  const [showAddRule, setShowAddRule] = useState(false)
  const [newRuleLabel, setNewRuleLabel] = useState('')
  const [newRuleKey, setNewRuleKey] = useState('')
  const [newRuleSource, setNewRuleSource] = useState('CUSTOM')
  const [newRuleMode, setNewRuleMode] = useState<'DTMF' | 'AUDIO'>('DTMF')
  const [newRuleAllowedInput, setNewRuleAllowedInput] = useState('1,2')
  const [newRuleCooldown, setNewRuleCooldown] = useState(10)
  const [newRuleAudioUrl, setNewRuleAudioUrl] = useState('')
  const [newRuleAudioFileName, setNewRuleAudioFileName] = useState('')
  const [newRuleUploading, setNewRuleUploading] = useState(false)

  async function persistPurposeRules(nextRules: AirtelPurposeAudioRule[], successToast?: string) {
    setPurposeRules(nextRules)
    try {
      const updated = await updateAirtelObdConfig({ purposeRules: nextRules })
      applyConfig(updated)
      if (successToast) onNotify?.(successToast, 'success')
    } catch (err: any) {
      const msg = err?.message || 'Failed to save purpose rule to backend'
      setErrorMsg(msg)
      onNotify?.(msg, 'error')
    }
  }

  function updatePurposeRule(id: string, patch: Partial<AirtelPurposeAudioRule>) {
    setPurposeRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  function handleTogglePurposeRule(rule: AirtelPurposeAudioRule) {
    const nextEnabled = !rule.enabled
    const nextRules = purposeRules.map((r) =>
      r.id === rule.id ? { ...r, enabled: nextEnabled } : r,
    )
    void persistPurposeRules(
      nextRules,
      `${rule.label} ${nextEnabled ? 'activated' : 'deactivated'}`,
    )
  }

  function handleDeletePurposeRule(id: string) {
    const target = purposeRules.find((r) => r.id === id)
    const nextRules = purposeRules.filter((r) => r.id !== id)
    if (editingRuleId === id) setEditingRuleId(null)
    void persistPurposeRules(
      nextRules,
      target ? `Removed "${target.label}" purpose rule` : undefined,
    )
  }

  function handleAddPurposeRule() {
    const label = newRuleLabel.trim()
    if (!label) {
      setErrorMsg('Please enter a purpose name (e.g. Payment Reminder).')
      return
    }
    const generatedKey = (newRuleKey.trim() || label)
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
    if (!generatedKey) {
      setErrorMsg('Please enter a valid event key.')
      return
    }
    if (purposeRules.some((r) => r.eventKey === generatedKey)) {
      setErrorMsg(`Purpose key "${generatedKey}" already exists.`)
      return
    }
    const rule: AirtelPurposeAudioRule = {
      id: `rule-${Date.now()}`,
      eventKey: generatedKey,
      label,
      source: newRuleSource.trim() || 'CUSTOM',
      enabled: true,
      mode: newRuleMode,
      allowedInput: newRuleAllowedInput.trim() || '1,2',
      cooldownMinutes: Math.max(0, Number(newRuleCooldown) || 0),
      audioUrl: newRuleAudioUrl.trim(),
      audioFileName: newRuleAudioFileName || undefined,
    }
    const nextRules = [...purposeRules, rule]
    setNewRuleLabel('')
    setNewRuleKey('')
    setNewRuleSource('CUSTOM')
    setNewRuleMode('DTMF')
    setNewRuleAllowedInput('1,2')
    setNewRuleCooldown(10)
    setNewRuleAudioUrl('')
    setNewRuleAudioFileName('')
    setShowAddRule(false)
    setErrorMsg(null)
    void persistPurposeRules(nextRules, `Added "${label}" purpose audio rule`)
  }

  async function handleRuleWavUpload(ruleId: string, e: React.ChangeEvent<HTMLInputElement>) {
    const rawFile = e.target.files?.[0]
    e.target.value = ''
    if (!rawFile) return
    setUploadingRuleId(ruleId)
    setErrorMsg(null)
    try {
      const { file: preparedFile, converted } = await prepareAirtelWavFile(rawFile)
      const res = await uploadAirtelObdAudio(preparedFile, false)
      const nextRules = purposeRules.map((r) =>
        r.id === ruleId
          ? {
              ...r,
              audioUrl: res.audioUrl,
              audioFileName: res.fileName || preparedFile.name,
              audioUploadedAt: res.uploadedAt || new Date().toISOString(),
            }
          : r,
      )
      await persistPurposeRules(
        nextRules,
        converted
          ? `Converted "${rawFile.name}" to 8kHz mono PCM .wav, uploaded & saved!`
          : `Uploaded "${preparedFile.name}" & saved!`,
      )
    } catch (err: any) {
      const msg = err?.message || 'Failed to upload .wav to Airtel'
      setErrorMsg(msg)
      onNotify?.(msg, 'error')
    } finally {
      setUploadingRuleId(null)
    }
  }

  function handleRemoveRuleAudio(ruleId: string) {
    const nextRules = purposeRules.map((r) =>
      r.id === ruleId
        ? { ...r, audioUrl: '', audioFileName: undefined, audioUploadedAt: undefined }
        : r,
    )
    void persistPurposeRules(nextRules, 'Removed uploaded audio URL for this purpose')
  }

  async function handleNewRuleWavUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const rawFile = e.target.files?.[0]
    e.target.value = ''
    if (!rawFile) return
    setNewRuleUploading(true)
    setErrorMsg(null)
    try {
      const { file: preparedFile, converted } = await prepareAirtelWavFile(rawFile)
      const res = await uploadAirtelObdAudio(preparedFile, false)
      setNewRuleAudioUrl(res.audioUrl)
      setNewRuleAudioFileName(res.fileName || preparedFile.name)
      onNotify?.(
        converted
          ? `Converted "${rawFile.name}" to 8kHz mono PCM .wav and uploaded to Airtel!`
          : `Uploaded "${preparedFile.name}" to Airtel!`,
        'success',
      )
    } catch (err: any) {
      const msg = err?.message || 'Failed to upload .wav to Airtel'
      setErrorMsg(msg)
      onNotify?.(msg, 'error')
    } finally {
      setNewRuleUploading(false)
    }
  }

  useEffect(() => {
    void loadConfig()
  }, [])

  async function loadConfig() {
    setLoading(true)
    setErrorMsg(null)
    setSaveMsg(null)
    try {
      const cfg = await getAirtelObdConfig()
      setFailed(false)
      applyConfig(cfg)
    } catch (err: any) {
      setFailed(true)
      const msg = err?.message || 'Failed to load Airtel OBD configuration'
      setErrorMsg(msg)
      onNotify?.(msg, 'error')
    } finally {
      setLoading(false)
    }
  }

  function applyConfig(cfg: AirtelObdConfig) {
    setEnabled(cfg.enabled ?? true)
    setDtmfEnabled(cfg.dtmfEnabled ?? true)
    setDefaultAudioUrl(cfg.defaultAudioUrl || '')
    setConfiguredAudioUrl(cfg.defaultAudioUrl || '')
    setDefaultAudioFileName(cfg.defaultAudioFileName || '')
    setAudioUploadedAt(cfg.audioUploadedAt)
    setAllowedInput(cfg.allowedInput || '1,2')
    setCooldownMinutes(cfg.cooldownMinutes ?? 2)
    setPurposeRules(Array.isArray(cfg.purposeRules) ? normalizePurposeRules(cfg.purposeRules) : [])
    setUpdatedBy(cfg.updatedBy)
    setUpdatedAt(cfg.updatedAt)
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setErrorMsg(null)
    setSaveMsg(null)
    const rawFile = e.target.files?.[0] || null
    if (!rawFile) {
      setSelectedFile(null)
      return
    }
    try {
      const { file: preparedFile, converted } = await prepareAirtelWavFile(rawFile)
      setSelectedFile(preparedFile)
      if (converted) {
        setSaveMsg(`Converted "${rawFile.name}" to Airtel 8000 Hz mono 16-bit PCM .wav — ready to upload!`)
      }
    } catch (err: any) {
      setSelectedFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setErrorMsg(err?.message || 'Could not decode audio file')
    }
  }

  function handleClearSelectedFile() {
    setSelectedFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handleRemoveDefaultAudioUrl() {
    setDefaultAudioUrl('')
    setDefaultAudioFileName('')
    setAudioUploadedAt(undefined)
    handleClearSelectedFile()
    setSaveMsg(null)
    onNotify?.('Cleared default audio URL. Upload a new .wav or paste a URL.', 'success')
  }

  async function handleUploadWav() {
    if (!selectedFile) {
      setErrorMsg('Please select a valid .wav or .mp3 audio file first.')
      return
    }
    setUploading(true)
    setErrorMsg(null)
    setSaveMsg(null)
    try {
      const res = await uploadAirtelObdAudio(selectedFile, true)
      const uploadedUrl = res.audioUrl
      const uploadedAt = res.uploadedAt || new Date().toISOString()
      const fileName = res.fileName || selectedFile.name
      setDefaultAudioUrl(uploadedUrl)
      setConfiguredAudioUrl(uploadedUrl)
      setDefaultAudioFileName(fileName)
      setAudioUploadedAt(uploadedAt)
      handleClearSelectedFile()
      const msg = `Uploaded "${fileName}" to Airtel uploadPrompts and updated the active Audio URL!`
      setSaveMsg(msg)
      onNotify?.(msg, 'success')
    } catch (err: any) {
      const msg = err?.message || 'Failed to upload audio prompt to Airtel'
      setErrorMsg(msg)
      onNotify?.(msg, 'error')
    } finally {
      setUploading(false)
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!defaultAudioUrl.trim()) {
      setErrorMsg('Default Trigger Audio URL is required (paste URL or upload a .wav file).')
      return
    }
    setSaving(true)
    setErrorMsg(null)
    setSaveMsg(null)
    try {
      const updated = await updateAirtelObdConfig({
        enabled,
        dtmfEnabled,
        defaultAudioUrl: defaultAudioUrl.trim(),
        defaultAudioFileName: defaultAudioFileName || undefined,
        allowedInput: allowedInput.trim() || '1,2',
        cooldownMinutes: Math.max(0, Number(cooldownMinutes) || 0),
        purposeRules,
      })
      applyConfig(updated)
      const msg = 'Airtel OBD settings saved successfully!'
      setSaveMsg(msg)
      onNotify?.(msg, 'success')
    } catch (err: any) {
      const msg = err?.message || 'Failed to save Airtel OBD configuration'
      setErrorMsg(msg)
      onNotify?.(msg, 'error')
    } finally {
      setSaving(false)
    }
  }

  const retention = getRetentionStatus(audioUploadedAt, defaultAudioUrl)

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              title="Back to Airtel Campaign"
              aria-label="Back to Airtel Campaign"
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 cursor-pointer transition shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <PhoneOutgoing className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 m-0">Airtel OBD Settings</h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <ShieldCheck className="w-3 h-3" />
                SuperAdmin Only
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload 8kHz mono PCM .wav prompts to Airtel, track 60-day URL expiry &amp; configure automated OBD calls
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadConfig()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Reload Settings</span>
        </button>
      </div>

      <AirtelCampaignLaunchForm configuredAudioUrl={configuredAudioUrl} onNotify={onNotify} />

      {/* Main Settings Form */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        {loading ? (
          <div className="py-14 text-center text-slate-500">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
            <p className="text-xs font-medium">Loading Airtel OBD configuration...</p>
          </div>
        ) : failed ? (
          <LoadFailed what="The Airtel settings" onRetry={() => void loadConfig()} />
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
            {saveMsg && (
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{saveMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Service Toggle Card */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  <Power className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-800">Airtel OBD Automated Triggers</div>
                  <div className="text-xs text-slate-500">
                    Master toggle for automated Airtel OBD calls on tickets, SOP &amp; onboarding events
                  </div>
                </div>
              </div>

              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none px-3.5 py-2 rounded-xl bg-white border border-slate-200">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span className={`text-xs font-bold ${enabled ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {enabled ? 'Active' : 'Disabled'}
                </span>
              </label>
            </div>

            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                aria-expanded={defaultConfigExpanded}
                aria-controls="airtel-default-configurations"
                onClick={() => setDefaultConfigExpanded((expanded) => !expanded)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer hover:bg-slate-50 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
              >
                <span className="text-lg sm:text-xl font-extrabold text-slate-900">Default Configurations</span>
                <span className="inline-flex items-center gap-2 text-sm font-bold text-indigo-700">
                  {defaultConfigExpanded ? 'Hide details' : 'Show details'}
                  <ChevronDown
                    aria-hidden="true"
                    strokeWidth={3}
                    className={`h-6 w-6 transition-transform duration-300 ease-in-out ${defaultConfigExpanded ? 'rotate-180' : ''}`}
                  />
                </span>
              </button>
              <div
                id="airtel-default-configurations"
                aria-hidden={!defaultConfigExpanded}
                inert={!defaultConfigExpanded}
                className={`grid transition-[grid-template-rows] duration-300 ease-in-out motion-reduce:transition-none ${defaultConfigExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
              >
                <div className="min-h-0 overflow-hidden">
                  <div className="space-y-4 px-5 pb-5">

            {/* WAV Upload & Audio URL Card */}
            <div className="p-5 rounded-xl border border-slate-200 bg-white space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                  <FileAudio className="w-4 h-4 text-indigo-600" />
                  <span>Airtel Audio Prompt (.wav) &amp; URL</span>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border ${
                    retention.tone === 'expired'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : retention.tone === 'warning'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : retention.tone === 'good'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{retention.label}</span>
                </span>
              </div>

              <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-indigo-950">
                    Push Audio to Airtel (<code className="font-mono">uploadPrompts</code>)
                  </div>
                  <span className="text-[11px] font-mono text-indigo-700 bg-white px-2.5 py-0.5 rounded border border-indigo-200">
                    Auto-converts to 8000 Hz · Mono · 16-bit PCM .wav
                  </span>
                </div>

                <p className="text-xs text-indigo-900/80 m-0">
                  Airtel expires uploaded prompt URLs after 60 days. Upload your .wav or .mp3 file here anytime to generate a fresh Airtel Audio URL.
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".wav,.mp3,audio/*"
                    onChange={handleFileSelect}
                    className="flex-1 text-xs text-slate-700 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-indigo-200 file:text-xs file:font-semibold file:bg-white file:text-indigo-700 hover:file:bg-indigo-50 cursor-pointer"
                  />
                  <button
                    type="button"
                    disabled={!selectedFile}
                    onClick={handleClearSelectedFile}
                    title="Remove selected file"
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed text-rose-600 text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Remove File</span>
                  </button>
                  <button
                    type="button"
                    disabled={!selectedFile || uploading}
                    onClick={handleUploadWav}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer shrink-0"
                  >
                    {uploading ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{uploading ? 'Uploading...' : 'Upload & Apply URL'}</span>
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5 gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Active Default Trigger Audio URL *
                  </label>
                  <div className="flex items-center gap-3">
                    {defaultAudioFileName && (
                      <span className="text-xs font-mono text-slate-500">
                        File: {defaultAudioFileName}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={!defaultAudioUrl && !defaultAudioFileName}
                      onClick={handleRemoveDefaultAudioUrl}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-semibold text-rose-600 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove File / URL</span>
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={defaultAudioUrl}
                  onChange={(e) => setDefaultAudioUrl(e.target.value)}
                  placeholder="https://openapi.airtel.in/gateway/airtel-xchange/assets/..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Calling Mode & Cooldown Card */}
            <div className="p-5 rounded-xl border border-slate-200 bg-white space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <Sliders className="w-4 h-4 text-indigo-600" />
                <span>Default Trigger Mode &amp; Cooldown</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Trigger Mode
                  </label>
                  <select
                    value={dtmfEnabled ? 'DTMF' : 'AUDIO'}
                    onChange={(e) => setDtmfEnabled(e.target.value === 'DTMF')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="DTMF">DTMF (1/2 Input)</option>
                    <option value="AUDIO">Plain Audio</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Allowed DTMF Digits
                  </label>
                  <input
                    type="text"
                    value={allowedInput}
                    disabled={!dtmfEnabled}
                    onChange={(e) => setAllowedInput(e.target.value)}
                    placeholder="1,2"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Cooldown (minutes)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={cooldownMinutes}
                    onChange={(e) => setCooldownMinutes(Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>
            </div>

                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                aria-expanded={manualConfigExpanded}
                aria-controls="airtel-manual-configurations"
                onClick={() => setManualConfigExpanded((expanded) => !expanded)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer hover:bg-slate-50 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
              >
                <span className="text-lg sm:text-xl font-extrabold text-slate-900">Manual Configurations</span>
                <span className="inline-flex items-center gap-2 text-sm font-bold text-indigo-700">
                  {manualConfigExpanded ? 'Hide details' : 'Show details'}
                  <ChevronDown
                    aria-hidden="true"
                    strokeWidth={3}
                    className={`h-6 w-6 transition-transform duration-300 ease-in-out ${manualConfigExpanded ? 'rotate-180' : ''}`}
                  />
                </span>
              </button>
              <div
                id="airtel-manual-configurations"
                aria-hidden={!manualConfigExpanded}
                inert={!manualConfigExpanded}
                className={`grid transition-[grid-template-rows] duration-300 ease-in-out motion-reduce:transition-none ${manualConfigExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
              >
                <div className="min-h-0 overflow-hidden">
                  <div className="p-5">

            {/* Purpose-wise Audio Rules */}
            <div className="p-5 rounded-xl border border-slate-200 bg-white space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                    <Zap className="w-4 h-4 text-indigo-600" />
                    <span>Purpose-wise Audio Triggers ({purposeRules.length})</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 m-0">
                    Assign different Airtel .wav audios for Ticket Creation, Ticket Status Update, SOP Update, Main Status Update &amp; Customer Feedback.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void persistPurposeRules(DEFAULT_PURPOSE_RULES, 'Reset purpose rules to defaults')}
                    className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    Reset Defaults
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddRule((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showAddRule ? 'Cancel' : 'Add Purpose'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-4">
              {/* Add New Purpose Form */}
              {showAddRule && (
                <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-3">
                  <div className="text-xs font-bold text-indigo-950">Add New Purpose Audio Rule</div>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Purpose Name *
                      </label>
                      <input
                        type="text"
                        value={newRuleLabel}
                        onChange={(e) => setNewRuleLabel(e.target.value)}
                        placeholder="e.g. Payment Reminder"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Event Key (Optional)
                      </label>
                      <input
                        type="text"
                        value={newRuleKey}
                        onChange={(e) => setNewRuleKey(e.target.value)}
                        placeholder="Auto from name"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Mode
                      </label>
                      <select
                        value={newRuleMode}
                        onChange={(e) => setNewRuleMode(e.target.value as 'DTMF' | 'AUDIO')}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      >
                        <option value="DTMF">DTMF (1/2 Input)</option>
                        <option value="AUDIO">Plain Audio</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Cooldown (min)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={newRuleCooldown}
                        onChange={(e) => setNewRuleCooldown(Number(e.target.value) || 0)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                    <div className="md:col-span-2">
                      <div className="flex items-center justify-between mb-1 gap-2">
                        <label className="block text-[11px] font-semibold text-slate-600">
                          Purpose Audio URL (leave blank to use Global Default)
                        </label>
                        <div className="flex items-center gap-2 shrink-0">
                          <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-[11px] font-semibold text-indigo-700 cursor-pointer whitespace-nowrap">
                            {newRuleUploading ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                            <span>{newRuleUploading ? 'Uploading...' : 'Upload .wav'}</span>
                            <input
                              type="file"
                              accept=".wav,.mp3,audio/*"
                              disabled={newRuleUploading}
                              onChange={handleNewRuleWavUpload}
                              className="hidden"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={!newRuleAudioUrl && !newRuleAudioFileName}
                            onClick={() => {
                              setNewRuleAudioUrl('')
                              setNewRuleAudioFileName('')
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-semibold text-rose-600 cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove File</span>
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={newRuleAudioUrl}
                        onChange={(e) => setNewRuleAudioUrl(e.target.value)}
                        placeholder="https://openapi.airtel.in/..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-white"
                      />
                    </div>

                    <div className="flex items-center gap-2 justify-end">
                      {newRuleMode === 'DTMF' && (
                        <input
                          type="text"
                          value={newRuleAllowedInput}
                          onChange={(e) => setNewRuleAllowedInput(e.target.value)}
                          placeholder="Digits: 1,2"
                          className="w-24 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                        />
                      )}
                      <button
                        type="button"
                        onClick={handleAddPurposeRule}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Rule</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Purpose Rules List */}
              {purposeRules.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  No purpose audio rules configured. Click <strong>Add Purpose</strong> to create one.
                </div>
              ) : (
                <div className="space-y-3">
                  {purposeRules.map((rule) => {
                    const isEditing = editingRuleId === rule.id
                    const isCustomerFeedback = rule.eventKey.trim().toUpperCase() === 'CUSTOMER_FEEDBACK'
                    const isTesting = testRuleId === rule.id
                    const ruleRetention = rule.audioUrl
                      ? getRetentionStatus(rule.audioUploadedAt, rule.audioUrl)
                      : null

                    return (
                      <div
                        key={rule.id}
                        className={`rounded-xl border p-4 transition ${
                          rule.enabled
                            ? 'border-emerald-200 bg-emerald-50/20'
                            : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-slate-800">{rule.label}</span>
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[11px] text-slate-600">
                                {rule.eventKey}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                                {rule.mode === 'DTMF' ? `DTMF (${rule.allowedInput || '1,2'})` : 'Plain Audio'}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                Cooldown: {rule.cooldownMinutes}m
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <FileAudio className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              {rule.audioUrl ? (
                                <span className="font-mono text-slate-700 truncate max-w-xl" title={rule.audioUrl}>
                                  {rule.audioFileName ? `${rule.audioFileName} — ` : ''}
                                  {rule.audioUrl}
                                </span>
                              ) : (
                                <span className="italic text-slate-400">
                                  Using Global Default Trigger Audio URL
                                </span>
                              )}
                              {ruleRetention && (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                    ruleRetention.tone === 'expired'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : ruleRetention.tone === 'warning'
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}
                                >
                                  {ruleRetention.label}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {isCustomerFeedback && (
                              <button
                                type="button"
                                aria-expanded={isTesting}
                                onClick={() => setTestRuleId(isTesting ? null : rule.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 cursor-pointer"
                              >
                                <PhoneOutgoing className="w-3.5 h-3.5" />
                                {isTesting ? 'Hide Test' : 'Test Call'}
                              </button>
                            )}
                            {/* Active/Deactive Toggle */}
                            <button
                              type="button"
                              onClick={() => handleTogglePurposeRule(rule)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                                rule.enabled
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                                  : 'bg-white hover:bg-slate-100 text-slate-600 border-slate-300'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                              <span>{rule.enabled ? 'Active' : 'Inactive'}</span>
                            </button>

                            {/* Edit Toggle */}
                            <button
                              type="button"
                              onClick={() => setEditingRuleId(isEditing ? null : rule.id)}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                                isEditing
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {isEditing ? <Check className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                              <span>{isEditing ? 'Done' : 'Edit'}</span>
                            </button>

                            {/* Delete */}
                            <button
                              type="button"
                              onClick={() => handleDeletePurposeRule(rule.id)}
                              title="Delete purpose rule"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isCustomerFeedback && (
                          <CustomerFeedbackTestForm
                            open={isTesting}
                            rule={rule}
                            defaultAudioUrl={defaultAudioUrl}
                            defaultAllowedInput={allowedInput}
                          />
                        )}

                        {/* Inline Edit Panel */}
                        {isEditing && (
                          <div className="mt-4 pt-4 border-t border-slate-200/80 grid grid-cols-1 md:grid-cols-4 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Purpose Name
                              </label>
                              <input
                                type="text"
                                value={rule.label}
                                onChange={(e) => updatePurposeRule(rule.id, { label: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Event Key
                              </label>
                              <input
                                type="text"
                                value={rule.eventKey}
                                onChange={(e) =>
                                  updatePurposeRule(rule.id, {
                                    eventKey: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_'),
                                  })
                                }
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Mode
                              </label>
                              <select
                                value={rule.mode}
                                onChange={(e) =>
                                  updatePurposeRule(rule.id, { mode: e.target.value as 'DTMF' | 'AUDIO' })
                                }
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                              >
                                <option value="DTMF">DTMF (1/2 Input)</option>
                                <option value="AUDIO">Plain Audio</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Cooldown (min)
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={rule.cooldownMinutes}
                                onChange={(e) =>
                                  updatePurposeRule(rule.id, { cooldownMinutes: Number(e.target.value) || 0 })
                                }
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                              />
                            </div>

                            <div className="md:col-span-3">
                              <div className="flex items-center justify-between mb-1 gap-2">
                                <label className="block text-[11px] font-semibold text-slate-600">
                                  Purpose-specific Airtel Audio URL (optional — falls back to global default)
                                </label>
                                <div className="flex items-center gap-2 shrink-0">
                                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-[11px] font-semibold text-indigo-600 cursor-pointer whitespace-nowrap">
                                    {uploadingRuleId === rule.id ? (
                                      <RefreshCw className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Upload className="w-3 h-3" />
                                    )}
                                    <span>{uploadingRuleId === rule.id ? 'Uploading...' : 'Upload .wav'}</span>
                                    <input
                                      type="file"
                                      accept=".wav,.mp3,audio/*"
                                      disabled={uploadingRuleId === rule.id}
                                      onChange={(e) => void handleRuleWavUpload(rule.id, e)}
                                      className="hidden"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    disabled={!rule.audioUrl && !rule.audioFileName}
                                    onClick={() => handleRemoveRuleAudio(rule.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-semibold text-rose-600 cursor-pointer whitespace-nowrap"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Remove File</span>
                                  </button>
                                </div>
                              </div>
                              <input
                                type="text"
                                value={rule.audioUrl}
                                onChange={(e) => updatePurposeRule(rule.id, { audioUrl: e.target.value })}
                                placeholder="https://openapi.airtel.in/..."
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-white"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Allowed DTMF Digits
                              </label>
                              <input
                                type="text"
                                disabled={rule.mode !== 'DTMF'}
                                value={rule.allowedInput}
                                onChange={(e) => updatePurposeRule(rule.id, { allowedInput: e.target.value })}
                                placeholder="1,2"
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white disabled:bg-slate-100 disabled:text-slate-400"
                              />
                            </div>

                            <div className="md:col-span-4 flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setEditingRuleId(null)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition"
                              >
                                <ArrowLeft className="w-3.5 h-3.5" />
                                <span>Back</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
                </div>
                </div>
              </div>
            </div>
              </div>
            </section>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="text-xs text-slate-400">
                {updatedBy || updatedAt ? (
                  <>
                    Last updated{updatedBy ? ` by ${updatedBy}` : ''}
                    {updatedAt ? ` on ${new Date(updatedAt).toLocaleString()}` : ''}
                  </>
                ) : (
                  'Changes apply immediately to automated Airtel OBD triggers.'
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Settings'}</span>
              </button>
            </div>
          </form>
        )}

        <section className="mt-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            aria-expanded={testCallsExpanded}
            aria-controls="airtel-test-calls"
            onClick={() => setTestCallsExpanded((expanded) => !expanded)}
            className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer hover:bg-slate-50 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
          >
            <span className="text-lg sm:text-xl font-extrabold text-slate-900">Test Calls</span>
            <span className="inline-flex items-center gap-2 text-sm font-bold text-indigo-700">
              {testCallsExpanded ? 'Hide details' : 'Show details'}
              <ChevronDown
                aria-hidden="true"
                strokeWidth={3}
                className={`h-6 w-6 transition-transform duration-300 ease-in-out ${testCallsExpanded ? 'rotate-180' : ''}`}
              />
            </span>
          </button>
          <div
            id="airtel-test-calls"
            aria-hidden={!testCallsExpanded}
            inert={!testCallsExpanded}
            className={`grid transition-[grid-template-rows] duration-300 ease-in-out motion-reduce:transition-none ${testCallsExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="space-y-5 px-5 pb-5">
                {/* 1. Click-to-Call Test */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                      <PhoneOutgoing className="w-4 h-4 text-indigo-600" />
                      <span>Click-to-Call Test</span>
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Trigger a live Airtel Click-to-Call between an Agent phone and a Customer phone.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Agent Phone (From)
                      </label>
                      <input
                        type="text"
                        value={testFromPhone}
                        onChange={(e) => setTestFromPhone(e.target.value)}
                        placeholder="10-digit agent mobile"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Customer Phone (To)
                      </label>
                      <input
                        type="text"
                        value={testToPhone}
                        onChange={(e) => setTestToPhone(e.target.value)}
                        placeholder="10-digit customer mobile"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={testingC2C || c2cCooldownSeconds > 0}
                      onClick={async () => {
                        const fromDigits = testFromPhone.replace(/\D/g, '').slice(-10)
                        const toDigits = testToPhone.replace(/\D/g, '').slice(-10)
                        if (!/^\d{10}$/.test(fromDigits) || !/^\d{10}$/.test(toDigits)) {
                          setTestC2CResult({
                            type: 'error',
                            message: 'Please enter valid 10-digit Agent and Customer phone numbers.',
                          })
                          return
                        }
                        setTestingC2C(true)
                        setTestC2CResult(null)
                        try {
                          const res = await initiateAirtelClickToCall(toDigits, {
                            contextType: 'DEPARTMENT',
                            fromNumberOverride: fromDigits,
                            customerName: 'Click-to-Call Test',
                          })
                          if (res?.success === false) {
                            throw new Error(res.message || 'Airtel rejected the test call.')
                          }
                          setTestC2CResult({
                            type: 'success',
                            message: res?.message || `Call initiated from ${fromDigits} to ${toDigits}.`,
                          })
                        } catch (err: any) {
                          setTestC2CResult({
                            type: 'error',
                            message: err?.message || 'Failed to initiate test call.',
                          })
                        } finally {
                          setTestingC2C(false)
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      <PhoneOutgoing className="w-3.5 h-3.5" />
                      <span>
                        {testingC2C
                          ? 'Calling...'
                          : c2cCooldownSeconds > 0
                            ? `Wait ${c2cCooldownSeconds}s`
                            : 'Send Test Call'}
                      </span>
                    </button>
                  </div>

                  {testC2CResult ? (
                    <div
                      className={`rounded-xl border px-3 py-2 text-xs ${
                        testC2CResult.type === 'success'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      {testC2CResult.message}
                    </div>
                  ) : null}
                </div>

                {/* 2. Airtel OBD Test */}
                {(() => {
                  const dtmfRules = purposeRules.filter((r) => r.mode === 'DTMF')
                  const selectedObdRule =
                    dtmfRules.find((r) => r.id === selectedTestObdRuleId) ?? dtmfRules[0]
                  if (!selectedObdRule) return null
                  return (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                            <FileAudio className="w-4 h-4 text-indigo-600" />
                            <span>Airtel OBD Test</span>
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Launch a test Airtel OBD feedback/DTMF call and watch live webhook responses.
                          </p>
                        </div>
                        {dtmfRules.length > 1 ? (
                          <select
                            value={selectedObdRule.id}
                            onChange={(e) => setSelectedTestObdRuleId(e.target.value)}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                          >
                            {dtmfRules.map((rule) => (
                              <option key={rule.id} value={rule.id}>
                                {rule.label || rule.eventKey}
                              </option>
                            ))}
                          </select>
                        ) : null}
                      </div>

                      <CustomerFeedbackTestForm
                        open={testCallsExpanded}
                        rule={selectedObdRule}
                        defaultAudioUrl={defaultAudioUrl}
                        defaultAllowedInput={allowedInput}
                      />
                    </div>
                  )
                })()}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
