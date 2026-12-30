import { useState, useEffect, useMemo } from 'react'
import {
  FileText,
  Plus,
  Trash2,
  Pencil,
  Eye,
  Search,
  X,
  RefreshCw,
  Mail,
  MessageCircle,
  Bell,
} from 'lucide-react'
import {
  getTemplates,
  createTemplate,
  updateTemplate,
  type TemplateDTO,
} from '../../../api/config.api'
import { LoadFailed } from './TabState'
import { TablePagination } from '../../../components/ui/TablePagination'

interface TemplatesTabProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void
}

const VARIABLE_TAGS = [
  '{{customerName}}',
  '{{companyName}}',
  '{{serviceName}}',
  '{{departmentName}}',
  '{{amount}}',
  '{{link}}',
  '{{phone}}',
  '{{date}}',
]

/** "{{customerName}}" is shown as "customer name": the real value is only known when the mail is sent. */
const tagName = (tag: string) => tag.replace(/[{}]/g, '').replace(/([A-Z])/g, ' $1').toLowerCase()

const TYPES: Record<string, { label: string; icon: typeof Mail; tone: string }> = {
  EMAIL: { label: 'Email', icon: Mail, tone: 'bg-indigo-100 text-indigo-700' },
  WHATSAPP: { label: 'WhatsApp', icon: MessageCircle, tone: 'bg-green-100 text-green-700' },
  NOTIFICATION: { label: 'Notification', icon: Bell, tone: 'bg-amber-100 text-amber-700' },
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

const plainTextSnippet = (html = '') => {
  if (!html.trim()) return ''
  try {
    return (new DOMParser().parseFromString(html, 'text/html').body.textContent || '')
      .replace(/\s+/g, ' ')
      .trim()
  } catch {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  }
}

const formatTemplateDate = (value?: string) => {
  if (!value) return 'Active'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Active'
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

const EMPTY_TEMPLATE: TemplateDTO = {
  templateName: '',
  templateType: 'EMAIL',
  emailSubject: '',
  emailBody: '',
}

export function TemplatesTab({ onNotify }: TemplatesTabProps) {
  const [templates, setTemplates] = useState<TemplateDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | string | null>(null)

  // Form modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<TemplateDTO | null>(null)
  const [formData, setFormData] = useState<TemplateDTO>(EMPTY_TEMPLATE)
  const [saving, setSaving] = useState(false)

  // Preview modal
  const [previewTemplate, setPreviewTemplate] = useState<TemplateDTO | null>(null)

  const loadTemplates = async () => {
    setLoading(true)
    try {
      const data = await getTemplates()
      setFailed(false)
      setTemplates(data)
    } catch {
      setFailed(true)
      onNotify('Failed to load templates', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadTemplates()
  }, [])

  const filteredTemplates = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return templates.filter((tpl) => {
      const tplType = (tpl.templateType || 'EMAIL').toUpperCase()
      const matchesSearch =
        !q ||
        `${tpl.emailSubject || ''} ${tpl.templateName || ''} ${tpl.templateFor || ''}`
          .toLowerCase()
          .includes(q)
      const matchesType = !filterType || tplType === filterType
      return matchesSearch && matchesType
    })
  }, [templates, searchTerm, filterType])

  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(15)
  const safePage = Math.min(page, Math.max(0, Math.ceil(filteredTemplates.length / pageSize) - 1))
  const pagedTemplates = filteredTemplates.slice(safePage * pageSize, (safePage + 1) * pageSize)

  const handleOpenAdd = () => {
    setEditingTemplate(null)
    setFormData(EMPTY_TEMPLATE)
    setModalOpen(true)
  }

  const handleOpenEdit = (tpl: TemplateDTO) => {
    setEditingTemplate(tpl)
    setFormData({
      ...tpl,
      templateType: (tpl.templateType || 'EMAIL').toUpperCase(),
      emailBody: decodeTemplateBody(tpl),
    })
    setModalOpen(true)
  }

  const handleInsertTag = (tag: string) => {
    setFormData((prev: TemplateDTO) => ({
      ...prev,
      emailBody: prev.emailBody + ' ' + tag + ' ',
    }))
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.templateName.trim() || !formData.emailSubject.trim()) {
      onNotify('Template Name and Subject are required', 'error')
      return
    }

    setSaving(true)
    try {
      if (editingTemplate) {
        await updateTemplate('edit', formData)
        onNotify('Template updated successfully', 'success')
      } else {
        await createTemplate(formData)
        onNotify('Template created successfully', 'success')
      }
      setModalOpen(false)
      loadTemplates()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save template'
      onNotify(msg, 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (tpl: TemplateDTO) => {
    try {
      await updateTemplate('delete', tpl)
      setConfirmDeleteId(null)
      onNotify('Template deleted', 'success')
      loadTemplates()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete template'
      onNotify(msg, 'error')
    }
  }

  // The template body is admin-written HTML. It is shown in a sandboxed iframe (no scripts,
  // no same-origin access), so HTML in a template can never run in the CRM page
  // (security audit, lock 7). Styles are inline because the iframe has no Tailwind.
  const renderPreviewContent = (body: string) => {
    let text = body || ''
    VARIABLE_TAGS.forEach((tag) => {
      text = text.replaceAll(
        tag,
        `<strong style="color:#2563eb;background:#eaf1fe;padding:0 4px;border-radius:4px">${tagName(tag)}</strong>`,
      )
    })
    const isHtml = /<[a-z][\s\S]*>/i.test(text)
    if (isHtml) {
      if (/<html[\s>]/i.test(text)) return text
      return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:12px;font:14px/1.6 ui-sans-serif,system-ui,sans-serif;color:#1e293b;word-break:break-word}img{max-width:100%;height:auto}</style></head><body>${text}</body></html>`
    }
    return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:12px;font:13px/1.6 ui-sans-serif,system-ui,sans-serif;color:#3d4b5f;white-space:pre-wrap;word-break:break-word}</style></head><body>${text}</body></html>`
  }

  const control = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'
  const iconBtn = 'rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors cursor-pointer'

  return (
    <div className="space-y-5 py-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Message templates</h3>
          <p className="text-sm text-slate-500">Email, WhatsApp and notification messages</p>
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
        >
          <Plus size={16} /> New template
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <label className={`${control} flex flex-1 min-w-[220px] items-center gap-2 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100`}>
          <Search size={16} className="shrink-0 text-slate-400" />
          <input
            type="text"
            className="w-full bg-transparent text-sm outline-none"
            placeholder="Search by subject or category"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value)
              setPage(0)
            }}
          />
        </label>
        <select
          className={`${control} cursor-pointer`}
          value={filterType}
          onChange={(e) => {
            setFilterType(e.target.value)
            setPage(0)
          }}
          aria-label="Type"
        >
          <option value="">All types</option>
          {Object.entries(TYPES).map(([key, v]) => (
            <option key={key} value={key}>{v.label}</option>
          ))}
        </select>
        <button
          type="button"
          className={`${control} cursor-pointer hover:bg-slate-50 disabled:opacity-50`}
          onClick={loadTemplates}
          disabled={loading}
          aria-label="Refresh"
          title="Refresh"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* List */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-600">Loading templates...</p>
        </div>
      ) : failed ? (
        <LoadFailed what="The templates" onRetry={() => void loadTemplates()} />
      ) : (
        <>
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {pagedTemplates.map((tpl, idx) => {
              const rowId = tpl.templateId ?? idx
              const meta = TYPES[(tpl.templateType || 'EMAIL').toUpperCase()] || TYPES.EMAIL
              const TypeIcon = meta.icon
              const decodedBody = decodeTemplateBody(tpl)
              const snippet = plainTextSnippet(decodedBody)
              const category = tpl.templateName || tpl.templateFor || 'General'
              return (
                <li key={rowId} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-slate-50/70 transition-colors">
                  <span className={`shrink-0 rounded-lg p-2 ${meta.tone}`} title={meta.label}>
                    <TypeIcon size={18} />
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewTemplate(tpl)}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <div className="truncate text-sm font-semibold text-slate-900">
                      {tpl.emailSubject || tpl.templateName}
                    </div>
                    <div className={`truncate text-xs ${snippet ? 'text-slate-500' : 'text-amber-700'}`}>
                      {snippet || 'Body is empty'}
                    </div>
                  </button>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                    {category}
                  </span>
                  <span className="w-24 shrink-0 text-right text-xs text-slate-500">
                    {formatTemplateDate(tpl.createdAt)}
                  </span>
                  {confirmDeleteId === rowId ? (
                    <span className="flex shrink-0 items-center gap-2 text-xs font-medium">
                      <button
                        type="button"
                        className="cursor-pointer rounded-md bg-red-600 px-3 py-1.5 text-white hover:bg-red-700"
                        onClick={() => void handleDelete(tpl)}
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        className="cursor-pointer rounded-md px-2 py-1.5 text-slate-600 hover:bg-slate-100"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Keep
                      </button>
                    </span>
                  ) : (
                    <span className="flex shrink-0 items-center">
                      <button
                        type="button"
                        className={iconBtn}
                        onClick={() => setPreviewTemplate(tpl)}
                        aria-label="Preview"
                        title="Preview"
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        type="button"
                        className={iconBtn}
                        onClick={() => handleOpenEdit(tpl)}
                        aria-label="Edit"
                        title="Edit"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        type="button"
                        className="rounded-md p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                        onClick={() => setConfirmDeleteId(rowId)}
                        aria-label="Delete"
                        title="Delete"
                      >
                        <Trash2 size={16} />
                      </button>
                    </span>
                  )}
                </li>
              )
            })}
            {!filteredTemplates.length && (
              <li className="p-8 text-center text-sm text-slate-500">
                No templates match. Clear the search or change the type.
              </li>
            )}
          </ul>
          {filteredTemplates.length > pageSize && (
            <TablePagination
              page={safePage}
              pageSize={pageSize}
              totalResults={filteredTemplates.length}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size)
                setPage(0)
              }}
              pageSizeOptions={[15, 30, 50]}
            />
          )}
        </>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-slate-200">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    {editingTemplate ? 'Edit Template' : 'Create Template'}
                  </h3>
                  <p className="text-xs text-slate-500">Configure parameters and layout for messages</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Template Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Welcome Customer Onboarding"
                    value={formData.templateName}
                    onChange={(e) => setFormData({ ...formData, templateName: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
                  <select
                    value={formData.templateType}
                    onChange={(e) => setFormData({ ...formData, templateType: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
                  >
                    <option value="EMAIL">Email</option>
                    <option value="WHATSAPP">WhatsApp</option>
                    <option value="NOTIFICATION">Notification</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subject Line <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Welcome to MBG Card - Your service is scheduled"
                  value={formData.emailSubject}
                  onChange={(e) => setFormData({ ...formData, emailSubject: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Body Content (Insert dynamic placeholders below)
                  </label>
                  <span className="text-[11px] text-slate-400">Click tag to insert</span>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-2 p-2 bg-slate-50 border border-slate-100 rounded-lg">
                  {VARIABLE_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleInsertTag(tag)}
                      className="px-2 py-0.5 text-[11px] font-mono bg-white border border-slate-200 rounded text-slate-700 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-600 transition-colors"
                    >
                      {tag}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={8}
                  placeholder={`Hi {{customerName}},\n\nYour {{serviceName}} request for {{companyName}} has been received.\n\nBest regards,\nMBG Support`}
                  value={formData.emailBody}
                  onChange={(e) => setFormData({ ...formData, emailBody: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPreviewTemplate(formData)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Preview HTML
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : editingTemplate ? 'Update Template' : 'Create Template'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewTemplate && (() => {
        const previewBody = decodeTemplateBody(previewTemplate)
        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
            onClick={() => setPreviewTemplate(null)}
          >
            <div
              className="w-full max-w-2xl rounded-xl bg-white p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-semibold text-slate-900">
                    {previewTemplate.emailSubject || previewTemplate.templateName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {previewTemplate.templateName} · {(TYPES[(previewTemplate.templateType || 'EMAIL').toUpperCase()] || TYPES.EMAIL).label}
                  </p>
                </div>
                <button
                  type="button"
                  className={iconBtn}
                  onClick={() => setPreviewTemplate(null)}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>
              {previewBody ? (
                <iframe
                  title="Template preview"
                  sandbox=""
                  referrerPolicy="no-referrer"
                  srcDoc={renderPreviewContent(previewBody)}
                  className="h-96 w-full rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  This template has no body yet. Edit it to add one.
                </p>
              )}
            </div>
          </div>
        )
      })()}
    </div>
  )
}
