import { authedApiRequest } from './client'

export type CrmListKind = 'LEAD_TYPE' | 'FUNNEL' | 'LEAD_GROUP' | 'CATEGORY'

export interface CrmListOption {
  /** Missing when only leads have it, for example from an import. */
  id?: number | null
  name: string
  /** Off: nobody can choose it any more. Leads that have it keep it. */
  active: boolean
  /** A lead has it. */
  used: boolean
  /** How many leads have it. Missing on a server that cannot delete yet. */
  leads?: number
  /** How many agents get the leads of this group. */
  agents?: number
}

/** `moveTo`: the name its leads and agents get when it is deleted. */
export type CrmListChange = Pick<CrmListOption, 'id' | 'name' | 'active'> & { delete?: boolean; moveTo?: string }

export type CrmLists = Record<CrmListKind, CrmListOption[]>

export const fetchCrmLists = async () => (await authedApiRequest<{ data: CrmLists }>('/api/crm-lists')).data

/** One whole list in the wanted order. A new name is written on the leads too. One in use is deleted only with `moveTo`. Super admin only. */
export const saveCrmList = async (kind: CrmListKind, rows: CrmListChange[]) =>
  (await authedApiRequest<{ data: CrmLists }>(`/api/crm-lists/${kind}`, {
    method: 'PUT',
    body: JSON.stringify(rows),
  })).data
