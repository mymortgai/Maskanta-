import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { BankDataProvider } from './storage/BankData'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode><BankDataProvider><App /></BankDataProvider></StrictMode>,
)
