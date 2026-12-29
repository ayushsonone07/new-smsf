import { RouterProvider } from '@tanstack/react-router'
import { Suspense, useEffect, useState } from 'react'
import { router } from './app/router'
import { getSession } from './app/auth/session'
import { isAccessTokenExpiringSoon, refreshAuthSession } from './api/client'
import {
  GlobalPreloader,
  RouteLoadingSkeleton,
} from './components/ui/GlobalPreloader'
import { QueryPreloader } from './components/ui/QueryPreloader'
import { AppToaster } from './components/ui/Toaster'
import { publishServiceDown, subscribeServiceDown } from './api/client'
import { queryClient } from './app/queryClient'
import { ServiceDownPage } from './features/system/ServiceDownPage'

function App() {
  const [serviceDown, setServiceDown] = useState(false)

  useEffect(() => subscribeServiceDown(setServiceDown), [])

  useEffect(() => {
    const refreshIfNeeded = () => {
      const session = getSession()
      if (!session?.refreshToken) return
      if (isAccessTokenExpiringSoon(session.token)) {
        void refreshAuthSession(session.token)
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshIfNeeded()
    }

    refreshIfNeeded()
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('focus', refreshIfNeeded)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('focus', refreshIfNeeded)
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
      {serviceDown && (
        <ServiceDownPage
          onRecovered={() => {
            publishServiceDown(false)
            void queryClient.invalidateQueries()
          }}
        />
      )}
    </>
  )
}

export default App
