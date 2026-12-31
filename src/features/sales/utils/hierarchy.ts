import type { Colleague } from '../../../api/org.api'

/** City, then one leader for each level (by its step), as chosen in the leads table. */
export interface HierarchyChoice {
  office: string
  leaders: Record<number, string>
}

export const NO_HIERARCHY: HierarchyChoice = { office: '', leaders: {} }

const key = (text?: string | null) => (text ?? '').trim().toLowerCase()

/** The lowest leader that is chosen: the team of that one is shown. */
export const leaderOf = (choice: HierarchyChoice) => {
  const steps = Object.keys(choice.leaders).map(Number).filter((step) => choice.leaders[step])
  return steps.length > 0 ? choice.leaders[Math.max(...steps)] : ''
}

const isIn = (person: Colleague, office: string, leader: string) =>
  (!office || key(person.office) === key(office)) &&
  (!leader || key(person.email) === key(leader) || Boolean(person.leaders?.includes(key(leader))))

export const peopleIn = (people: Colleague[], choice: HierarchyChoice) =>
  people.filter((person) => isIn(person, choice.office, leaderOf(choice)))

export const chooseOffice = (office: string): HierarchyChoice => ({ office, leaders: {} })

/** What was chosen below this level no longer fits. */
export const chooseLeader = (choice: HierarchyChoice, step: number, email: string): HierarchyChoice => ({
  ...choice,
  leaders: { ...Object.fromEntries(Object.entries(choice.leaders).filter(([other]) => Number(other) < step)), ...(email && { [step]: email }) },
})

/** The lists to choose from. Each offers only who fits what is chosen above it. `me` is not offered: that is the whole list. */
export function hierarchyLists(people: Colleague[], choice: HierarchyChoice, me = '') {
  const offices = new Map(people.filter((person) => key(person.office)).map((person) => [key(person.office), person.office!.trim()]))
  const leading = people.filter((person) => person.step != null && key(person.email) !== key(me))
  const levels = new Map(leading.map((person) => [person.step!, person.level ?? '']))
  return {
    offices: [...offices.values()].sort((a, b) => a.localeCompare(b)),
    levels: [...levels].sort(([a], [b]) => a - b).map(([step, name]) => {
      const above = leaderOf(chooseLeader(choice, step, ''))
      return {
        step,
        name,
        people: leading.filter((person) => person.step === step && isIn(person, choice.office, above)).sort((a, b) => a.name.localeCompare(b.name)),
      }
    }),
  }
}
