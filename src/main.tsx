import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { QueryProvider } from './app/providers/QueryProvider'
import '@fontsource-variable/jost'
import './index.css'
// UI standards layer (responsive + accessibility fixes). Must load after index.css.
import './styles/ui-standards.css'

createRoot(
  document.getElementById('root')!,
).render(
  <StrictMode>
    <QueryProvider>
      <App />
    </QueryProvider>
  </StrictMode>,
)
