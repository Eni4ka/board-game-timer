import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initBanner } from './utils/ads'
import { initAnalytics } from './utils/analytics'
import { applyKit, loadKitId } from './theme/kits'
import { applyDocumentLang } from './i18n'

applyKit(loadKitId())
initBanner()
initAnalytics()
applyDocumentLang()



createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
