import type { Pipeline } from '../../../api/sales-reports.api'
import { NO_FILTER, NO_OFFICE, officesOf, type PipelineFilter } from '../utils/pipeline'
import { uniqueNames, useCrmLists } from '../utils/crmLists'
import { Choice, Seg } from './parts'

const names = (values: string[]) => uniqueNames(values).sort((a, b) => a.localeCompare(b)).map((value) => ({ value, label: value }))

/** Office, lead type, funnel type, lead group, business category and person. They change every number on the page. */
export function Filters({ data, filter, onChange, people: onlyPeople }: {
  data: Pipeline
  filter: PipelineFilter
  onChange: (filter: PipelineFilter) => void
  /** Only office and person. */
  people?: boolean
}) {
  const lists = useCrmLists()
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
          <Choice label="Lead type" all="All lead types" value={filter.type} onChange={(type) => set({ type })} options={names([...data.cells.map((cell) => cell.type), ...lists.filters.types])} />
          <Choice label="Funnel type" all="All funnel types" value={filter.funnel} onChange={(funnel) => set({ funnel })} options={names(data.cells.map((cell) => cell.funnel))} />
          <Choice label="Lead group" all="All lead groups" value={filter.group} onChange={(group) => set({ group })} options={names(lists.filters.groups)} />
          <Choice label="Business category" all="All categories" value={filter.category} onChange={(category) => set({ category })} options={names(lists.filters.categories)} />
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
