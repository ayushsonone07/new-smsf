import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Gift,
  Loader2,
  Sparkles,
} from 'lucide-react'
import { generateOffersAi } from '../api/customer-features.api'
import { parseGeneratedOffers } from './aiOutputParsers'
import { useCustomerSession } from '../../../features/customers/hooks/useCustomerSession'
import './ai-tools.css'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export function CustomerGenerateOfferView() {
  const navigate = useNavigate()
  const { session } = useCustomerSession()

  const [businessName, setBusinessName] = useState(session?.company || session?.name || '')
  const [category, setCategory] = useState('')
  const [month, setMonth] = useState(MONTHS[new Date().getMonth()])

  const [rawResult, setRawResult] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const offers = useMemo(() => parseGeneratedOffers(rawResult), [rawResult])

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault()
    if (!businessName.trim() || !category.trim()) {
      setError('Please enter your business name and category.')
      return
    }

    setLoading(true)
    setError(null)
    try {
      const generated = await generateOffersAi({
        businessName: businessName.trim(),
        category: category.trim(),
        ...(month ? { month } : {}),
      })
      setRawResult(generated.map((offer, idx) => `${idx + 1}. ${offer}`).join('\n\n'))
    } catch (err) {
      setRawResult('')
      setError(err instanceof Error ? err.message : 'Could not generate offers. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 2000)
    } catch {
      setError('Could not copy to clipboard. Please select and copy the text manually.')
    }
  }

  const copyAll = () =>
    offers.map((offer, idx) => `${idx + 1}. ${offer}`).join('\n\n')

  return (
    <div className="cdb-view ai-view">
      <button
        type="button"
        className="ai-back-btn"
        onClick={() => navigate({ to: '/customers/ai-service' })}
      >
        <ArrowLeft size={14} /> Back to AI Tools
      </button>

      <div className="ai-head">
        <div className="ai-head-title-row">
          <div className="ai-head-icon" style={{ background: '#dbe7fd', color: 'var(--color-blue-500)' }}>
            <Gift size={18} />
          </div>
          <h1>Generate High-Converting Offers</h1>
        </div>
        <p>
          Generate 10 Instagram Reels offers with comment-to-DM calls to action, tailored to your
          business, category and target month.
        </p>
      </div>

      <div className={`ai-tools-grid ${offers.length > 0 || loading ? 'has-results' : ''}`}>
        <form className="ai-card ai-form-card" onSubmit={handleGenerate}>
          <div className="ai-field">
            <label className="ai-label" htmlFor="offer-business-name">
              Business / Brand Name
            </label>
            <input
              id="offer-business-name"
              type="text"
              required
              maxLength={120}
              className="ai-input"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g. Acme Tech Solutions"
            />
          </div>

          <div className="ai-field">
            <label className="ai-label" htmlFor="offer-category">
              Business Category
            </label>
            <input
              id="offer-category"
              type="text"
              required
              maxLength={120}
              className="ai-input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Salon & Spa in Jabalpur"
            />
          </div>

          <div className="ai-field">
            <label className="ai-label" htmlFor="offer-month">
              Target Month / Season
            </label>
            <select
              id="offer-month"
              className="ai-select"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            >
              <option value="">Any month / Not specific</option>
              {MONTHS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <button type="submit" className="ai-submit" disabled={loading}>
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {loading ? 'Generating Offers...' : 'Generate 10 Offers Now'}
          </button>

          {error ? (
            <div className="ai-error" role="alert">
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          ) : null}
        </form>

        {loading ? (
          <div className="ai-loading-card">
            <Loader2 size={18} className="animate-spin" />
            <span>Writing 10 offers for {businessName || 'your business'}...</span>
          </div>
        ) : offers.length > 0 ? (
          <div className="ai-results">
            <div className="ai-results-head">
              <div>
                <h2>Generated Offers ({offers.length})</h2>
                <span className="ai-results-hint">
                  Copy any offer and paste it into your reel caption or DM.
                </span>
              </div>
              <button
                type="button"
                className={`ai-copy-btn ${copiedKey === 'all' ? 'is-copied' : ''}`}
                onClick={() => void handleCopy(copyAll(), 'all')}
              >
                {copiedKey === 'all' ? <Check size={12} /> : <Copy size={12} />}
                {copiedKey === 'all' ? 'All Copied' : 'Copy All'}
              </button>
            </div>

            <div className="ai-offer-list">
              {offers.map((offerText, idx) => {
                const key = `offer-${idx}`
                const copied = copiedKey === key
                return (
                  <div className="ai-offer-card" key={key}>
                    <div className="ai-offer-body">
                      <div className="ai-offer-number">{idx + 1}</div>
                      <p className="ai-offer-text">{offerText}</p>
                    </div>
                    <button
                      type="button"
                      className={`ai-copy-btn ${copied ? 'is-copied' : ''}`}
                      onClick={() => void handleCopy(offerText, key)}
                    >
                      {copied ? <Check size={12} /> : <Copy size={12} />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="ai-empty-card">
            <strong>Your offers will appear here.</strong> Enter your business name, category and
            month, then generate 10 ready-to-post Instagram Reels offers.
          </div>
        )}
      </div>
    </div>
  )
}
