import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  ACTIVE_ANNOUNCEMENTS_QUERY_KEY,
  ADMIN_ANNOUNCEMENTS_QUERY_KEY,
  createAnnouncement,
  deleteAnnouncement,
  fetchAdminAnnouncements,
  toggleAnnouncementActive,
  updateAnnouncement,
  type Announcement,
  type AnnouncementAudience,
  type AnnouncementInput,
  type AnnouncementTone,
} from '../../../api/announcements.api'
import { AnnouncementStrip } from '../../../components/head/layout/AnnouncementBanner'
import { Crackers } from '../../../components/head/layout/Crackers'
import { hasCrackers } from '../../../components/head/layout/hasCrackers'
import { PageHeader } from '../../../components/layout/PageHeader'
import { PageLayout } from '../../../components/layout/PageLayout'
import { Button } from '../../../components/ui/Button'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { Modal } from '../../../components/ui/Modal'
import { showToast } from '../../../components/ui/showToast'
import './AnnouncementsPage.css'

const AUDIENCE_OPTIONS: { value: AnnouncementAudience; label: string; hint: string }[] = [
  { value: 'USERS', label: 'MBG Users', hint: 'CRM heads & users' },
  { value: 'CUSTOMERS', label: 'Customers', hint: 'Customer dashboard' },
]

const AUDIENCE_LABELS: Record<AnnouncementAudience, string> = {
  USERS: 'MBG Users',
  CUSTOMERS: 'Customers',
}

const TONE_OPTIONS: { value: AnnouncementTone; label: string; colorLabel: string }[] = [
  { value: 'INFO', label: 'Announcement', colorLabel: 'Blue' },
  { value: 'SUCCESS', label: 'Update', colorLabel: 'Green' },
  { value: 'WARNING', label: 'Notice', colorLabel: 'Amber' },
  { value: 'URGENT', label: 'Urgent', colorLabel: 'Red' },
]

const TONE_BADGE_LABELS: Record<AnnouncementTone, string> = {
  INFO: 'Announcement',
  SUCCESS: 'Update',
  WARNING: 'Notice',
  URGENT: 'Urgent',
}

function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatAnnouncementError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : fallback
  if (!raw) return fallback
  if (raw === '/api/v1/announcements' || raw.startsWith('/api/v1/announcements')) {
    return 'Announcements endpoint (404) was not found on taskcrm-notification. Please rebuild and restart taskcrm-notification.'
  }
  return raw
}

export function AnnouncementsPage() {
  const queryClient = useQueryClient()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Announcement | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null)

  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [tone, setTone] = useState<AnnouncementTone>('INFO')
  const [audience, setAudience] = useState<AnnouncementAudience>('USERS')
  const [active, setActive] = useState(true)
  const [formError, setFormError] = useState<string | null>(null)

  const announcementsQuery = useQuery({
    queryKey: ADMIN_ANNOUNCEMENTS_QUERY_KEY,
    queryFn: fetchAdminAnnouncements,
    staleTime: 15_000,
  })

  const announcements = announcementsQuery.data ?? []
  const activeUserAnnouncements = useMemo(
    () => announcements.filter((item) => item.active && (item.audience ?? 'USERS') === 'USERS'),
    [announcements],
  )
  const activeCustomerAnnouncements = useMemo(
    () => announcements.filter((item) => item.active && item.audience === 'CUSTOMERS'),
    [announcements],
  )
  const activeCount = activeUserAnnouncements.length + activeCustomerAnnouncements.length

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ADMIN_ANNOUNCEMENTS_QUERY_KEY })
    void queryClient.invalidateQueries({ queryKey: ACTIVE_ANNOUNCEMENTS_QUERY_KEY })
  }

  const saveMutation = useMutation({
    mutationFn: (payload: { id: string | null; input: AnnouncementInput }) =>
      payload.id === null
        ? createAnnouncement(payload.input)
        : updateAnnouncement(payload.id, payload.input),
    onSuccess: (_data, vars) => {
      invalidateAll()
      setModalOpen(false)
      setEditing(null)
      setFormError(null)
      showToast({
        type: 'success',
        title: vars.id === null ? 'Announcement published' : 'Announcement updated',
        message:
          vars.input.audience === 'CUSTOMERS'
            ? 'Active announcements are now live on the Customer dashboard strip.'
            : 'Active announcements are now live on the MBG Users and Heads top strip.',
      })
    },
    onError: (err: unknown) => {
      setFormError(formatAnnouncementError(err, 'Unable to save announcement'))
    },
  })

  const toggleMutation = useMutation({
    mutationFn: (vars: { id: string; active: boolean }) =>
      toggleAnnouncementActive(vars.id, vars.active),
    onSuccess: (updated) => {
      invalidateAll()
      showToast({
        type: 'success',
        title: updated.active ? 'Announcement activated' : 'Announcement hidden',
        message: updated.active
          ? 'Heads and users will see this in the top strip.'
          : 'This announcement is no longer shown in the top strip.',
      })
    },
    onError: (err: unknown) => {
      showToast({
        type: 'error',
        title: 'Update failed',
        message: formatAnnouncementError(err, 'Unable to update announcement status'),
      })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAnnouncement(id),
    onSuccess: () => {
      invalidateAll()
      setDeleteTarget(null)
      showToast({
        type: 'success',
        title: 'Announcement deleted',
        message: 'The announcement has been removed.',
      })
    },
    onError: (err: unknown) => {
      showToast({
        type: 'error',
        title: 'Delete failed',
        message: formatAnnouncementError(err, 'Unable to delete announcement'),
      })
    },
  })

  function openCreate() {
    setEditing(null)
    setTitle('')
    setMessage('')
    setTone('INFO')
    setAudience('USERS')
    setActive(true)
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(item: Announcement) {
    setEditing(item)
    setTitle(item.title ?? '')
    setMessage(item.message)
    setTone(item.tone)
    setAudience(item.audience === 'CUSTOMERS' ? 'CUSTOMERS' : 'USERS')
    setActive(item.active)
    setFormError(null)
    setModalOpen(true)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmedMessage = message.trim()
    if (!trimmedMessage) {
      setFormError('Please enter an announcement message.')
      return
    }
    setFormError(null)
    saveMutation.mutate({
      id: editing?.id ?? null,
      input: {
        title: title.trim() || null,
        message: trimmedMessage,
        tone,
        audience,
        active,
      },
    })
  }

  return (
    <PageLayout>
      <div className="announcements-page">
        <PageHeader
          breadcrumb={<><span>Administration</span> / Announcements</>}
          title="Announcements"
          description="Publish updates and messages shown as a static top strip to all department heads and users."
          actions={(
            <Button variant="primary" onClick={openCreate}>
              <Plus size={16} aria-hidden="true" />
              New Announcement
            </Button>
          )}
        />

      {/* Live interactive preview of the static strip */}
      <section className="announcements-card" aria-label="Live strip preview">
        <div className="announcements-card__head">
          <h2>Top Strip Preview</h2>
          <span>
            {activeCount === 0
              ? 'Hidden (no active announcements)'
              : `${activeCount} active · hover a strip to see the full message`}
          </span>
        </div>
        <div className="announcements-preview__body">
          {activeCount > 0 ? (
            <div className="announcements-preview__stack">
              {activeUserAnnouncements.length > 0 ? (
                <div className="announcements-preview__group">
                  <span className="announcements-preview__label">MBG Users</span>
                  <AnnouncementStrip
                    items={activeUserAnnouncements}
                    className="announcements-preview__strip"
                  />
                </div>
              ) : null}
              {activeCustomerAnnouncements.length > 0 ? (
                <div className="announcements-preview__group">
                  <span className="announcements-preview__label">Customers</span>
                  <AnnouncementStrip
                    items={activeCustomerAnnouncements}
                    className="announcements-preview__strip"
                  />
                </div>
              ) : null}
            </div>
          ) : (
            <p className="announcements-preview__empty">
              No active announcement is currently visible.
            </p>
          )}
        </div>
      </section>

      {/* Saved announcements */}
      <section className="announcements-card" aria-label="All announcements">
        <div className="announcements-card__head">
          <h2>All Announcements</h2>
          <span>{announcements.length} total</span>
        </div>

        {announcementsQuery.isPending ? (
          <div className="announcements-state">Loading announcements...</div>
        ) : announcementsQuery.isError ? (
          <div className="announcements-state announcements-state--error">
            {formatAnnouncementError(announcementsQuery.error, 'Unable to load announcements.')}
          </div>
        ) : announcements.length === 0 ? (
          <div className="announcements-state">
            <Megaphone size={22} style={{ margin: '0 auto 8px', opacity: 0.5 }} aria-hidden="true" />
            <div>No announcements yet. Click &ldquo;New Announcement&rdquo; to post your first update.</div>
          </div>
        ) : (
          <div className="announcements-list">
            {announcements.map((item) => {
              const toneKey = (item.tone ?? 'INFO').toLowerCase()
              const toneLabel = TONE_BADGE_LABELS[item.tone] ?? 'Announcement'
              const itemAudience: AnnouncementAudience =
                item.audience === 'CUSTOMERS' ? 'CUSTOMERS' : 'USERS'

              return (
                <article className={`announcements-item${hasCrackers(item) ? ' has-crackers' : ''}`} key={item.id}>
                  {hasCrackers(item) ? <Crackers /> : null}
                  <div className="announcements-item__main">
                    <div className="announcements-item__top">
                      <span className={`announcements-pill announcements-pill--${toneKey}`}>
                        {toneLabel}
                      </span>
                      <span
                        className={`announcements-pill ${
                          itemAudience === 'CUSTOMERS'
                            ? 'announcements-pill--customers'
                            : 'announcements-pill--users'
                        }`}
                      >
                        {AUDIENCE_LABELS[itemAudience]}
                      </span>
                      <span
                        className={`announcements-pill ${
                          item.active ? 'announcements-pill--active' : 'announcements-pill--inactive'
                        }`}
                      >
                        {item.active ? 'Active' : 'Inactive'}
                      </span>
                      {item.title ? (
                        <h3 className="announcements-item__title">{item.title}</h3>
                      ) : null}
                    </div>
                    <p className="announcements-item__message">{item.message}</p>
                    <div className="announcements-item__meta">
                      Updated {formatDateTime(item.updatedAt)} by {item.updatedBy}
                    </div>
                  </div>

                  <div className="announcements-item__actions">
                    <Button
                      variant="secondary"
                      disabled={toggleMutation.isPending}
                      onClick={() =>
                        toggleMutation.mutate({ id: item.id, active: !item.active })
                      }
                    >
                      {item.active ? 'Deactivate' : 'Activate'}
                    </Button>
                    <Button variant="secondary" onClick={() => openEdit(item)}>
                      <Pencil size={14} aria-hidden="true" />
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => setDeleteTarget(item)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      Delete
                    </Button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!saveMutation.isPending) setModalOpen(false)
        }}
        title={editing ? 'Edit Announcement' : 'New Announcement'}
        description="Shown as a static strip at the top of every department head and user screen."
        size="md"
      >
        <form className="announcements-form" onSubmit={handleSubmit}>
          <div className="announcements-field">
            <span className="announcements-field__label">Send to</span>
            <div className="announcements-audience-grid" role="radiogroup" aria-label="Announcement audience">
              {AUDIENCE_OPTIONS.map((option) => {
                const selected = audience === option.value
                return (
                  <label
                    key={option.value}
                    className={`announcements-audience-option${selected ? ' is-selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="announcement-audience"
                      value={option.value}
                      checked={selected}
                      onChange={() => setAudience(option.value)}
                    />
                    <span className="announcements-tone-copy">
                      <span className="announcements-tone-name">{option.label}</span>
                      <span className="announcements-tone-color">{option.hint}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </div>

          <div className="announcements-field">
            <label htmlFor="announcement-title">Title (optional)</label>
            <input
              id="announcement-title"
              type="text"
              maxLength={160}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Scheduled Maintenance Tonight"
            />
          </div>

          <div className="announcements-field">
            <label htmlFor="announcement-message">Message</label>
            <textarea
              id="announcement-message"
              maxLength={2000}
              required
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Write the full update or notice for all heads and users..."
            />
            <span className="announcements-field__hint">
              {message.length} / 2000 characters · Truncated on the strip; full text appears on hover.
            </span>
          </div>

          <div className="announcements-field">
            <span className="announcements-field__label">Style</span>
            <div className="announcements-tone-grid" role="radiogroup" aria-label="Announcement style">
              {TONE_OPTIONS.map((option) => {
                const selected = tone === option.value
                const key = option.value.toLowerCase()
                return (
                  <label
                    key={option.value}
                    className={`announcements-tone-option announcements-tone-option--${key}${
                      selected ? ' is-selected' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="announcement-tone"
                      value={option.value}
                      checked={selected}
                      onChange={() => setTone(option.value)}
                    />
                    <span className={`announcements-tone-dot announcements-tone-dot--${key}`} aria-hidden="true" />
                    <span className="announcements-tone-copy">
                      <span className="announcements-tone-name">{option.label}</span>
                      <span className="announcements-tone-color">{option.colorLabel}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </div>

          <label className="announcements-checkbox">
            <input
              type="checkbox"
              checked={active}
              onChange={(event) => setActive(event.target.checked)}
            />
            <span>
              Active (show immediately to {audience === 'CUSTOMERS' ? 'customers' : 'MBG users and heads'})
            </span>
          </label>

          {formError ? <div className="announcements-form__error">{formError}</div> : null}

          <div className="announcements-form__actions">
            <Button
              type="button"
              variant="secondary"
              disabled={saveMutation.isPending}
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saveMutation.isPending}>
              {saveMutation.isPending
                ? 'Saving...'
                : editing
                  ? 'Save Changes'
                  : 'Publish Announcement'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete announcement?"
        message={
          deleteTarget
            ? `This will permanently remove "${deleteTarget.title || deleteTarget.message.slice(0, 60)}" for all heads and users.`
            : ''
        }
        confirmLabel="Delete"
        confirmLoadingLabel="Deleting..."
        isLoading={deleteMutation.isPending}
        onClose={() => {
          if (!deleteMutation.isPending) setDeleteTarget(null)
        }}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id)
        }}
      />
      </div>
    </PageLayout>
  )
}
