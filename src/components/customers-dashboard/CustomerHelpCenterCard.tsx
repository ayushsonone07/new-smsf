import { useState, type FormEvent } from 'react'
import { Icon } from '../head/shared/Icon'
import type {
  CreateTicketInput,
  SupportTicket,
  TicketPriority,
} from './types/customer-dashboard.types'

interface CustomerHelpCenterCardProps {
  tickets: SupportTicket[]
  onSubmitTicket: (input: CreateTicketInput) => Promise<void>
}

const inputClass =
  'min-h-11 w-full rounded-xl border border-[#e3e8f0] bg-white px-3.5 py-2.5 text-[14px] text-[#111c33] outline-none placeholder:text-[#56627a] focus:border-[#1d4ed8]'

export function CustomerHelpCenterCard({
  tickets,
  onSubmitTicket,
}: CustomerHelpCenterCardProps) {
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [subject, setSubject] = useState('')
  const [serviceCategory, setServiceCategory] = useState('Website')
  const [priority, setPriority] = useState<TicketPriority>('Medium')
  const [description, setDescription] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!subject.trim()) {
      setErrorMsg('Please enter a subject for your ticket.')
      return
    }

    try {
      setIsSubmitting(true)
      setErrorMsg('')
      await onSubmitTicket({
        subject: subject.trim(),
        serviceCategory,
        priority,
        description: description.trim(),
      })

      setSubject('')
      setDescription('')
      setIsFormOpen(false)
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Failed to submit ticket. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="rounded-xl border border-[#e3e8f0] bg-white px-6 py-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[18px] [font-weight:700] text-[#111c33]">Need help?</h3>
        {isFormOpen ? (
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#e3e8f0] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#111c33] transition hover:bg-[#f6f8fb]"
            onClick={() => {
              setIsFormOpen(false)
              setErrorMsg('')
            }}
          >
            Close
          </button>
        ) : null}
      </div>

      {!isFormOpen ? (
        <button
          type="button"
          className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1d4ed8] px-4 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1e40af]"
          onClick={() => {
            setIsFormOpen(true)
            setErrorMsg('')
          }}
        >
          <Icon name="plus" size={15} strokeWidth={2.5} />
          <span>Raise a ticket</span>
        </button>
      ) : null}

      {isFormOpen ? (
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
          {errorMsg ? (
            <div className="rounded-lg bg-[#fff3d6] px-3 py-2 text-[13px] font-medium text-[#7a4b00]">
              {errorMsg}
            </div>
          ) : null}

          <input
            type="text"
            className={inputClass}
            placeholder="Subject — what do you need help with?"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              className={inputClass}
              value={serviceCategory}
              onChange={(e) => setServiceCategory(e.target.value)}
            >
              <option value="Website">Website</option>
              <option value="Billing">Billing</option>
              <option value="Google">Google</option>
              <option value="General">General Support</option>
            </select>

            <select
              className={inputClass}
              value={priority}
              onChange={(e) => setPriority(e.target.value as TicketPriority)}
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
          </div>

          <textarea
            className={`${inputClass} min-h-[96px] resize-y`}
            placeholder="Describe the issue"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#e3e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#111c33] transition hover:bg-[#f6f8fb] disabled:opacity-60"
              onClick={() => {
                setIsFormOpen(false)
                setErrorMsg('')
              }}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#1d4ed8] px-4 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1e40af] disabled:opacity-60"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Submitting...' : 'Submit ticket'}
            </button>
          </div>
        </form>
      ) : null}

      {tickets.length > 0 ? (
        <div className="mt-5 border-t border-[#e3e8f0] pt-4">
          <p className="text-[13px] font-semibold text-[#56627a]">Recent tickets</p>
          <div className="mt-3 flex flex-col gap-3">
            {tickets.map((ticket) => (
              <div key={ticket.id} className="rounded-xl border border-[#e3e8f0] px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[#111c33]">{ticket.ticketNumber}</span>
                  <span className="inline-flex items-center rounded-full bg-[#fff3d6] px-3 py-1 text-[13px] font-semibold leading-none text-[#7a4b00]">
                    {ticket.status}
                  </span>
                </div>
                <h4 className="mt-2 text-[14px] font-semibold text-[#111c33]">{ticket.title}</h4>
                <p className="mt-1 text-[13px] text-[#56627a]">{ticket.message}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  )
}
