import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Send, X } from 'lucide-react'

export interface FieldUpdateTarget {
  fieldKey: string
  fieldLabel: string
  currentValue: string
}

interface RequestFieldUpdateModalProps {
  target: FieldUpdateTarget | null
  isSubmitting: boolean
  onClose: () => void
  onSubmit: (payload: { requestedValue: string; message: string }) => void
}

export function RequestFieldUpdateModal({
  target,
  isSubmitting,
  onClose,
  onSubmit,
}: RequestFieldUpdateModalProps) {
  const [requestedValue, setRequestedValue] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!target) return
    setRequestedValue(target.currentValue)
    setMessage('')
    setError('')
  }, [target])

  useEffect(() => {
    if (!target) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [target, isSubmitting, onClose])

  if (!target) return null

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!requestedValue.trim() && !message.trim()) {
      setError('Please enter the new value you want or a note for Onboarding.')
      return
    }
    setError('')
    onSubmit({
      requestedValue: requestedValue.trim(),
      message: message.trim(),
    })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="request-update-modal-title"
      onClick={() => {
        if (!isSubmitting) onClose()
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        display: 'grid',
        placeItems: 'center',
        padding: '16px',
        background: 'rgba(15, 27, 45, 0.45)',
        backdropFilter: 'blur(2px)',
      }}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '460px',
          borderRadius: '14px',
          background: '#ffffff',
          border: '1px solid #dbe2ef',
          boxShadow: '0 24px 48px -12px rgba(15, 27, 45, 0.25)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '16px 20px',
            borderBottom: '1px solid #e6ebf2',
            background: '#f8faff',
          }}
        >
          <div>
            <span
              style={{
                display: 'block',
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                color: 'var(--color-amber-600)',
              }}
            >
              View-Only Profile
            </span>
            <h3
              id="request-update-modal-title"
              style={{ margin: '2px 0 0', fontSize: '16px', fontWeight: 700, color: 'var(--color-slate-900)' }}
            >
              Request update: {target.fieldLabel}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              border: '1px solid #dbe2ef',
              background: '#ffffff',
              color: '#475569',
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
            }}
          >
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '18px 20px', display: 'grid', gap: '14px' }}>
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              border: '1px solid #e6ebf2',
              background: '#f8fafc',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Current Value
            </div>
            <div style={{ marginTop: '3px', fontSize: '13px', fontWeight: 600, color: '#1e293b', wordBreak: 'break-word' }}>
              {target.currentValue || '— Not set —'}
            </div>
          </div>

          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b' }}>
              Requested New Value
            </span>
            <input
              type="text"
              value={requestedValue}
              onChange={(event) => setRequestedValue(event.target.value)}
              placeholder={`Enter updated ${target.fieldLabel.toLowerCase()}`}
              autoFocus
              style={{
                width: '100%',
                minHeight: '40px',
                padding: '8px 12px',
                borderRadius: '9px',
                border: '1px solid #cbd5e1',
                fontSize: '14px',
                color: 'var(--color-slate-900)',
                outline: 'none',
              }}
            />
          </label>

          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b' }}>
              Note / Reason (optional)
            </span>
            <textarea
              rows={3}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Add any extra details for the Onboarding team..."
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '9px',
                border: '1px solid #cbd5e1',
                fontSize: '13px',
                color: 'var(--color-slate-900)',
                resize: 'vertical',
                outline: 'none',
              }}
            />
          </label>

          {error ? (
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-red-600)' }}>{error}</div>
          ) : null}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              style={{
                padding: '8px 14px',
                borderRadius: '9px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#334155',
                fontSize: '13px',
                fontWeight: 600,
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 16px',
                borderRadius: '9px',
                border: 'none',
                background: '#2459e0',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 700,
                cursor: isSubmitting ? 'wait' : 'pointer',
                opacity: isSubmitting ? 0.75 : 1,
              }}
            >
              {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              Request this update
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
