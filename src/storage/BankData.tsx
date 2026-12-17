import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Limits } from './preferences'
import { isBankRate } from './bankParse.ts'

export const bankSource = 'בנק ישראל'
export const rateUrl = 'https://www.boi.org.il/'
export const directiveUrl = 'https://www.boi.org.il/18044?culture=he'

type Rate = { value: number; checkedAt: string }
type Directive = { path: string; published: string; checkedAt: string; sha256?: string }
type Snapshot = { rate: Rate; directive: Directive }

const digest = '16ac2317ffa6e71636d93f2ad10097c3546d13831c6771140a5055e085accd14'
const bundled: Snapshot = {
  rate: { value: 3.25, checkedAt: '2026-11-22T05:34:16Z' },
  directive: { path: '/media/ez4npagt/329.pdf', published: '2026-06-30', checkedAt: '2026-11-22T05:34:16Z', sha256: digest },
}

function limitsFor(directive: Directive): Limits | undefined {
  if (directive.sha256 !== digest || directive.published !== bundled.directive.published) return
  return { sole: 75, replacement: 70, investment: 50, pti: 50, months: 360, variable: 66.66,
    source: 'בנק ישראל · הוראה 329', date: directive.published }
}

const checkInterval = 15 * 60 * 1000

type CheckState = 'bundled' | 'checking' | 'checked' | 'cached' | 'saved' | 'changed'
type BankData = Snapshot & { limits?: Limits; state: CheckState; refresh: () => void }
const BankContext = createContext<BankData>({ ...bundled, limits: limitsFor(bundled.directive), state: 'bundled', refresh: () => {} })

const webRateKey = 'mashkanta.official-bank-rate'

/** The site has no rate of its own to offer (GitHub Pages before its first daily rate). */
class NoRateSource extends Error {}

function readWebRate(): Rate | undefined {
  try {
    const rate: unknown = JSON.parse(localStorage.getItem(webRateKey) ?? 'null')
    if (isBankRate(rate) && Date.parse(rate.checkedAt) > Date.parse(bundled.rate.checkedAt)) return rate
  } catch {
    // Fall back to the bundled official rate.
  }
}

async function fetchWebRate(): Promise<Rate> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(new URL('./api/bank-rate', location.href), {
      credentials: 'omit', signal: controller.signal, referrerPolicy: 'no-referrer',
    })
    // Static hosts answer a missing file with 404, or with the app page itself.
    if (response.status === 404 || response.headers.get('content-type')?.includes('text/html')) {
      throw new NoRateSource('No official rate on this site')
    }
    if (!response.ok) throw new Error('Official rate unavailable')
    const rate: unknown = await response.json()
    if (!isBankRate(rate)) throw new Error('Invalid official rate')
    return rate
  } finally {
    window.clearTimeout(timeout)
  }
}

export function useBankData() {
  return useContext(BankContext)
}

export function BankDataProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<Snapshot>(() => {
    const rate = readWebRate()
    return rate ? { ...bundled, rate } : bundled
  })
  const [state, setState] = useState<CheckState>(() => snapshot.rate === bundled.rate ? 'bundled' : 'cached')
  const latest = useRef(snapshot)
  const running = useRef(false)
  const check = useCallback(async () => {
    if (running.current || !/^https?:$/.test(location.protocol)) return
    running.current = true
    setState('checking')
    try {
      const rate = await fetchWebRate()
      if (Date.parse(rate.checkedAt) < Date.parse(latest.current.rate.checkedAt)) {
        setState('cached')
        return
      }
      const next = { ...latest.current, rate }
      latest.current = next
      setSnapshot(next)
      try { localStorage.setItem(webRateKey, JSON.stringify(rate)) } catch { /* use the in-memory rate */ }
      setState('checked')
    } catch (problem) {
      setState(problem instanceof NoRateSource ? 'saved' : 'cached')
    } finally {
      running.current = false
    }
  }, [])
  useEffect(() => {
    const whenVisible = () => {
      if (document.visibilityState === 'visible') void check()
    }
    whenVisible()
    window.addEventListener('online', whenVisible)
    document.addEventListener('visibilitychange', whenVisible)
    const timer = window.setInterval(whenVisible, checkInterval)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', whenVisible)
      document.removeEventListener('visibilitychange', whenVisible)
    }
  }, [check])

  return <BankContext.Provider value={{ ...snapshot, state, limits: limitsFor(snapshot.directive), refresh: () => void check() }}>
    {children}
  </BankContext.Provider>
}
