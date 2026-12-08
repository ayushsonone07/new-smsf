import { useEffect, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'

export function QueryPreloader() {
  const initialFetches = useIsFetching({
    predicate: (query) =>
      query.state.fetchStatus === 'fetching' && query.state.data === undefined,
  })
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (initialFetches > 0) {
      const timer = window.setTimeout(() => setVisible(true), 200)
      return () => window.clearTimeout(timer)
    }

    if (!visible) return
    const timer = window.setTimeout(() => setVisible(false), 180)
    return () => window.clearTimeout(timer)
  }, [initialFetches, visible])

  if (!visible) return null

  return (
    <div
      className="query-preloader"
      role="progressbar"
      aria-label="Loading data"
      aria-valuetext="Loading"
    >
      <span />
    </div>
  )
}
