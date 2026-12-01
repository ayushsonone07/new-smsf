import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import {
  getMemberDetails,
  type MemberDetailsParams,
  type OnboardingMemberDetailsDTO,
} from '../../../api/onboarding-dashboard.api'

export const memberDetailsQueryKey = (params: MemberDetailsParams) =>
  ['member-details', params] as const

export function useMemberDetails(params: MemberDetailsParams) {
  const userId = String(params.userId ?? '').trim()
  return useQuery<OnboardingMemberDetailsDTO>({
    queryKey: memberDetailsQueryKey(params),
    queryFn: () => getMemberDetails(params),
    enabled: userId !== '' && userId !== '0',
    staleTime: 30_000,
  })
}

export function useInfiniteMemberDetails(params: MemberDetailsParams) {
  const userId = String(params.userId ?? '').trim()
  const pageSize = params.size ?? 10
  return useInfiniteQuery({
    queryKey: ['member-details-infinite', { ...params, page: undefined, size: pageSize }] as const,
    queryFn: ({ pageParam }) => getMemberDetails({
      ...params,
      page: Number(pageParam),
      size: pageSize,
    }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      if (lastPage.last) return undefined
      const nextPage = (lastPage.page ?? 0) + 1
      return lastPage.totalPages !== undefined && nextPage >= lastPage.totalPages
        ? undefined
        : nextPage
    },
    enabled: userId !== '' && userId !== '0',
    staleTime: 30_000,
  })
}
