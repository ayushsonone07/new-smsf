/**
 * The ONLY screen breakpoints the app should use (same values as Tailwind's sm/md/lg/xl).
 *
 * Why this file exists: the code used ~25 different widths (420, 480, 560, 600, 760, 768, 769,
 * 900, 1100…) and JS used different numbers from the CSS next to it (AdminLayout 900 vs
 * AdminSidebar.css 768; HeadShell 760 vs HeadSidebar.css 768 vs head.css 1024). Menus then stayed
 * open or lost their close button at some widths. Use these constants in JS and the same numbers
 * in CSS media queries.
 */
export const BREAKPOINTS = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
} as const

/**
 * Widths at which each shell's sidebar stops being part of the page and becomes an overlay
 * drawer. JS (auto-close after navigation) and CSS must agree on these.
 */
export const SHELL_OVERLAY_MAX = {
  /** index.css `@media (max-width: 900px)` turns the admin sidebar into a drawer. */
  admin: 900,
  /** head.css `@media (max-width: 1024px)` turns the head sidebar into a drawer. */
  head: BREAKPOINTS.lg,
} as const

export const maxWidthQuery = (px: number) => `(max-width: ${px}px)`
export const minWidthQuery = (px: number) => `(min-width: ${px + 1}px)`
