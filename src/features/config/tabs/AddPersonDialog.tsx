import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { ORG_KEY, addPerson, type NewPerson, type OrgStructure } from '../../../api/org.api'
import { AuditDialog } from '../../sales/components/AuditDialog'
import { INPUT, PLAIN, PRIMARY } from '../../sales/utils/formStyles'
import { departmentName, leadersIn, levelOf, levelsFor, placeOf, seesText, teamOf } from '../teamTree'

type Form = Record<'name' | 'email' | 'phone' | 'password' | 'department' | 'office' | 'level' | 'reportsTo' | 'bookingLink', string>
type Errors = Partial<Record<keyof Form, string>>

const SALES = 'SALES_DEPARTMENT'

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs font-semibold text-slate-700">
      <span className="mb-1 block">{label}</span>
      {children}
      {error ? <span className="mt-1 block font-normal text-rose-600">{error}</span> : hint && <span className="mt-1 block font-normal text-slate-500">{hint}</span>}
    </label>
  )
}

/** A new login, together with the office, the level and the leader of this person. */
export function AddPersonDialog({ org, team, onClose, onAdded }: {
  org: OrgStructure
  /** Department that is open now. */
  team: string
  onClose: () => void
  onAdded: (name: string) => void
}) {
  const client = useQueryClient()
  const people = org.people.filter((person) => teamOf(person.department) === teamOf(team))
  const departments = [...new Set([team, ...people.map((person) => person.department)])]
  const [form, setForm] = useState<Form>({ name: '', email: '', phone: '', password: '', department: team, office: org.leader ? org.offices[0]?.name ?? '' : '', level: '', reportsTo: '', bookingLink: '' })
  const [errors, setErrors] = useState<Errors>({})
  const [show, setShow] = useState(false)
  const save = useMutation({
    mutationFn: (person: NewPerson) => addPerson(person),
    onSuccess: (saved, person) => {
      client.setQueryData(ORG_KEY, saved)
      void client.invalidateQueries({ queryKey: ['org', 'my-team'] })
      onAdded(person.name)
    },
  })
  const sales = teamOf(team) === SALES
  const level = levelOf(org.levels, form.level)
  const leaders = form.level ? leadersIn(people, org.levels, team, form.level, form.office) : []

  const set = (part: Partial<Form>) => {
    const next = { ...form, ...part }
    if ('office' in part || 'level' in part) {
      const choices = next.level ? leadersIn(people, org.levels, team, next.level, next.office).filter((person) => !person.head) : []
      next.reportsTo = choices.some((person) => person.email === next.reportsTo) ? next.reportsTo : choices.length === 1 ? choices[0].email : ''
    }
    setForm(next)
    setErrors((old) => Object.fromEntries(Object.entries(old).filter(([key]) => !(key in part))))
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const found: Errors = {}
    if (form.name.trim().length < 3 || form.name.trim().length > 20) found.name = 'Write 3 to 20 letters'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) found.email = 'Enter a valid email'
    if (form.phone.replace(/\D/g, '').length < 10) found.phone = 'Enter at least 10 digits'
    if (form.password.length < 6 || form.password.length > 12) found.password = 'Write 6 to 12 letters or numbers'
    if (sales && !form.office) found.office = 'Choose the office'
    if (!form.level) found.level = 'Choose the level'
    if (form.level && !form.reportsTo && leaders.some((person) => !person.head)) found.reportsTo = 'Choose who this person reports to'
    setErrors(found)
    if (Object.keys(found).length === 0) {
      save.mutate({ ...form, name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), bookingLink: form.bookingLink.trim() || undefined })
    }
  }

  return (
    <AuditDialog title="Add person" subtitle="They can log in at once with this email and password." onClose={() => { if (!save.isPending) onClose() }}>
      <form className="space-y-4" onSubmit={submit} noValidate>
        {save.error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">{save.error.message}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name *" error={errors.name}>
            <input className={INPUT} maxLength={20} autoComplete="off" value={form.name} onChange={(event) => set({ name: event.target.value })} />
          </Field>
          <Field label="Phone *" error={errors.phone}>
            <input className={INPUT} type="tel" maxLength={15} autoComplete="off" value={form.phone} onChange={(event) => set({ phone: event.target.value.replace(/[^\d+ -]/g, '') })} />
          </Field>
          <Field label="Email *" error={errors.email}>
            <input className={INPUT} type="email" autoComplete="off" value={form.email} onChange={(event) => set({ email: event.target.value })} />
          </Field>
          <Field label="Password *" error={errors.password} hint="6 to 12 letters or numbers">
            <span className="relative block">
              <input className={`${INPUT} pr-9`} type={show ? 'text' : 'password'} maxLength={12} autoComplete="new-password" value={form.password} onChange={(event) => set({ password: event.target.value })} />
              <button type="button" aria-label={show ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 cursor-pointer px-2.5 text-slate-400 hover:text-slate-600" onClick={() => setShow(!show)}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </span>
          </Field>
          {departments.length > 1 && (
            <Field label="Department *">
              <select className={INPUT} value={form.department} onChange={(event) => set({ department: event.target.value })}>
                {departments.map((id) => <option key={id} value={id}>{departmentName(id)}</option>)}
              </select>
            </Field>
          )}
          <Field label={sales ? 'Office *' : 'Office'} error={errors.office}>
            <select className={INPUT} value={form.office} disabled={Boolean(org.leader)} onChange={(event) => set({ office: event.target.value })}>
              <option value="">Choose an office</option>
              {org.offices.filter((office) => office.active).map((office) => <option key={office.name} value={office.name}>{office.name}</option>)}
            </select>
          </Field>
          <Field label="Level *" error={errors.level} hint={level && seesText(level)}>
            <select className={INPUT} value={form.level} onChange={(event) => set({ level: event.target.value })}>
              <option value="">Choose a level</option>
              {levelsFor(org).map((row) => <option key={row.code} value={row.code!}>{row.name}</option>)}
            </select>
          </Field>
          <Field label="Reports to" error={errors.reportsTo} hint={form.level && leaders.length === 0 ? 'No leader in this office yet' : undefined}>
            <select className={INPUT} value={form.reportsTo} disabled={!form.level} onChange={(event) => set({ reportsTo: event.target.value })}>
              <option value="">{leaders.some((person) => !person.head) ? 'Choose the leader' : 'Nobody'}</option>
              {leaders.map((person) => <option key={person.email} value={person.email}>{person.name} ({placeOf(person, org.levels)})</option>)}
            </select>
          </Field>
          {sales && (
            <Field label="Appointment link (optional)">
              <input className={INPUT} type="url" autoComplete="off" value={form.bookingLink} onChange={(event) => set({ bookingLink: event.target.value })} />
            </Field>
          )}
        </div>
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button type="button" className={PLAIN} disabled={save.isPending} onClick={onClose}>Cancel</button>
          <button type="submit" className={PRIMARY} disabled={save.isPending}>{save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Add person</button>
        </div>
      </form>
    </AuditDialog>
  )
}
