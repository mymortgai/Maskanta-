import { bankSource, useBankData } from '../storage/BankData'
import { staleDays } from '../storage/bankParse'
import { CalculatorCard, CalculatorDisclosure } from './CalculatorSections'
import { expenseKeys, FinancingFields } from './FinancingFields'
import { CalculationExport } from './CalculationExport'
import { dealTypes, type DealType } from '../storage/preferences'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Banknote, Info, Bookmark, Layers, CirclePercent, House, Landmark, ReceiptText, Search, SlidersHorizontal, Star } from 'lucide-react'
import { calculators, type Calculator } from '../catalog'
import { forms, validate, type Field, type Form, type Result } from '../calculations/forms'
import { formatMoney, groupDigits } from '../calculations/display'
import { clientInput } from '../calculations/clientInput'
import type { Client } from '../storage/crm'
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

const libraryCategories = [
  { name: 'עסקה ומימון', icon: House },
  { name: 'הכנסה והחזר', icon: Banknote },
  { name: 'ריביות והחזרים', icon: CirclePercent },
  { name: 'כלים מתקדמים', icon: SlidersHorizontal },
] as const satisfies readonly { name: Calculator['category']; icon: typeof House }[]

export type RecentCalculation = { id: number; calculator: string; input: Record<string, string> }

export function CalculatorLibrary({ favorites, toggleFavorite, recents, onOpenRecent }: {
  favorites: ReadonlySet<Calculator['id']>
  toggleFavorite: (id: Calculator['id']) => void
  recents: RecentCalculation[]
  onOpenRecent: (recent: RecentCalculation) => void
}) {
  const [query, setQuery] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [category, setCategory] = useState<Calculator['category']>()
  const searchTerm = query.trim()
  const results = searchTerm || favoritesOnly || category
    ? calculators.filter(item =>
      (!favoritesOnly || favorites.has(item.id)) &&
      (searchTerm
        ? [item.name, item.category, item.description].some(value => value.includes(searchTerm))
        : favoritesOnly || item.category === category),
    )
    : [...calculators].sort((a, b) => Number(favorites.has(b.id)) - Number(favorites.has(a.id)))
  const heading = searchTerm ? 'תוצאות חיפוש' : favoritesOnly ? 'מחשבונים מועדפים' : category ?? 'כל המחשבונים'

  return (
    <>
      <h1>כלים</h1>
      <div className="tool-shortcuts">
        <a className="panel tool-feature" href="#mixes">
          <span className="icon-tile mint"><Layers size={22} aria-hidden="true" /></span>
          <span className="calculator-copy"><strong>בניית תמהיל</strong><small>מסלולים, החזר חודשי, תרחישים ולוח סילוקין</small></span>
          <ArrowLeft className="card-arrow" size={17} aria-hidden="true" />
        </a>
        <a className="panel tool-feature" href="#saved">
          <span className="icon-tile blue"><Bookmark size={22} aria-hidden="true" /></span>
          <span className="calculator-copy"><strong>חישובים שמורים</strong><small>חישובים ותמהילים ששמרת</small></span>
          <ArrowLeft className="card-arrow" size={17} aria-hidden="true" />
        </a>
      </div>
      <div className="filters">
        <label className="search"><Search size={19} aria-hidden="true" />
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="חיפוש מחשבון" aria-label="חיפוש מחשבון" />
        </label>
        <button type="button" className="pill library-favorites" aria-pressed={favoritesOnly}
          onClick={() => setFavoritesOnly(!favoritesOnly)}><Star size={17} aria-hidden="true" />מועדפים</button>
      </div>
      <div className="library-categories" role="group" aria-label="קטגוריות מחשבונים">
        {libraryCategories.map(({ name, icon: Icon }) => (
          <button type="button" className="pill" key={name} aria-pressed={!searchTerm && !favoritesOnly && category === name}
            onClick={() => {
              setCategory(!searchTerm && !favoritesOnly && category === name ? undefined : name)
              setQuery('')
              setFavoritesOnly(false)
            }}><Icon size={17} aria-hidden="true" />{name}</button>
        ))}
      </div>
      <section className="category" aria-labelledby="library-heading">
        <h2 id="library-heading">{heading}</h2>
        {results.length === 0 ? <p className="panel" role="status">{favoritesOnly && !searchTerm
          ? 'לחץ על כוכב בכרטיס מחשבון כדי להוסיף אותו למועדפים.'
          : 'לא נמצאו מחשבונים.'}</p> : (
          <ul className="library-grid">
            {results.map(item => (
              <li className="panel library-tile" key={item.id}>
                <a href={`#calculator/${item.id}`} className="library-tile-link">
                  <span className={`icon-tile ${item.color}`}><item.icon size={20} aria-hidden="true" /></span>
                  <strong>{item.name}</strong>
                </a>
                <button type="button" className="icon-button favorite" aria-pressed={favorites.has(item.id)}
                  aria-label={`${item.name} · מועדף`} onClick={() => toggleFavorite(item.id)}>
                  <Star size={17} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {recents.length > 0 && <section className="category">
        <h2>חישובים אחרונים</h2>
        <ul className="row-list panel">{recents.map(recent => {
          const calculator = calculators.find(item => item.id === recent.calculator)
          return calculator && <li key={recent.id}>
            <button className="row-link row-button" onClick={() => onOpenRecent(recent)}>
              <span className={`icon-tile ${calculator.color}`}><calculator.icon size={18} aria-hidden="true" /></span>
              <span className="row-main"><strong>{calculator.name}</strong></span>
              <ArrowLeft size={17} aria-hidden="true" />
            </button>
          </li>
        })}</ul>
      </section>}
    </>
  )
}

const compactLabels: Record<string, string> = {
  rateA: 'ריבית שנתית', rateB: 'ריבית שנתית',
  monthsA: 'תקופה בחודשים', monthsB: 'תקופה בחודשים',
  feesA: 'עלויות חד־פעמיות', feesB: 'עלויות חד־פעמיות',
  nominal: 'ריבית שנתית', effective: 'ריבית שנתית',
  equity: 'הון עצמי זמין', mortgage: 'משכנתא לרכישה', saleBalance: 'יתרת חוב על הדירה',
}
const percentFormat = new Intl.NumberFormat('he-IL', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 })
// Calculators whose loan amount is the case's new loan (refinance, early repayment and bridge work on other balances).
const caseAmounts = new Set<Calculator['id']>(['financing', 'income', 'annuity', 'equal-principal', 'rate-stress', 'purchase-tax', 'bank-offers'])

export type CalculatorClient = { id: string; name: string; input: Record<string, string> }

export function caseCalculator(item: Calculator, client: Client): CalculatorClient {
  return { id: client.id, name: client.name, input: caseAmounts.has(item.id) ? clientInput(client, forms[item.id].fields.map(field => field.key)) : {} }
}

type Outcome = { result?: ReturnType<Form['calculate']>; errors: Record<string, string>; message: string }

function evaluate(form: Form, input: Record<string, string>): Outcome {
  const { values, errors } = validate(form, input)
  // While typing, only values that were entered and are invalid are flagged; empty required fields just wait.
  const shown = Object.fromEntries(Object.entries(errors).filter(([key]) => (input[key] ?? '').trim()))
  if (Object.keys(errors).length) return { errors: shown, message: '' }
  if (form.marketSource && Boolean(input.source?.trim()) !== Boolean(input.updated)) {
    return { errors: {}, message: 'יש להזין גם מקור וגם תאריך עדכון, או להשאיר את שניהם ריקים.' }
  }
  try {
    return { result: form.calculate(values), errors: {}, message: '' }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return { errors: {}, message: error.message }
  }
}

function formatResult(row: Result, digits?: 0 | 2) {
  return row.unit === 'money' ? formatMoney(row.value, digits) : row.unit === 'percent' ? percentFormat.format(row.value / 100) : row.value + ' חודשים'
}

export function CalculatorDetails({ item, initialInput, historical, vault, client, favorite, toggleFavorite, onCalculated, onStartMix }: {
  item: Calculator
  initialInput?: Record<string, string>
  historical: boolean
  vault: Vault
  client?: CalculatorClient
  favorite: boolean
  toggleFavorite: () => void
  onCalculated: (input: Record<string, string>) => void
  onStartMix: (track: { amount: string; rate?: string; months?: string; repayment?: 'annuity' | 'equal' }) => void
}) {
  const form = forms[item.id]
  const isFinancing = item.id === 'financing'
  const preferences = vault.data?.preferences
  const bank = useBankData()
  const limits = bank.limits
  const isPrime = item.id === 'prime'
  const [historicalLimit, setHistoricalLimit] = useState(Boolean(initialInput?.limit))
  const [showInfo, setShowInfo] = useState(false)
  const [draft, setInput] = useState<Record<string, string>>(() => {
    if (initialInput) return initialInput
    const start = { ...client?.input }
    if ((item.id === 'income' || item.id === 'rate-stress') && preferences?.target !== undefined) start.target = String(preferences.target)
    return start
  })
  const [rateMode, setRateMode] = useState<'nominal' | 'effective'>(draft.effective?.trim() && !draft.nominal?.trim() ? 'effective' : 'nominal')
  const officialLimit = Object.hasOwn(dealTypes, draft.deal ?? '') ? limits?.[draft.deal as DealType] : undefined
  let input = draft
  if (isPrime && !initialInput?.bankRate) {
    input = { ...draft, bankRate: String(bank.rate.value), source: bankSource, updated: bank.rate.checkedAt.slice(0, 10) }
  }
  if (isFinancing && !historicalLimit) {
    input = { ...draft, limit: officialLimit === undefined ? '' : String(officialLimit),
      limitSource: officialLimit === undefined ? '' : limits?.source ?? '',
      limitDate: officialLimit === undefined ? '' : limits?.date ?? '' }
  }
  const { result, errors, message } = evaluate(form, input)
  const resultPanel = useRef<HTMLElement>(null)
  // The bottom summary shows only while the full result card is off screen.
  const [resultVisible, setResultVisible] = useState(false)
  const hasPanel = Boolean(result)
  useEffect(() => {
    const panel = resultPanel.current
    if (!panel || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setResultVisible(entry.isIntersecting))
    observer.observe(panel)
    return () => observer.disconnect()
  }, [hasPanel])

  // Keeps the latest finished calculation in the recent list once typing pauses.
  const recorded = useRef(onCalculated)
  recorded.current = onCalculated
  const inputKey = JSON.stringify(input)
  const hasResult = Boolean(result)
  useEffect(() => {
    if (!hasResult) return
    const timer = setTimeout(() => recorded.current(JSON.parse(inputKey)), 1200)
    return () => clearTimeout(timer)
  }, [inputKey, hasResult])

  const ptiWarning = result?.repaymentRatio !== undefined && limits?.pti !== undefined &&
    result.repaymentRatio - limits.pti > 1e-9
  const [confirmMix, setConfirmMix] = useState(false)
  const transferAmount = item.id === 'financing' ? input.loan
    : item.id === 'annuity' || item.id === 'equal-principal' ? input.principal : undefined
  const canTransfer = result && transferAmount && Number(transferAmount.replace(/,/g, '')) > 0

  function change(key: string, value: string) {
    setInput(previous => ({ ...previous, [key]: value }))
    setConfirmMix(false)
  }

  function selectDeal(value: string) {
    setHistoricalLimit(false)
    setInput(previous => ({ ...previous, deal: value }))
    setConfirmMix(false)
  }

  function switchRate(mode: 'nominal' | 'effective') {
    setRateMode(mode)
    setInput(previous => ({ ...previous, [mode === 'nominal' ? 'effective' : 'nominal']: '' }))
  }

  const groups = [...new Set(form.fields.flatMap(field => field.group ? [field.group] : []))]
  const renderField = (field: Field) => {
    const money = field.unit === '₪'
    const locked = (isPrime && field.key === 'bankRate') || (isFinancing && field.key === 'limit')
    return (
      <div className="calc-field" key={field.key}>
        <label htmlFor={field.key}>{compactLabels[field.key] ?? field.label}{field.optional && item.id !== 'effective-rate' && <small className="optional"> · רשות</small>}</label>
        <div className={errors[field.key] ? 'calc-input invalid' : 'calc-input'}>
          <input id={field.key} type="text" inputMode={field.signed ? 'text' : field.whole || money ? 'numeric' : 'decimal'}
            readOnly={locked} dir="ltr" maxLength={30} value={input[field.key] ?? ''}
            onChange={event => change(field.key, money ? groupDigits(event.target.value) : event.target.value)}
            required={!field.optional} aria-invalid={Boolean(errors[field.key])}
            aria-describedby={errors[field.key] ? `${field.key}-error` : undefined} />
          <span>{field.unit}</span>
        </div>
        {isFinancing && field.key === 'recognized' && <small className="financing-hint">הסכום שעל פיו הבנק מחשב את יחס המימון.</small>}
        {errors[field.key] && <small className="form-error" id={`${field.key}-error`}>{errors[field.key]}</small>}
      </div>
    )
  }

  const financingValues = isFinancing ? validate(form, input).values : {}
  const expenseTotal = expenseKeys.reduce((sum, key) => sum + (financingValues[key] ?? 0), 0)
  const dealSelector = <label className="calc-field">סוג העסקה
    <select value={input.deal ?? ''} onChange={event => selectDeal(event.target.value)}>
      <option value="">בחירה לפי צורך</option>
      {Object.entries(dealTypes).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
    </select>
  </label>

  const renderFields = (keys: string[]) => form.fields.filter(field => keys.includes(field.key)).map(renderField)
  const marketFields = (
    <>
      <div className="calc-field">
        <label htmlFor="market-source">מקור הריבית<small className="optional"> · רשות</small></label>
        <input id="market-source" maxLength={120} value={input.source ?? ''} onChange={event => change('source', event.target.value)} />
      </div>
      <div className="calc-field">
        <label htmlFor="market-date">תאריך עדכון<small className="optional"> · רשות</small></label>
        <input id="market-date" type="date" value={input.updated ?? ''} onChange={event => change('updated', event.target.value)} />
      </div>
    </>
  )

  return (
    <>
      <header className="calculator-header">
        <a className="icon-button" href={client ? `#client/${client.id}/mixes` : '#calculators'} aria-label={client ? 'חזרה לתיק הלקוח' : 'חזרה לכלים'}>
          <ArrowRight size={20} aria-hidden="true" />
        </a>
        <h1>{item.name}</h1>
        <button type="button" className="icon-button favorite" aria-pressed={favorite} aria-label="מועדף" onClick={toggleFavorite}>
          <Star size={19} aria-hidden="true" />
        </button>
        <button type="button" className="icon-button" aria-expanded={showInfo} aria-controls="calculator-info" aria-label="נוסחה והנחות"
          onClick={() => setShowInfo(!showInfo)}><Info size={20} aria-hidden="true" /></button>
      </header>
      {showInfo && <section className="panel calc-assumptions" id="calculator-info">
        <h2>נוסחה והנחות</h2>
        <p>{form.assumption}</p>
      </section>}
      {client && <p className="client-bar">לקוח: <a href={`#client/${client.id}`}>{client.name}</a></p>}
      {historical && <p className="panel financing-hint">חישוב קודם · <a className="back" href={`#calculator/${item.id}`}>פתיחת חישוב חדש</a></p>}
      <form className="calc-form redesigned-calculator" onSubmit={event => event.preventDefault()} noValidate>
        {isFinancing ? <FinancingFields
          deal={dealSelector}
          renderFields={renderFields}
          expenseSummary={expenseTotal > 0 ? formatMoney(expenseTotal, preferences?.digits) : 'רשות'}
          limitSummary={financingValues.limit === undefined ? 'לפי סוג העסקה' : percentFormat.format(financingValues.limit / 100)}
          limitNote={historicalLimit ? 'מגבלת המימון מהחישוב השמור.' : limits
            ? 'המגבלה נקבעת אוטומטית לפי סוג העסקה והוראה 329.'
            : 'המגבלה ממתינה לאימות הנוסח המעודכן של הוראה 329.'}
        /> : item.id === 'income' ? <>
          <CalculatorCard title="הכנסה והתחייבויות" icon={Banknote} color="mint">
            {renderFields(['income', 'commitments'])}
          </CalculatorCard>
          <CalculatorCard title="החזר ויעד" icon={CirclePercent} color="blue">
            {renderFields(['payment', 'target'])}
          </CalculatorCard>
          <CalculatorDisclosure title="תזרים משפחתי בפועל" icon={ReceiptText} color="mint"
            summary={input.familyIncome || input.familyExpenses ? 'הוזן' : 'רשות'}>
            {renderFields(['familyIncome', 'familyExpenses'])}
          </CalculatorDisclosure>
        </> : item.id === 'annuity' || item.id === 'equal-principal' ?
          <CalculatorCard title="פרטי ההלוואה" icon={Banknote} color="mint">
            <div className="calculator-wide-field">{renderFields(['principal'])}</div>
            {renderFields(['annualRate', 'months'])}
          </CalculatorCard>
        : item.id === 'prime' || item.id === 'anchor-rate' ? <>
          <CalculatorCard title="ריבית ומרווח" icon={CirclePercent} color="mint">
            {renderFields([item.id === 'prime' ? 'bankRate' : 'anchor', 'margin'])}
          </CalculatorCard>
          {isPrime ? <p className="financing-hint">{initialInput?.bankRate
            ? 'ריבית מתוך החישוב שנפתח.'
            : <>ריבית מבנק ישראל · נבדקה ב־<bdi>{input.updated}</bdi>
              {staleDays(bank.rate.checkedAt) !== undefined && ' · ייתכן שאינה עדכנית. בדוק בהגדרות.'}</>}</p>
          : <CalculatorDisclosure title="מקור ותאריך עדכון" icon={Landmark} color="blue"
              summary={input.source || input.updated ? 'הוזן' : 'רשות'}>
              {marketFields}
            </CalculatorDisclosure>}
        </> : item.id === 'rate-stress' ? <>
          <CalculatorCard title="פרטי ההלוואה" icon={Banknote} color="mint">
            {renderFields(['principal', 'months'])}
          </CalculatorCard>
          <CalculatorCard title="ריבית בסיס וריבית לבדיקה" icon={CirclePercent} color="blue">
            {renderFields(['baseRate', 'highRate'])}
          </CalculatorCard>
          <CalculatorCard title="הכנסה והתחייבויות" icon={Landmark} color="mint">
            {renderFields(['income', 'commitments'])}
          </CalculatorCard>
          <CalculatorDisclosure title="יעד יחס החזר" icon={SlidersHorizontal} color="blue"
            summary={input.target?.trim() ? `${input.target}%` : 'רשות'}>
            {renderFields(['target'])}
          </CalculatorDisclosure>
        </> : item.id === 'effective-rate' ?
          <CalculatorCard title="נתוני ההמרה" icon={CirclePercent} color="mint">
            <div className="rate-mode calculator-wide-field" role="group" aria-label="סוג הריבית שמזינים">
              <button type="button" aria-pressed={rateMode === 'nominal'} onClick={() => switchRate('nominal')}>נומינלית</button>
              <button type="button" aria-pressed={rateMode === 'effective'} onClick={() => switchRate('effective')}>אפקטיבית</button>
            </div>
            {renderFields([rateMode])}
            {renderFields(['periods'])}
            <p className="calculator-wide-field financing-hint">לצבירה חודשית הזן 12 תקופות.</p>
          </CalculatorCard>
        : item.id === 'refinance' ? <>
          <CalculatorCard title="ההלוואה הקיימת" icon={Banknote} color="mint">
            <div className="calculator-wide-field">{renderFields(['principal'])}</div>
            {renderFields(['oldRate', 'oldMonths'])}
          </CalculatorCard>
          <CalculatorCard title="ההלוואה החדשה" icon={Landmark} color="blue">
            {renderFields(['newRate', 'newMonths'])}
          </CalculatorCard>
          <CalculatorCard title="עלויות המחזור" icon={ReceiptText} color="mint">
            {renderFields(['fee', 'otherFees'])}
            <p className="calculator-wide-field financing-hint">הזן את העלויות לפי הצעת הבנק. הזן 0 בשדה ללא עלות.</p>
          </CalculatorCard>
        </> : item.id === 'bank-offers' ? <>
          <CalculatorCard title="סכום להשוואה" icon={Banknote} color="mint">
            <div className="calculator-wide-field">{renderFields(['principal'])}</div>
          </CalculatorCard>
          <CalculatorCard title="הצעה א׳" icon={Landmark} color="blue">
            {renderFields(['rateA', 'monthsA'])}
            <div className="calculator-wide-field">{renderFields(['feesA'])}</div>
          </CalculatorCard>
          <CalculatorCard title="הצעה ב׳" icon={Landmark} color="mint">
            {renderFields(['rateB', 'monthsB'])}
            <div className="calculator-wide-field">{renderFields(['feesB'])}</div>
          </CalculatorCard>
        </> : item.id === 'bridge' ? <>
          <CalculatorCard title="רכישת הדירה החליפית" icon={House} color="mint">
            {renderFields(['purchase', 'costs', 'equity', 'mortgage'])}
          </CalculatorCard>
          <CalculatorCard title="מכירת הדירה הקיימת" icon={Banknote} color="blue">
            <div className="calculator-wide-field">{renderFields(['proceeds'])}</div>
            {renderFields(['saleBalance', 'saleCosts'])}
          </CalculatorCard>
          <CalculatorCard title="תנאי הגישור" icon={CirclePercent} color="mint">
            {renderFields(['annualRate', 'months'])}
            <div className="calculator-wide-field">{renderFields(['fees'])}</div>
          </CalculatorCard>
        </> : item.id === 'purchase-tax' ?
          <CalculatorCard title="פרטי הרכישה" icon={House} color="mint">
            <div className="calculator-wide-field">{renderFields(['price'])}</div>
          </CalculatorCard>
        : item.id === 'early-repayment' ? <>
          <CalculatorCard title="יתרת ההלוואה" icon={Banknote} color="mint">
            <div className="calculator-wide-field">{renderFields(['principal'])}</div>
            {renderFields(['annualRate', 'months'])}
          </CalculatorCard>
          <CalculatorCard title="פרטי הפירעון" icon={ReceiptText} color="blue">
            {renderFields(['prepaid', 'fee'])}
          </CalculatorCard>
          <CalculatorDisclosure title="הערכת עמלת היוון" icon={CirclePercent} color="mint"
            summary={input.averageRate?.trim() ? `${input.averageRate}%` : 'רשות'}>
            {renderFields(['averageRate'])}
            <p className="calculator-wide-field financing-hint">אם לא הוזנה עמלה, היא תוערך לפי הריבית הממוצעת שתזין כאן.</p>
          </CalculatorDisclosure>
        </> : <>
          <h2>נתונים לחישוב</h2>
          {form.fields.filter(field => !field.group).map(renderField)}
          {groups.map(group => <fieldset className="calc-field-group" key={group}>
            <legend>{group}</legend>
            {form.fields.filter(field => field.group === group).map(renderField)}
          </fieldset>)}
        </>}
        {message && <p className="form-error" role="alert">{message}</p>}
      </form>
      {result ? <>
        <section className={`panel calc-result calculator-highlight${isFinancing ? ' financing-result' : ''}`} ref={resultPanel} tabIndex={-1} aria-labelledby="result-heading">
          <h2 id="result-heading">תוצאת החישוב</h2>
          <dl className="exercise-data">
            {result.results.map(row => (
              <div key={row.label}><dt>{row.label}</dt><dd><bdi>{formatResult(row, preferences?.digits)}</bdi></dd></div>
            ))}
          </dl>
          {input.limitDate && input.limitSource && <p>מגבלת המימון לפי {input.limitSource} · <bdi>{input.limitDate}</bdi></p>}
          {!limits && result.repaymentRatio !== undefined && <p className="calc-warning">בדיקת מגבלת יחס ההחזר ממתינה לאימות הוראה 329.</p>}
          {ptiWarning && <p className="calc-warning">יחס ההחזר גבוה מהמגבלה ({limits?.pti}%) · {limits?.source} · <bdi>{limits?.date}</bdi></p>}
          {result.warning && <p className="calc-warning">{result.warning}</p>}
          {form.marketSource && input.updated && (
            <p>{isPrime ? (initialInput?.bankRate ? 'תאריך מקור בחישוב השמור' : 'מועד בדיקת הריבית') : 'מועד עדכון ידני'} <bdi>{input.updated}</bdi> · מקור: {input.source?.trim()}</p>
          )}
          <p>סימולציה — אינה אישור בנקאי</p>
        </section>
        {!resultVisible && <button type="button" className="result-dock" onClick={() => {
          resultPanel.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
          resultPanel.current?.focus({ preventScroll: true })
        }}>
          <span>{result.results[0].label}</span>
          <strong><bdi>{formatResult(result.results[0], preferences?.digits)}</bdi></strong>
          {(ptiWarning || result.warning) && <span className="dock-warning">יש אזהרה</span>}
        </button>}
      </> : <p className="panel quiet calc-pending" role="status">התוצאה תופיע כאן ברגע שכל שדות החובה ימולאו.</p>}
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
        <SaveEntry vault={vault} data={{ kind: 'calculator', calculator: item.id, input }} client={client} />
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
    </>
  )
}
