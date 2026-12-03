import type { FeaturePermission } from '../permissions/types/permission.types'

/** Screen slug of the Field Tracking page: /field_sales-head/field-tracking, /field_sales-user/field-tracking. */
export const FIELD_TRACKING_SLUG = 'field-tracking'
export const FIELD_TRACKING_LABEL = 'Field Tracking'

/** Built-in nav feature used when the admin has not registered a DB route for Field Tracking yet. */
export function buildFieldTrackingFeature(departmentId: string, order = 99): FeaturePermission {
  return {
    id: `field-sales-feat-${FIELD_TRACKING_SLUG}`,
    departmentId,
    name: FIELD_TRACKING_LABEL,
    description: 'Lystloc attendance, visits, distance and live location',
    enabled: true,
    userVisible: true,
    roleAPermission: 'CAN_EDIT',
    roleBPermission: 'CAN_READ',
    screen: 'field-tracking',
    slug: FIELD_TRACKING_SLUG,
    icon: 'globe',
    order,
    category: 'screens',
    kind: 'screen',
  }
}
