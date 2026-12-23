import { useMemo } from 'react'
import { AlertTriangle, Check } from 'lucide-react'
import type { AuditPoint, AuditPoints } from '../../../api/sales-audit.api'
import type { PipelineCell } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { AuditDialog } from '../components/AuditDialog'
import { add, type PersonRow, workOf } from '../utils/pipeline'
import { percent, rupees } from '../utils/salesReports'
import { Empty, Table, type Col } from './parts'

function Points({ title, points, good }: { title: string; points: AuditPoint[]; good?: boolean }) {
  return (
    <div>
      <h3 className={good ? 'is-good' : 'is-late'}>{title}</h3>
      {points.length === 0 ? <small>Nothing found</small> : (
        <ul>
          {points.map((point) => (
            <li key={point.title}>
              {good ? <Check size={16} className="is-good" aria-hidden="true" /> : <AlertTriangle size={16} className="is-late" aria-hidden="true" />}
              <span>{point.title}{point.advice && <small>Say instead: {point.advice}</small>}</span>
              <b>{fmt(point.count)}×</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** What a person does well and gets wrong in the audited calls and meetings. */
export function GoodAndBad({ points }: { points?: AuditPoints }) {
  if (!points) return <Empty title="No audit yet">Add the transcript of a call or meeting to a lead.</Empty>
  return (
    <>
      <div className="sp-boxes" style={{ margin: '0 0 12px', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}>
        <div>Audit score<b>{points.score ?? '–'}</b>of 100</div>
        <div>Company info told<b>{points.coverage == null ? '–' : percent(points.coverage)}</b>of what was needed</div>
        <div>Audited<b>{fmt(points.calls + points.meetings)}</b>{fmt(points.calls)} calls, {fmt(points.meetings)} meetings</div>
        <div>Mistakes<b className={points.mistakes ? 'is-red' : undefined}>{fmt(points.mistakes)}</b>{fmt(points.warnings)} reported by mail</div>
      </div>
      <div className="sp-points">
        <Points good title="Good points" points={points.good} />
        <Points title="To improve" points={points.bad} />
      </div>
    </>
  )
}

interface Line extends ReturnType<typeof add>, ReturnType<typeof workOf> {
  key: string
  type: string
  funnel: string
}

const COLS: Array<Col<Line>> = [
  { key: 'type', label: 'Lead type', sort: (row) => row.type, cell: (row) => <><b>{row.type}</b><small>{row.funnel}</small></> },
  { key: 'came', label: 'Leads', num: true, sort: (row) => row.came, cell: (row) => fmt(row.came) },
  { key: 'pending', label: 'Pending', num: true, sort: (row) => row.pending, cell: (row) => fmt(row.pending) },
  { key: 'working', label: 'In progress', num: true, sort: (row) => row.working, cell: (row) => fmt(row.working) },
  { key: 'talked', label: 'Talked', num: true, sort: (row) => row.talked, cell: (row) => fmt(row.talked) },
  { key: 'meetings', label: 'Meetings', num: true, sort: (row) => row.meetings, cell: (row) => fmt(row.meetings) },
  { key: 'received', label: 'Payment came', num: true, sort: (row) => row.received, cell: (row) => <>{rupees(row.received)}<small>{fmt(row.paid)} sales</small></> },
  { key: 'due', label: 'Still to come', num: true, sort: (row) => row.due, cell: (row) => <span className={row.due ? 'is-late' : undefined}>{rupees(row.due)}</span> },
]

/** One person: the leads by type and funnel with their money, and the audit. */
export function PersonDialog({ row, cells, points, onClose }: { row: PersonRow; cells: PipelineCell[]; points?: AuditPoints; onClose: () => void }) {
  const lines = useMemo(() => {
    const groups = new Map<string, PipelineCell[]>()
    cells.filter((cell) => cell.agent === row.email).forEach((cell) => {
      const key = `${cell.type}\n${cell.funnel}`
      groups.set(key, [...(groups.get(key) ?? []), cell])
    })
    return [...groups]
      .map(([key, group]): Line => ({ key, type: group[0].type, funnel: group[0].funnel, ...add(group), ...workOf(group) }))
      .filter((line) => line.came || line.sales || line.meetings)
  }, [cells, row.email])
  return (
    <AuditDialog wide title={row.name} subtitle={[row.office, 'in the chosen dates'].filter(Boolean).join(' · ')} onClose={onClose}>
      <div className="sp is-bare">
        <Table rows={lines} cols={COLS} rowKey={(line) => line.key} first="came" empty="No leads in these dates" />
        <h2 style={{ margin: '16px 0 10px' }}>Calls and meetings audit</h2>
        <GoodAndBad points={points} />
      </div>
    </AuditDialog>
  )
}
