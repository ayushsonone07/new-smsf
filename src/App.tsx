import { RouterProvider } from '@tanstack/react-router'
import { Suspense, useEffect } from 'react'
import { router } from './app/router'
import { getSession } from './app/auth/session'
import { isAccessTokenExpiringSoon, refreshAuthSession } from './api/client'
import {
  GlobalPreloader,
  RouteLoadingSkeleton,
} from './components/ui/GlobalPreloader'
import { QueryPreloader } from './components/ui/QueryPreloader'
import { AppToaster } from './components/ui/Toaster'

function App() {
  useEffect(() => {
    const refreshIfNeeded = () => {
      const session = getSession()
      if (session?.refreshToken && isAccessTokenExpiringSoon(session.token)) {
        void refreshAuthSession()
      }
    }
    refreshIfNeeded()
    const interval = window.setInterval(refreshIfNeeded, 15 * 60 * 1000)
    const onVisibilityChange = () => {
      if (!document.hidden) refreshIfNeeded()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  return (
    <>
      <Suspense fallback={<RouteLoadingSkeleton />}>
        <RouterProvider router={router} />
      </Suspense>
      <GlobalPreloader />
      <QueryPreloader />
      {/* UI standard: single toast host for the whole app (see components/ui/Toaster.tsx). */}
      <AppToaster />
    </>
  )
}

export default App
