import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Bookmark, Calculator, House, Layers, Settings as SettingsIcon } from 'lucide-react'
import { calculators, type Calculator as CalculatorItem } from './catalog'
import { CalculatorDetails, CalculatorLibrary } from './screens/Calculators'
import { Exercise, Home } from './screens/Home'
import { Settings } from './screens/Workspace'
import { Saved } from './screens/Saved'
import { useVault } from './storage/useVault'
import type { Entry, EntryData } from './storage/cases'
import { Mixes } from './screens/Mixes'
import { defaultTrack } from './screens/MixTracks'

type CalculatorDraft = Extract<EntryData, { kind: 'calculator' }>
type MixDraft = Extract<EntryData, { kind: 'mix' }>
type Opened<T> = { data: T; sequence: number; version: number }
export type RecentCalculation = { id: number; draft: CalculatorDraft }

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
  const [openedCalculator, setOpenedCalculator] = useState<Opened<CalculatorDraft>>()
  const [openedMix, setOpenedMix] = useState<Opened<MixDraft>>()
  const [recents, setRecents] = useState<RecentCalculation[]>([])
  const sequence = useRef(0)
  const activeCalculator = openedCalculator?.version === vault.lockedVersion ? openedCalculator : undefined
  const activeMix = openedMix?.version === vault.lockedVersion ? openedMix : undefined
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
      setOpenedCalculator(undefined)
      setOpenedMix(undefined)
      setRecents([])
      setFavorites(new Set())
    }
  }, [vault.lockedVersion])

  function openCalculator(data: CalculatorDraft) {
    setOpenedCalculator({ data, sequence: ++sequence.current, version: vault.lockedVersion })
    window.location.hash = `calculator/${data.calculator}`
  }

  function openMix(data: MixDraft) {
    setOpenedMix({ data, sequence: ++sequence.current, version: vault.lockedVersion })
    window.location.hash = 'mixes'
  }

  function openEntry(entry: Entry) {
    if (entry.data.kind === 'mix') openMix(entry.data)
    else openCalculator(entry.data)
  }

  function remember(draft: CalculatorDraft) {
    const id = ++sequence.current
    setRecents(previous => [{ id, draft }, ...previous].slice(0, 5))
  }

  function startMix(track: { amount: string; rate?: string; months?: string; repayment?: 'annuity' | 'equal' }) {
    const first = defaultTrack(1)
    openMix({
      kind: 'mix', total: track.amount, index: '0',
      tracks: [{ ...first, share: track.amount, rate: track.rate ?? first.rate, months: track.months ?? first.months,
        repayment: track.repayment ?? first.repayment }],
      scenarios: false, changeMonth: '13', rateIncrease: '2', indexIncrease: '2',
      custom: false, customIndex: '0', customRate: '0',
    })
  }

  let screen = <Home recents={recents} onOpen={entry => openCalculator(entry.draft)} />
  switch (route) {
    case 'exercise':
      screen = <Exercise onOpen={() => openCalculator({
        kind: 'calculator', calculator: 'financing', input: { price: '1015000', recognized: '1015000', loan: '761250' },
      })} />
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
  const initialCalculator = activeCalculator?.data.calculator === item?.id ? activeCalculator : undefined
  if (item) screen = <CalculatorDetails key={`${item.id}:${vault.lockedVersion}:${initialCalculator?.sequence ?? ''}`}
    item={item} initialInput={initialCalculator?.data.input} vault={vault}
    onCalculated={input => remember({ kind: 'calculator', calculator: item.id, input })} onStartMix={startMix} />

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
        <div hidden={route !== 'mixes'}><Mixes key={`${vault.lockedVersion}:${activeMix?.sequence ?? ''}`} initial={activeMix?.data} vault={vault} /></div>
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
