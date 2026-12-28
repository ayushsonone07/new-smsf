import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Loader2,
  Megaphone,
  Sparkles,
} from 'lucide-react'
import { generateMetaAdsScriptAi } from '../api/customer-features.api'
import { parseMetaAdsScript } from './aiOutputParsers'
import { useCustomerSession } from '../../../features/customers/hooks/useCustomerSession'
import './ai-tools.css'

const TONES = [
  { value: 'WARM & FRIENDLY', label: 'Warm & Friendly' },
  { value: 'URGENT & EXCITING', label: 'Urgent & Exciting' },
  { value: 'PREMIUM & ASPIRATIONAL', label: 'Premium & Aspirational' },
]

const LANGUAGES = [
  { value: 'HINGLISH', label: 'Hinglish' },
  { value: 'ENGLISH', label: 'English' },
  { value: 'HINDI', label: 'Pure Hindi' },
  { value: 'MARATHI', label: 'Marathi' },
  { value: 'TAMIL', label: 'Tamil' },
  { value: 'TELUGU', label: 'Telugu' },
  { value: 'KANNADA', label: 'Kannada' },
  { value: 'MALAYALAM', label: 'Malayalam' },
  { value: 'BENGALI', label: 'Bengali' },
  { value: 'GUJARATI', label: 'Gujarati' },
  { value: 'PUNJABI', label: 'Punjabi' },
  { value: 'ODIA', label: 'Odia' },
  { value: 'URDU', label: 'Urdu' },
  { value: 'ASSAMESE', label: 'Assamese' },
]

const SPEAKER_TYPES = [
  { value: '', label: 'Auto (based on gender)' },
  { value: 'FOUNDER HIMSELF', label: 'Founder himself' },
  { value: 'FEMALE MODEL', label: 'Female model' },
  { value: 'MALE MODEL', label: 'Male model' },
]

export function CustomerMetaAdsScriptView() {
  const navigate = useNavigate()
  const { session } = useCustomerSession()

  const [businessName, setBusinessName] = useState(session?.company || session?.name || '')
  const [businessType, setBusinessType] = useState('')
  const [city, setCity] = useState('')
  const [targetCustomer, setTargetCustomer] = useState('')
  const [speakerGender, setSpeakerGender] = useState<'MALE' | 'FEMALE'>('FEMALE')
  const [speakerType, setSpeakerType] = useState('')
  const [coreService, setCoreService] = useState('')
  const [offer, setOffer] = useState('')
  const [tonePreference, setTonePreference] = useState(TONES[0].value)
  const [language, setLanguage] = useState('HINGLISH')
  const [usp, setUsp] = useState('')
  const [competitorPain, setCompetitorPain] = useState('')

  const [rawResult, setRawResult] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const parsed = useMemo(() => parseMetaAdsScript(rawResult), [rawResult])

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault()
    if (
      !businessName.trim() ||
      !businessType.trim() ||
      !city.trim() ||
      !targetCustomer.trim() ||
      !coreService.trim() ||
      !offer.trim()
    ) {
      setError('Please fill in all required business details.')
      return
    }

    setLoading(true)
    setError(null)
    try {
      const result = await generateMetaAdsScriptAi({
        businessName,
        businessType,
        businessCategory: businessType,
        city,
        targetCustomer,
        speakerGender,
        speakerType,
        coreService,
        offer,
        keyOffer: offer,
        mainProblem: competitorPain || coreService,
        tonePreference,
        language,
        usp,
        competitorPain,
      })
      const sections = [
        `Script:\n${result.fullScript || [result.hook, result.problem, result.solution, result.cta].filter(Boolean).join('\n\n')}`,
      ]
      setRawResult(sections.join('\n\n'))
    } catch (err) {
      setRawResult('')
      setError(
        err instanceof Error ? err.message : 'Could not generate the ad script. Please try again.',
      )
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

  const notesText = parsed.directorsNote.map((note) => `- ${note}`).join('\n')
  const hooksText = parsed.hookVariants.map((hook, idx) => `${idx + 1}. ${hook}`).join('\n')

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
          <div className="ai-head-icon" style={{ background: 'var(--color-blue-100)', color: 'var(--color-blue-600)' }}>
            <Megaphone size={18} />
          </div>
          <h1>Meta &amp; Reel Ad Script Generator</h1>
        </div>
        <p>
          Create a 66-second direct-to-camera ad script with hook, problem, solution, offer and CTA,
          plus director&apos;s notes and hook variants.
        </p>
      </div>

      <div className={`ai-tools-grid ${rawResult || loading ? 'has-results' : ''}`}>
        <form className="ai-card ai-form-card" onSubmit={handleGenerate}>
          <div className="ai-field">
            <label className="ai-label" htmlFor="ads-business-name">
              Business Name
            </label>
            <input
              id="ads-business-name"
              type="text"
              required
              maxLength={120}
              className="ai-input"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g. Glow Beauty Studio"
            />
          </div>

          <div className="ai-field-row">
            <div className="ai-field">
              <label className="ai-label" htmlFor="ads-business-type">
                Business Type
              </label>
              <input
                id="ads-business-type"
                type="text"
                required
                maxLength={80}
                className="ai-input"
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                placeholder="e.g. Salon, Gym, Clinic"
              />
            </div>

            <div className="ai-field">
              <label className="ai-label" htmlFor="ads-city">
                City
              </label>
              <input
                id="ads-city"
                type="text"
                required
                maxLength={80}
                className="ai-input"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Jabalpur"
              />
            </div>
          </div>

          <div className="ai-field">
            <label className="ai-label" htmlFor="ads-target-customer">
              Target Customer
            </label>
            <input
              id="ads-target-customer"
              type="text"
              required
              maxLength={200}
              className="ai-input"
              value={targetCustomer}
              onChange={(e) => setTargetCustomer(e.target.value)}
              placeholder="e.g. Working women aged 25-40"
            />
          </div>

          <div className="ai-field">
            <span className="ai-label">Speaker Gender</span>
            <div className="ai-segmented" role="group" aria-label="Speaker gender">
              {(['FEMALE', 'MALE'] as const).map((gender) => (
                <button
                  key={gender}
                  type="button"
                  className={`ai-segmented-btn ${speakerGender === gender ? 'is-active' : ''}`}
                  aria-pressed={speakerGender === gender}
                  onClick={() => setSpeakerGender(gender)}
                >
                  {gender === 'FEMALE' ? 'Female' : 'Male'}
                </button>
              ))}
            </div>
          </div>

          <div className="ai-field">
            <label className="ai-label" htmlFor="ads-speaker-type">
              Speaker Type
            </label>
            <select
              id="ads-speaker-type"
              className="ai-select"
              value={speakerType}
              onChange={(e) => setSpeakerType(e.target.value)}
            >
              {SPEAKER_TYPES.map((type) => (
                <option key={type.value || 'auto'} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          <div className="ai-field">
            <label className="ai-label" htmlFor="ads-core-service">
              Core Service to Highlight
            </label>
            <input
              id="ads-core-service"
              type="text"
              required
              maxLength={200}
              className="ai-input"
              value={coreService}
              onChange={(e) => setCoreService(e.target.value)}
              placeholder="e.g. Hydra Facial"
            />
          </div>

          <div className="ai-field">
            <label className="ai-label" htmlFor="ads-offer">
              Offer to Feature
            </label>
            <input
              id="ads-offer"
              type="text"
              required
              maxLength={200}
              className="ai-input"
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
              placeholder="e.g. 30% off first visit"
            />
          </div>

          <div className="ai-field">
            <label className="ai-label" htmlFor="ads-tone">
              Tone Preference
            </label>
            <select
              id="ads-tone"
              className="ai-select"
              value={tonePreference}
              onChange={(e) => setTonePreference(e.target.value)}
            >
              {TONES.map((tone) => (
                <option key={tone.value} value={tone.value}>
                  {tone.label}
                </option>
              ))}
            </select>
          </div>

          <div className="ai-field">
            <label className="ai-label" htmlFor="ads-language">
              Script Language
            </label>
            <select
              id="ads-language"
              className="ai-select"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>

          <details className="ai-optional">
            <summary>Optional details (USP, competitor pain)</summary>
            <div className="ai-optional-body">
              <div className="ai-field">
                <label className="ai-label" htmlFor="ads-usp">
                  USP / Signature Line
                </label>
                <input
                  id="ads-usp"
                  type="text"
                  maxLength={200}
                  className="ai-input"
                  value={usp}
                  onChange={(e) => setUsp(e.target.value)}
                  placeholder="e.g. Glow that lasts"
                />
              </div>

              <div className="ai-field">
                <label className="ai-label" htmlFor="ads-competitor-pain">
                  Competitor Pain to Reference
                </label>
                <input
                  id="ads-competitor-pain"
                  type="text"
                  maxLength={200}
                  className="ai-input"
                  value={competitorPain}
                  onChange={(e) => setCompetitorPain(e.target.value)}
                  placeholder="e.g. Local salons make you wait 3 hours"
                />
              </div>
            </div>
          </details>

          <button type="submit" className="ai-submit" disabled={loading}>
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {loading ? 'Generating Script...' : 'Generate Ad Script'}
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
            <span>Writing your direct-to-camera ad script...</span>
          </div>
        ) : rawResult ? (
          <div className="ai-results">
            <div className="ai-results-head">
              <div>
                <h2>Your Ad Script</h2>
                <span className="ai-results-hint">
                  {LANGUAGES.find((lang) => lang.value === language)?.label ?? language} ·{' '}
                  {TONES.find((tone) => tone.value === tonePreference)?.label ?? tonePreference}
                </span>
              </div>
              <button
                type="button"
                className={`ai-copy-btn ${copiedKey === 'full' ? 'is-copied' : ''}`}
                onClick={() => void handleCopy(rawResult, 'full')}
              >
                {copiedKey === 'full' ? <Check size={12} /> : <Copy size={12} />}
                {copiedKey === 'full' ? 'Full Script Copied' : 'Copy Entire Script'}
              </button>
            </div>

            <div className="ai-script-card">
              {parsed.script ? (
                <div className="ai-script-block">
                  <div className="ai-script-block-head">
                    <span className="ai-script-block-label">Spoken Script (max 66 sec)</span>
                    <button
                      type="button"
                      className="ai-icon-btn"
                      aria-label="Copy spoken script"
                      title="Copy spoken script"
                      onClick={() => void handleCopy(parsed.script, 'script')}
                    >
                      {copiedKey === 'script' ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                  <p className="ai-script-text">{parsed.script}</p>
                </div>
              ) : null}

              {parsed.directorsNote.length > 0 ? (
                <div className="ai-script-block">
                  <div className="ai-script-block-head">
                    <span className="ai-script-block-label">Director&apos;s Note</span>
                    <button
                      type="button"
                      className="ai-icon-btn"
                      aria-label="Copy director's note"
                      title="Copy director's note"
                      onClick={() => void handleCopy(notesText, 'notes')}
                    >
                      {copiedKey === 'notes' ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                  <ul className="ai-notes-list">
                    {parsed.directorsNote.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {parsed.hookVariants.length > 0 ? (
                <div className="ai-script-block">
                  <div className="ai-script-block-head">
                    <span className="ai-script-block-label">Hook Variants</span>
                    <button
                      type="button"
                      className="ai-icon-btn"
                      aria-label="Copy hook variants"
                      title="Copy hook variants"
                      onClick={() => void handleCopy(hooksText, 'hooks')}
                    >
                      {copiedKey === 'hooks' ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                  <div className="ai-hook-list">
                    {parsed.hookVariants.map((hook, idx) => {
                      const key = `hook-${idx}`
                      return (
                        <div className="ai-hook-item" key={key}>
                          <p>
                            {idx + 1}. {hook}
                          </p>
                          <button
                            type="button"
                            className="ai-icon-btn"
                            aria-label={`Copy hook variant ${idx + 1}`}
                            title="Copy hook"
                            onClick={() => void handleCopy(hook, key)}
                          >
                            {copiedKey === key ? <Check size={13} /> : <Copy size={13} />}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="ai-empty-card">
            <strong>Your ad script will appear here.</strong> Fill in your business details and the
            AI will write a 66-second script with a hook, body, offer, CTA, director&apos;s note and
            alternate hooks.
          </div>
        )}
      </div>
    </div>
  )
}
