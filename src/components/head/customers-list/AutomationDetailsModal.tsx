import { useEffect, useState } from 'react'
import { Eye, EyeOff, Info, Loader2, X } from 'lucide-react'
import {
  saveAutomationDetails,
  type AutomationDetailsData,
} from '../../../api/autowebsion.api'

interface AutomationDetailsModalProps {
  isOpen: boolean
  mode: 'submit' | 'view'
  customerId: number | null
  businessName?: string
  initialData?: AutomationDetailsData | null
  onClose: () => void
  onSaved?: (data: AutomationDetailsData) => void
  onSwitchToEdit?: () => void
}

export function AutomationDetailsModal({
  isOpen,
  mode,
  customerId,
  businessName,
  initialData,
  onClose,
  onSaved,
  onSwitchToEdit,
}: AutomationDetailsModalProps) {
  const [apiLink, setApiLink] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [chatBot, setChatBot] = useState<boolean | null>(null)
  const [businessVerified, setBusinessVerified] = useState<boolean | null>(null)
  const [commentAutomation, setCommentAutomation] = useState<boolean | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    const hasSubmittedValues = Boolean(initialData?.apiLink)
    setApiLink(initialData?.apiLink || '')
    setEmail(initialData?.email || '')
    setPassword(initialData?.password || '')
    setChatBot(hasSubmittedValues && typeof initialData?.chatBot === 'boolean' ? initialData.chatBot : null)
    setBusinessVerified(
      hasSubmittedValues && typeof initialData?.businessVerified === 'boolean'
        ? initialData.businessVerified
        : null,
    )
    setCommentAutomation(
      hasSubmittedValues && typeof initialData?.commentAutomation === 'boolean'
        ? initialData.commentAutomation
        : null,
    )
    setShowPassword(false)
    setError(null)
  }, [isOpen, initialData])

  if (!isOpen || !customerId) return null

  const isWaiting = initialData?.status === 'WAITING_FOR_DETAILS' || !initialData?.apiLink

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!customerId) return
    if (
      !apiLink.trim() ||
      !email.trim() ||
      !password.trim() ||
      chatBot === null ||
      businessVerified === null ||
      commentAutomation === null
    ) {
      setError(
        'All fields are required (API Link, Email, Password, ChatBot, Business Verified, and Comment Automation).',
      )
      return
    }
    setSaving(true)
    setError(null)
    try {
      const saved = await saveAutomationDetails(customerId, {
        apiLink: apiLink.trim(),
        email: email.trim(),
        password: password.trim(),
        chatBot,
        businessVerified,
        commentAutomation,
      })
      onSaved?.(saved)
      onClose()
    } catch (err: any) {
      setError(err?.message || 'Failed to save automation details.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-xl bg-white shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 sm:px-5 py-3.5 bg-slate-50">
          <div className="flex items-center gap-2 min-w-0">
            <Info size={18} className="text-amber-600 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 break-words">
                {mode === 'submit'
                  ? 'Submit Automation Details'
                  : 'Automation Submitted Details'}
              </h3>
              {businessName ? (
                <p className="text-xs text-slate-500 break-words">{businessName}</p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {mode === 'view' ? (
          <div className="p-4 sm:p-5 space-y-4">
            {isWaiting ? (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
                Waiting for details submission. Automation SOPs are completed, but credentials and automation flags have not been submitted yet.
              </div>
            ) : (
              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-3 gap-2 border-b border-slate-100 pb-2">
                  <span className="text-slate-500 font-medium">API Link</span>
                  <span className="col-span-2 break-all text-slate-900">{initialData?.apiLink || '-'}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 border-b border-slate-100 pb-2">
                  <span className="text-slate-500 font-medium">Email</span>
                  <span className="col-span-2 break-all text-slate-900">{initialData?.email || '-'}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 border-b border-slate-100 pb-2 items-center">
                  <span className="text-slate-500 font-medium">Password</span>
                  <div className="col-span-2 flex items-center gap-2">
                    <span className="font-mono text-slate-900">
                      {showPassword ? (initialData?.password || '-') : '••••••••'}
                    </span>
                    {initialData?.password ? (
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        className="text-slate-500 hover:text-slate-800"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 border-b border-slate-100 pb-2">
                  <span className="text-slate-500 font-medium">ChatBot</span>
                  <span className="col-span-2 font-medium text-slate-900">
                    {initialData?.chatBot ? 'Yes' : 'No'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 border-b border-slate-100 pb-2">
                  <span className="text-slate-500 font-medium">Business Verified</span>
                  <span className="col-span-2 font-medium text-slate-900">
                    {initialData?.businessVerified ? 'Yes' : 'No'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 border-b border-slate-100 pb-2">
                  <span className="text-slate-500 font-medium">Comment Automation</span>
                  <span className="col-span-2 font-medium text-slate-900">
                    {initialData?.commentAutomation ? 'Yes' : 'No'}
                  </span>
                </div>
                {(initialData?.submittedBy || initialData?.submittedAt) ? (
                  <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
                    {initialData?.submittedBy ? (
                      <div><span className="font-medium">Submitted By:</span> {initialData.submittedBy}</div>
                    ) : null}
                    {initialData?.submittedAt ? (
                      <div>
                        <span className="font-medium">Submitted At:</span>{' '}
                        {new Date(initialData.submittedAt).toLocaleString()}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {onSwitchToEdit ? (
                <button
                  type="button"
                  onClick={onSwitchToEdit}
                  className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100"
                >
                  {isWaiting ? 'Submit Details' : 'Update Details'}
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
              All Automation SOPs are completed and acknowledgement has been sent. Please submit the Automation setup details below.
            </div>

            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            ) : null}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  API Link <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={apiLink}
                  onChange={(e) => setApiLink(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-9 text-sm focus:border-blue-500 focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                {(
                  [
                    ['ChatBot', chatBot, setChatBot],
                    ['Business Verified', businessVerified, setBusinessVerified],
                    ['Comment Automation', commentAutomation, setCommentAutomation],
                  ] as const
                ).map(([label, value, setter]) => (
                  <div key={label} className="rounded-lg border border-slate-200 p-2.5">
                    <div className="text-xs font-medium text-slate-700 mb-1.5">
                      {label} <span className="text-red-500">*</span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setter(true)}
                        className={`flex-1 rounded px-2 py-1 text-xs font-medium border ${
                          value === true
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setter(false)}
                        className={`flex-1 rounded px-2 py-1 text-xs font-medium border ${
                          value === false
                            ? 'bg-slate-700 text-white border-slate-700'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        No
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : null}
                Save Details
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
