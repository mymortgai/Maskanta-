import { registerPlugin } from '@capacitor/core'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { native } from './device'
import { validDate, type Limits } from './preferences'
import { isBankRate, rateSelector, pdfPath, PageStructureError, readDirectiveDetails, readRateText } from './bankParse.ts'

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

const bridge = registerPlugin<{
  readCache(): Promise<{ data: string }>
  writeCache(options: { data: string }): Promise<void>
  ratePage(): Promise<{ html: string }>
  directivePage(): Promise<{ html: string }>
  directiveHash(options: { path: string }): Promise<{ sha256: string }>
}>('BankData')

const hashPattern = /^[a-f0-9]{64}$/
const checkInterval = 15 * 60 * 1000

function parsePage(html: string) {
  // Template content is inert, including images and iframes in the source page.
  const template = document.createElement('template')
  template.innerHTML = html
  return template.content
}

async function fetchRate(): Promise<Rate> {
  const { html } = await bridge.ratePage()
  const nodes = parsePage(html).querySelectorAll(rateSelector)
  return { value: readRateText([...nodes].map(node => node.textContent ?? '')), checkedAt: new Date().toISOString() }
}

async function fetchDirective(previous: Directive, force: boolean): Promise<Directive> {
  const { html } = await bridge.directivePage()
  const page = parsePage(html)
  const { path, published } = readDirectiveDetails(page.querySelector('.download-button[href]')?.getAttribute('href') ?? '',
    page.querySelector('.supregItemDetails')?.textContent ?? '')
  const sameDocument = previous.path === path && previous.published === published
  if (!force && sameDocument && previous.sha256 && Date.now() - Date.parse(previous.checkedAt) < 6 * 60 * 60 * 1000) {
    return previous
  }
  try {
    const { sha256 } = await bridge.directiveHash({ path })
    if (!hashPattern.test(sha256)) throw new Error('Invalid document digest')
    return { path, published, sha256, checkedAt: new Date().toISOString() }
  } catch (error) {
    if (sameDocument) throw error
    return { path, published, checkedAt: new Date().toISOString() }
  }
}

function readSaved(data: string): Snapshot {
  const { rate, directive } = JSON.parse(data) as Snapshot
  if (!isBankRate(rate) || !Number.isFinite(Date.parse(directive.checkedAt)) ||
    !pdfPath.test(directive.path) || !validDate(directive.published) ||
    (directive.sha256 !== undefined && !hashPattern.test(directive.sha256))) throw new Error('Invalid bank data cache')
  return { rate, directive }
}

type CheckState = 'bundled' | 'checking' | 'checked' | 'cached' | 'changed'
type BankData = Snapshot & { limits?: Limits; state: CheckState; refresh: () => void }
const BankContext = createContext<BankData>({ ...bundled, limits: limitsFor(bundled.directive), state: 'bundled', refresh: () => {} })

const webRateKey = 'mashkanta.official-bank-rate'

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
    const rate = native ? undefined : readWebRate()
    return rate ? { ...bundled, rate } : bundled
  })
  const [state, setState] = useState<CheckState>(() => snapshot.rate === bundled.rate ? 'bundled' : 'cached')
  const latest = useRef(snapshot)
  const initialized = useRef(false)
  const running = useRef(false)
  const check = useCallback(async (force: boolean) => {
    if (running.current || (!native && !/^https?:$/.test(location.protocol))) return
    running.current = true
    setState('checking')
    try {
      if (!native) {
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
        return
      }
      if (!initialized.current) {
        try {
          const { data } = await bridge.readCache()
          if (data) {
            latest.current = readSaved(data)
            setSnapshot(latest.current)
          }
        } catch {
          // Use the bundled official values if the on-device cache is unavailable.
        }
        initialized.current = true
      }
      const previous = latest.current
      const [rate, directive] = await Promise.allSettled([fetchRate(), fetchDirective(previous.directive, force)])
      const next = {
        rate: rate.status === 'fulfilled' ? rate.value : previous.rate,
        directive: directive.status === 'fulfilled' ? directive.value : previous.directive,
      }
      latest.current = next
      setSnapshot(next)
      if (rate.status === 'fulfilled' || directive.status === 'fulfilled') {
        await bridge.writeCache({ data: JSON.stringify(next) })
      }
      const changed = [rate, directive].some(item => item.status === 'rejected' && item.reason instanceof PageStructureError)
      setState(changed ? 'changed' : rate.status === 'fulfilled' && directive.status === 'fulfilled' ? 'checked' : 'cached')
    } catch {
      setState('cached')
    } finally {
      running.current = false
    }
  }, [])
  useEffect(() => {
    const whenVisible = () => {
      if (document.visibilityState === 'visible') void check(false)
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

  return <BankContext.Provider value={{ ...snapshot, state, limits: limitsFor(snapshot.directive), refresh: () => void check(true) }}>
    {children}
  </BankContext.Provider>
}
