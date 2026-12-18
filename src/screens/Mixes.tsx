import { useBankData } from '../storage/BankData'
import { Banknote, ChartNoAxesCombined, ChevronDown, Plus, Printer } from 'lucide-react'
import { CalculatorCard, CalculatorDisclosure } from './CalculatorSections'
import { formatMoney } from '../calculations/display'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { buildMix, type Scenario, type Track } from '../calculations/schedule'
import type { EntryData } from '../storage/cases'
import type { Vault } from '../storage/useVault'
import { SaveEntry } from './SaveEntry'
import { MixResults, type Alternative, type MixOutput } from './MixResults'
import { MixPrintReport } from './MixPrintReport'
import { defaultTrack, NumericField, readNumber, readTrack, TrackFields, type DraftTrack } from './MixTracks'

type Calculation = { output: MixOutput; alternatives: Alternative[]; tracks: Track[]; total: number; bankRate?: number; savedTracks: DraftTrack[] }

type SavedMix = Extract<EntryData, { kind: 'mix' }>

export type MixTarget = { title: string; subtitle: string; save: (mix: Omit<SavedMix, 'kind'>) => Promise<boolean | undefined> }

export function Mixes({ initial, vault, target }: { initial?: SavedMix; vault: Vault; target?: MixTarget }) {
  const [view, setView] = useState<'edit' | 'summary'>('edit')
  const navigation = useRef<HTMLDivElement>(null)
  const [stored, setStored] = useState(false)
  const { limits, rate } = useBankData()
  const nextId = useRef((initial?.tracks.length ?? 1) + 1)
  const [total, setTotal] = useState(initial?.total ?? '')
  const [drafts, setDrafts] = useState<DraftTrack[]>(() => initial?.tracks.map((track, index) => ({ ...track, id: index + 1 })) ?? [defaultTrack(1)])
  const [expandedTrack, setExpandedTrack] = useState<number | undefined>(initial ? undefined : 1)
  const [historicalPrime, setHistoricalPrime] = useState(() =>
    new Set(initial?.tracks.flatMap((track, offset) => track.type === 'prime' ? [offset + 1] : [])))
  const [index, setIndex] = useState(initial?.index ?? '0')
  const [scenarios, setScenarios] = useState(initial?.scenarios ?? false)
  const [changeMonth, setChangeMonth] = useState(initial?.changeMonth ?? '13')
  const [rateIncrease, setRateIncrease] = useState(initial?.rateIncrease ?? '2')
  const [indexIncrease, setIndexIncrease] = useState(initial?.indexIncrease ?? '2')
  const [custom, setCustom] = useState(initial?.custom ?? false)
  const [customIndex, setCustomIndex] = useState(initial?.customIndex ?? '0')
  const [customRate, setCustomRate] = useState(initial?.customRate ?? '0')
  const [calculated, setResult] = useState<Calculation>()
  const [reference, setReference] = useState<MixOutput>()
  const [error, setError] = useState('')
  const summary = useRef<HTMLElement>(null)
  const feedback = useRef<HTMLParagraphElement>(null)
  const requestedAmount = readNumber(total)
  const allocatedAmount = drafts.reduce((sum, draft) => {
    const share = readNumber(draft.share)
    if (!(share > 0)) return sum
    return sum + (draft.allocation === 'percent' ? requestedAmount * (share / 100) : share)
  }, 0)
  const liveBankRate = drafts.some(track => track.type === 'prime' && !historicalPrime.has(track.id)) ? rate.value : undefined
  const result = calculated?.bankRate === liveBankRate ? calculated : undefined
  const showingSummary = view === 'summary' && Boolean(result)
  const alternatives = result ? [...result.alternatives, ...(reference ? [{ label: 'תמהיל להשוואה', mix: reference }] : [])] : []
  const activeScenarios = (scenarios ? 2 : 0) + (custom ? 1 : 0)

  useEffect(() => {
    const target = showingSummary ? summary.current : error ? feedback.current : undefined
    target?.focus({ preventScroll: true })
    if (showingSummary) navigation.current?.scrollIntoView({ block: 'start' })
    else target?.scrollIntoView({ block: 'start' })
  }, [showingSummary, error])

  function edit(update: () => void) {
    update()
    setView('edit')
    setStored(false)
    setResult(undefined)
    setError('')
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      const amount = readNumber(total)
      if (!(amount > 0)) throw new RangeError('יש להזין סכום הלוואה גדול מאפס.')
      const base: Scenario = { annualIndex: readNumber(index), rateChange: 0, changeMonth: 1 }
      const savedTracks = drafts.map(track => track.type === 'prime' && !historicalPrime.has(track.id)
        ? { ...track, useAnchor: true, anchor: String(rate.value), primeChecked: rate.checkedAt.slice(0, 10) }
        : track)
      const tracks = savedTracks.map((draft, offset) => {
        try {
          return readTrack(draft, amount)
        } catch (problem) {
          if (!(problem instanceof RangeError)) throw problem
          throw new RangeError(`מסלול ${offset + 1}: ${problem.message}`, { cause: problem })
        }
      })
      const allocated = tracks.reduce((sum, track) => sum + track.amount, 0)
      if (Math.abs(allocated - amount) > 0.005) {
        throw new RangeError(`סכום המסלולים ${formatMoney(allocated)} צריך להשתוות לסכום ההלוואה ${formatMoney(amount)}.`)
      }
      const output = buildMix(tracks, base)
      const alternatives: Alternative[] = []
      const start = readNumber(changeMonth)
      if (scenarios) {
        const rate = readNumber(rateIncrease)
        const extraIndex = readNumber(indexIncrease)
        if (!(rate > 0) || !(extraIndex > 0)) throw new RangeError('בתרחישי עלייה יש להזין תוספות חיוביות.')
        alternatives.push(
          { label: 'ריבית עולה', mix: buildMix(tracks, { ...base, rateChange: rate, changeMonth: start }) },
          { label: 'מדד עולה', mix: buildMix(tracks, { ...base, annualIndex: base.annualIndex + extraIndex }) },
        )
      }
      if (custom) alternatives.push({
        label: 'תרחיש מותאם',
        mix: buildMix(tracks, { annualIndex: readNumber(customIndex), rateChange: readNumber(customRate), changeMonth: start }),
      })
      setResult({ output, alternatives, tracks, total: amount, bankRate: liveBankRate, savedTracks })
      setView('summary')
    } catch (problem) {
      if (!(problem instanceof RangeError)) throw problem
      setResult(undefined)
      const invalidTrack = /^מסלול (\d+):/.exec(problem.message)
      if (invalidTrack) setExpandedTrack(drafts[Number(invalidTrack[1]) - 1]?.id)
      setError(problem.message)
    }
  }

  function loadExample() {
    edit(() => {
      setTotal('600000')
      setIndex('0')
      setExpandedTrack(undefined)
      setHistoricalPrime(new Set())
      setDrafts([
        { ...defaultTrack(nextId.current++), share: '300000', rate: '4', months: '240' },
        { ...defaultTrack(nextId.current++), type: 'prime', share: '200000', months: '240' },
        { ...defaultTrack(nextId.current++), type: 'indexed', share: '100000', rate: '3', months: '240' },
      ])
      setScenarios(true)
      setChangeMonth('13')
      setRateIncrease('2')
      setIndexIncrease('2')
      setCustom(false)
    })
  }

  return (
    <div className="mix-workspace wide-layout">
      <div className="no-print">
        <header className="page-header">
          <h1>{target?.title ?? 'תמהיל משכנתא'}</h1>
          {(target || !showingSummary) && <p>{target?.subtitle ?? 'חלק את ההלוואה למסלולים ובדוק את ההחזר לאורך התקופה.'}</p>}
        </header>
        <div className="application-preview-nav mix-navigation" role="group" aria-label="תצוגת תמהיל" ref={navigation}>
          <button type="button" aria-pressed={!showingSummary} onClick={() => setView('edit')}>בניית תמהיל</button>
          <button type="button" aria-pressed={showingSummary} disabled={!result} onClick={() => setView('summary')}>סיכום תמהיל</button>
        </div>
        <form className="mix-form redesigned-calculator" hidden={showingSummary} onSubmit={calculate} noValidate>
          <CalculatorCard title="נתוני הבסיס" icon={Banknote} color="mint">
            <NumericField label="סכום הלוואה כולל (₪)" unit="₪" placeholder="600,000" value={total} onChange={value => edit(() => setTotal(value))} />
            <NumericField label="מדד שנתי בבסיס (%)" unit="%" value={index} mode="text" onChange={value => edit(() => setIndex(value))} />
            {!target && <div className="calculator-wide-field">
              <button type="button" className="pill secondary-action" onClick={loadExample}>טעינת תמהיל לדוגמה</button>
            </div>}
          </CalculatorCard>
          {requestedAmount > 0 && Number.isFinite(allocatedAmount) && <div className="panel mix-allocation">
            <div>
              <strong>סכום ששויך למסלולים</strong>
              <bdi>{formatMoney(allocatedAmount, 0)} / {formatMoney(requestedAmount, 0)}</bdi>
            </div>
            <progress aria-label="סכום ששויך למסלולים" value={Math.min(allocatedAmount, requestedAmount)} max={requestedAmount} />
          </div>}
          {drafts.map((draft, offset) => (
            <TrackFields key={draft.id} draft={draft} position={offset + 1} expanded={expandedTrack === draft.id}
              officialRate={rate.value} checkedDate={rate.checkedAt.slice(0, 10)} historicalPrime={historicalPrime.has(draft.id)}
              onToggle={() => setExpandedTrack(expandedTrack === draft.id ? undefined : draft.id)}
              onUseOfficial={() => edit(() => {
                setHistoricalPrime(previous => new Set([...previous].filter(id => id !== draft.id)))
                if (!draft.useAnchor) setDrafts(previous => previous.map(item => item.id === draft.id ? { ...item, margin: '0' } : item))
              })}
              onChange={change => edit(() => {
                if (change.type && change.type !== draft.type) {
                  setHistoricalPrime(previous => new Set([...previous].filter(id => id !== draft.id)))
                }
                setDrafts(previous => previous.map(item => item.id === draft.id ? { ...item, ...change } : item))
              })}
              onRemove={drafts.length > 1 ? () => edit(() => setDrafts(previous => previous.filter(item => item.id !== draft.id))) : undefined}
            />
          ))}
          {drafts.length < 12 && <button type="button" className="pill secondary-action mix-add-track" onClick={() => edit(() => {
            const track = defaultTrack(nextId.current++)
            setDrafts(previous => [...previous, track])
            setExpandedTrack(track.id)
          })}><Plus size={18} aria-hidden="true" />הוספת מסלול</button>}
          <CalculatorDisclosure title="תרחישי שינוי" icon={ChartNoAxesCombined} color="blue"
            summary={activeScenarios ? `${activeScenarios} פעילים` : 'רשות'}>
            <label className="mix-check"><input type="checkbox" checked={scenarios}
              onChange={event => edit(() => setScenarios(event.target.checked))} /> השוואת ריבית עולה ומדד עולה</label>
            <label className="mix-check"><input type="checkbox" checked={custom}
              onChange={event => edit(() => setCustom(event.target.checked))} /> תרחיש מותאם</label>
            {(scenarios || custom) && <NumericField label="חודש תחילת שינוי הריבית" value={changeMonth} mode="numeric"
              onChange={value => edit(() => setChangeMonth(value))} />}
            {scenarios && <>
              <NumericField label="עלייה בריבית (נק׳ אחוז)" value={rateIncrease} onChange={value => edit(() => setRateIncrease(value))} />
              <NumericField label="עלייה במדד השנתי (נק׳ אחוז)" value={indexIncrease} onChange={value => edit(() => setIndexIncrease(value))} />
            </>}
            {custom && <>
              <NumericField label="מדד שנתי מותאם (%)" value={customIndex} mode="text" onChange={value => edit(() => setCustomIndex(value))} />
              <NumericField label="שינוי ריבית מותאם (נק׳ אחוז)" value={customRate} mode="text" onChange={value => edit(() => setCustomRate(value))} />
            </>}
          </CalculatorDisclosure>
          <button type="submit" className="calculate-button">חישוב תמהיל</button>
          {error && <p className="panel form-error" role="alert" tabIndex={-1} ref={feedback}>{error}</p>}
        </form>
        {result && <div className="mix-summary-view" hidden={!showingSummary}>
          <div className="mix-summary-actions">
            <button type="button" className="calculate-button" onClick={() => window.print()}>
              <Printer size={18} aria-hidden="true" /> הדפסה / שמירה כ־PDF
            </button>
            <button type="button" className="pill secondary-action" onClick={() => {
              setView('edit')
              navigation.current?.querySelector('button')?.focus()
            }}>חזרה לעריכה</button>
          </div>
          {!limits && <p className="panel calc-warning">בדיקת מגבלות התמהיל ממתינה לאימות הוראה 329.</p>}
          <MixResults {...result} summaryRef={summary} limits={limits} digits={vault.data?.preferences?.digits} alternatives={alternatives} />
          <div className="mix-compare">
            <button type="button" className="pill secondary-action" onClick={() => setReference(result.output)}>הגדרת התמהיל כחלופת השוואה</button>
            {reference && <button type="button" className="pill secondary-action" onClick={() => setReference(undefined)}>הסרת החלופה</button>}
          </div>
          {reference && <p className="intro" role="status">החלופה זמינה להשוואה במשך ההפעלה.</p>}
          {target ? <section className="panel save-entry">
            <button className="calculate-button target-save" disabled={vault.busy} onClick={async () => {
              setStored(Boolean(await target.save({ total, index, tracks: result.savedTracks, scenarios, changeMonth,
                rateIncrease, indexIncrease, custom, customIndex, customRate })))
            }}>שמירה בתיק הלקוח</button>
            {stored && <p role="status">נשמר בתיק.</p>}
            {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
          </section> : <SaveEntry vault={vault} data={{
            kind: 'mix', total, index, tracks: result.savedTracks, scenarios, changeMonth, rateIncrease, indexIncrease,
            custom, customIndex, customRate,
          }} />}
        </div>}
        <details className="panel calculator-disclosure mix-notes">
          <summary>הנחות וסדר החישוב<ChevronDown className="calculator-chevron" size={18} aria-hidden="true" /></summary>
          <p>בכל חודש הקרן מוצמדת תחילה לפי המדד השנתי שהוזן, שהומר למדד חודשי מצטבר. אחר כך מחושבת הריבית על היתרה המוצמדת לפי ריבית נומינלית שנתית חלקי 12. שינוי הריבית מוחל רק על מסלולים משתנים ופריים, במועד העדכון הראשון מחודש השינוי והלאה. חודשים לעדכון נספרים מתחילת ההלוואה.</p>
          <p>בהצמדה או שינוי ריבית ההחזר מחושב על היתרה והתקופה שנותרו. בגרייס חלקי משולמת הריבית בלבד, ובגרייס מלא הריבית מתווספת לקרן. בבלון הריבית משולמת חודשית, והיתרה נפרעת בחודש האחרון. תרחישי המדד חלים מהחודש הראשון. החישוב לפני עמלות וביטוח.</p>
          <p>בתמהיל חדש ריבית הפריים מבוססת על ריבית בנק ישראל שנבדקה לאחרונה ועל המרווח שהוזן. יתר הריביות והמדד הם הנחות שהוזנו לחישוב. התוצאות מעוגלות לתצוגה בלבד.</p>
        </details>
      </div>
      {result && <MixPrintReport output={result.output} tracks={result.tracks} total={result.total}
        alternatives={result.alternatives} annualIndex={readNumber(index)} digits={vault.data?.preferences?.digits}
        profile={vault.data?.workspace?.profile} />}
    </div>
  )
}
