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
import { getHealthCheckUrl, publishServiceDown, subscribeServiceDown } from './api/client'
import { queryClient } from './app/queryClient'
import { ServiceDownPage } from './features/system/ServiceDownPage'

function App() {
  const [serviceDown, setServiceDown] = useState(false)

  useEffect(() => subscribeServiceDown(setServiceDown), [])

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
          healthUrl={getHealthCheckUrl()}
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
