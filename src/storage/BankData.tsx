import { registerPlugin } from '@capacitor/core'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { native } from './device'
import { validDate, type Limits } from './preferences'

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

const pdfPath = /^\/media\/[a-zA-Z0-9_-]{1,40}\/[a-zA-Z0-9_-]{1,100}\.pdf$/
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
  const nodes = parsePage(html).querySelectorAll('.interestAndInflation .interest .interestAndInflationValue')
  const match = nodes.length === 1 && /^([0-9]{1,2}(?:\.[0-9]{1,3})?)\s*%$/.exec(nodes[0].textContent.trim())
  if (!match) throw new Error('Unexpected official interest rate')
  return { value: Number(match[1]), checkedAt: new Date().toISOString() }
}

async function fetchDirective(previous: Directive, force: boolean): Promise<Directive> {
  const { html } = await bridge.directivePage()
  const page = parsePage(html)
  const path = page.querySelector('.download-button[href]')?.getAttribute('href') ?? ''
  const details = page.querySelector('.supregItemDetails')?.textContent ?? ''
  const date = /תאריך פרסום:\s*(\d{2})\/(\d{2})\/(\d{4})/.exec(details)
  const published = date ? `${date[3]}-${date[2]}-${date[1]}` : ''
  if (!pdfPath.test(path) || !validDate(published) || !/מספר הוראה:\s*329\b/.test(details)) {
    throw new Error('Unexpected official directive metadata')
  }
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
  if (!Number.isFinite(rate.value) || rate.value < 0 || rate.value >= 100 ||
    !Number.isFinite(Date.parse(rate.checkedAt)) || !Number.isFinite(Date.parse(directive.checkedAt)) ||
    !pdfPath.test(directive.path) || !validDate(directive.published) ||
    (directive.sha256 !== undefined && !hashPattern.test(directive.sha256))) throw new Error('Invalid bank data cache')
  return { rate, directive }
}

type CheckState = 'bundled' | 'checking' | 'checked' | 'cached'
type BankData = Snapshot & { limits?: Limits; state: CheckState; refresh: () => void }
const BankContext = createContext<BankData>({ ...bundled, limits: limitsFor(bundled.directive), state: 'bundled', refresh: () => {} })

export function useBankData() {
  return useContext(BankContext)
}

export function BankDataProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState(bundled)
  const [state, setState] = useState<CheckState>('bundled')
  const latest = useRef(bundled)
  const initialized = useRef(false)
  const running = useRef(false)
  const check = useCallback(async (force: boolean) => {
    if (!native || running.current) return
    running.current = true
    setState('checking')
    try {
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
      setState(rate.status === 'fulfilled' && directive.status === 'fulfilled' ? 'checked' : 'cached')
    } catch {
      setState('cached')
    } finally {
      running.current = false
    }
  }, [])
  useEffect(() => {
    if (!native) return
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
