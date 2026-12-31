import { expect, it } from 'vitest'
import type { PipelinePerson, ReportMeeting } from '../../../api/sales-reports.api'
import { meetingRows, pitchBands } from './meetingReport'

const meeting = (id: number, more: Partial<ReportMeeting>): ReportMeeting => ({
  id, leadId: `l${id}`, agentEmail: 'asha@x', agent: 'Asha', startsAt: '2026-12-31T10:00:00', endsAt: '2026-12-31T10:30:00', state: 'HELD', seconds: 600, ...more,
})
const rows = [
  meeting(1, { result: 'DONE', revenue: 12000, score: 90, coverage: 80 }),
  meeting(2, { result: 'NOT_INTERESTED', score: 40, coverage: 20 }),
  meeting(3, { result: 'FOLLOW_UP', state: 'NOT_KNOWN', seconds: 0 }),
  meeting(4, { state: 'CHECKING', seconds: 0 }),
  meeting(5, { state: 'CANCELLED', seconds: 0 }),
  meeting(6, { state: 'COMING', seconds: 0, agentEmail: 'Ravi@x', agent: 'Ravi' }),
]

it('counts the meetings of each person, also of those who had none', () => {
  const people = ['asha@x', 'ravi@x', 'zoe@x'].map((email) => ({ email, name: email.split('@')[0], active: true })) as PipelinePerson[]
  const [asha, ravi, zoe] = meetingRows(rows, [...people, { email: 'left@x', name: 'left', active: false } as PipelinePerson])
  expect(asha).toMatchObject({ planned: 4, held: 2, seconds: 1200, cancelled: 1, won: 1, revenue: 12000, going: 1, lost: 1, noResult: 1, score: 65, coverage: 50 })
  expect(ravi).toMatchObject({ planned: 1, held: 0, noResult: 0, score: null })
  expect(zoe).toMatchObject({ planned: 0, held: 0 })
  expect(meetingRows(rows, people)).toHaveLength(3)
})

it('compares the results by the pitch score', () => {
  expect(pitchBands(rows).map(({ meetings, won, lost }) => [meetings, won, lost])).toEqual([[1, 1, 0], [0, 0, 0], [1, 0, 1]])
})
