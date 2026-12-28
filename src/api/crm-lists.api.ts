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
}

export type CrmLists = Record<CrmListKind, CrmListOption[]>

export const fetchCrmLists = async () => (await authedApiRequest<{ data: CrmLists }>('/api/crm-lists')).data

/** One whole list in the wanted order. A new name is written on the leads too. Super admin only. */
export const saveCrmList = async (kind: CrmListKind, rows: Array<Pick<CrmListOption, 'id' | 'name' | 'active'>>) =>
  (await authedApiRequest<{ data: CrmLists }>(`/api/crm-lists/${kind}`, {
    method: 'PUT',
    body: JSON.stringify(rows.map(({ id, name, active }) => ({ id, name, active }))),
  })).data
