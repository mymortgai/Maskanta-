import { Landmark, RefreshCw, Scale, SlidersHorizontal } from 'lucide-react'
import { CalculatorCard, CalculatorDisclosure } from './CalculatorSections'
import { useEffect, useState, type FormEvent } from 'react'
import { directiveUrl, rateUrl, useBankData } from '../storage/BankData'
import { native } from '../storage/device'
import { staleDays } from '../storage/bankParse'
import { limitFields, type LimitKey, type Preferences } from '../storage/preferences'
import type { Vault } from '../storage/useVault'

const limitKeys = Object.keys(limitFields) as LimitKey[]
const status = {
  bundled: 'מוצגים הנתונים הרשמיים שנכללו בגרסה זו.',
  manual: 'הריבית עודכנה ידנית.',
  checking: 'בודק מול בנק ישראל…',
  checked: 'הבדיקה מול בנק ישראל הושלמה.',
  cached: 'הבדיקה לא הושלמה. ייתכן שחלק מהנתונים המוצגים הם מהבדיקה האחרונה.',
  changed: 'מבנה אתר בנק ישראל השתנה, ולכן חלק מהנתונים לא עודכנו. מוצגים הנתונים מהבדיקה האחרונה עד לעדכון גרסה.',
}
const percent = new Intl.NumberFormat('he-IL', { style: 'percent', maximumFractionDigits: 3 })

export function CalculationSettings({ vault }: { vault: Vault }) {
  const bank = useBankData()
  const stale = staleDays(bank.rate.checkedAt)
  return <>
    <CalculatorCard title="נתונים רשמיים מבנק ישראל" icon={Landmark} color="mint">
      <dl className="bank-values bank-rates">
        <div><dt>ריבית בנק ישראל</dt><dd><bdi>{percent.format(bank.rate.value / 100)}</bdi></dd></div>
        <div><dt>ריבית פריים</dt><dd><bdi>{percent.format((bank.rate.value + 1.5) / 100)}</bdi></dd></div>
      </dl>
      <div className="settings-source">
        <p className="financing-hint">הריבית נבדקה ב־<bdi>{new Date(bank.rate.checkedAt).toLocaleDateString('he-IL')}</bdi></p>
        <a href={rateUrl} target="_blank" rel="noreferrer">אתר בנק ישראל</a>
      </div>
      <p className="financing-hint" role="status">{status[bank.state]}</p>
      {stale !== undefined && <p className="calc-warning">הריבית לא אומתה מול בנק ישראל במשך {stale} ימים. בדוק את הריבית העדכנית באתר בנק ישראל.</p>}
      {native ? <button className="pill mix-action settings-refresh" type="button" onClick={bank.refresh}
        disabled={bank.state === 'checking'}><RefreshCw size={16} aria-hidden="true" />בדיקה עכשיו</button>
        : <ManualRate current={bank.rate.value} onSave={bank.setRate} />}
    </CalculatorCard>
    <CalculatorDisclosure title="מגבלות משכנתא" icon={Scale} color="blue" summary="הוראה 329">
      <div className="settings-source">
        <p className="financing-hint">תאריך פרסום: <bdi>{bank.directive.published}</bdi></p>
        <a href={directiveUrl} target="_blank" rel="noreferrer">ההוראה באתר בנק ישראל</a>
      </div>
      {bank.limits && <dl className="bank-values">{limitKeys.map(key =>
        <div key={key}><dt>{limitFields[key]}</dt><dd><bdi>{bank.limits?.[key]}</bdi></dd></div>)}</dl>}
      <p className="financing-hint">הבדיקות מכסות את המגבלות המפורטות כאן. תנאים וחריגים מופיעים בהוראה הרשמית.</p>
    </CalculatorDisclosure>
    {!bank.limits && <p className="panel settings-warning" role="status">הנוסח שזוהה ממתין לאימות. בדיקות המגבלות מושעות עד לאימותו.</p>}
    <CalculatorCard title="העדפות חישוב" icon={SlidersHorizontal} color="blue">
      {vault.data ? <PreferenceForm preferences={vault.data.preferences} vault={vault} /> :
        <p className="financing-hint">פתח את הנתונים כדי לערוך את יעד יחס ההחזר ואת עיגול הסכומים.</p>}
    </CalculatorCard>
  </>
}

function PreferenceForm({ preferences, vault }: { preferences?: Preferences; vault: Vault }) {
  const [target, setTarget] = useState(preferences?.target?.toString() ?? '')
  const [digits, setDigits] = useState<Preferences['digits']>(preferences?.digits ?? 2)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setTarget(preferences?.target?.toString() ?? '')
    setDigits(preferences?.digits ?? 2)
  }, [preferences])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setError('')
    const parsed = Number(target)
    if (target && (!Number.isFinite(parsed) || parsed < 0 || parsed > 100)) {
      setError('יש להזין אחוז בין 0 ל־100.')
      return
    }
    if (await vault.savePreferences({ ...preferences, digits, target: target ? parsed : undefined })) {
      setMessage('העדפות החישוב נשמרו.')
    }
  }

  return <form className="calc-form" onSubmit={save} noValidate>
    <label className="calc-field">יעד אישי ליחס ההחזר (%)
      <input dir="ltr" type="number" min="0" max="100" step="any" value={target} onChange={event => setTarget(event.target.value)} />
    </label>
    <label className="calc-field">עיגול סכומים לתצוגה
      <select value={digits} onChange={event => setDigits(event.target.value === '0' ? 0 : 2)}>
        <option value="2">שקלים ואגורות</option>
        <option value="0">שקלים שלמים</option>
      </select>
    </label>
    <button className="calculate-button" type="submit" disabled={vault.busy}>שמירת הגדרות</button>
    {message && <p role="status">{message}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </form>
}

function ManualRate({ current, onSave }: { current: number; onSave: (value: number) => void }) {
  const [value, setValue] = useState(String(current))
  const parsed = Number(value)
  const valid = value.trim() !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed < 20
  return (
    <form className="calc-form" onSubmit={event => { event.preventDefault(); if (valid) onSave(parsed) }}>
      <label className="calc-field">עדכון ריבית בנק ישראל (%)
        <input inputMode="decimal" value={value} onChange={event => setValue(event.target.value.replace(/[^\d.]/g, ''))} />
      </label>
      <p className="financing-hint">אחרי החלטת ריבית, בדוק באתר בנק ישראל ועדכן כאן. הפריים מחושב אוטומטית (+1.5%).</p>
      <button className="pill mix-action" type="submit" disabled={!valid || parsed === current}>שמירת ריבית</button>
    </form>
  )
}
