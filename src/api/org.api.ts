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
  people: Array<{ email: string; name: string }>
}

export const ORG_KEY = ['org', 'structure']

const get = async <T>(path: string) => (await authedApiRequest<{ data: T }>(`/api/org${path}`)).data
const put = async (path: string, body: unknown) =>
  (await authedApiRequest<{ data: OrgStructure }>(`/api/org${path}`, { method: 'PUT', body: JSON.stringify(body) })).data

export const fetchOrg = () => get<OrgStructure>('')
export const saveLevels = (levels: OrgLevel[]) => put('/levels', levels)
export const saveOffices = (offices: OrgOffice[]) => put('/offices', offices)
export const placePeople = (placement: OrgPlacement) => put('/people', placement)
export const fetchMyTeam = () => get<MyTeam>('/my-team')
/** Who already has the lead of this number, as a sentence. Nothing when there is no such lead. */
export const fetchLeadHolder = (contact: string) => get<string | null>(`/lead-holder?contact=${encodeURIComponent(contact)}`)
