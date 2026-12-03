import { useEffect } from 'react'
import L from 'leaflet'
import { TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

/** OpenStreetMap tiles — no API key required. */
export function OsmTiles() {
  return (
    <TileLayer
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution="&copy; OpenStreetMap contributors"
      maxZoom={19}
    />
  )
}

/**
 * Fits the map to the given positions. Re-fits only when the set of positions
 * changes, so a background refresh with the same data does not move the map.
 */
export function FitBounds({ positions, maxZoom = 16 }: { positions: Array<[number, number]>; maxZoom?: number }) {
  const map = useMap()
  const key = positions.map(([lat, lng]) => `${lat.toFixed(5)},${lng.toFixed(5)}`).join('|')

  useEffect(() => {
    const fit = () => {
      // The container is often sized after Leaflet first measures it (tabs, flex layout, drawers),
      // which leaves grey tiles and markers off-screen. Re-measure before fitting.
      map.invalidateSize()
      if (positions.length === 0) return
      // No animation: an animated zoom stalls when the tab is in the background (requestAnimationFrame
      // is paused), leaving markers off-screen.
      if (positions.length === 1) {
        map.setView(positions[0], Math.min(15, maxZoom), { animate: false })
        return
      }
      map.fitBounds(L.latLngBounds(positions), { padding: [40, 40], maxZoom, animate: false })
    }
    fit()
    const timer = window.setTimeout(fit, 250)
    return () => window.clearTimeout(timer)
    // `key` captures the positions; the array identity changes on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key, maxZoom])

  return null
}

/** Keeps Leaflet's idea of the map size in sync with its container (layout changes, window resizes). */
export function AutoResize() {
  const map = useMap()
  useEffect(() => {
    const container = map.getContainer()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(container)
    return () => observer.disconnect()
  }, [map])
  return null
}

/** True on phones/tablets (coarse pointer). Used to turn off scroll-wheel zoom where it traps page scroll. */
export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(pointer: coarse)').matches
    : false
}
