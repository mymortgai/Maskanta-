import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Bookmark, Calculator, House, Layers, Settings as SettingsIcon } from 'lucide-react'
import { calculators, type Calculator as CalculatorItem } from './catalog'
import { CalculatorDetails, CalculatorLibrary } from './screens/Calculators'
import { Exercise, Home } from './screens/Home'
import { Settings } from './screens/Workspace'
import { Saved } from './screens/Saved'
import { useVault } from './storage/useVault'
import type { Entry } from './storage/cases'
import { Mixes } from './screens/Mixes'

const tabs = [
  { id: 'home', label: 'בית', icon: House },
  { id: 'calculators', label: 'מחשבונים', icon: Calculator },
  { id: 'mixes', label: 'תמהילים', icon: Layers },
  { id: 'saved', label: 'שמורים', icon: Bookmark },
] as const

function readRoute() {
  return window.location.hash.slice(1) || 'home'
}

export function App() {
  const [route, setRoute] = useState(readRoute)
  const vault = useVault()
  const [opened, setOpened] = useState<{ entry: Entry; sequence: number; version: number }>()
  const entry = opened?.version === vault.lockedVersion ? opened.entry : undefined
  const [favorites, setFavorites] = useState<ReadonlySet<CalculatorItem['id']>>(new Set())
  const main = useRef<HTMLElement>(null)
  const item = calculators.find(calculator => route === `calculator/${calculator.id}`)

  useEffect(() => {
    function navigate() {
      setRoute(readRoute())
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [route])

  function toggleFavorite(id: CalculatorItem['id']) {
    setFavorites(previous => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  useEffect(() => {
    if (vault.lockedVersion > 0) {
      setOpened(undefined)
      setFavorites(new Set())
    }
  }, [vault.lockedVersion])

  function openEntry(next: Entry) {
    setOpened(previous => ({ entry: next, sequence: (previous?.sequence ?? 0) + 1, version: vault.lockedVersion }))
    window.location.hash = next.data.kind === 'mix' ? 'mixes' : `calculator/${next.data.calculator}`
  }

  let screen = <Home />
  switch (route) {
    case 'exercise':
      screen = <Exercise />
      break
    case 'calculators':
      screen = <CalculatorLibrary favorites={favorites} toggleFavorite={toggleFavorite} />
      break
    case 'saved':
      screen = <Saved vault={vault} openEntry={openEntry} />
      break
    case 'settings':
      screen = <Settings vault={vault} />
      break
  }
  const savedCalculator = entry?.data.kind === 'calculator' && entry.data.calculator === item?.id
    ? entry.data : undefined
  const savedMix = entry?.data.kind === 'mix' ? entry.data : undefined
  if (item) screen = <CalculatorDetails key={`${item.id}:${vault.lockedVersion}:${savedCalculator ? opened?.sequence : ''}`}
    item={item} initialInput={savedCalculator?.input} vault={vault} />

  const activeTab = item ? 'calculators' : route === 'exercise' ? 'home' : route
  return (
    <>
      <header className="topbar">
        <div className="frame header-inner">
          <a className="brand" href="#home" aria-label="משכנתא PRO, בית">
            <span className="brand-icon"><House size={21} aria-hidden="true" /></span>
            <span>משכנתא <bdi>PRO</bdi></span>
          </a>
          <a href="#settings" className="icon-button" aria-label="הגדרות"
            aria-current={route === 'settings' ? 'page' : undefined}><SettingsIcon size={22} /></a>
        </div>
      </header>
      <main className="frame main" ref={main} tabIndex={-1}>
        {item && <a className="back" href="#calculators"><ArrowRight size={17} /> למחשבונים</a>}
        {(route === 'settings' || route === 'exercise') && <a className="back" href="#home"><ArrowRight size={17} /> למסך הבית</a>}
        {route !== 'mixes' && screen}
        <div hidden={route !== 'mixes'}><Mixes key={`${vault.lockedVersion}:${savedMix ? opened?.sequence : ''}`} initial={savedMix} vault={vault} /></div>
      </main>
      <nav className="bottom-bar" aria-label="ניווט ראשי">
        <div className="frame tabs">{tabs.map(tab => (
          <a key={tab.id} href={`#${tab.id}`} aria-current={activeTab === tab.id ? 'page' : undefined}>
            <tab.icon size={22} aria-hidden="true" /><span>{tab.label}</span>
          </a>
        ))}</div>
      </nav>
    </>
  )
}
