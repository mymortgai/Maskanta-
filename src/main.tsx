import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { BankDataProvider } from './storage/BankData'
import './styles.css'
import { registerServiceWorker } from './storage/serviceWorker'

registerServiceWorker(apply => window.dispatchEvent(new CustomEvent('app-update', { detail: apply })))

createRoot(document.getElementById('root')!).render(
  <StrictMode><BankDataProvider><App /></BankDataProvider></StrictMode>,
)
