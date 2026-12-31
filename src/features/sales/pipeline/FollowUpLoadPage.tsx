import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { fmt } from '../../../components/dash/format'
import { WideOnly } from '../../../components/ui/WideOnly'
import { type PersonRow, personRows } from '../utils/pipeline'
import { percent, share } from '../utils/salesReports'
import { carryFilter, usePipeline, useSalesPages } from './data'
import { Filters } from './Filters'
import { Card, Meter, Page, SearchBox, Table, Waiting, useRange, type Col } from './parts'

const COLUMNS: Array<Col<PersonRow>> = [
  { key: 'now', label: 'All leads now', num: true, sort: (row) => row.now, cell: (row) => fmt(row.now) },
  { key: 'today', label: 'Due today', num: true, sort: (row) => row.today, cell: (row) => fmt(row.today) },
  { key: 'late', label: 'Late', num: true, sort: (row) => row.late, cell: (row) => <span className={row.late ? 'is-late' : undefined}>{fmt(row.late)}</span> },
  { key: 'share', label: 'Part that is late', sort: (row) => (row.now ? share(row.late, row.now) : null), cell: (row) => <><Meter tone="red" label="Late" value={share(row.late, row.now)} /> {percent(share(row.late, row.now))}</> },
]

/** How many leads each person has to follow up now. Opened from the box on Team performance. */
export function FollowUpLoadPage() {
  const range = useRange()
  const [search, setSearch] = useState('')
  const { user, go } = useSalesPages()
  const navigate = useNavigate()
  const { data, view, filter, setFilter, error, refetch, isPlaceholderData } = usePipeline(range, { steps: false })
  // Back to Team performance, with the same filters.
  const back = (agent = filter.agent) => {
    carryFilter({ ...filter, agent })
    if (user?.role === 'ADMIN') void navigate({ to: '/admin/team-performance' as never })
    else go('team-performance')
  }
  const words = search.trim().toLowerCase()
  const rows = useMemo(() => (view ? personRows(view.cells, view.people) : [])
    .filter((row) => !words || [row.name, row.email, row.office].some((text) => text?.toLowerCase().includes(words))), [view, words])
  const cols: Array<Col<PersonRow>> = [
    {
      key: 'name', label: 'Person', sort: (row) => row.name,
      cell: (row) => <><button type="button" className="sp-link sp-name" title={row.name} onClick={() => back(row.email)}><b>{row.name}</b></button><small>{row.office}</small></>,
    },
    ...COLUMNS,
  ]

  return (
    <Page loading={isPlaceholderData} filters={data && <Filters noPerson data={data} filter={filter} onChange={setFilter} />}>
      <div className="sp-tools">
        <button type="button" className="sp-btn" onClick={() => back()}><ArrowLeft size={15} />Team performance</button>
        <SearchBox label="Search sales person or city" value={search} onChange={setSearch} />
      </div>
      {!data ? <Card><Waiting error={error} onRetry={() => void refetch()} /></Card> : (
        <WideOnly>
          <Card title="Load now" note="As of now, not only for these dates">
            <Table rows={rows} cols={cols} rowKey={(row) => row.email} first="late" pageSize={25} empty="Nobody to show" />
          </Card>
        </WideOnly>
      )}
    </Page>
  )
}
