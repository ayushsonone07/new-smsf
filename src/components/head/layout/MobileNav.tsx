import { createElement } from 'react'
import { Menu } from 'lucide-react'
import type { HeadNavItem } from '../../../features/departments/head/types/head.types'
import { getMenuIcon } from './headMenuIcons'

const SHOWN = 4
/** The pages people need most on a phone. A department without them gets its first pages. */
const FIRST = ['dashboard', 'manage-leads', 'leads', 'sales-leads', 'follow-ups', 'airtel-calls', 'sales-meetings', 'customers', 'customer-list', 'help-center']
const SHORT: Record<string, string> = { 'manage-leads': 'Leads', leads: 'Leads', 'sales-leads': 'Leads', 'airtel-calls': 'Calls', 'follow-ups': 'Follow-ups', customers: 'Customers', 'customer-list': 'Customers' }

export function mobileItems(items: HeadNavItem[]): HeadNavItem[] {
  const pages = items.filter((item) => item.to)
  const wanted = FIRST.flatMap((key) => pages.filter((item) => item.key === key))
  return [...new Set([...wanted, ...pages])].slice(0, SHOWN)
}

/** The bar at the bottom of a phone screen: the main pages, and the full menu. */
export function MobileNav({ items, activeKey, onNavigate, onMenu }: {
  items: HeadNavItem[]
  activeKey: string
  onNavigate: (item: HeadNavItem) => void
  onMenu: () => void
}) {
  if (items.length === 0) return null
  const shown = mobileItems(items)
  return (
    <nav className="hmobile" aria-label="Main pages">
      {shown.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-current={item.key === activeKey ? 'page' : undefined}
          onClick={() => onNavigate(item)}
        >
          {createElement(getMenuIcon(item), { size: 20, 'aria-hidden': true })}
          <span>{SHORT[item.key] ?? item.label}</span>
        </button>
      ))}
      <button type="button" aria-current={shown.some((item) => item.key === activeKey) ? undefined : 'page'} onClick={onMenu}>
        <Menu size={20} aria-hidden="true" />
        <span>Menu</span>
      </button>
    </nav>
  )
}
