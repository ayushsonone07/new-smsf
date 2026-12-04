import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { QueryProvider } from './app/providers/QueryProvider'
import '@fontsource-variable/jost' // HRM module font
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './index.css'
// UI standards layer (responsive + accessibility fixes). Must load after index.css.
import './styles/ui-standards.css'
// Updated UI design (TaskCRM UI): shells, top bar, jump search. Must load last.
import './styles/design-shell.css'
import { installStaleChunkReload } from './app/staleChunkReload'

// A tab opened before a rebuild reloads once instead of failing on old page files.
installStaleChunkReload()

createRoot(
  document.getElementById('root')!,
).render(
  <StrictMode>
    <QueryProvider>
      <App />
    </QueryProvider>
  </StrictMode>,
)
