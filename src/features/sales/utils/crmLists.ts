import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchCrmLists, type CrmListKind, type CrmLists } from '../../../api/crm-lists.api'

export const CRM_LISTS_KEY = ['crm-lists']

/** Each name once, whatever its capitals; the first one counts. */
export function uniqueNames(names: string[]): string[] {
  const seen = new Set<string>()
  return names.filter((name) => {
    const key = name.trim().toLowerCase()
    return key !== '' && !seen.has(key) && Boolean(seen.add(key))
  })
}

/** What can be chosen in a form. */
export const choicesOf = (lists: CrmLists | undefined, kind: CrmListKind) =>
  (lists?.[kind] ?? []).filter((option) => option.active).map((option) => option.name)

/** What a filter offers: also names that were turned off or came with an import, as long as a lead has them. */
export const filtersOf = (lists: CrmLists | undefined, kind: CrmListKind) =>
  (lists?.[kind] ?? []).filter((option) => option.active || option.used).map((option) => option.name)

/** The lists the super admin keeps in the settings. */
export function useCrmLists() {
  const { data } = useQuery({ queryKey: CRM_LISTS_KEY, queryFn: fetchCrmLists, staleTime: 300_000 })
  return useMemo(() => ({
    types: choicesOf(data, 'LEAD_TYPE'),
    groups: choicesOf(data, 'LEAD_GROUP'),
    categories: choicesOf(data, 'CATEGORY'),
    funnels: choicesOf(data, 'FUNNEL'),
    filters: {
      types: filtersOf(data, 'LEAD_TYPE'), groups: filtersOf(data, 'LEAD_GROUP'),
      categories: filtersOf(data, 'CATEGORY'), funnels: filtersOf(data, 'FUNNEL'),
    },
  }), [data])
}
