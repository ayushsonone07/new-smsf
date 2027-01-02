import { authedApiRequest } from './client'

/** OWN: only the own work. TEAM: also everyone below. OFFICE: also the lower levels of the same office. */
export type LevelSees = 'OWN' | 'TEAM' | 'OFFICE'

/** A step of the team, such as manager. The admin manages them. */
export interface OrgLevel {
  /** Missing for a new one. */
  code?: string | null
  name: string
  /** The lowest number is the highest level. */
  order: number
  sees: LevelSees
  mayAssign: boolean
  /** Adds people below, changes their level and leader, and logs in as them. */
  mayAdd: boolean
  active: boolean
}

export interface OrgOffice {
  id?: number | null
  name: string
  active: boolean
}

export interface OrgPerson {
  email: string
  name: string
  department: string
  /** Head of the whole department. */
  head: boolean
  office?: string | null
  /** Code of the level. */
  level: string
  reportsTo?: string | null
}

export interface OrgStructure {
  /** May also change levels and offices. */
  admin: boolean
  /** Email of a leader who gets only the own team. */
  leader?: string | null
  levels: OrgLevel[]
  offices: OrgOffice[]
  people: OrgPerson[]
}

/** What is missing stays as it is; an empty text takes it away. */
export interface OrgPlacement {
  emails: string[]
  office?: string
  level?: string
  reportsTo?: string
}

export interface MyTeam {
  scope: 'ALL' | 'TEAM' | 'OWN' | 'NONE'
  mayAssign: boolean
  /** No level: head of the department. */
  people: Colleague[]
}

export interface Colleague {
  email: string
  name: string
  level?: string | null
  office?: string | null
  /** The place of the level, the highest first. Only for someone who may lead. */
  step?: number | null
  /** Emails in lower case of those who have this person in their team. */
  leaders?: string[]
}

export interface NewPerson {
  name: string
  email: string
  phone: string
  password: string
  department: string
  office: string
  level: string
  reportsTo: string
  bookingLink?: string
}

/** What someone still has. */
export interface PersonWork {
  email: string
  name: string
  leads: number
  /** Not sold and not lost. */
  open: number
  meetings: number
  people: number
  customers: boolean
}

export const ORG_KEY = ['org', 'structure']

const get = async <T>(path: string) => (await authedApiRequest<{ data: T }>(`/api/org${path}`)).data
const put = async (path: string, body: unknown) =>
  (await authedApiRequest<{ data: OrgStructure }>(`/api/org${path}`, { method: 'PUT', body: JSON.stringify(body) })).data

export const fetchOrg = () => get<OrgStructure>('')
export const saveLevels = (levels: OrgLevel[]) => put('/levels', levels)
export const saveOffices = (offices: OrgOffice[]) => put('/offices', offices)
export const placePeople = (placement: OrgPlacement) => put('/people', placement)
const post = async <T>(path: string, body: unknown) =>
  (await authedApiRequest<{ data: T }>(`/api/org${path}`, { method: 'POST', body: JSON.stringify(body) })).data
export const addPerson = (person: NewPerson) => post<OrgStructure>('/people', person)
export const fetchPeopleWork = (emails: string[]) => post<PersonWork[]>('/people/work', { emails })
/** Their leads go to `giveTo` first. */
export const removePeople = (emails: string[], giveTo?: string) => post<OrgStructure>('/people/remove', { emails, giveTo })
export const fetchMyTeam = () => get<MyTeam>('/my-team')
/** Who already has the lead of this number, as a sentence. Nothing when there is no such lead. */
export const fetchLeadHolder = (contact: string) => get<string | null>(`/lead-holder?contact=${encodeURIComponent(contact)}`)
