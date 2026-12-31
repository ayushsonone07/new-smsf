import type { Colleague } from '../../../api/org.api'
import { Choice } from '../pipeline/parts'
import { chooseLeader, chooseOffice, hierarchyLists, type HierarchyChoice } from '../utils/hierarchy'

/** City, city head, manager and team leader: each list follows the one before. Levels the viewer has nobody of are left out. */
export function HierarchyFilter({ people, me, value, onChange }: {
  people: Colleague[]
  me?: string
  value: HierarchyChoice
  onChange: (value: HierarchyChoice) => void
}) {
  const { offices, levels } = hierarchyLists(people, value, me)
  return (
    <>
      {offices.length > 1 && (
        <div className="lt-filter">
          <Choice label="City" all="All cities" value={value.office} onChange={(office) => onChange(chooseOffice(office))}
            options={offices.map((office) => ({ value: office, label: office }))} />
        </div>
      )}
      {levels.map((level) => (
        <div className="lt-filter" key={level.step}>
          <Choice label={level.name} all={`${level.name}: all`} value={value.leaders[level.step] ?? ''}
            onChange={(email) => onChange(chooseLeader(value, level.step, email))}
            options={level.people.map((person) => ({ value: person.email, label: person.name }))} />
        </div>
      ))}
    </>
  )
}
