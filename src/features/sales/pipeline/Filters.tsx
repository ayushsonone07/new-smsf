import type { Pipeline } from '../../../api/sales-reports.api'
import { NO_FILTER, NO_OFFICE, officesOf, type PipelineFilter } from '../utils/pipeline'
import { Choice, Seg } from './parts'

const names = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b)).map((value) => ({ value, label: value }))

/** Office, lead type, funnel type and person. They change every number on the page. */
export function Filters({ data, filter, onChange, people: onlyPeople }: {
  data: Pipeline
  filter: PipelineFilter
  onChange: (filter: PipelineFilter) => void
  /** Only office and person. */
  people?: boolean
}) {
  const offices = officesOf(data.people).filter((office) => office.name !== NO_OFFICE)
  const people = data.people.filter((person) => person.email && (!filter.office || person.office === filter.office))
  const set = (part: Partial<PipelineFilter>) => onChange({ ...filter, ...part })
  return (
    <div className="sp-row sp-filters" role="group" aria-label="Filters">
      {offices.length > 0 && (
        <Seg
          label="Office"
          value={filter.office}
          onChange={(office) => set({ office, agent: '' })}
          options={[
            { value: '', label: 'All offices', count: data.people.filter((person) => person.active).length },
            ...offices.map((office) => ({ value: office.name, label: office.name, count: office.people })),
          ]}
        />
      )}
      {!onlyPeople && (
        <>
          <Choice label="Lead type" all="All lead types" value={filter.type} onChange={(type) => set({ type })} options={names(data.cells.map((cell) => cell.type))} />
          <Choice label="Funnel type" all="All funnel types" value={filter.funnel} onChange={(funnel) => set({ funnel })} options={names(data.cells.map((cell) => cell.funnel))} />
        </>
      )}
      {data.scope !== 'OWN' && (
        <Choice label="Sales person" all="All sales people" value={filter.agent} onChange={(agent) => set({ agent })}
          options={people.map((person) => ({ value: person.email, label: person.name }))} />
      )}
      {Object.values(filter).some(Boolean) && <button type="button" className="sp-link" onClick={() => onChange(NO_FILTER)}>Clear</button>}
    </div>
  )
}
