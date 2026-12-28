import { useState, useEffect, useRef } from 'react'
import {
  Mail,
  Server,
  Lock,
  Plus,
  Trash2,
  Edit,
  Send,
  Eye,
  EyeOff,
  Check,
  AlertCircle,
  RefreshCw,
  X,
  ShieldCheck,
  Upload,
  FileCode2,
  CheckCircle2,
  Loader2,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
} from 'lucide-react'
import {
  getSmtpConfigs,
  createSmtpConfig,
  updateSmtpConfig,
  deleteSmtpConfig,
  testSmtpEmail,
  getTemplates,
  createTemplate,
  updateTemplate,
  type SmtpConfigDTO,
  type TemplateDTO,
} from '../../../api/config.api'
import { LoadFailed } from './TabState'

interface SmtpSettingsTabProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void
}

const EMPTY_FORM: SmtpConfigDTO = {
  host: '',
  port: 587,
  username: '',
  password: '',
  fromEmail: '',
  fromName: '',
  authEnabled: true,
  starttlsEnabled: true,
  sslEnabled: false,
  active: true,
}

export function SmtpSettingsTab({ onNotify }: SmtpSettingsTabProps) {
  const [configs, setConfigs] = useState<SmtpConfigDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingConfig, setEditingConfig] = useState<SmtpConfigDTO | null>(null)
  const [formData, setFormData] = useState<SmtpConfigDTO>(EMPTY_FORM)
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)

  // Test Email Modal
  const [testModalOpen, setTestModalOpen] = useState(false)
  const [testTargetConfig, setTestTargetConfig] = useState<SmtpConfigDTO | null>(null)
  const [testRecipient, setTestRecipient] = useState('')
  const [testing, setTesting] = useState(false)

  // Template HTML Preview
  const [templates, setTemplates] = useState<TemplateDTO[]>([])
  const [previewTemplate, setPreviewTemplate] = useState<TemplateDTO | null>(null)
  const [previewTab, setPreviewTab] = useState<'preview' | 'code'>('preview')

  // Template HTML Upload (inside Add/Edit SMTP modal)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [selectedHtmlFile, setSelectedHtmlFile] = useState<File | null>(null)
  const [selectedHtmlBase64, setSelectedHtmlBase64] = useState<string>('')
  const [uploadState, setUploadState] = useState<'idle' | 'uploading' | 'saving' | 'done' | 'error'>('idle')
  const [uploadProgress, setUploadProgress] = useState<number>(0)
  const [uploadError, setUploadError] = useState<string>('')
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false)
  const [newTemplateName, setNewTemplateName] = useState<string>('')
  const [newTemplateSubject, setNewTemplateSubject] = useState<string>('')
  const [newTemplateFor, setNewTemplateFor] = useState<string>('REGISTRATION')

  // Template Placeholders (auto-filled + custom manual values)
  const [placeholdersOpen, setPlaceholdersOpen] = useState<boolean>(true)
  const [placeholderValues, setPlaceholderValues] = useState<Record<string, string>>({})
  const [customPlaceholderKeys, setCustomPlaceholderKeys] = useState<string[]>([])
  const [newPlaceholderKey, setNewPlaceholderKey] = useState<string>('')
  const [newPlaceholderValue, setNewPlaceholderValue] = useState<string>('')

  const resetTemplateUpload = () => {
    setSelectedHtmlFile(null)
    setSelectedHtmlBase64('')
    setUploadState('idle')
    setUploadProgress(0)
    setUploadError('')
    setIsDraggingFile(false)
    setNewTemplateName('')
    setNewTemplateSubject('')
    setNewTemplateFor('REGISTRATION')
    setPlaceholderValues({})
    setCustomPlaceholderKeys([])
    setNewPlaceholderKey('')
    setNewPlaceholderValue('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const utf8ToBase64 = (text: string): string => {
    const bytes = new TextEncoder().encode(text)
    let binary = ''
    bytes.forEach((b) => {
      binary += String.fromCharCode(b)
    })
    return btoa(binary)
  }

  const base64ToUtf8 = (base64: string): string => {
    try {
      const binary = atob(base64)
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
      return new TextDecoder('utf-8').decode(bytes)
    } catch {
      return ''
    }
  }

  const extractPlaceholders = (html: string): string[] => {
    const matches = new Set<string>()
    const regex = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g
    let m: RegExpExecArray | null
    while ((m = regex.exec(html)) !== null) {
      matches.add(m[1])
    }
    return Array.from(matches)
  }

  const isDynamicLinkPlaceholder = (key: string): boolean => {
    const k = key.toLowerCase().replace(/[_-]/g, '')
    return (
      k === 'viewdetailslink' ||
      k === 'vdl' ||
      k === 'acknowledgelink' ||
      k === 'acklink' ||
      k === 'confirmationlink' ||
      k === 'verificationlink' ||
      k === 'draftlink'
    )
  }

  const getAutoPlaceholderValue = (key: string, cfg: SmtpConfigDTO): string | null => {
    const k = key.toLowerCase().replace(/[_-]/g, '')
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://taskcrm.mbgcard.com'
    const purpose = (cfg.purpose || cfg.template?.templateFor || '').toUpperCase()

    if (k === 'email' || k === 'fromemail' || k === 'senderemail' || k === 'supportemail') {
      return cfg.fromEmail || cfg.username || ''
    }
    if (k === 'companyname' || k === 'fromname' || k === 'sendername' || k === 'businessname') {
      return cfg.fromName || 'MBG Card'
    }
    if (k === 'customername' || k === 'clientname' || k === 'name') {
      return 'Customer Name'
    }
    if (k === 'viewdetailslink' || k === 'vdl') {
      return `${origin}/customer/details`
    }
    if (k === 'acknowledgelink' || k === 'acklink' || k === 'confirmationlink') {
      if (purpose.includes('WEBSITE')) {
        return `${origin}/confirmation/website?data=GENERATED_ON_SEND`
      }
      if (purpose.includes('DEPARTMENT') || purpose.includes('DELIVERY')) {
        return `${origin}/confirmation/department?data=GENERATED_ON_SEND`
      }
      return `${origin}/confirmation/onboarding?data=GENERATED_ON_SEND`
    }
    if (k === 'verificationlink') {
      return `${origin}/verify?token=GENERATED_ON_SEND`
    }
    if (k === 'draftlink') {
      return `${origin}/website-draft/GENERATED_ON_SEND`
    }
    return null
  }

  const getActiveHtmlSource = (cfg: SmtpConfigDTO): { html: string; label: string; subject: string } => {
    if (selectedHtmlBase64) {
      return {
        html: base64ToUtf8(selectedHtmlBase64),
        label: selectedHtmlFile?.name || 'Selected HTML template',
        subject: newTemplateSubject.trim() || findLinkedTemplate(cfg)?.emailSubject || 'Email Template',
      }
    }
    const linked = findLinkedTemplate(cfg)
    return {
      html: linked ? decodeTemplateBody(linked) : '',
      label: linked?.templateName || 'Linked HTML template',
      subject: linked?.emailSubject || 'Email Template',
    }
  }

  const applyPlaceholderValues = (
    html: string,
    keys: string[],
    cfg: SmtpConfigDTO,
    mode: 'preview' | 'save' = 'preview',
  ): string => {
    let output = html
    for (const key of keys) {
      const value =
        placeholderValues[key] !== undefined
          ? placeholderValues[key]
          : getAutoPlaceholderValue(key, cfg) ?? ''
      if (value !== '') {
        // Keep auto-filled per-customer links dynamic when saving to Backblaze B2
        const autoVal = getAutoPlaceholderValue(key, cfg)
        if (
          mode === 'save' &&
          isDynamicLinkPlaceholder(key) &&
          (value.includes('GENERATED_ON_SEND') || (autoVal !== null && value === autoVal))
        ) {
          continue
        }
        const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        output = output.replace(new RegExp(`\\{\\{\\s*${escaped}\\s*\\}\\}`, 'g'), value)
      }
    }
    return output
  }

  const handleAutoFillSmtpFields = () => {
    setFormData((prev) => ({
      ...prev,
      fromEmail: prev.fromEmail?.trim() || prev.username?.trim() || '',
      fromName: prev.fromName?.trim() || 'MBG Card',
    }))
    onNotify('SMTP email and name auto-filled', 'success')
  }

  const handleAddCustomPlaceholder = () => {
    const cleanKey = newPlaceholderKey.trim().replace(/[{}]/g, '').replace(/\s+/g, '')
    if (!cleanKey) {
      onNotify('Enter a placeholder name (e.g. offerCode)', 'error')
      return
    }
    setCustomPlaceholderKeys((prev) => (prev.includes(cleanKey) ? prev : [...prev, cleanKey]))
    setPlaceholderValues((prev) => ({ ...prev, [cleanKey]: newPlaceholderValue }))
    setNewPlaceholderKey('')
    setNewPlaceholderValue('')
  }

  const handleRemoveCustomPlaceholder = (key: string) => {
    setCustomPlaceholderKeys((prev) => prev.filter((k) => k !== key))
    setPlaceholderValues((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const seedPlaceholdersFromHtml = (html: string, cfg: SmtpConfigDTO) => {
    const detected = extractPlaceholders(html)
    setPlaceholderValues((prev) => {
      const next = { ...prev }
      for (const key of detected) {
        if (next[key] === undefined) {
          const auto = getAutoPlaceholderValue(key, cfg)
          next[key] = auto !== null ? auto : ''
        }
      }
      return next
    })
  }

  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : ''
        const base64 = result.includes(',') ? result.split(',')[1] : result
        resolve(base64)
      }
      reader.onerror = () => reject(new Error('Failed to read the selected HTML file'))
      reader.readAsDataURL(file)
    })

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }

  const processSelectedHtmlFile = async (file: File) => {
    if (!/\.html?$/i.test(file.name)) {
      setUploadState('error')
      setUploadError('Please select a valid .html or .htm file.')
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }
    try {
      const base64 = await fileToBase64(file)
      setSelectedHtmlFile(file)
      setSelectedHtmlBase64(base64)
      setUploadState('idle')
      setUploadProgress(0)
      setUploadError('')
      if (!newTemplateName) {
        setNewTemplateName(file.name.replace(/\.html?$/i, '').replace(/[_-]+/g, ' ').trim())
      }
      seedPlaceholdersFromHtml(base64ToUtf8(base64), formData)
    } catch (err) {
      setUploadState('error')
      setUploadError(err instanceof Error ? err.message : 'Unable to read HTML file')
    }
  }

  const handleSelectHtmlFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    await processSelectedHtmlFile(file)
  }

  const handleTemplateDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (uploadState === 'uploading' || uploadState === 'saving') return
    if (!isDraggingFile) setIsDraggingFile(true)
  }

  const handleTemplateDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
    setIsDraggingFile(false)
  }

  const handleTemplateDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDraggingFile(false)
    if (uploadState === 'uploading' || uploadState === 'saving') return
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    await processSelectedHtmlFile(file)
  }

  const performTemplateUpload = async (
    targetConfig: SmtpConfigDTO,
    overrideBase64?: string,
    overrideFileName?: string,
  ): Promise<TemplateDTO | null> => {
    const payloadBase64 = overrideBase64 ?? selectedHtmlBase64
    if (!payloadBase64) return null

    setUploadState('uploading')
    setUploadProgress(0)
    setUploadError('')

    const handleProgress = (pct: number) => {
      setUploadProgress(pct)
      if (pct >= 100) {
        setUploadState('saving')
      }
    }

    try {
      const linked = findLinkedTemplate(targetConfig)
      const linkedId = linked?.templateId ?? targetConfig.template?.templateId ?? targetConfig.templateId

      let savedTemplate: TemplateDTO | undefined
      if (linkedId) {
        savedTemplate = await updateTemplate(
          'edit',
          {
            templateId: linkedId,
            templateContent: payloadBase64,
          },
          handleProgress,
        )
      } else {
        const sourceName = overrideFileName || selectedHtmlFile?.name || 'Email Template'
        const fallbackName =
          newTemplateName.trim() ||
          sourceName.replace(/\.html?$/i, '').replace(/[_-]+/g, ' ').trim() ||
          'Email Template'
        const purpose = (newTemplateFor || targetConfig.purpose || 'REGISTRATION').trim().toUpperCase()
        savedTemplate = await createTemplate(
          {
            templateName: fallbackName,
            templateType: 'EMAIL',
            templateFor: purpose,
            emailSubject: newTemplateSubject.trim() || `${fallbackName}`,
            emailBody: '',
            templateContent: payloadBase64,
          },
          handleProgress,
        )
      }

      setUploadProgress(100)
      setUploadState('done')

      if (savedTemplate?.templateId) {
        setFormData((prev) => ({
          ...prev,
          templateId: savedTemplate!.templateId,
          templateName: savedTemplate!.templateName || prev.templateName,
          template: {
            templateId: savedTemplate!.templateId,
            templatePath: savedTemplate!.templatePath,
            subject: savedTemplate!.emailSubject,
            templateFor: savedTemplate!.templateFor,
          },
        }))
        setEditingConfig((prev) =>
          prev
            ? {
                ...prev,
                templateId: savedTemplate!.templateId,
                templateName: savedTemplate!.templateName || prev.templateName,
                template: {
                  templateId: savedTemplate!.templateId,
                  templatePath: savedTemplate!.templatePath,
                  subject: savedTemplate!.emailSubject,
                  templateFor: savedTemplate!.templateFor,
                },
              }
            : prev,
        )
      }

      setSelectedHtmlFile(null)
      setSelectedHtmlBase64('')
      if (fileInputRef.current) fileInputRef.current.value = ''

      // Refresh template list in background so Preview reflects the new HTML immediately
      const refreshedTemplates = await getTemplates().catch(() => templates)
      setTemplates(refreshedTemplates)

      onNotify('HTML template uploaded to Backblaze B2 successfully', 'success')
      return savedTemplate || null
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : 'Failed to upload HTML template')
      setUploadState('error')
      setUploadError(msg)
      onNotify(msg, 'error')
      throw err
    }
  }

  const handleUploadTemplateClick = async () => {
    if (!selectedHtmlFile || uploadState === 'uploading' || uploadState === 'saving') return
    try {
      await performTemplateUpload(formData)
    } catch {
      // Error state & toast already handled in performTemplateUpload
    }
  }

  const loadConfigs = async () => {
    setLoading(true)
    try {
      const [data, tplList] = await Promise.all([
        getSmtpConfigs(),
        getTemplates().catch(() => []),
      ])
      setFailed(false)
      setConfigs(data)
      setTemplates(tplList)
    } catch {
      setFailed(true)
      onNotify('Failed to load SMTP configurations', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadConfigs()
  }, [])

  const handleOpenAdd = () => {
    setEditingConfig(null)
    setFormData(EMPTY_FORM)
    setShowPassword(false)
    resetTemplateUpload()
    setModalOpen(true)
  }

  const handleOpenEdit = (config: SmtpConfigDTO) => {
    const autoFilled: SmtpConfigDTO = {
      ...config,
      password: config.password || '',
      fromEmail: config.fromEmail?.trim() || config.username?.trim() || '',
      fromName: config.fromName?.trim() || 'MBG Card',
      authEnabled: Boolean(config.auth ?? config.authEnabled),
      starttlsEnabled: Boolean(config.tlsEnabled ?? config.starttlsEnabled),
      active: config.active ?? true,
    }
    setEditingConfig(config)
    setFormData(autoFilled)
    setShowPassword(false)
    resetTemplateUpload()
    const linked = findLinkedTemplate(config)
    if (linked) {
      seedPlaceholdersFromHtml(decodeTemplateBody(linked), autoFilled)
    }
    setModalOpen(true)
  }

  const findLinkedTemplate = (config: SmtpConfigDTO): TemplateDTO | null => {
    const targetId = config.template?.templateId ?? config.templateId
    if (targetId) {
      const byId = templates.find((t) => Number(t.templateId) === Number(targetId))
      if (byId) return byId
    }
    if (config.templateName) {
      const name = config.templateName.trim().toLowerCase()
      const byName = templates.find((t) => (t.templateName || '').trim().toLowerCase() === name)
      if (byName) return byName
    }
    if (config.template?.templatePath) {
      const file = config.template.templatePath.split(/[\\/]/).pop()?.toLowerCase() || ''
      const byPath = templates.find(
        (t) => (t.templatePath || '').split(/[\\/]/).pop()?.toLowerCase() === file,
      )
      if (byPath) return byPath
      return {
        templateId: config.template.templateId,
        templateName: file || config.purpose || 'Linked Template',
        templateType: 'EMAIL',
        emailSubject: config.template.subject || config.purpose || 'Email Template',
        emailBody: '',
        templatePath: config.template.templatePath,
      }
    }
    return null
  }

  const decodeTemplateBody = (tpl: TemplateDTO): string => {
    if (tpl.emailBody && tpl.emailBody.trim()) return tpl.emailBody
    if (tpl.templateContent && tpl.templateContent.trim()) {
      try {
        const binary = atob(tpl.templateContent)
        const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
        return new TextDecoder('utf-8').decode(bytes)
      } catch {
        return tpl.templateContent
      }
    }
    return ''
  }

  const renderPreviewHtml = (body: string) => {
    const text = body || ''
    if (!text.trim()) {
      return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:24px;font:13px/1.6 ui-sans-serif,system-ui,sans-serif;color:#64748b;text-align:center}</style></head><body><p><strong>Template HTML content is not available on this server.</strong></p><p>Verify that the template file exists at the configured path.</p></body></html>`
    }
    const isHtml = /<[a-z][\s\S]*>/i.test(text)
    if (isHtml) {
      if (/<html[\s>]/i.test(text)) return text
      return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:12px;font:14px/1.6 ui-sans-serif,system-ui,sans-serif;color:#1e293b;word-break:break-word}img{max-width:100%;height:auto}</style></head><body>${text}</body></html>`
    }
    return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:12px;font:13px/1.6 ui-sans-serif,system-ui,sans-serif;color:#3d4b5f;white-space:pre-wrap;word-break:break-word}</style></head><body>${text}</body></html>`
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.host || !formData.username || !formData.fromEmail) {
      onNotify('Please fill in all required fields (Host, Username, From Email)', 'error')
      return
    }
    if (uploadState === 'uploading' || uploadState === 'saving') {
      return
    }

    setSaving(true)
    try {
      let payload: SmtpConfigDTO = {
        ...formData,
        id: editingConfig?.id ?? formData.id,
        host: formData.host.trim(),
        username: formData.username.trim(),
        fromEmail: formData.fromEmail.trim(),
        auth: formData.authEnabled,
        tlsEnabled: formData.starttlsEnabled,
      }
      if (selectedHtmlFile && selectedHtmlBase64) {
        const uploaded = await performTemplateUpload(formData)
        if (uploaded?.templateId) {
          payload = {
            ...payload,
            templateId: uploaded.templateId,
            template: {
              templateId: uploaded.templateId,
              templatePath: uploaded.templatePath,
              subject: uploaded.emailSubject,
              templateFor: uploaded.templateFor,
            },
          }
        }
      }

      if (editingConfig) {
        await updateSmtpConfig(payload)
        onNotify('SMTP configuration updated successfully', 'success')
      } else {
        await createSmtpConfig(payload)
        onNotify('SMTP configuration created successfully', 'success')
      }
      setModalOpen(false)
      loadConfigs()
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : 'Failed to save SMTP configuration')
      onNotify(msg, 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id?: number) => {
    if (!id) return
    if (!window.confirm('Are you sure you want to delete this SMTP configuration?')) return
    try {
      await deleteSmtpConfig(id)
      onNotify('SMTP configuration deleted', 'success')
      loadConfigs()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete SMTP configuration'
      onNotify(msg, 'error')
    }
  }

  const handleOpenTest = (config: SmtpConfigDTO) => {
    setTestTargetConfig(config)
    setTestRecipient('')
    setTestModalOpen(true)
  }

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!testRecipient || !testTargetConfig) {
      onNotify('Please enter a recipient email address', 'error')
      return
    }
    setTesting(true)
    try {
      await testSmtpEmail(testRecipient, testTargetConfig)
      onNotify(`Test email sent successfully to ${testRecipient}!`, 'success')
      setTestModalOpen(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Test email failed to send'
      onNotify(msg, 'error')
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">SMTP Server Configurations</h3>
            <p className="text-xs text-slate-500">Configure outbound email mailers and delivery credentials</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadConfigs}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add SMTP Configuration
          </button>
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
          <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-slate-600 font-medium">Loading SMTP configurations...</p>
        </div>
      ) : failed ? (
        <LoadFailed what="The mail settings" onRetry={() => void loadConfigs()} />
      ) : configs.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
          <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <Server className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-slate-700">No SMTP Configurations</h4>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            You haven't added any SMTP servers yet. Add your Gmail, SendGrid, or custom mailer to start sending emails.
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add First SMTP
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {configs.map((config, idx) => (
            <div
              key={config.id || idx}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden"
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Server className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                      {config.host}:{config.port}
                      {config.active && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">
                          <Check className="w-3 h-3" /> Active
                        </span>
                      )}
                    </h4>
                    <p className="text-xs text-slate-500">{config.fromName || config.fromEmail}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {(() => {
                    const linked = findLinkedTemplate(config)
                    return linked ? (
                      <button
                        type="button"
                        onClick={() => setPreviewTemplate(linked)}
                        title={`Preview HTML template: ${linked.templateName}`}
                        aria-label={`Preview HTML template: ${linked.templateName}`}
                        className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    ) : null
                  })()}
                  <button
                    type="button"
                    onClick={() => handleOpenTest(config)}
                    title="Send Test Email"
                    className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(config)}
                    title="Edit Configuration"
                    className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  {config.id && (
                    <button
                      type="button"
                      onClick={() => handleDelete(config.id)}
                      title="Delete Configuration"
                      className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                <div>
                  <span className="text-slate-400 block text-[11px] font-semibold uppercase">Username</span>
                  <span className="font-medium truncate block">{config.username}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px] font-semibold uppercase">From Address</span>
                  <span className="font-medium truncate block">{config.fromEmail}</span>
                </div>
                <div className="flex items-center gap-1 mt-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Auth: {(config.auth ?? config.authEnabled) ? 'Yes' : 'No'}</span>
                </div>
                <div className="flex items-center gap-1 mt-1">
                  <Lock className="w-3.5 h-3.5 text-blue-600" />
                  <span>StartTLS: {(config.tlsEnabled ?? config.starttlsEnabled) ? 'Enabled' : 'Disabled'}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto border border-slate-200">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
                  <Server className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    {editingConfig ? 'Edit SMTP Configuration' : 'Add SMTP Configuration'}
                  </h3>
                  <p className="text-xs text-slate-500">Provide outbound server connection credentials</p>
                </div>
              </div>
              <button
                type="button"
                disabled={uploadState === 'uploading' || uploadState === 'saving' || saving}
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    SMTP Host <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. smtp.gmail.com"
                    value={formData.host}
                    onChange={(e) => setFormData({ ...formData, host: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Port <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="587"
                    value={formData.port}
                    onChange={(e) => setFormData({ ...formData, port: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Username / Email <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder="admin@domain.com"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password / App Password {editingConfig && <span className="text-slate-400 font-normal">(Leave blank to keep current)</span>}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••••••"
                    value={formData.password || ''}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="w-full px-3 py-2 pr-9 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-400">Sender details</span>
                  <button
                    type="button"
                    onClick={handleAutoFillSmtpFields}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                  >
                    <Sparkles className="w-3 h-3" />
                    Auto-fill email & name
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      From Email <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="noreply@domain.com"
                      value={formData.fromEmail}
                      onChange={(e) => setFormData({ ...formData, fromEmail: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">From Name</label>
                    <input
                      type="text"
                      placeholder="MBG System"
                      value={formData.fromName}
                      onChange={(e) => setFormData({ ...formData, fromName: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* HTML Email Template Upload (Backblaze B2) */}
              {(() => {
                const linkedTpl = findLinkedTemplate(formData)
                const isUploading = uploadState === 'uploading' || uploadState === 'saving'
                const linkedPath = linkedTpl?.templatePath || formData.template?.templatePath || ''
                const isStoredInB2 = linkedPath.toLowerCase().startsWith('b2://')
                const hasContent = Boolean(linkedTpl && decodeTemplateBody(linkedTpl).trim())
                return (
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <FileCode2 className="w-3.5 h-3.5 text-blue-600" />
                        HTML Email Template
                      </label>
                      {linkedTpl && (
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              hasContent
                                ? isStoredInB2
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {hasContent
                              ? isStoredInB2
                                ? 'In Backblaze B2'
                                : 'Available'
                              : 'File missing'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPreviewTemplate(linkedTpl)}
                            title={`Preview ${linkedTpl.templateName}`}
                            className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {templates.length > 0 && (
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-500">
                          Linked template
                        </label>
                        <select
                          value={linkedTpl?.templateId ?? ''}
                          disabled={isUploading}
                          onChange={(e) => {
                            const id = Number(e.target.value)
                            const chosen = templates.find((t) => Number(t.templateId) === id)
                            if (chosen) {
                              setFormData((prev) => ({
                                ...prev,
                                templateId: chosen.templateId,
                                templateName: chosen.templateName,
                                template: {
                                  templateId: chosen.templateId,
                                  templatePath: chosen.templatePath,
                                  subject: chosen.emailSubject,
                                  templateFor: chosen.templateFor,
                                },
                              }))
                              seedPlaceholdersFromHtml(decodeTemplateBody(chosen), formData)
                            }
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        >
                          <option value="">Select an existing template...</option>
                          {templates.map((t) => (
                            <option key={t.templateId ?? t.templateName} value={t.templateId ?? ''}>
                              {t.templateName} {t.templateFor ? `(${t.templateFor})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {linkedTpl && (
                      <p className="text-[11px] text-slate-500 truncate">
                        Linked: <span className="font-medium text-slate-700">{linkedTpl.templateName}</span>
                        {linkedPath && <span className="text-slate-400"> · {linkedPath.split(/[\\/]/).pop()}</span>}
                      </p>
                    )}

                    {!linkedTpl && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Template name (optional)"
                          value={newTemplateName}
                          disabled={isUploading}
                          onChange={(e) => setNewTemplateName(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                        <input
                          type="text"
                          placeholder="Email subject (optional)"
                          value={newTemplateSubject}
                          disabled={isUploading}
                          onChange={(e) => setNewTemplateSubject(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                      </div>
                    )}

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".html,.htm,text/html"
                      disabled={isUploading}
                      onChange={handleSelectHtmlFile}
                      className="hidden"
                    />

                    <div className="flex items-stretch gap-2">
                      <div
                        role="button"
                        tabIndex={isUploading ? -1 : 0}
                        aria-disabled={isUploading}
                        onClick={() => !isUploading && fileInputRef.current?.click()}
                        onKeyDown={(e) => {
                          if (!isUploading && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault()
                            fileInputRef.current?.click()
                          }
                        }}
                        onDragEnter={handleTemplateDragOver}
                        onDragOver={handleTemplateDragOver}
                        onDragLeave={handleTemplateDragLeave}
                        onDrop={handleTemplateDrop}
                        className={`flex-1 flex flex-col items-center justify-center gap-1 px-3 py-3 text-center rounded-xl border-2 border-dashed transition-colors cursor-pointer select-none ${
                          isUploading
                            ? 'opacity-50 pointer-events-none bg-slate-50 border-slate-200'
                            : isDraggingFile
                              ? 'bg-blue-50 border-blue-500 text-blue-700'
                              : selectedHtmlFile
                                ? 'bg-indigo-50/40 border-indigo-300 hover:bg-indigo-50/70 text-slate-700'
                                : 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-600'
                        }`}
                      >
                        <Upload
                          className={`w-4 h-4 ${isDraggingFile ? 'text-blue-600 animate-bounce' : 'text-blue-600'}`}
                        />
                        {isDraggingFile ? (
                          <span className="text-xs font-semibold text-blue-700">Drop your .html file here</span>
                        ) : selectedHtmlFile ? (
                          <span className="text-xs font-medium text-slate-700 truncate max-w-full">
                            {selectedHtmlFile.name}{' '}
                            <span className="text-slate-400">({formatFileSize(selectedHtmlFile.size)})</span>
                          </span>
                        ) : (
                          <>
                            <span className="text-xs font-medium text-slate-700">
                              Drop HTML file here or <span className="text-blue-600 underline">browse</span>
                            </span>
                            <span className="text-[10px] text-slate-400">Accepts .html or .htm files</span>
                          </>
                        )}
                      </div>

                      {selectedHtmlFile && !isUploading && (
                        <div className="flex flex-col justify-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={handleUploadTemplateClick}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            Upload
                          </button>
                          <button
                            type="button"
                            onClick={resetTemplateUpload}
                            title="Clear selected file"
                            className="inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          >
                            <X className="w-3 h-3" />
                            Clear
                          </button>
                        </div>
                      )}
                    </div>

                    {uploadState !== 'idle' && (
                      <div className="space-y-1.5 pt-0.5">
                        <div className="flex items-center justify-between text-[11px] font-medium">
                          <span
                            className={`inline-flex items-center gap-1.5 ${
                              uploadState === 'done'
                                ? 'text-emerald-700'
                                : uploadState === 'error'
                                  ? 'text-rose-600'
                                  : 'text-blue-700'
                            }`}
                          >
                            {isUploading && <Loader2 className="w-3 h-3 animate-spin" />}
                            {uploadState === 'done' && <CheckCircle2 className="w-3 h-3" />}
                            {uploadState === 'error' && <AlertCircle className="w-3 h-3" />}
                            {uploadState === 'uploading' && 'Uploading HTML template...'}
                            {uploadState === 'saving' && 'Saving to Backblaze B2...'}
                            {uploadState === 'done' && 'Template uploaded to Backblaze B2'}
                            {uploadState === 'error' && (uploadError || 'Upload failed')}
                          </span>
                          {uploadState !== 'error' && (
                            <span className="tabular-nums text-slate-600">{uploadProgress}%</span>
                          )}
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${
                              uploadState === 'done'
                                ? 'bg-emerald-500'
                                : uploadState === 'error'
                                  ? 'bg-rose-500'
                                  : uploadState === 'saving'
                                    ? 'bg-blue-600 animate-pulse'
                                    : 'bg-blue-600'
                            }`}
                            style={{ width: `${uploadState === 'error' ? 100 : uploadProgress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Placeholder Values (Auto-filled + Custom) */}
                    {(() => {
                      const activeSource = getActiveHtmlSource(formData)
                      const detectedKeys = activeSource.html ? extractPlaceholders(activeSource.html) : []
                      const allKeys = Array.from(
                        new Set([
                          'fromEmail',
                          'companyName',
                          ...detectedKeys,
                          ...customPlaceholderKeys,
                        ]),
                      )
                      const handlePreviewWithValues = () => {
                        const rendered = applyPlaceholderValues(activeSource.html, allKeys, formData, 'preview')
                        setPreviewTemplate({
                          templateId: linkedTpl?.templateId,
                          templateName: activeSource.label,
                          templateType: 'EMAIL',
                          emailSubject: activeSource.subject,
                          emailBody: rendered,
                          templatePath: linkedTpl?.templatePath,
                        })
                      }
                      const handleApplyAndUpload = async () => {
                        if (!activeSource.html.trim() || isUploading) return
                        const replaced = applyPlaceholderValues(activeSource.html, allKeys, formData, 'save')
                        const encoded = utf8ToBase64(replaced)
                        try {
                          await performTemplateUpload(formData, encoded, selectedHtmlFile?.name)
                        } catch {
                          // Error state already shown
                        }
                      }

                      return (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setPlaceholdersOpen((v) => !v)}
                            className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-100/70 transition-colors"
                          >
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                              Placeholder Values
                              <span className="px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold">
                                {allKeys.length}
                              </span>
                            </span>
                            {placeholdersOpen ? (
                              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </button>

                          {placeholdersOpen && (
                            <div className="p-3 pt-1.5 space-y-2 border-t border-slate-200/70 bg-white">
                              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                                {allKeys.map((key) => {
                                  const isCustom = customPlaceholderKeys.includes(key)
                                  const autoVal = getAutoPlaceholderValue(key, formData)
                                  const currentVal =
                                    placeholderValues[key] !== undefined
                                      ? placeholderValues[key]
                                      : autoVal ?? ''
                                  return (
                                    <div key={key} className="flex items-center gap-1.5">
                                      <code className="text-[10px] font-semibold px-1.5 py-1 rounded bg-slate-100 text-slate-700 shrink-0 min-w-[105px] truncate">
                                        {`{{${key}}}`}
                                      </code>
                                      <input
                                        type="text"
                                        placeholder={isCustom ? 'Custom value' : 'Enter value...'}
                                        value={currentVal}
                                        disabled={isUploading}
                                        onChange={(e) =>
                                          setPlaceholderValues((prev) => ({
                                            ...prev,
                                            [key]: e.target.value,
                                          }))
                                        }
                                        className="flex-1 min-w-0 px-2 py-1 text-[11px] border border-slate-200 rounded-md focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                      />
                                      <span
                                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                                          isCustom
                                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                            : autoVal !== null
                                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                                        }`}
                                      >
                                        {isCustom ? 'Custom' : autoVal !== null ? 'Auto' : 'Manual'}
                                      </span>
                                      {isCustom && (
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveCustomPlaceholder(key)}
                                          title="Remove placeholder"
                                          className="p-0.5 text-slate-400 hover:text-rose-600"
                                        >
                                          <X className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  )
                                })}
                              </div>

                              {/* Add custom placeholder */}
                              <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                                <input
                                  type="text"
                                  placeholder="Key (e.g. offerCode)"
                                  value={newPlaceholderKey}
                                  disabled={isUploading}
                                  onChange={(e) => setNewPlaceholderKey(e.target.value)}
                                  className="w-[120px] px-2 py-1 text-[11px] border border-slate-200 rounded-md focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                />
                                <input
                                  type="text"
                                  placeholder="Value"
                                  value={newPlaceholderValue}
                                  disabled={isUploading}
                                  onChange={(e) => setNewPlaceholderValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault()
                                      handleAddCustomPlaceholder()
                                    }
                                  }}
                                  className="flex-1 min-w-0 px-2 py-1 text-[11px] border border-slate-200 rounded-md focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                />
                                <button
                                  type="button"
                                  disabled={isUploading}
                                  onClick={handleAddCustomPlaceholder}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md shrink-0"
                                >
                                  <Plus className="w-3 h-3" />
                                  Add
                                </button>
                              </div>

                              {/* Dynamic link hint */}
                              {allKeys.some((k) => isDynamicLinkPlaceholder(k)) && (
                                <p className="text-[10px] text-slate-500 bg-blue-50/60 border border-blue-100 rounded-md px-2 py-1">
                                  <strong>Note:</strong> Acknowledgment &amp; view-details links are auto-generated per customer when sent. Saving keeps generated links dynamic in Backblaze B2.
                                </p>
                              )}

                              {/* Preview / Apply actions */}
                              <div className="flex items-center justify-end gap-1.5 pt-1">
                                <button
                                  type="button"
                                  disabled={!activeSource.html.trim()}
                                  onClick={handlePreviewWithValues}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md disabled:opacity-40"
                                >
                                  <Eye className="w-3 h-3" />
                                  Preview with values
                                </button>
                                <button
                                  type="button"
                                  disabled={!activeSource.html.trim() || isUploading}
                                  onClick={handleApplyAndUpload}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md disabled:opacity-40"
                                >
                                  <Upload className="w-3 h-3" />
                                  Apply & Save to B2
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })()}
                  </div>
                )
              })()}

              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                  <span>Enable Authentication</span>
                  <input
                    type="checkbox"
                    checked={formData.authEnabled}
                    onChange={(e) => setFormData({ ...formData, authEnabled: e.target.checked })}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                  <span>Enable StartTLS</span>
                  <input
                    type="checkbox"
                    checked={formData.starttlsEnabled}
                    onChange={(e) => setFormData({ ...formData, starttlsEnabled: e.target.checked })}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                  <span>Active Default Configuration</span>
                  <input
                    type="checkbox"
                    checked={formData.active}
                    onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  disabled={uploadState === 'uploading' || uploadState === 'saving' || saving}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadState === 'uploading' || uploadState === 'saving'}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors disabled:opacity-50"
                >
                  {(saving || uploadState === 'uploading' || uploadState === 'saving') && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  {uploadState === 'uploading'
                    ? `Uploading ${uploadProgress}%`
                    : uploadState === 'saving'
                      ? 'Uploading...'
                      : saving
                        ? 'Saving...'
                        : editingConfig
                          ? 'Update Config'
                          : 'Create Config'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Test Email Modal */}
      {testModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center">
                  <Send className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Send Test Email</h3>
                  <p className="text-xs text-slate-500">
                    Verify connectivity with {testTargetConfig?.host}:{testTargetConfig?.port}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTestModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSendTest} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Recipient Email <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder="your-email@example.com"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
                <p className="text-[11px] text-slate-400 mt-1.5 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  We will dispatch a sample diagnostic email through this SMTP channel.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTestModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={testing}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm disabled:opacity-50"
                >
                  {testing ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      Send Test
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Linked Template HTML Preview Modal (Preview + HTML Code, matching SMSF) */}
      {previewTemplate && (() => {
        const rawHtml = decodeTemplateBody(previewTemplate)
        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full border border-slate-200 overflow-hidden">
              <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-blue-600" />
                  <h4 className="text-xs font-bold text-slate-800">
                    Template Preview: {previewTemplate.templateName}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewTemplate(null)
                    setPreviewTab('preview')
                  }}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border border-slate-100 bg-slate-50 p-3 rounded-xl text-xs">
                  <div className="truncate">
                    <strong className="text-slate-500 font-medium">Subject: </strong>
                    <span className="font-semibold text-slate-800">{previewTemplate.emailSubject}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => setPreviewTab('preview')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                          previewTab === 'preview'
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Eye className="w-3 h-3" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('code')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                          previewTab === 'code'
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Code2 className="w-3 h-3" />
                        HTML Code
                      </button>
                    </div>
                    {previewTab === 'code' && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(rawHtml)
                          onNotify('HTML code copied to clipboard', 'success')
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg"
                      >
                        <Copy className="w-3 h-3" />
                        Copy
                      </button>
                    )}
                  </div>
                </div>
                {previewTab === 'preview' ? (
                  <div className="p-2 border border-slate-200 rounded-xl bg-white shadow-inner min-h-[360px]">
                    <iframe
                      title="SMTP template preview"
                      sandbox=""
                      referrerPolicy="no-referrer"
                      srcDoc={renderPreviewHtml(rawHtml)}
                      className="w-full min-h-[420px] border-0 bg-white rounded-lg"
                    />
                  </div>
                ) : (
                  <div className="p-4 border border-slate-200 rounded-xl bg-slate-50 max-h-[440px] overflow-auto">
                    <pre className="text-xs font-mono text-slate-800 whitespace-pre-wrap break-all">
                      {rawHtml || 'No HTML content available.'}
                    </pre>
                  </div>
                )}
              </div>
              <div className="p-3 bg-slate-50 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewTemplate(null)
                    setPreviewTab('preview')
                  }}
                  className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg"
                >
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
