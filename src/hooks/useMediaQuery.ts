import { useEffect, useState } from 'react'

/**
 * Live `window.matchMedia` result. Updates when the window is resized or a device is rotated.
 *
 * Use this instead of reading `window.innerWidth` once in a `useState` initializer: that value
 * never updates, which is why sidebars kept the wrong open/closed state after a rotate/resize.
 */
export function useMediaQuery(query: string): boolean {
  const get = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false

  const [matches, setMatches] = useState(get)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mql = window.matchMedia(query)
    const onChange = () => setMatches(mql.matches)
    onChange()
    mql.addEventListener?.('change', onChange)
    return () => mql.removeEventListener?.('change', onChange)
  }, [query])

  return matches
}
