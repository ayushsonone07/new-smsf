import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { QueryProvider } from './app/providers/QueryProvider'
import '@fontsource-variable/jost'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './index.css'
import './styles/ui-standards.css'
import './styles/design-shell.css'
import { installStaleChunkReload } from './app/staleChunkReload'
import { getHealthCheckUrl, isServerAnswer, publishServiceDown } from './api/client'
import { LiveUpdates } from './app/realtime/LiveUpdates'
import { isLive } from './app/realtime/liveSocket'

installStaleChunkReload()

// Show the ServiceDownPage overlay when the CRM API is unavailable.
const healthUrl = getHealthCheckUrl()
const checkApi = async () => {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(healthUrl, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!isServerAnswer(response.status)) {
      throw new Error(`Health check returned ${response.status}`)
    }
    publishServiceDown(false)
  } catch {
    publishServiceDown(true)
  } finally {
    window.clearTimeout(timeout)
  }
}
void checkApi()
window.setInterval(() => {
  // An open live connection already proves that the server is there.
  if (!document.hidden && !isLive()) void checkApi()
}, 30_000)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryProvider>
      <LiveUpdates />
      <App />
    </QueryProvider>
  </StrictMode>,
)



