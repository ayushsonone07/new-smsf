import type { FeaturePermission, HeadScreenKey } from '../permissions/types/permission.types'

const SLUG = 'team-work'

/** Every department of Operation and Service has this page. The admin can turn it off with a route of the same name. */
export function withTeamWork(features: FeaturePermission[], departmentId: string, isUser: boolean, isOff: (slug: string) => boolean): FeaturePermission[] {
  if (isOff(SLUG)) return features
  const label = isUser ? 'My work' : 'Team work'
  const page: FeaturePermission = {
    id: `feat-${SLUG}`, departmentId, name: label, description: label, enabled: true, userVisible: true,
    roleAPermission: 'CAN_EDIT', roleBPermission: 'CAN_READ', screen: SLUG as HeadScreenKey, slug: SLUG, icon: 'grid',
    order: 1, category: 'screens', kind: 'screen',
  }
  const rest = features.filter((feature) => feature.slug !== SLUG)
  const at = rest.findIndex((feature) => feature.slug === 'dashboard') + 1
  return [...rest.slice(0, at), page, ...rest.slice(at)]
}
