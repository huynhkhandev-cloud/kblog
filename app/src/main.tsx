import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource/be-vietnam-pro/400.css'
import '@fontsource/be-vietnam-pro/600.css'
import '@fontsource/be-vietnam-pro/800.css'
import './styles/app.css'
import App from './App'
import { seed_load } from './lib/seed'

// Apply the saved theme before first paint so there is no flash.
const saved = localStorage.getItem('kbog-theme')
if (saved === 'dark' || (saved === null && window.matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.classList.add('dark')

const app = (
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
)
const root = document.getElementById('root')!
const embedded = (window as unknown as { __SEED__?: Record<string, unknown> }).__SEED__
if (embedded) seed_load(embedded)
if (root.hasChildNodes()) hydrateRoot(root, app)
else createRoot(root).render(app)
