import type { MyTeam, OrgLevel, OrgPerson, OrgStructure } from '../../api/org.api'

export interface TreeRow {
  person: OrgPerson
  depth: number
  /** People directly below. */
  below: number
}

const key = (text?: string | null) => (text ?? '').trim().toLowerCase()
const SAME_TEAM: Record<string, string> = {
  FIELD_SALES_DEPARTMENT: 'SALES_DEPARTMENT', WEBSITE_DEPARTMENT: 'AUTOWEBSION_DEPARTMENT', AUTOMATION_DEPARTMENT: 'AUTOWEBSION_DEPARTMENT',
}
/** Departments that do the same work, with the head in only one of them, are one team. */
export const teamOf = (department: string) => SAME_TEAM[department] ?? department
export const teamName = (department: string) => departmentName(teamOf(department))
export const departmentName = (department: string) =>
  department.replace(/_DEPARTMENT$/, '').split('_').map((word) => word.charAt(0) + word.slice(1).toLowerCase()).join(' ')

/** Finds the level and office of a person by email, from the structure a head gets or the list a leader gets. */
export function teamLevels(org?: OrgStructure, team?: MyTeam): (email: string) => { name: string; office?: string | null } {
  const known = new Map(org
    ? org.people.map((person) => [key(person.email), { name: person.head ? 'Department head' : levelOf(org.levels, person.level)?.name ?? '—', office: person.office }])
    : (team?.people ?? []).map((person) => [key(person.email), { name: person.level ?? 'Department head', office: person.office }]))
  return (email) => known.get(key(email)) ?? { name: '—' }
}

export const levelOf = (levels: OrgLevel[], code: string) => levels.find((level) => level.code === code)

/** Everyone below their leader, the highest level first. Someone whose leader is not here starts at the left. */
export function teamTree(people: OrgPerson[], levels: OrgLevel[]): TreeRow[] {
  const here = new Set(people.map((person) => key(person.email)))
  const below = new Map<string, OrgPerson[]>()
  for (const person of people) {
    const leader = key(person.reportsTo)
    const under = here.has(leader) && leader !== key(person.email) ? leader : ''
    below.set(under, [...(below.get(under) ?? []), person])
  }
  const rank = (person: OrgPerson) => (person.head ? 0 : levelOf(levels, person.level)?.order ?? 999)
  const rows: TreeRow[] = []
  const seen = new Set<string>()
  const add = (person: OrgPerson, depth: number) => {
    if (seen.has(key(person.email))) return
    seen.add(key(person.email))
    const team = below.get(key(person.email)) ?? []
    rows.push({ person, depth, below: team.length })
    order(team).forEach((member) => add(member, depth + 1))
  }
  const order = (list: OrgPerson[]) => [...list].sort((one, other) => rank(one) - rank(other) || one.name.localeCompare(other.name))
  order(below.get('') ?? []).forEach((person) => add(person, 0))
  // Two people who report to each other are below nobody.
  order(people).forEach((person) => add(person, 0))
  return rows
}

/** Who may lead someone of this level. Without a level: everyone who leads. */
export function leadersFor(people: OrgPerson[], levels: OrgLevel[], department: string, level?: string) {
  const limit = levelOf(levels, level ?? '')?.order ?? Infinity
  return people.filter((person) => {
    if (teamOf(person.department) !== teamOf(department)) return false
    if (person.head) return true
    const own = levelOf(levels, person.level)
    return own !== undefined && own.sees !== 'OWN' && own.order < limit
  })
}

/** Leaders for this level in this office, the closest level first; the head of the department comes last. */
export function leadersIn(people: OrgPerson[], levels: OrgLevel[], department: string, level: string, office?: string) {
  const rank = (person: OrgPerson) => (person.head ? -1 : levelOf(levels, person.level)?.order ?? 0)
  return leadersFor(people, levels, department, level)
    .filter((person) => person.head || !office || !person.office || person.office === office)
    .sort((one, other) => rank(other) - rank(one) || one.name.localeCompare(other.name))
}

/** "Manager, Delhi" */
export const placeOf = (person: OrgPerson, levels: OrgLevel[]) =>
  [person.head ? 'Department head' : levelOf(levels, person.level)?.name, person.office].filter(Boolean).join(', ')

const SEES = { OFFICE: 'Sees everyone of the office', TEAM: 'Sees their own team', OWN: 'Sees only their own work' }
/** What someone of this level sees and may do. */
export const seesText = (level: OrgLevel) => `${SEES[level.sees]}${level.mayAssign && level.sees !== 'OWN' ? ', gives leads to them' : ''}${level.mayAdd && level.sees !== 'OWN' ? ', adds people' : ''}`

/** Levels that may be given to someone. A leader gives only levels below the own one. */
export function levelsFor(org: OrgStructure) {
  const me = org.leader ? org.people.find((person) => key(person.email) === key(org.leader)) : undefined
  const own = me && levelOf(org.levels, me.level)
  return org.levels.filter((level) => level.active && (!org.leader || (own !== undefined && level.order > own.order)))
}
