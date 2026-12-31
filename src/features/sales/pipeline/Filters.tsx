import { useQuery } from '@tanstack/react-query'
import { getSession } from '../../../app/auth/session'
import { fetchOrg, ORG_KEY } from '../../../api/org.api'
import type { Pipeline, PipelinePerson } from '../../../api/sales-reports.api'
import { inTeamOf, NO_FILTER, NO_OFFICE, officesOf, type PipelineFilter } from '../utils/pipeline'
import { uniqueNames, useCrmLists } from '../utils/crmLists'
import { fmt } from '../../../components/dash/format'
import { Choice } from './parts'

const names = (values: string[]) => uniqueNames(values).sort((a, b) => a.localeCompare(b)).map((value) => ({ value, label: value }))

/** Office, city head, manager, lead type, funnel type, lead group, business category and person. They change every number on the page. */
export function Filters({ data, filter, onChange, people: onlyPeople, noPerson }: {
  data: Pipeline
  filter: PipelineFilter
  onChange: (filter: PipelineFilter) => void
  /** Only office, city head, manager and person. */
  people?: boolean
  /** For a page where a person is opened by their name in a table. */
  noPerson?: boolean
}) {
  const lists = useCrmLists()
  // The admin may rename the levels, so their names come from the team structure.
  const levels = useQuery({ queryKey: ORG_KEY, queryFn: fetchOrg, retry: false, staleTime: 60_000 }).data?.levels
  const isLevel = (person: PipelinePerson, code: string, usual: string) =>
    person.level?.toLowerCase() === (levels?.find((level) => level.code === code)?.name ?? usual).toLowerCase()
  const isCityHead = (person: PipelinePerson) => isLevel(person, 'CITY_HEAD', 'City head')
  const offices = officesOf(data.people).filter((office) => office.name !== NO_OFFICE)
  const inOffice = data.people.filter((person) => person.email && (!filter.office || person.office === filter.office))
  const people = inOffice.filter((person) => !filter.leader || inTeamOf(person, filter.leader))
  // Their own team is all that a leader sees, so that needs no choice.
  const me = getSession()?.user.email?.trim().toLowerCase()
  // The filter keeps one leader: the manager if one is chosen, else the city head.
  const chosen = data.people.find((person) => person.email && person.email === filter.leader)
  const cityHead = chosen && (isCityHead(chosen) ? chosen : data.people.find((person) => isCityHead(person) && chosen.leaders?.includes(person.email)))
  const cityHeads = inOffice.filter((person) => isCityHead(person) && person.email !== me)
  const managers = inOffice.filter((person) =>
    isLevel(person, 'MANAGER', 'Manager') && person.email !== me && (!cityHead || inTeamOf(person, cityHead.email)))
  const set = (part: Partial<PipelineFilter>) => onChange({ ...filter, ...part })
  return (
    <div className="sp-filters" role="group" aria-label="Filters">
      {offices.length > 0 && (
        <Choice label="Office" all="All offices" value={filter.office} onChange={(office) => set({ office, leader: '', agent: '' })}
          options={offices.map((office) => ({ value: office.name, label: `${office.name} (${fmt(office.people)})` }))} />
      )}
      {cityHeads.length > 0 && (
        <Choice label="City head" all="All city heads" value={cityHead?.email ?? ''} onChange={(leader) => set({ leader, agent: '' })}
          options={cityHeads.map((person) => ({ value: person.email, label: person.name }))} />
      )}
      {managers.length > 0 && (
        <Choice label="Manager" all="All managers" value={chosen && chosen !== cityHead ? chosen.email : ''}
          onChange={(manager) => set({ leader: manager || (cityHead?.email ?? ''), agent: '' })}
          options={managers.map((person) => ({ value: person.email, label: person.name }))} />
      )}
      {!onlyPeople && (
        <>
          <Choice label="Lead type" all="All types" value={filter.type} onChange={(type) => set({ type })} options={names([...data.cells.map((cell) => cell.type), ...lists.filters.types])} />
          <Choice label="Funnel type" all="All funnels" value={filter.funnel} onChange={(funnel) => set({ funnel })} options={names(data.cells.map((cell) => cell.funnel))} />
          <Choice label="Lead group" all="All groups" value={filter.group} onChange={(group) => set({ group })} options={names(lists.filters.groups)} />
          <Choice label="Business category" all="All categories" value={filter.category} onChange={(category) => set({ category })} options={names(lists.filters.categories)} />
        </>
      )}
      {data.scope !== 'OWN' && !noPerson && (
        <Choice label="Sales person" all="All people" value={filter.agent} onChange={(agent) => set({ agent })}
          options={people.map((person) => ({ value: person.email, label: person.name }))} />
      )}
      {Object.values(filter).some(Boolean) && <button type="button" className="sp-link" onClick={() => onChange(NO_FILTER)}>Clear</button>}
    </div>
  )
}
