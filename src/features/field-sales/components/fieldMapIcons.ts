import { useMemo } from 'react'
import L from 'leaflet'
import { escapeHtml } from '../fieldTrackingUtils'

/** Fallback view (India) when there is nothing to show on the map. */
export const DEFAULT_CENTER: [number, number] = [22.5, 79]
export const DEFAULT_ZOOM = 5

/**
 * Leaflet's default PNG marker icons break under Vite, so every marker is an
 * `L.divIcon` (pure HTML/CSS). `className: ''` drops Leaflet's white square.
 */
function badgeIcon({
  text,
  color,
  size,
  fontSize,
  highlighted = false,
}: {
  text: string
  color: string
  size: number
  fontSize: number
  highlighted?: boolean
}): L.DivIcon {
  const ring = highlighted ? `0 0 0 3px ${color}55, ` : ''
  const html =
    `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};` +
    `color:#fff;display:flex;align-items:center;justify-content:center;font:700 ${fontSize}px/1 system-ui,sans-serif;` +
    `border:2px solid #fff;box-shadow:${ring}0 1px 4px rgba(15,27,45,.45);">${escapeHtml(text)}</div>`
  return L.divIcon({
    html,
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    tooltipAnchor: [0, -size / 2],
  })
}

/** Round badge with the employee's initials, coloured by status. */
export function useInitialsIcon(text: string, color: string, highlighted = false): L.DivIcon {
  return useMemo(() => badgeIcon({ text, color, size: 34, fontSize: 12, highlighted }), [text, color, highlighted])
}

/** Small numbered stop marker for the route map. */
export function routeIcon(text: string, color: string): L.DivIcon {
  return badgeIcon({ text, color, size: 26, fontSize: 11 })
}
