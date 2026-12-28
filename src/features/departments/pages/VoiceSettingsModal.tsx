import React, { useState, useEffect } from 'react'
import {
  X,
  PhoneCall,
  ShieldCheck,
  Key,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Send,
  Eye,
  EyeOff,
  Globe,
  Sliders,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react'
import {
  getVoiceConfig,
  updateVoiceConfig,
  sendTestVoiceCall,
  type VoiceConfig,
  type VoiceEventRule,
} from '../../../api/voice-campaign.api'
import './VoiceSettingsModal.css'

const DEFAULT_EVENT_RULES: VoiceEventRule[] = [
  { eventKey: 'TICKET_CREATED', label: 'Ticket Creation', source: 'HELP_CENTER', enabled: true, campaignPrefix: 'TKT_CREATE_', voiceFileId: '', callingNumber: '', builtIn: true, cooldownMinutes: 10 },
  { eventKey: 'TICKET_STATUS_UPDATED', label: 'Ticket Status Update', source: 'HELP_CENTER', enabled: false, campaignPrefix: 'TKT_STATUS_', voiceFileId: '', callingNumber: '', builtIn: true, cooldownMinutes: 2 },
  { eventKey: 'TICKET_DEPARTMENT_TRANSFERRED', label: 'Ticket Department Transfer', source: 'HELP_CENTER', enabled: false, campaignPrefix: 'TKT_XFER_', voiceFileId: '', callingNumber: '', builtIn: true, cooldownMinutes: 10 },
  { eventKey: 'CUSTOMER_REGISTERED', label: 'Customer Register', source: 'SMSB', enabled: false, campaignPrefix: 'CUST_REG_', voiceFileId: '', callingNumber: '', builtIn: true, cooldownMinutes: 10 },
  { eventKey: 'DEPARTMENT_MAIN_STATUS_COMPLETE', label: 'Department Main Status Complete', source: 'SMSB', enabled: false, campaignPrefix: 'DEPT_DONE_', voiceFileId: '', callingNumber: '', builtIn: true, cooldownMinutes: 10 },
  { eventKey: 'SOP_SUB_SERVICE_COMPLETE', label: 'SOP (Sub Service Info) Complete', source: 'SMSB', enabled: false, campaignPrefix: 'SOP_DONE_', voiceFileId: '', callingNumber: '', builtIn: true, cooldownMinutes: 10 },
]

function previewCampaignName(rule: { eventKey?: string; source?: string; campaignPrefix?: string }): string {
  const prefix = (rule.campaignPrefix || '').trim() || 'OBD_'
  if (rule.eventKey?.startsWith('TICKET_')) return `${prefix}TKT-1042`
  if (rule.source === 'SMSB') return `${prefix}1001`
  return `${prefix}9876543210`
}

interface VoiceSettingsModalProps {
  isOpen: boolean
  asPage?: boolean
  onClose: () => void
  onSaved?: () => void
}

export function VoiceSettingsModal({ isOpen, asPage = false, onClose, onSaved }: VoiceSettingsModalProps) {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testCalling, setTestCalling] = useState(false)

  // Form states
  const [enabled, setEnabled] = useState(true)
  const [callingNumber, setCallingNumber] = useState('')
  const [defaultVoiceFileId, setDefaultVoiceFileId] = useState('')
  const [callbackUrl, setCallbackUrl] = useState('')
  const [apiUrl, setApiUrl] = useState('')
  const [newToken, setNewToken] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [maskedToken, setMaskedToken] = useState('')
  const [tokenConfigured, setTokenConfigured] = useState(false)
  const [activeSection, setActiveSection] = useState<'triggers' | 'global'>('triggers')
  const [eventRules, setEventRules] = useState<VoiceEventRule[]>(DEFAULT_EVENT_RULES)
  const [showAddRule, setShowAddRule] = useState(false)
  const [newRuleLabel, setNewRuleLabel] = useState('')
  const [newRuleKey, setNewRuleKey] = useState('')
  const [newRulePrefix, setNewRulePrefix] = useState('')
  const [newRuleVoiceFileId, setNewRuleVoiceFileId] = useState('')
  const [newRuleCallingNumber, setNewRuleCallingNumber] = useState('')

  // Test call states
  const [testPhone, setTestPhone] = useState('')
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null)
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen) {
      loadConfig()
    }
  }, [isOpen])

  async function loadConfig() {
    setLoading(true)
    setErrorMsg(null)
    setSaveSuccessMsg(null)
    setTestResult(null)
    try {
      const cfg: VoiceConfig = await getVoiceConfig()
      setEnabled(cfg.enabled ?? true)
      setCallingNumber(cfg.callingNumber || '')
      setDefaultVoiceFileId(cfg.defaultVoiceFileId || '')
      setCallbackUrl(cfg.callbackUrl || '')
      setApiUrl(cfg.apiUrl || 'https://cloudshope.com/api/v1/voice/voiceCampaign')
      setMaskedToken(cfg.maskedToken || '')
      setTokenConfigured(!!cfg.tokenConfigured)
      setNewToken('')
      setEventRules(
        Array.isArray(cfg.eventRules) && cfg.eventRules.length > 0
          ? cfg.eventRules
          : DEFAULT_EVENT_RULES
      )
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load voice configuration')
    } finally {
      setLoading(false)
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setErrorMsg(null)
    setSaveSuccessMsg(null)
    try {
      let cleanCallbackUrl = callbackUrl.trim()
      if (cleanCallbackUrl && !cleanCallbackUrl.startsWith('http://') && !cleanCallbackUrl.startsWith('https://')) {
        cleanCallbackUrl = 'https://' + cleanCallbackUrl
      }
      let cleanApiUrl = apiUrl.trim()
      if (cleanApiUrl && !cleanApiUrl.startsWith('http://') && !cleanApiUrl.startsWith('https://')) {
        cleanApiUrl = 'https://' + cleanApiUrl
      }

      const payload: any = {
        enabled,
        callingNumber: callingNumber.trim(),
        defaultVoiceFileId: defaultVoiceFileId.trim(),
        callbackUrl: cleanCallbackUrl,
        apiUrl: cleanApiUrl || 'https://cloudshope.com/api/v1/voice/voiceCampaign',
        eventRules,
      }
      if (newToken.trim()) {
        payload.token = newToken.trim()
      }

      const updated = await updateVoiceConfig(payload)
      setMaskedToken(updated.maskedToken || '')
      setTokenConfigured(!!updated.tokenConfigured)
      if (Array.isArray(updated.eventRules) && updated.eventRules.length > 0) {
        setEventRules(updated.eventRules)
      }
      setNewToken('')
      setSaveSuccessMsg('Voice OBD settings updated and applied successfully!')
      if (onSaved) onSaved()
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update voice configuration')
    } finally {
      setSaving(false)
    }
  }

  async function handleTestCall() {
    if (!testPhone.trim() || testPhone.replace(/\D/g, '').length < 10) {
      setErrorMsg('Please enter a valid 10-digit phone number for the test call.')
      return
    }

    setTestCalling(true)
    setTestResult(null)
    setErrorMsg(null)

    try {
      const res = await sendTestVoiceCall({
        phoneNumber: testPhone.trim(),
        voiceFileId: defaultVoiceFileId.trim() || undefined,
        callingNumber: callingNumber.trim() || undefined,
      })

      if (res && (res.status === 'SUCCESS' || res.success)) {
        setTestResult({
          success: true,
          message: `Test call dispatched successfully to ${testPhone}! Recipient phone should ring shortly.`,
        })
      } else {
        setTestResult({
          success: false,
          message: res?.message || 'Cloudshope test call failed. Check provider token and caller ID.',
        })
      }
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err?.message || 'Failed to trigger test call.',
      })
    } finally {
      setTestCalling(false)
    }
  }

  function updateRule(eventKey: string, patch: Partial<VoiceEventRule>) {
    setEventRules((prev) =>
      prev.map((r) => (r.eventKey === eventKey ? { ...r, ...patch } : r))
    )
  }

  function handleAddNewRule() {
    const label = newRuleLabel.trim()
    if (!label) {
      setErrorMsg('Please enter a trigger label (e.g. Payment Reminder).')
      return
    }
    const rawKey = (newRuleKey.trim() || label).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '')
    if (!rawKey) {
      setErrorMsg('Please enter a valid event key.')
      return
    }
    if (eventRules.some((r) => r.eventKey === rawKey)) {
      setErrorMsg(`Trigger key "${rawKey}" already exists.`)
      return
    }
    const prefix = newRulePrefix.trim() || `${rawKey.slice(0, 12)}_`
    setEventRules((prev) => [
      ...prev,
      {
        eventKey: rawKey,
        label,
        source: 'CUSTOM',
        enabled: true,
        campaignPrefix: prefix,
        voiceFileId: newRuleVoiceFileId.trim(),
        callingNumber: newRuleCallingNumber.trim(),
        builtIn: false,
      },
    ])
    setNewRuleLabel('')
    setNewRuleKey('')
    setNewRulePrefix('')
    setNewRuleVoiceFileId('')
    setNewRuleCallingNumber('')
    setShowAddRule(false)
    setErrorMsg(null)
  }

  function handleDeleteRule(eventKey: string) {
    setEventRules((prev) => prev.filter((r) => r.eventKey !== eventKey))
  }

  if (!isOpen) return null

  return (
    <div
      className={asPage ? 'voice-settings-page' : 'voice-settings-backdrop'}
      style={{
        zIndex: asPage ? 'auto' : 40,
        backgroundColor: '#f4f7fb',
        display: 'flex',
        alignItems: 'stretch',
        justifyContent: 'stretch',
        flexDirection: asPage ? 'column' : 'row',
        gap: asPage ? '20px' : 0,
        padding: asPage ? '24px 28px' : 0,
      }}
    >
      {asPage && (
        <section className="voice-settings-intro">
          <div className="voice-settings-intro-icon"><PhoneCall size={22} /></div>
          <div>
            <h1>Voice OBD Settings</h1>
            <p>Configure Cloudshope voice campaigns, event triggers, API credentials, and test calls.</p>
          </div>
        </section>
      )}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: 'none',
          height: asPage ? 'auto' : '100%',
          maxHeight: 'none',
          display: 'flex',
          flexDirection: 'column',
          flex: asPage ? 1 : undefined,
          minHeight: asPage ? '620px' : undefined,
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.08)',
          border: '1px solid var(--color-slate-200)',
          overflow: 'hidden',
        }}
      >
        {asPage && (
          <div className="voice-settings-toolbar">
            <button type="button" onClick={onClose} aria-label="Back to voice campaigns" className="voice-settings-back">
              <X size={18} />
            </button>
            <div className="voice-settings-toolbar-icon"><PhoneCall size={19} /></div>
            <div className="voice-settings-toolbar-copy">
              <div className="voice-settings-toolbar-title">
                <strong>Cloudshope Voice Configuration</strong>
                <span><ShieldCheck size={13} /> SuperAdmin Only</span>
              </div>
              <p>Manage event triggers, global credentials, and test calls</p>
            </div>
            <button type="button" onClick={loadConfig} disabled={loading} className="voice-settings-reload">
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Reload Settings
            </button>
          </div>
        )}
        {/* Header */}
        <div
          style={{
            display: asPage ? 'none' : 'flex',
            padding: '18px 24px',
            borderBottom: '1px solid var(--color-slate-100)',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(135deg, var(--color-slate-800) 0%, var(--color-slate-900) 100%)',
            color: '#ffffff',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: 'rgba(59, 130, 246, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--color-blue-400)',
              }}
            >
              <PhoneCall size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700 }}>Voice OBD Settings</h3>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    backgroundColor: 'rgba(14, 116, 144, 0.2)',
                    color: '#3aa5bd',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <ShieldCheck size={12} /> SuperAdmin Only
                </span>
              </div>
              <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--color-slate-400)' }}>
                Manage Cloudshope outbound voice campaign credentials and defaults
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            type="button"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--color-slate-400)',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Section Tabs */}
        <div
          className={asPage ? 'voice-settings-tabs voice-settings-tabs-page' : ''}
          style={{
            display: 'flex',
            gap: '8px',
            padding: '10px 24px',
            borderBottom: '1px solid var(--color-slate-200)',
            backgroundColor: 'var(--color-slate-50)',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveSection('triggers')}
            style={{
              padding: '7px 14px',
              borderRadius: '8px',
              border: activeSection === 'triggers' ? '1px solid var(--color-blue-600)' : '1px solid var(--color-slate-200)',
              backgroundColor: activeSection === 'triggers' ? 'var(--color-blue-50)' : '#ffffff',
              color: activeSection === 'triggers' ? 'var(--color-blue-700)' : 'var(--color-slate-600)',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Zap size={14} />
            <span>OBD Event Triggers ({eventRules.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('global')}
            style={{
              padding: '7px 14px',
              borderRadius: '8px',
              border: activeSection === 'global' ? '1px solid var(--color-blue-600)' : '1px solid var(--color-slate-200)',
              backgroundColor: activeSection === 'global' ? 'var(--color-blue-50)' : '#ffffff',
              color: activeSection === 'global' ? 'var(--color-blue-700)' : 'var(--color-slate-600)',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Sliders size={14} />
            <span>Global Credentials &amp; Test Call</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--color-slate-500)' }}>
              <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 8px auto' }} />
              <p style={{ fontSize: '13px', margin: 0 }}>Loading voice configuration...</p>
            </div>
          ) : (
            <form id="voice-settings-form" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Alert notifications */}
              {saveSuccessMsg && (
                <div
                  style={{
                    backgroundColor: '#e6f4f7',
                    border: '1px solid #a5d8e3',
                    color: '#155e75',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    fontSize: '13px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <CheckCircle2 size={16} />
                  <span>{saveSuccessMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div
                  style={{
                    backgroundColor: '#eef0fd',
                    border: '1px solid #c7cbf6',
                    color: '#3730a3',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    fontSize: '13px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <AlertCircle size={16} />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* OBD Event Triggers Section */}
              {activeSection === 'triggers' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--color-slate-900)' }}>
                        OBD Voice Call Event Triggers
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--color-slate-500)' }}>
                        Configure toggle, campaign prefix, voice file ID, and optional caller ID per event.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddRule((v) => !v)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        border: 'none',
                        backgroundColor: 'var(--color-blue-600)',
                        color: '#ffffff',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <Plus size={14} />
                      <span>Add New Trigger</span>
                    </button>
                  </div>

                  {showAddRule && (
                    <div
                      style={{
                        padding: '14px',
                        borderRadius: '10px',
                        border: '1px dashed var(--color-blue-600)',
                        backgroundColor: 'var(--color-blue-50)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                      }}
                    >
                      <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--color-blue-800)' }}>
                        New Custom OBD Trigger
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '3px' }}>
                            Trigger Label *
                          </label>
                          <input
                            type="text"
                            value={newRuleLabel}
                            onChange={(e) => setNewRuleLabel(e.target.value)}
                            placeholder="e.g. Payment Reminder"
                            style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--color-slate-300)', fontSize: '12.5px', backgroundColor: '#fff', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '3px' }}>
                            Event Key (auto if blank)
                          </label>
                          <input
                            type="text"
                            value={newRuleKey}
                            onChange={(e) => setNewRuleKey(e.target.value)}
                            placeholder="e.g. PAYMENT_REMINDER"
                            style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--color-slate-300)', fontSize: '12.5px', backgroundColor: '#fff', fontFamily: 'monospace', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '3px' }}>
                            Campaign Prefix
                          </label>
                          <input
                            type="text"
                            value={newRulePrefix}
                            onChange={(e) => setNewRulePrefix(e.target.value)}
                            placeholder="e.g. PAY_REM_"
                            style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--color-slate-300)', fontSize: '12.5px', backgroundColor: '#fff', fontFamily: 'monospace', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '3px' }}>
                            Voice File ID
                          </label>
                          <input
                            type="text"
                            value={newRuleVoiceFileId}
                            onChange={(e) => setNewRuleVoiceFileId(e.target.value)}
                            placeholder={`Default: ${defaultVoiceFileId || '120447'}`}
                            style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--color-slate-300)', fontSize: '12.5px', backgroundColor: '#fff', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '3px' }}>
                            Calling Number (Optional)
                          </label>
                          <input
                            type="text"
                            value={newRuleCallingNumber}
                            onChange={(e) => setNewRuleCallingNumber(e.target.value)}
                            placeholder={`Default: ${callingNumber || 'Global CLI'}`}
                            style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--color-slate-300)', fontSize: '12.5px', backgroundColor: '#fff', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '3px' }}>
                            Generated Campaign Name
                          </label>
                          <div style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--color-blue-200)', backgroundColor: '#ffffff', fontSize: '12px', fontFamily: 'monospace', color: 'var(--color-blue-800)', fontWeight: 600 }}>
                            {previewCampaignName({ eventKey: newRuleKey || newRuleLabel, source: 'CUSTOM', campaignPrefix: newRulePrefix })}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => setShowAddRule(false)}
                          style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--color-slate-300)', backgroundColor: '#fff', fontSize: '12px', cursor: 'pointer' }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleAddNewRule}
                          style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', backgroundColor: 'var(--color-blue-600)', color: '#fff', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                        >
                          Add Trigger
                        </button>
                      </div>
                    </div>
                  )}

                  {eventRules.map((rule) => (
                    <div
                      key={rule.eventKey}
                      style={{
                        padding: '14px',
                        borderRadius: '10px',
                        border: rule.enabled ? '1px solid #a5d8e3' : '1px solid var(--color-slate-200)',
                        backgroundColor: rule.enabled ? '#fafffe' : 'var(--color-slate-50)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--color-slate-900)' }}>
                            {rule.label}
                          </span>
                          <code style={{ fontSize: '11px', backgroundColor: 'var(--color-slate-200)', color: 'var(--color-slate-700)', padding: '2px 6px', borderRadius: '4px' }}>
                            {rule.eventKey}
                          </code>
                          {rule.source && (
                            <span style={{ fontSize: '11px', fontWeight: 700, backgroundColor: '#eef2ff', color: '#4338ca', padding: '2px 6px', borderRadius: '999px' }}>
                              {rule.source}
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          {!rule.builtIn && (
                            <button
                              type="button"
                              onClick={() => handleDeleteRule(rule.eventKey)}
                              title="Delete custom trigger"
                              style={{ background: 'transparent', border: 'none', color: '#4338ca', cursor: 'pointer', padding: '4px' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                          <label style={{ position: 'relative', display: 'inline-block', width: '42px', height: '22px' }}>
                            <input
                              type="checkbox"
                              checked={rule.enabled}
                              onChange={(e) => updateRule(rule.eventKey, { enabled: e.target.checked })}
                              style={{ opacity: 0, width: 0, height: 0 }}
                            />
                            <span
                              style={{
                                position: 'absolute',
                                cursor: 'pointer',
                                inset: 0,
                                backgroundColor: rule.enabled ? '#0e7490' : 'var(--color-slate-300)',
                                borderRadius: '34px',
                                transition: '0.25s',
                              }}
                            >
                              <span
                                style={{
                                  position: 'absolute',
                                  height: '16px',
                                  width: '16px',
                                  left: rule.enabled ? '22px' : '3px',
                                  bottom: '3px',
                                  backgroundColor: '#ffffff',
                                  borderRadius: '50%',
                                  transition: '0.25s',
                                }}
                              />
                            </span>
                          </label>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 110px', gap: '10px' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--color-slate-600)', marginBottom: '3px' }}>
                            Campaign Prefix
                          </label>
                          <input
                            type="text"
                            value={rule.campaignPrefix}
                            onChange={(e) => updateRule(rule.eventKey, { campaignPrefix: e.target.value })}
                            placeholder="e.g. TKT_CREATE_"
                            style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--color-slate-300)', fontSize: '12px', fontFamily: 'monospace', backgroundColor: '#ffffff', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--color-slate-600)', marginBottom: '3px' }}>
                            Voice File ID
                          </label>
                          <input
                            type="text"
                            value={rule.voiceFileId || ''}
                            onChange={(e) => updateRule(rule.eventKey, { voiceFileId: e.target.value })}
                            placeholder={`Global: ${defaultVoiceFileId || '120447'}`}
                            style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--color-slate-300)', fontSize: '12px', backgroundColor: '#ffffff', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--color-slate-600)', marginBottom: '3px' }}>
                            Calling Number (Optional)
                          </label>
                          <input
                            type="text"
                            value={rule.callingNumber || ''}
                            onChange={(e) => updateRule(rule.eventKey, { callingNumber: e.target.value })}
                            placeholder={`Global: ${callingNumber || 'CLI'}`}
                            style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--color-slate-300)', fontSize: '12px', backgroundColor: '#ffffff', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--color-slate-600)', marginBottom: '3px' }}>
                            Cooldown (min)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={rule.cooldownMinutes ?? 10}
                            onChange={(e) => {
                              const parsed = parseInt(e.target.value, 10)
                              updateRule(rule.eventKey, {
                                cooldownMinutes: Number.isNaN(parsed) ? 0 : Math.max(0, parsed),
                              })
                            }}
                            style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--color-slate-300)', fontSize: '12px', backgroundColor: '#ffffff', boxSizing: 'border-box' }}
                          />
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '6px 10px',
                          borderRadius: '6px',
                          backgroundColor: 'var(--color-slate-100)',
                          fontSize: '11.5px',
                        }}
                      >
                        <span style={{ color: 'var(--color-slate-600)', fontWeight: 600 }}>Generated Campaign Name:</span>
                        <code style={{ color: 'var(--color-blue-800)', fontWeight: 700, fontSize: '12px' }}>
                          {previewCampaignName(rule)}
                        </code>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeSection === 'global' && (
                <>
              {/* Service Enabled Switch */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '14px 16px',
                  borderRadius: '10px',
                  backgroundColor: enabled ? '#e6f4f7' : 'var(--color-slate-50)',
                  border: enabled ? '1px solid #a5d8e3' : '1px solid var(--color-slate-200)',
                }}
              >
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-slate-900)' }}>
                    Automated Voice Calling Status
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--color-slate-500)' }}>
                    {enabled ? 'Calls are currently ACTIVE upon ticket creation' : 'Outbound calling is DISABLED system-wide'}
                  </div>
                </div>
                <label style={{ position: 'relative', display: 'inline-block', width: '48px', height: '26px' }}>
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    style={{ opacity: 0, width: 0, height: 0 }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      cursor: 'pointer',
                      inset: 0,
                      backgroundColor: enabled ? '#0e7490' : 'var(--color-slate-300)',
                      borderRadius: '34px',
                      transition: '0.3s',
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        content: '""',
                        height: '20px',
                        width: '20px',
                        left: enabled ? '24px' : '3px',
                        bottom: '3px',
                        backgroundColor: 'white',
                        borderRadius: '50%',
                        transition: '0.3s',
                      }}
                    />
                  </span>
                </label>
              </div>

              {/* Calling Parameters Card */}
              <div
                style={{
                  padding: '16px',
                  borderRadius: '12px',
                  border: '1px solid var(--color-slate-200)',
                  backgroundColor: '#ffffff',
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-slate-700)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Sliders size={15} style={{ color: 'var(--color-blue-600)' }} />
                  <span>Calling Parameters</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-600)', marginBottom: '4px' }}>
                      Caller ID (CLI Number)
                    </label>
                    <input
                      type="text"
                      value={callingNumber}
                      onChange={(e) => setCallingNumber(e.target.value)}
                      placeholder="e.g. 6746832325"
                      required
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--color-slate-300)',
                        fontSize: '13px',
                        boxSizing: 'border-box',
                      }}
                    />
                    <span style={{ fontSize: '11px', color: 'var(--color-slate-500)' }}>Must match registered CLI in Cloudshope</span>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-600)', marginBottom: '4px' }}>
                      Voice File ID (Audio Clip)
                    </label>
                    <input
                      type="text"
                      value={defaultVoiceFileId}
                      onChange={(e) => setDefaultVoiceFileId(e.target.value)}
                      placeholder="e.g. 120447"
                      required
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--color-slate-300)',
                        fontSize: '13px',
                        boxSizing: 'border-box',
                      }}
                    />
                    <span style={{ fontSize: '11px', color: 'var(--color-slate-500)' }}>ID of the uploaded .wav in Cloudshope</span>
                  </div>
                </div>

                <div style={{ marginTop: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-600)', marginBottom: '4px' }}>
                    Delivery / CDR Webhook Callback URL
                  </label>
                  <input
                    type="text"
                    value={callbackUrl}
                    onChange={(e) => setCallbackUrl(e.target.value)}
                    placeholder="https://your-domain.com/api/v1/voice/callback"
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid var(--color-slate-300)',
                      fontSize: '13px',
                      boxSizing: 'border-box',
                    }}
                  />
                  <span style={{ fontSize: '11px', color: 'var(--color-slate-500)' }}>Receives live call answered/failed status from Cloudshope</span>
                </div>
              </div>

              {/* API Security & Credentials Card */}
              <div
                style={{
                  padding: '16px',
                  borderRadius: '12px',
                  border: '1px solid var(--color-slate-200)',
                  backgroundColor: '#ffffff',
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-slate-700)', marginBottom: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Key size={15} style={{ color: 'var(--color-blue-600)' }} />
                    <span>Cloudshope API Credentials (Secured)</span>
                  </div>
                  {tokenConfigured ? (
                    <span style={{ fontSize: '11px', color: '#0e7490', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                      <CheckCircle2 size={13} /> Token Configured
                    </span>
                  ) : (
                    <span style={{ fontSize: '11px', color: '#4338ca', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                      <AlertCircle size={13} /> Token Missing
                    </span>
                  )}
                </div>

                {maskedToken && (
                  <div style={{ marginBottom: '12px', padding: '8px 12px', backgroundColor: 'var(--color-slate-50)', borderRadius: '8px', fontSize: '12px', color: 'var(--color-slate-600)' }}>
                    <span style={{ fontWeight: 600 }}>Active Token: </span>
                    <code style={{ fontSize: '11px', color: 'var(--color-slate-900)' }}>{maskedToken}</code>
                  </div>
                )}

                <div style={{ marginBottom: '12px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-600)', marginBottom: '4px' }}>
                    Update API Bearer Token
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showToken ? 'text' : 'password'}
                      value={newToken}
                      onChange={(e) => setNewToken(e.target.value)}
                      placeholder="Paste new JWT token to replace (leave blank to keep existing)"
                      style={{
                        width: '100%',
                        padding: '9px 40px 9px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--color-slate-300)',
                        fontSize: '13px',
                        boxSizing: 'border-box',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowToken(!showToken)}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--color-slate-500)',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--color-slate-500)' }}>Leave blank to preserve existing token safely</span>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-600)', marginBottom: '4px' }}>
                    API Endpoint URL
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Globe size={15} style={{ color: 'var(--color-slate-400)' }} />
                    <input
                      type="text"
                      value={apiUrl}
                      onChange={(e) => setApiUrl(e.target.value)}
                      required
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--color-slate-300)',
                        fontSize: '13px',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Instant Test Call Box */}
              <div
                style={{
                  padding: '16px',
                  borderRadius: '12px',
                  border: '1px dashed var(--color-blue-500)',
                  backgroundColor: 'var(--color-blue-50)',
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-blue-800)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Send size={14} />
                  <span>Verify with a Live Test Call</span>
                </div>
                <p style={{ fontSize: '12px', color: 'var(--color-blue-500)', margin: '0 0 10px 0' }}>
                  Enter your mobile number to trigger an immediate call using the configured credentials.
                </p>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="tel"
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    placeholder="Enter 10-digit mobile number"
                    style={{
                      flex: 1,
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid var(--color-blue-300)',
                      fontSize: '13px',
                      backgroundColor: '#ffffff',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleTestCall}
                    disabled={testCalling}
                    style={{
                      backgroundColor: 'var(--color-blue-600)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '8px 16px',
                      fontSize: '13px',
                      fontWeight: 600,
                      cursor: testCalling ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      opacity: testCalling ? 0.7 : 1,
                    }}
                  >
                    {testCalling ? <RefreshCw size={14} className="animate-spin" /> : <PhoneCall size={14} />}
                    <span>{testCalling ? 'Calling...' : 'Send Test Call'}</span>
                  </button>
                </div>

                {testResult && (
                  <div
                    style={{
                      marginTop: '10px',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      backgroundColor: testResult.success ? '#cfe9ef' : '#e0e3fb',
                      color: testResult.success ? '#155e75' : '#3730a3',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    {testResult.success ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                    <span>{testResult.message}</span>
                  </div>
                )}
              </div>
                </>
              )}
            </form>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid var(--color-slate-100)',
            backgroundColor: 'var(--color-slate-50)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '12px',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '9px 18px',
              borderRadius: '8px',
              border: '1px solid var(--color-slate-300)',
              backgroundColor: '#ffffff',
              color: 'var(--color-slate-600)',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="voice-settings-form"
            disabled={saving || loading}
            style={{
              padding: '9px 20px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: 'var(--color-blue-600)',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 600,
              cursor: saving || loading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
