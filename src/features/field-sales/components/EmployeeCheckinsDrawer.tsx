import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { FileText, LogIn, LogOut, MapPin, X } from 'lucide-react'
import {
  getFieldSalesCheckins,
  type FieldSalesDashboardEmployee,
  type LystlocMeetingNote,
} from '../../../api/field-sales.api'
import {
  extractUploads,
  formatTime,
  isImageUpload,
  noteText,
  safeHttpUrl,
} from '../fieldSalesUtils'
import {
  AttendanceBadge,
  MapLink,
  SectionEmpty,
  SectionError,
  SectionLoading,
} from './FieldSalesUi'
import { errorMessage } from './fieldSalesStyles'

interface EmployeeCheckinsDrawerProps {
  date: string
  employee: FieldSalesDashboardEmployee | null
  onClose: () => void
}

function MeetingNotes({ title, notes }: { title: string; notes?: LystlocMeetingNote[] | null }) {
  const list = Array.isArray(notes) ? notes : []
  if (list.length === 0) return null
  return (
    <div className="mt-2">
      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{title}</div>
      <dl className="mt-1 space-y-1.5">
        {list.map((note, idx) => {
          const text = noteText(note)
          const uploads = extractUploads(note.value ?? note.field_value)
          return (
            <div key={`${note.field_name ?? 'note'}-${idx}`} className="text-sm">
              <dt className="text-xs font-semibold text-slate-600">{note.field_name || 'Note'}</dt>
              <dd className="text-slate-800">
                {text ? <span className="whitespace-pre-wrap">{text}</span> : null}
                {uploads.length > 0 ? (
                  <div className="mt-1 flex flex-wrap gap-2">
                    {uploads.map((upload, uIdx) => {
                      const url = safeHttpUrl(upload.file_url)
                      const name = upload.file_name || 'Attachment'
                      if (!url) {
                        return (
                          <span key={uIdx} className="text-xs text-slate-500">
                            {name}
                          </span>
                        )
                      }
                      if (isImageUpload(upload, note.field_type)) {
                        return (
                          <a key={uIdx} href={url} target="_blank" rel="noopener noreferrer" title={name}>
                            <img
                              src={url}
                              alt={name}
                              loading="lazy"
                              className="h-20 w-20 rounded-lg border border-slate-200 object-cover"
                            />
                          </a>
                        )
                      }
                      return (
                        <a
                          key={uIdx}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-indigo-700 hover:underline"
                        >
                          <FileText className="h-3 w-3" aria-hidden="true" />
                          {name}
                        </a>
                      )
                    })}
                  </div>
                ) : null}
                {!text && uploads.length === 0 ? <span className="text-slate-400">—</span> : null}
              </dd>
            </div>
          )
        })}
      </dl>
    </div>
  )
}

function LocationLine({
  icon,
  label,
  time,
  location,
  lat,
  lng,
}: {
  icon: ReactNode
  label: string
  time?: string | null
  location?: string | null
  lat?: unknown
  lng?: unknown
}) {
  return (
    <div className="flex items-start gap-2 text-sm">
      <span className="mt-0.5 text-slate-400">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <span className="text-xs font-semibold text-slate-500">{label}</span>
          <span className="font-semibold text-slate-800">{formatTime(time)}</span>
          <MapLink lat={lat} lng={lng} />
        </div>
        <div className="text-xs text-slate-600">{location || '—'}</div>
      </div>
    </div>
  )
}

export function EmployeeCheckinsDrawer({ date, employee, onClose }: EmployeeCheckinsDrawerProps) {
  const empId = employee?.empId ?? ''
  const query = useQuery({
    queryKey: ['field-sales', 'checkins', date, empId],
    queryFn: () => getFieldSalesCheckins(date, empId),
    enabled: Boolean(employee && empId),
    staleTime: 30_000,
  })

  useEffect(() => {
    if (!employee) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [employee, onClose])

  if (!employee) return null

  const data = query.data
  const logins = Array.isArray(data?.logins) ? data.logins : []

  return createPortal(
    // UI standard: drawer layer token instead of z-[1000].
    <div className="fixed inset-0 flex justify-end bg-slate-900/40" style={{ zIndex: 'var(--z-drawer)' }} onMouseDown={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Check-ins for ${employee.name}`}
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{employee.name || empId}</h2>
            <p className="text-xs text-slate-500">
              Emp ID {empId} · {date}
              {employee.phone ? ` · ${employee.phone}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {query.isPending ? (
            <SectionLoading message="Loading check-ins..." />
          ) : query.isError ? (
            <SectionError message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
          ) : (
            <>
              <div className="mb-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500">Attendance</div>
                  <AttendanceBadge value={data?.attendance ?? employee.attendance} />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500">Late</div>
                  <div className="font-semibold text-slate-800">{data?.lateTime || employee.lateTime || '—'}</div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500">Worked</div>
                  <div className="font-semibold text-slate-800">
                    {data?.totalWorkedHours || employee.totalWorkedHours || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500">Distance</div>
                  <div className="font-semibold text-slate-800">
                    {data?.totalDistance || employee.totalDistance || '—'}
                  </div>
                </div>
              </div>

              {logins.length === 0 ? (
                <SectionEmpty message="No login sessions or check-ins for this date." />
              ) : (
                <ol className="space-y-4">
                  {logins.map((login, idx) => {
                    const checkins = Array.isArray(login.checkins) ? login.checkins : []
                    return (
                      <li key={idx} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                        <div className="mb-2 text-xs font-bold uppercase tracking-wide text-indigo-700">
                          Login session {idx + 1}
                        </div>
                        <div className="space-y-2">
                          <LocationLine
                            icon={<LogIn className="h-4 w-4" />}
                            label="In"
                            time={login.in_time}
                            location={login.in_location}
                            lat={login.in_latitude}
                            lng={login.in_longitude}
                          />
                          <LocationLine
                            icon={<LogOut className="h-4 w-4" />}
                            label="Out"
                            time={login.out_time}
                            location={login.out_location}
                            lat={login.out_latitude}
                            lng={login.out_longitude}
                          />
                        </div>
                        <MeetingNotes title="Login notes" notes={login.in_meeting_notes} />
                        <MeetingNotes title="Logout notes" notes={login.out_meeting_notes} />

                        <div className="mt-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          Check-ins ({checkins.length})
                        </div>
                        {checkins.length === 0 ? (
                          <p className="mt-1 text-xs text-slate-500">No check-ins in this session.</p>
                        ) : (
                          <ul className="mt-2 space-y-2">
                            {checkins.map((checkin, cIdx) => (
                              <li key={cIdx} className="rounded-lg border border-slate-200 bg-white p-3">
                                <div className="mb-1 flex flex-wrap items-center gap-2 text-sm">
                                  <MapPin className="h-4 w-4 text-rose-500" aria-hidden="true" />
                                  <span className="font-semibold text-slate-800">
                                    {formatTime(checkin.in_time)} – {formatTime(checkin.out_time)}
                                  </span>
                                  <span className="text-xs text-slate-500">
                                    {checkin.has_customer
                                      ? `Customer #${checkin.customer_id ?? '—'}`
                                      : checkin.others || 'No customer'}
                                  </span>
                                </div>
                                <div className="text-xs text-slate-600">
                                  {checkin.in_location || '—'}{' '}
                                  <MapLink lat={checkin.in_latitude} lng={checkin.in_longitude} />
                                </div>
                                {checkin.out_location && checkin.out_location !== checkin.in_location ? (
                                  <div className="text-xs text-slate-500">Out: {checkin.out_location}</div>
                                ) : null}
                                {checkin.added_by ? (
                                  <div className="text-xs text-slate-500">Added by {checkin.added_by}</div>
                                ) : null}
                                <MeetingNotes title="Check-in notes" notes={checkin.in_meeting_notes} />
                                <MeetingNotes title="Check-out notes" notes={checkin.out_meeting_notes} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    )
                  })}
                </ol>
              )}
            </>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  )
}
