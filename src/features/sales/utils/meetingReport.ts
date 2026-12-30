import type { PipelinePerson, ReportMeeting } from '../../../api/sales-reports.api'

export interface PersonMeetings {
  email: string
  name: string
  office?: string | null
  /** Without the cancelled ones. */
  planned: number
  held: number
  seconds: number
  cancelled: number
  won: number
  revenue: number
  /** Another status than sale or not interested. */
  going: number
  lost: number
  /** The time has passed and nobody has written what happened. */
  noResult: number
  score: number | null
  coverage: number | null
}

export interface PitchBand {
  label: string
  meetings: number
  won: number
  lost: number
  revenue: number
}

const average = (values: Array<number | null | undefined>) => {
  const known = values.filter((value): value is number => value != null)
  return known.length ? Math.round(known.reduce((sum, value) => sum + value, 0) / known.length) : null
}
const count = (rows: ReportMeeting[], test: (row: ReportMeeting) => boolean) => rows.filter(test).length
const revenue = (rows: ReportMeeting[]) => rows.reduce((sum, row) => sum + (row.revenue ?? 0), 0)

/** One line for each person, also for those of the team who had no meeting. */
export function meetingRows(meetings: ReportMeeting[], people: PipelinePerson[]): PersonMeetings[] {
  const groups = new Map<string, { name: string; office?: string | null; rows: ReportMeeting[] }>()
  for (const person of people) if (person.active) groups.set(person.email.toLowerCase(), { name: person.name, office: person.office, rows: [] })
  for (const row of meetings) {
    const key = row.agentEmail.toLowerCase()
    const group = groups.get(key) ?? { name: row.agent, office: row.office, rows: [] }
    group.rows.push(row)
    groups.set(key, group)
  }
  return [...groups].map(([email, { name, office, rows }]) => ({
    email, name, office,
    planned: count(rows, (row) => row.state !== 'CANCELLED'),
    held: count(rows, (row) => row.state === 'HELD'),
    seconds: rows.reduce((sum, row) => sum + row.seconds, 0),
    cancelled: count(rows, (row) => row.state === 'CANCELLED'),
    won: count(rows, (row) => row.result === 'DONE'),
    revenue: revenue(rows),
    going: count(rows, (row) => Boolean(row.result) && row.result !== 'DONE' && row.result !== 'NOT_INTERESTED'),
    lost: count(rows, (row) => row.result === 'NOT_INTERESTED'),
    noResult: count(rows, (row) => !row.result && ['HELD', 'CHECKING', 'ALONE', 'NOT_KNOWN'].includes(row.state)),
    score: average(rows.map((row) => row.score)),
    coverage: average(rows.map((row) => row.coverage)),
  }))
}

/** What became of the meetings, by how good the pitch was. */
export function pitchBands(meetings: ReportMeeting[]): PitchBand[] {
  const band = (label: string, from: number, below: number): PitchBand => {
    const rows = meetings.filter((row) => row.score != null && row.score >= from && row.score < below)
    return { label, meetings: rows.length, won: count(rows, (row) => row.result === 'DONE'), lost: count(rows, (row) => row.result === 'NOT_INTERESTED'), revenue: revenue(rows) }
  }
  return [band('Good, 75 and more', 75, Infinity), band('Middle, 50 to 74', 50, 75), band('Weak, below 50', -Infinity, 50)]
}
