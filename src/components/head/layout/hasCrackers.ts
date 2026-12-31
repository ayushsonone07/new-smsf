import type { Announcement } from '../../../api/announcements.api'

/** New Year and Diwali wishes get the cracker decoration. */
export const hasCrackers = (item?: Announcement) =>
  Boolean(item && /new year|diwali|deepavali|🎆|🎇|🧨/i.test(`${item.title ?? ''} ${item.message ?? ''}`))
