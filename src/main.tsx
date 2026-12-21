import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { applyTheme } from './lib/settings'
import { initBaniantree } from './lib/baniantree'

applyTheme()
initBaniantree()
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme)
matchMedia('(prefers-contrast: more)').addEventListener?.('change', applyTheme)

// No StrictMode: bottom sheets hook into browser history (Android back closes them),
// and StrictMode's double-mounted effects would fight that in development.
createRoot(document.getElementById('root')!).render(<App />)
