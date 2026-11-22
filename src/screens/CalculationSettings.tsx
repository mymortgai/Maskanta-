import { useEffect, useState, type FormEvent } from 'react'
import { limitFields, validDate, validLimit, type LimitKey, type Limits, type Preferences } from '../storage/preferences'
import type { Vault } from '../storage/useVault'

export function CalculationSettings({ vault }: { vault: Vault }) {
  if (!vault.data) return (
    <section className="panel calc-form">
      <h2>נתוני שוק וכללי חישוב</h2>
      <p>ברירות המחדל נשמרות עם התיקים. פתח את התיקים כדי להשתמש בהן או לערוך אותן.</p>
    </section>
  )
  return <PreferenceForm preferences={vault.data.preferences} vault={vault} />
}

const limitKeys = Object.keys(limitFields) as LimitKey[]

function PreferenceForm({ preferences, vault }: { preferences?: Preferences; vault: Vault }) {
  const [rate, setRate] = useState(preferences?.bankRate?.rate.toString() ?? '')
  const [source, setSource] = useState(preferences?.bankRate?.source ?? '')
  const [date, setDate] = useState(preferences?.bankRate?.date ?? '')
  const [target, setTarget] = useState(preferences?.target?.toString() ?? '')
  const [digits, setDigits] = useState<Preferences['digits']>(preferences?.digits ?? 2)
  const [limits, setLimits] = useState<Partial<Record<LimitKey, string>>>({})
  const [limitSource, setLimitSource] = useState('')
  const [limitDate, setLimitDate] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setRate(preferences?.bankRate?.rate.toString() ?? '')
    setSource(preferences?.bankRate?.source ?? '')
    setDate(preferences?.bankRate?.date ?? '')
    setTarget(preferences?.target?.toString() ?? '')
    setDigits(preferences?.digits ?? 2)
    setLimits(Object.fromEntries(limitKeys.map(key => [key, preferences?.limits?.[key]?.toString() ?? ''])))
    setLimitSource(preferences?.limits?.source ?? '')
    setLimitDate(preferences?.limits?.date ?? '')
  }, [preferences])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setError('')
    const parsedRate = Number(rate)
    const parsedTarget = Number(target)
    if ((rate && (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100)) ||
        (target && (!Number.isFinite(parsedTarget) || parsedTarget < 0 || parsedTarget > 100))) {
      setError('יש להזין אחוז בין 0 ל־100.')
      return
    }
    const hasMarketFields = Boolean(rate || source.trim() || date)
    if (hasMarketFields && (!rate || !source.trim() || !validDate(date))) {
      setError('כדי לשמור ריבית יש להזין שיעור, מקור ותאריך תקין.')
      return
    }
    const entries = limitKeys.filter(key => limits[key]).map(key => [key, Number(limits[key])] as const)
    if (entries.some(([key, value]) => !validLimit(key, value))) {
      setError('מגבלה באחוזים צריכה להיות בין 0 ל־100. תקופה מרבית צריכה להיות בין 1 ל־360 חודשים שלמים.')
      return
    }
    if ((entries.length || limitSource.trim() || limitDate) && (!entries.length || !limitSource.trim() || !validDate(limitDate))) {
      setError('לשמירת מגבלות הזן מגבלה אחת לפחות, מקור ותאריך תקין.')
      return
    }
    const storedLimits: Limits | undefined = entries.length
      ? { ...Object.fromEntries(entries), source: limitSource.trim(), date: limitDate } : undefined
    if (await vault.savePreferences({
      digits, limits: storedLimits, target: target ? parsedTarget : undefined,
      bankRate: hasMarketFields ? { rate: parsedRate, source: source.trim(), date } : undefined,
    })) setMessage('ברירות המחדל נשמרו.')
  }

  return (
    <form className="panel calc-form" onSubmit={save} noValidate>
      <h2>נתוני שוק וכללי חישוב</h2>
      <label className="calc-field">ריבית בנק ישראל (%)
        <input dir="ltr" type="number" min="0" max="100" step="any" value={rate} onChange={event => setRate(event.target.value)} />
      </label>
      <label className="calc-field">מקור ריבית בנק ישראל
        <input maxLength={120} value={source} onChange={event => setSource(event.target.value)} />
      </label>
      <label className="calc-field">תאריך עדכון הריבית
        <input type="date" value={date} onChange={event => setDate(event.target.value)} />
      </label>
      <label className="calc-field">יעד יחס החזר (%)
        <input dir="ltr" type="number" min="0" max="100" step="any" value={target} onChange={event => setTarget(event.target.value)} />
      </label>
      <label className="calc-field">עיגול סכומים לתצוגה
        <select value={digits} onChange={event => setDigits(event.target.value === '0' ? 0 : 2)}>
          <option value="2">שקלים ואגורות</option>
          <option value="0">שקלים שלמים</option>
        </select>
      </label>
      <p>הערכים משמשים כברירות מחדל במחשבונים. אפשר להשאיר אותם ריקים ולמלא בכל חישוב בנפרד.</p>
      <details>
        <summary>מגבלות והתראות</summary>
        <div className="calc-form schedule-picker">
          <p>הזן את המגבלות שברצונך לבדוק. התראה מוצגת לפי הערכים והמקור שהזנת.</p>
          {limitKeys.map(key => <label className="calc-field" key={key}>{limitFields[key]}
            <input dir="ltr" type="number" min={key === 'months' ? 1 : 0} max={key === 'months' ? 360 : 100}
              step={key === 'months' ? 1 : 'any'} value={limits[key] ?? ''}
              onChange={event => setLimits(previous => ({ ...previous, [key]: event.target.value }))} />
          </label>)}
          <label className="calc-field">מקור המגבלות
            <input maxLength={120} value={limitSource} onChange={event => setLimitSource(event.target.value)} />
          </label>
          <label className="calc-field">תאריך בדיקת המקור
            <input type="date" value={limitDate} onChange={event => setLimitDate(event.target.value)} />
          </label>
        </div>
      </details>
      <button className="pill mix-action" type="submit" disabled={vault.busy}>שמירת הגדרות</button>
      {message && <p role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  )
}
