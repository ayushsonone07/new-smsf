import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { Announcement } from '../../../api/announcements.api'
import { AnnouncementStrip } from './AnnouncementBanner'

const strip = (title: string) => render(
  <AnnouncementStrip items={[{ id: '1', title, message: 'Wishing you well', tone: 'SUCCESS' } as Announcement]} />,
).container

it('decorates a New Year wish with crackers, and nothing else', () => {
  const wish = strip('Happy New Year 2027!')
  expect(wish.querySelector('.crackers__end')).toBeNull()
  expect(wish.querySelector('.announcement-strip__track')).not.toBeNull()
  expect(wish.querySelector('.crackers__sky')).not.toBeNull()
  expect(wish.querySelectorAll('.crackers__balloon')).toHaveLength(8)
  expect(wish.querySelector('.crackers__year')?.textContent).toBe('2027')
  expect(wish.querySelector('.xt__sleigh')).toBeNull()
  expect(strip('Office closed on Monday').querySelector('.crackers__party')).toBeNull()
})
