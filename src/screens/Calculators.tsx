import { CalculationExport } from './CalculationExport'
import { dealTypes, type DealType } from '../storage/preferences'
import { formatMoney } from '../calculations/display'
import { useState, type FormEvent } from 'react'
import { ArrowLeft, Search, Star } from 'lucide-react'
import { calculators, type Calculator } from '../catalog'
import { forms, validate } from '../calculations/forms'
import type { Vault } from '../storage/useVault'
import { SaveEntry } from './SaveEntry'

export function CalculatorLink({ item }: { item: Calculator }) {
  return (
    <a className="calculator-card" href={`#calculator/${item.id}`}>
      <span className={`icon-tile ${item.color}`}><item.icon size={22} /></span>
      <span className="calculator-copy"><strong>{item.name}</strong><small>{item.description}</small></span>
      <ArrowLeft className="card-arrow" size={17} aria-hidden="true" />
    </a>
  )
}

export function CalculatorLibrary({ favorites, toggleFavorite }: {
  favorites: ReadonlySet<Calculator['id']>
  toggleFavorite: (id: Calculator['id']) => void
}) {
  const [query, setQuery] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const results = calculators.filter(item =>
    (!favoritesOnly || favorites.has(item.id)) &&
    [item.name, item.category, item.description].some(value => value.includes(query.trim())),
  )
  const categories = [...new Set(results.map(item => item.category))]

  return (
    <>
      <h1>מחשבונים</h1>
      <p className="intro">בחרו כלי לפי סוג החישוב.</p>
      <div className="filters">
        <label className="search"><Search size={19} aria-hidden="true" />
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="חיפוש מחשבון" aria-label="חיפוש מחשבון" />
        </label>
        <button className="pill" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)}>מועדפים</button>
      </div>
      {categories.map(category => (
        <section key={category} className="category">
          <h2>{category}</h2>
          {results.filter(item => item.category === category).map(item => (
            <div className="library-row" key={item.id}>
              <CalculatorLink item={item} />
              <button className="icon-button favorite" aria-pressed={favorites.has(item.id)}
                aria-label={`${item.name} · מועדף`} onClick={() => toggleFavorite(item.id)}>
                <Star size={20} />
              </button>
            </div>
          ))}
        </section>
      ))}
      {results.length === 0 && <p className="panel" role="status">לא נמצאו מחשבונים.</p>}
    </>
  )
}


const percentFormat = new Intl.NumberFormat('he-IL', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function CalculatorDetails({ item, initialInput, vault, onCalculated, onStartMix }: {
  item: Calculator
  initialInput?: Record<string, string>
  vault: Vault
  onCalculated: (input: Record<string, string>) => void
  onStartMix: (track: { amount: string; rate?: string; months?: string; repayment?: 'annuity' | 'equal' }) => void
}) {
  const form = forms[item.id]
  const preferences = vault.data?.preferences
  const [input, setInput] = useState<Record<string, string>>(() => {
    if (initialInput) return initialInput
    const market = preferences?.bankRate
    if (item.id === 'prime' && market) return { bankRate: String(market.rate), source: market.source, updated: market.date }
    if ((item.id === 'income' || item.id === 'rate-stress') && preferences?.target !== undefined) {
      return { target: String(preferences.target) }
    }
    return {}
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [result, setResult] = useState<ReturnType<typeof form.calculate> | undefined>(() => {
    if (!initialInput) return
    const { values, errors } = validate(form, initialInput)
    if (Object.keys(errors).length || (form.marketSource && Boolean(initialInput.source?.trim()) !== Boolean(initialInput.updated))) return
    try {
      return form.calculate(values)
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
    }
  })
  const limits = preferences?.limits
  const ptiWarning = result?.repaymentRatio !== undefined && limits?.pti !== undefined &&
    result.repaymentRatio - limits.pti > 1e-9
  const [confirmMix, setConfirmMix] = useState(false)
  const transferAmount = item.id === 'financing' ? input.loan
    : item.id === 'annuity' || item.id === 'equal-principal' ? input.principal : undefined
  const canTransfer = result && transferAmount && Number(transferAmount.replace(/,/g, '')) > 0

  function change(key: string, value: string) {
    setInput(previous => key === 'bankRate' && value !== previous.bankRate
      ? { ...previous, bankRate: value, source: '', updated: '' }
      : key === 'limit' ? { ...previous, limit: value, limitSource: '', limitDate: '' }
      : { ...previous, [key]: value })
    setErrors(previous => ({ ...previous, [key]: '' }))
    setMessage('')
    setResult(undefined)
    setConfirmMix(false)
  }

  function selectDeal(value: string) {
    const limit = Object.prototype.hasOwnProperty.call(dealTypes, value) ? limits?.[value as DealType] : undefined
    setInput(previous => ({
      ...previous, deal: value, limit: limit === undefined ? (previous.limitSource ? '' : previous.limit ?? '') : String(limit),
      limitSource: limit === undefined ? '' : limits?.source ?? '',
      limitDate: limit === undefined ? '' : limits?.date ?? '',
    }))
    setResult(undefined)
    setErrors(previous => ({ ...previous, limit: '' }))
    setMessage('')
    setConfirmMix(false)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validation = validate(form, input)
    setErrors(validation.errors)
    setMessage('')
    setResult(undefined)
    const firstInvalid = Object.keys(validation.errors)[0]
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus()
      return
    }

    if (form.marketSource && Boolean(input.source?.trim()) !== Boolean(input.updated)) {
      setMessage('יש להזין גם מקור וגם תאריך עדכון, או להשאיר את שניהם ריקים בסימולציה.')
      return
    }

    try {
      setResult(form.calculate(validation.values))
      onCalculated(input)
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      setMessage(error.message)
    }
  }

  const groups = [...new Set(form.fields.flatMap(field => field.group ? [field.group] : []))]
  const renderField = (field: (typeof form.fields)[number]) => (
    <div className="calc-field" key={field.key}>
      <label htmlFor={field.key}>{field.label}{field.optional && <small> · רשות</small>}</label>
      <div className="calc-input">
        <input id={field.key} type="text" inputMode={field.signed ? 'text' : field.whole ? 'numeric' : 'decimal'}
          dir="ltr" maxLength={30} value={input[field.key] ?? ''} onChange={event => change(field.key, event.target.value)}
          required={!field.optional} aria-invalid={Boolean(errors[field.key])}
          aria-describedby={errors[field.key] ? `${field.key}-error` : undefined} />
        <span>{field.unit}</span>
      </div>
      {errors[field.key] && <small className="form-error" id={`${field.key}-error`}>{errors[field.key]}</small>}
    </div>
  )

  return (
    <>
      <h1>{item.name}</h1>
      <p className="intro">{item.description}</p>
      <form className="panel calc-form" onSubmit={submit} noValidate>
        <h2>נתונים לחישוב</h2>
        {item.id === 'financing' && <label className="calc-field">סוג העסקה
          <select value={input.deal ?? ''} onChange={event => selectDeal(event.target.value)}>
            <option value="">בחירה לפי צורך</option>
            {Object.entries(dealTypes).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>}
        {form.fields.filter(field => !field.group).map(renderField)}
        {groups.map(group => <fieldset className="calc-field-group" key={group}>
          <legend>{group}</legend>
          {form.fields.filter(field => field.group === group).map(renderField)}
        </fieldset>)}
        {form.marketSource && (
          <>
            <div className="calc-field">
              <label htmlFor="market-source">מקור הריבית <small>· רשות</small></label>
              <input id="market-source" maxLength={120} value={input.source ?? ''} onChange={event => change('source', event.target.value)} />
            </div>
            <div className="calc-field">
              <label htmlFor="market-date">תאריך עדכון <small>· רשות</small></label>
              <input id="market-date" type="date" value={input.updated ?? ''} onChange={event => change('updated', event.target.value)} />
            </div>
          </>
        )}
        <button type="submit" className="calculate-button">חישוב</button>
        {message && <p className="form-error" role="alert">{message}</p>}
      </form>
      <div aria-live="polite">
        {result && (
          <section className="panel calc-result">
            <h2>תוצאת החישוב</h2>
            <dl className="exercise-data">
              {result.results.map(row => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd><bdi>{row.unit === 'money' ? formatMoney(row.value, preferences?.digits) : row.unit === 'percent' ? percentFormat.format(row.value / 100) : row.value + ' חודשים'}</bdi></dd>
                </div>
              ))}
            </dl>
            {input.limitDate && input.limitSource && <p>מגבלת המימון לפי {input.limitSource} · <bdi>{input.limitDate}</bdi></p>}
            {ptiWarning && <p className="calc-warning">יחס ההחזר גבוה מהמגבלה ({limits?.pti}%) · {limits?.source} · <bdi>{limits?.date}</bdi></p>}
            {result.warning && <p className="calc-warning">{result.warning}</p>}
            {form.marketSource && input.updated && (
              <p>עודכן ידנית בתאריך <bdi>{input.updated}</bdi> · מקור: {input.source?.trim()}</p>
            )}
            <p>סימולציה — אינה אישור בנקאי</p>
          </section>
        )}
      </div>
      {canTransfer && <section className="panel save-entry">
        {!confirmMix ? <button className="pill mix-action" onClick={() => setConfirmMix(true)}>העברה לתמהיל חדש</button> :
          <>
            <p>החישוב יפתח תמהיל חדש ויחליף את הטיוטה הפתוחה בתמהילים.</p>
            <div className="entry-actions">
              <button className="pill mix-action" onClick={() => onStartMix({
                amount: transferAmount, rate: input.annualRate, months: input.months,
                repayment: item.id === 'equal-principal' ? 'equal' : 'annuity',
              })}>פתיחת תמהיל חדש</button>
              <button className="pill mix-action" onClick={() => setConfirmMix(false)}>ביטול העברה</button>
            </div>
          </>}
      </section>}
      {result && <>
        <SaveEntry vault={vault} data={{ kind: 'calculator', calculator: item.id, input }} />
        <CalculationExport vault={vault} filename={`Mashkanta-${item.id}.json`} report={{
          format: 'mashkanta-calculation-v1', calculator: item.id, title: item.name,
          inputs: Object.fromEntries(form.fields.filter(field => input[field.key] !== undefined && input[field.key] !== '')
            .map(field => [field.key, { label: field.label, unit: field.unit, value: input[field.key] }])),
          deal: input.deal || undefined,
          rateSource: input.source && input.updated ? { source: input.source, date: input.updated } : undefined,
          financingLimitSource: input.limitSource && input.limitDate ? { source: input.limitSource, date: input.limitDate } : undefined,
          repaymentLimit: result.repaymentRatio !== undefined && limits?.pti !== undefined
            ? { value: limits.pti, source: limits.source, date: limits.date, exceeded: ptiWarning } : undefined,
          results: result.results, warning: result.warning || undefined, assumptions: form.assumption,
          notice: 'סימולציה — אינה אישור בנקאי',
        }} />
      </>}
      <section className="panel calc-assumptions">
        <h2>נוסחה והנחות</h2>
        <p>{form.assumption}</p>
      </section>
    </>
  )
}
