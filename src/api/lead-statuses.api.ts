import { authedApiRequest } from './client'
import type { MyLeadStatus } from './my-leads.api'

export interface LeadStatusSetting {
  status: MyLeadStatus
  label: string
  /** Off: nobody can choose it any more. Leads that have it keep it. */
  active: boolean
  sortOrder: number
}

const request = async (init?: RequestInit) =>
  (await authedApiRequest<{ data: LeadStatusSetting[] }>('/api/lead-statuses', init)).data

export const fetchLeadStatuses = () => request()
/** All of them, in the wanted order. Super admin only. */
export const saveLeadStatuses = (rows: LeadStatusSetting[]) => request({ method: 'PUT', body: JSON.stringify(rows) })
