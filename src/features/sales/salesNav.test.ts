import { describe, expect, it } from 'vitest'
import type { HeadNavItem } from '../departments/head/types/head.types'
import { salesMenu, withSalesScreens } from './salesNav'

const item = (key: string, label = key): HeadNavItem => ({ key, label, icon: 'grid', to: `/${key}` })
const slugs = (isUser: boolean, off: string[] = []) => withSalesScreens([], '1', isUser, (slug) => off.includes(slug)).map((feature) => feature.slug)

describe('sales menu', () => {
  it('gives head and agent their own pages', () => {
    expect(slugs(false)).toContain('team-performance')
    expect(slugs(false)).toEqual(expect.arrayContaining(['sales-dashboard', 'sales-summary', 'customer-payments', 'users']))
    expect(slugs(false)).not.toContain('lead-agents')
    expect(slugs(false)).not.toContain('my-target')
    expect(slugs(false)).toContain('sales-settings')
    expect(slugs(true)).not.toContain('sales-settings')
    expect(slugs(true)).not.toContain('users')
    expect(slugs(false)).not.toContain('sales-analytics')
    expect(slugs(true)).toEqual(['follow-ups', 'airtel-calls', 'sales-meetings', 'customer-payments', 'sales-summary', 'ai-audit', 'work-in-time', 'my-target'])
  })

  it('gives a leader the pages about the team as well', () => {
    const features = withSalesScreens([], '1', true, () => false, true)
    const menu = salesMenu(features.map(({ slug, name }) => item(slug, name)), true, true)
    expect(menu.slice(0, 4).map(({ key, group }) => [key, group])).toEqual([
      ['team-performance', 'Team and reports'], ['ai-audit', 'Team and reports'], ['sales-reports', 'Team and reports'], ['sales-summary', 'Team and reports'],
    ])
    expect(menu.map(({ key }) => key)).not.toContain('sales-reports')
    expect(menu.map(({ key }) => key)).not.toContain('sales-setup')
    expect(menu.map(({ key }) => key)).not.toContain('sales-settings')
  })

  it('has the Sales team once, whatever the admin named its page', () => {
    const own = [{ slug: 'department-user' }] as Parameters<typeof withSalesScreens>[0]
    expect(withSalesScreens(own, '1', false, () => false).map(({ slug }) => slug)).not.toContain('users')
  })

  it('leaves out a page the admin turned off', () => {
    expect(slugs(false, ['ai-audit'])).not.toContain('ai-audit')
  })

  it('keeps the pages the admin added and orders them in groups', () => {
    const menu = salesMenu([item('history'), item('sales-reports'), item('users'), item('manage-leads'), item('dashboard'), item('analytics')], false)
    expect(menu.map(({ key, label, group }) => [key, label, group])).toEqual([
      ['dashboard', 'dashboard', undefined], ['manage-leads', 'All leads', undefined],
      ['history', 'history', 'Daily work'], ['users', 'Sales team', 'Manage'],
    ])
  })

  it('no longer lists the Reports page, which is now in Team performance', () => {
    const heads = withSalesScreens([], '1', false, () => false).map(({ slug }) => slug)
    expect(heads).not.toContain('sales-reports')
    expect(salesMenu([{ key: 'sales-reports' }].map(({ key }) => item(key)), false)).toEqual([])
  })

  it('gives My team only to a leader who adds people', () => {
    const of = (adds: boolean) => withSalesScreens([], '1', true, () => false, true, adds).map(({ slug }) => slug)
    expect(of(true)).toContain('team-structure')
    expect(of(false)).not.toContain('team-structure')
  })
})
