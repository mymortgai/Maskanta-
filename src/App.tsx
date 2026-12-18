import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, CalendarDays, LockKeyholeOpen, Settings as SettingsIcon, Sun, Users, Wrench } from 'lucide-react'
import { calculators, type Calculator as CalculatorItem } from './catalog'
import { caseCalculator, CalculatorDetails } from './screens/Calculators'
import { CalculatorLibrary, type RecentCalculation } from './screens/CalculatorLibrary'
import { Settings } from './screens/Workspace'
import { Saved } from './screens/Saved'
import { useVault } from './storage/useVault'
import type { Entry, EntryData } from './storage/cases'
import { Mixes } from './screens/Mixes'
import { defaultTrack } from './screens/MixTracks'
import { Today } from './screens/Today'
import { SideNav } from './screens/SideNav'
import { useMedia } from './useMedia'
import { Clients } from './screens/Clients'
import { ClientCase, type Section } from './screens/ClientCase'
import { QuickAdd } from './screens/QuickAdd'
import { Calendar } from './screens/Calendar'
import { Tasks } from './screens/Tasks'
import { proposalTarget } from './screens/Proposals'
import { Report } from './screens/Report'
import { ClosingReport } from './screens/ClosingReport'
import { ApplicationReport } from './screens/ApplicationReport'
import { crmOf, Locked, LockScreen } from './screens/crmShared'
import { newId, stages, type Stage } from './storage/crm'
import { isCaseSection } from './calculations/caseSections'

const caseSectionOf = (value?: string) => isCaseSection(value) ? value : undefined

type CalculatorDraft = Extract<EntryData, { kind: 'calculator' }>
type MixDraft = Extract<EntryData, { kind: 'mix' }>
type Opened<T> = { data: T; sequence: number; version: number; clientId?: string }

const tabs = [
  { id: 'home', label: 'היום', icon: Sun },
  { id: 'clients', label: 'לקוחות', icon: Users },
  { id: 'calendar', label: 'יומן', icon: CalendarDays },
  { id: 'calculators', label: 'כלים', icon: Wrench },
] as const

const caseTabs = ['mixes', 'offers', 'closing', 'documents', 'data', 'activity']
const splitQuery = '(min-width: 1200px)'

function tabFor(route: string) {
  if (route.startsWith('client')) return 'clients'
  if (route.startsWith('calendar') || route.startsWith('tasks')) return 'calendar'
  if (['calculators', 'mixes', 'saved'].includes(route) || /^(calculator|history|example)\//.test(route)) return 'calculators'
  return route
}

function readRoute() {
  return window.location.hash.slice(1) || 'home'
}

function ProposalScreen({ vault, clientId, id }: { vault: ReturnType<typeof useVault>; clientId: string; id: string }) {
  // The id a new mix is saved under, so that saving it again updates the same mix.
  const [freshId] = useState(newId)
  const crm = crmOf(vault)
  // A bank's offer goes back to the offers; a mix of the case goes back to the mixes.
  const isOffer = crm?.proposals.some(item => item.id === id && item.bank)
  const back = <a className="back" href={`#client/${clientId}/${isOffer ? 'offers' : 'mixes'}`}><ArrowRight size={17} aria-hidden="true" /> לתיק הלקוח</a>
  if (!crm) return <>{back}<h1>תמהיל</h1><Locked vault={vault} /></>
  const client = crm.clients.find(item => item.id === clientId)
  const editing = client && proposalTarget(vault, client, crm, id, freshId)
  if (!editing) return <>{back}<h1>תמהיל</h1><p className="panel quiet">התמהיל לא נמצא.</p></>
  return <>{back}<Mixes key={`${vault.lockedVersion}:${clientId}:${id}`} vault={vault} initial={editing.initial} target={editing.target} /></>
}

const favoritesKey = 'mashkanta.calculator-favorites'

function readFavorites() {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(favoritesKey) ?? '[]')
    if (Array.isArray(ids)) return new Set(calculators.filter(item => ids.includes(item.id)).map(item => item.id))
  } catch {
    // Storage may be unavailable in standalone HTML previews.
  }
  return new Set<CalculatorItem['id']>()
}

export function App() {
  const [route, setRoute] = useState(readRoute)
  const split = useMedia(splitQuery)
  const vault = useVault()
  const unlocked = Boolean(vault.data)
  const [openedCalculator, setOpenedCalculator] = useState<Opened<CalculatorDraft>>()
  const [openedMix, setOpenedMix] = useState<Opened<MixDraft>>()
  const [recents, setRecents] = useState<RecentCalculation[]>([])
  const sequence = useRef(0)
  const activeCalculator = openedCalculator?.version === vault.lockedVersion ? openedCalculator : undefined
  const activeMix = openedMix?.version === vault.lockedVersion ? openedMix : undefined
  const [favorites, setFavorites] = useState<ReadonlySet<CalculatorItem['id']>>(readFavorites)
  const main = useRef<HTMLElement>(null)
  const historical = route.startsWith('history/')
  const example = route === 'example/financing'
  const caseRoute = /^client\/([^/]+)\/calculator\/([^/]+)$/.exec(route)
  const item = calculators.find(calculator => caseRoute ? caseRoute[2] === calculator.id
    : route === `${historical ? 'history' : example ? 'example' : 'calculator'}/${calculator.id}`)

  const [update, setUpdate] = useState<() => void>()
  useEffect(() => {
    const listener = (event: Event) => setUpdate(() => (event as CustomEvent<() => void>).detail)
    window.addEventListener('app-update', listener)
    return () => window.removeEventListener('app-update', listener)
  }, [])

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
  }, [route, unlocked])

  function toggleFavorite(id: CalculatorItem['id']) {
    setFavorites(previous => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  useEffect(() => {
    try {
      localStorage.setItem(favoritesKey, JSON.stringify([...favorites]))
    } catch {
      // Favorites remain usable in memory when storage is unavailable.
    }
  }, [favorites])

  useEffect(() => {
    if (vault.lockedVersion > 0) {
      setOpenedCalculator(undefined)
      setOpenedMix(undefined)
      setRecents([])
    }
  }, [vault.lockedVersion])

  function openCalculator(data: CalculatorDraft, historical = true, clientId?: string) {
    setOpenedCalculator({ data, sequence: ++sequence.current, version: vault.lockedVersion, clientId })
    window.location.hash = `${historical ? 'history' : 'example'}/${data.calculator}`
  }

  function openMix(data: MixDraft) {
    setOpenedMix({ data, sequence: ++sequence.current, version: vault.lockedVersion })
    window.location.hash = 'mixes'
  }

  function openEntry(entry: Entry) {
    if (entry.data.kind === 'mix') openMix(entry.data)
    else openCalculator(entry.data, true, entry.clientId)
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

  if (!vault.data) return <LockScreen vault={vault} update={update} />

  const [section, param, extra] = route.split('/')
  let screen: ReactNode = <Today vault={vault} />
  if (section === 'clients') screen = <Clients key={route} vault={vault} adding={param === 'new'} income={param === 'income'}
    query={param === 'search' && extra ? decodeURIComponent(extra) : undefined}
    stage={param === 'stage' && stages.includes(extra as Stage) ? extra as Stage : undefined} />
  else if (section === 'client' && param && extra === 'report') screen = <Report vault={vault} clientId={param} />
  else if (section === 'client' && param && extra === 'closing-report') screen = <ClosingReport vault={vault} clientId={param} />
  else if (section === 'client' && param && (extra === 'application-report' || extra === 'application-report-preview')) {
    screen = <ApplicationReport key={route} vault={vault} clientId={param} preview={extra === 'application-report-preview'} />
  }
  else if (section === 'client' && param && extra === 'proposal') screen = <ProposalScreen key={route} vault={vault} clientId={param} id={route.split('/')[3] ?? ''} />
  else if (section === 'client' && param) screen = <ClientCase key={route} vault={vault} id={param}
    initialSection={caseTabs.includes(extra) ? extra as Section : undefined}
    dataSection={extra === 'data' ? caseSectionOf(route.split('/')[3]) : undefined} />
  else if (section === 'calendar') screen = <Calendar key={route} vault={vault} adding={param === 'new'} clientId={extra} />
  else if (section === 'tasks') screen = <Tasks key={route} vault={vault} adding={param === 'new'} />
  else if (route === 'calculators') screen = null
  else if (route === 'saved') screen = <Saved vault={vault} openEntry={openEntry} />
  else if (route === 'settings') screen = <Settings vault={vault} />
  // Wide screens show the clients list beside the open case.
  const listRoute = section === 'clients' && (!param || param === 'stage' || param === 'search')
  const openCase = section === 'client' && param && (!extra || caseTabs.includes(extra)) ? param : undefined
  if (split && (listRoute || openCase)) screen = (
    <div className="client-split wide-layout">
      <div className="client-split-list">
        <Clients key="split-list" vault={vault} adding={false} split selected={openCase}
          query={param === 'search' && extra ? decodeURIComponent(extra) : undefined}
          stage={param === 'stage' && stages.includes(extra as Stage) ? extra as Stage : undefined} />
      </div>
      <div className="client-split-case">
        {openCase ? screen : <div className="panel client-split-empty">
          <Users size={30} aria-hidden="true" />
          <h2>בחר לקוח מהרשימה</h2>
          <p>התיק ייפתח כאן, והרשימה תישאר לידו.</p>
        </div>}
      </div>
    </div>
  )
  const initialCalculator = (historical || example) && activeCalculator?.data.calculator === item?.id ? activeCalculator : undefined
  const caseClientId = caseRoute?.[1] ?? initialCalculator?.clientId
  const caseClient = caseClientId ? vault.data?.clients?.find(client => client.id === caseClientId) : undefined
  if (item) screen = <CalculatorDetails key={`${route}:${vault.lockedVersion}:${initialCalculator?.sequence ?? ''}:${caseClient ? 'case' : ''}`}
    item={item} historical={historical && Boolean(initialCalculator)} initialInput={initialCalculator?.data.input} vault={vault}
    client={caseClient && caseCalculator(item, caseClient)} favorite={favorites.has(item.id)} toggleFavorite={() => toggleFavorite(item.id)}
    onCalculated={input => setRecents(previous => [{ id: ++sequence.current, calculator: item.id, input },
      ...previous.filter(recent => recent.calculator !== item.id)].slice(0, 5))} onStartMix={startMix} />

  const activeTab = tabFor(route)
  return (
    <>
      <SideNav vault={vault} active={route === 'clients/income' ? 'income' : activeTab} />
      <header className="topbar">
        <div className="frame header-inner">
          <a className="brand" href="#home">
            <img className="brand-icon" src="./brand-mark.png" alt="" width={46} height={44} />
            <span className="brand-name">בנימין אמבאו<small>הבית למשכנתאות ופיננסים</small></span>
          </a>
          <div className="header-actions">
            {vault.data && <button className="icon-button" onClick={vault.lock} aria-label="נעילת הנתונים"><LockKeyholeOpen size={21} /></button>}
            <a href="#settings" className="icon-button" aria-label="הגדרות"
              aria-current={route === 'settings' ? 'page' : undefined}><SettingsIcon size={22} /></a>
          </div>
        </div>
      </header>
      {update && <div className="update-bar frame" role="status">
        <span>גרסה חדשה זמינה.</span>
        <button className="pill secondary-action" onClick={update}>עדכון עכשיו</button>
      </div>}
      <main className="frame main" ref={main} tabIndex={-1}>
        {(route === 'mixes' || route === 'saved') && <a className="back" href="#calculators"><ArrowRight size={17} /> לכלים</a>}
        {route === 'settings' && <a className="back" href="#home"><ArrowRight size={17} /> להיום</a>}
        {route !== 'mixes' && screen}
        <div hidden={route !== 'calculators'}><CalculatorLibrary favorites={favorites} toggleFavorite={toggleFavorite}
          recents={recents} onOpenRecent={recent => openCalculator({ kind: 'calculator', calculator: recent.calculator, input: recent.input })} /></div>
        <div hidden={route !== 'mixes'}><Mixes key={`${vault.lockedVersion}:${activeMix?.sequence ?? ''}`} initial={activeMix?.data} vault={vault} /></div>
      </main>
      <nav className="bottom-bar" aria-label="ניווט ראשי">
        <div className="frame tabs">{tabs.map((tab, index) => <Fragment key={tab.id}>
          {index === 2 && <QuickAdd />}
          <a href={`#${tab.id}`} aria-current={activeTab === tab.id ? 'page' : undefined}>
            <tab.icon size={22} aria-hidden="true" /><span>{tab.label}</span>
          </a>
        </Fragment>)}</div>
      </nav>
    </>
  )
}
