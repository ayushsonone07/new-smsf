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

installStaleChunkReload()

// Show the standalone maintenance experience when the CRM API is unavailable.
// The maintenance page checks the same endpoint and returns to the app on recovery.
if (!window.location.pathname.endsWith('/maintenance.html')) {
  const healthUrl = `${import.meta.env.BASE_URL}api/health`
  const checkApi = async () => {
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 8000)
    try {
      const response = await fetch(healthUrl, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      })
      if (!response.ok && response.status !== 401 && response.status !== 403) {
        throw new Error(`Health check returned ${response.status}`)
      }
    } catch {
      window.location.replace(`${import.meta.env.BASE_URL}maintenance.html`)
    } finally {
      window.clearTimeout(timeout)
    }
  }
  void checkApi()
  window.setInterval(() => {
    if (!document.hidden) void checkApi()
  }, 30_000)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryProvider>
      <App />
    </QueryProvider>
  </StrictMode>,
)



