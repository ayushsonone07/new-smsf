import { RouterProvider } from '@tanstack/react-router'
import { Suspense } from 'react'
import { router } from './app/router'
import {
  GlobalPreloader,
  RouteLoadingSkeleton,
} from './components/ui/GlobalPreloader'
import { QueryPreloader } from './components/ui/QueryPreloader'
import { AppToaster } from './components/ui/Toaster'

function App() {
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
