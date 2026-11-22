import { formatMoney } from '../calculations/display'
import { useRef, useState, type FormEvent } from 'react'
import { buildMix, type Scenario, type Track } from '../calculations/schedule'
import type { EntryData } from '../storage/cases'
import type { Vault } from '../storage/useVault'
import { SaveEntry } from './SaveEntry'
import { MixResults, type Alternative, type MixOutput } from './MixResults'
import { defaultTrack, NumericField, readNumber, readTrack, TrackFields, type DraftTrack } from './MixTracks'

type Calculation = { output: MixOutput; alternatives: Alternative[]; tracks: Track[]; total: number }

type SavedMix = Extract<EntryData, { kind: 'mix' }>

export function Mixes({ initial, vault }: { initial?: SavedMix; vault: Vault }) {
  const nextId = useRef((initial?.tracks.length ?? 1) + 1)
  const [total, setTotal] = useState(initial?.total ?? '')
  const [drafts, setDrafts] = useState<DraftTrack[]>(() => initial?.tracks.map((track, index) => ({ ...track, id: index + 1 })) ?? [defaultTrack(1)])
  const [index, setIndex] = useState(initial?.index ?? '0')
  const [scenarios, setScenarios] = useState(initial?.scenarios ?? false)
  const [changeMonth, setChangeMonth] = useState(initial?.changeMonth ?? '13')
  const [rateIncrease, setRateIncrease] = useState(initial?.rateIncrease ?? '2')
  const [indexIncrease, setIndexIncrease] = useState(initial?.indexIncrease ?? '2')
  const [custom, setCustom] = useState(initial?.custom ?? false)
  const [customIndex, setCustomIndex] = useState(initial?.customIndex ?? '0')
  const [customRate, setCustomRate] = useState(initial?.customRate ?? '0')
  const [result, setResult] = useState<Calculation>()
  const [reference, setReference] = useState<MixOutput>()
  const [error, setError] = useState('')

  function edit(update: () => void) {
    update()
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
      const tracks = drafts.map((draft, offset) => {
        try {
          return readTrack(draft, amount)
        } catch (problem) {
          if (!(problem instanceof RangeError)) throw problem
          throw new RangeError(`מסלול ${offset + 1}: ${problem.message}`)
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
      setResult({ output, alternatives, tracks, total: amount })
    } catch (problem) {
      if (!(problem instanceof RangeError)) throw problem
      setResult(undefined)
      setError(problem.message)
    }
  }

  function loadExample() {
    edit(() => {
      setTotal('600000')
      setIndex('0')
      setDrafts([
        { ...defaultTrack(nextId.current++), share: '300000', rate: '4', months: '240' },
        { ...defaultTrack(nextId.current++), type: 'prime', share: '200000', rate: '5', months: '240' },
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
    <>
      <h1>תמהילים</h1>
      <p className="intro">חלק את ההלוואה למסלולים ובדוק את ההחזר לאורך התקופה.</p>
      <form className="mix-form" onSubmit={calculate} noValidate>
        <section className="panel calc-form">
          <h2>סכום והנחות בסיס</h2>
          <NumericField label="סכום הלוואה כולל (₪)" value={total} onChange={value => edit(() => setTotal(value))} />
          <NumericField label="מדד שנתי בבסיס (%)" value={index} mode="text" onChange={value => edit(() => setIndex(value))} />
          <button type="button" className="pill mix-action" onClick={loadExample}>טעינת תמהיל לדוגמה</button>
        </section>
        {drafts.map((draft, offset) => (
          <TrackFields key={draft.id} draft={draft} position={offset + 1}
            onChange={change => edit(() => setDrafts(previous => previous.map(item => item.id === draft.id ? { ...item, ...change } : item)))}
            onRemove={drafts.length > 1 ? () => edit(() => setDrafts(previous => previous.filter(item => item.id !== draft.id))) : undefined}
          />
        ))}
        {drafts.length < 12 && <button type="button" className="pill mix-action" onClick={() => edit(() => {
          const track = defaultTrack(nextId.current++)
          setDrafts(previous => [...previous, track])
        })}>הוספת מסלול</button>}
        <section className="panel calc-form">
          <h2>תרחישי שינוי</h2>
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
        </section>
        <button type="submit" className="calculate-button">חישוב תמהיל</button>
        {error && <p className="panel form-error" role="alert">{error}</p>}
      </form>
      {result && <>
        <div className="mix-compare">
          <button type="button" className="pill mix-action" onClick={() => setReference(result.output)}>הגדרת התמהיל כחלופת השוואה</button>
          {reference && <button type="button" className="pill mix-action" onClick={() => setReference(undefined)}>הסרת החלופה</button>}
        </div>
        {reference && <p className="intro" role="status">החלופה זמינה להשוואה במשך ההפעלה.</p>}
        <MixResults {...result} limits={vault.data?.preferences?.limits} digits={vault.data?.preferences?.digits} alternatives={[
          ...result.alternatives,
          ...(reference ? [{ label: 'תמהיל להשוואה', mix: reference }] : []),
        ]} />
        <SaveEntry vault={vault} data={{
          kind: 'mix', total, index, tracks: drafts, scenarios, changeMonth, rateIncrease, indexIncrease,
          custom, customIndex, customRate,
        }} />
      </>}
      <details className="panel mix-notes">
        <summary>הנחות וסדר החישוב</summary>
        <p>בכל חודש הקרן מוצמדת תחילה לפי המדד השנתי שהוזן, שהומר למדד חודשי מצטבר. אחר כך מחושבת הריבית על היתרה המוצמדת לפי ריבית נומינלית שנתית חלקי 12. שינוי הריבית מוחל רק על מסלולים משתנים ופריים, במועד העדכון הראשון מחודש השינוי והלאה. חודשים לעדכון נספרים מתחילת ההלוואה.</p>
        <p>בהצמדה או שינוי ריבית ההחזר מחושב על היתרה והתקופה שנותרו. בגרייס חלקי משולמת הריבית בלבד, ובגרייס מלא הריבית מתווספת לקרן. בבלון הריבית משולמת חודשית, והיתרה נפרעת בחודש האחרון. תרחישי המדד חלים מהחודש הראשון. החישוב לפני עמלות וביטוח.</p>
        <p>הריביות והמדד שהוזנו הם הנחות ידניות. התוצאות מעוגלות לתצוגה בלבד.</p>
      </details>
    </>
  )
}
