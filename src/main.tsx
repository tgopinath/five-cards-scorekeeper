import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { applyTheme } from './lib/settings'

applyTheme()
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme)

// No StrictMode: bottom sheets hook into browser history (Android back closes them),
// and StrictMode's double-mounted effects would fight that in development.
createRoot(document.getElementById('root')!).render(<App />)
