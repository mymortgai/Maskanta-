import { useEffect, useState, type FormEvent } from 'react'
import { directiveUrl, rateUrl, useBankData } from '../storage/BankData'
import { native } from '../storage/device'
import { limitFields, type LimitKey, type Preferences } from '../storage/preferences'
import type { Vault } from '../storage/useVault'

const limitKeys = Object.keys(limitFields) as LimitKey[]
const status = {
  bundled: 'מוצגים הנתונים הרשמיים שנכללו בגרסה זו.',
  checking: 'בודק מול בנק ישראל…',
  checked: 'הבדיקה מול בנק ישראל הושלמה.',
  cached: 'הבדיקה לא הושלמה. ייתכן שחלק מהנתונים המוצגים הם מהבדיקה האחרונה.',
}
const percent = new Intl.NumberFormat('he-IL', { style: 'percent', maximumFractionDigits: 3 })

export function CalculationSettings({ vault }: { vault: Vault }) {
  const bank = useBankData()
  return <>
    <section className="panel calc-form bank-settings">
      <h2>נתונים רשמיים מבנק ישראל</h2>
      <p role="status">{status[bank.state]}</p>
      <dl className="bank-values">
        <div><dt>ריבית בנק ישראל</dt><dd><bdi>{percent.format(bank.rate.value / 100)}</bdi></dd></div>
        <div><dt>ריבית פריים</dt><dd><bdi>{percent.format((bank.rate.value + 1.5) / 100)}</bdi></dd></div>
      </dl>
      <p>הריבית נבדקה ב־<bdi>{new Date(bank.rate.checkedAt).toLocaleDateString('he-IL')}</bdi> · <a href={rateUrl} target="_blank" rel="noreferrer">אתר בנק ישראל</a></p>
      {!bank.limits && <p className="calc-warning">הנוסח שזוהה ממתין לאימות. בדיקות המגבלות מושעות עד לאימותו.</p>}
      <details>
        <summary>מגבלות משכנתא לפי הוראה 329</summary>
        <div className="calc-form schedule-picker">
          <p>תאריך פרסום: <bdi>{bank.directive.published}</bdi> · <a href={directiveUrl} target="_blank" rel="noreferrer">ההוראה באתר בנק ישראל</a></p>
          {bank.limits && <dl className="bank-values">{limitKeys.map(key =>
            <div key={key}><dt>{limitFields[key]}</dt><dd><bdi>{bank.limits?.[key]}</bdi></dd></div>)}</dl>}
          <p>הבדיקות מכסות את המגבלות המפורטות כאן. תנאים וחריגים מופיעים בהוראה הרשמית.</p>
        </div>
      </details>
      {native && <button className="pill mix-action" type="button" onClick={bank.refresh} disabled={bank.state === 'checking'}>בדיקה עכשיו</button>}
    </section>
    {vault.data ? <PreferenceForm preferences={vault.data.preferences} vault={vault} /> :
      <section className="panel calc-form">
        <h2>העדפות חישוב</h2>
        <p>פתח את התיקים כדי לערוך את יעד יחס ההחזר ואת עיגול הסכומים.</p>
      </section>}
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

  return <form className="panel calc-form" onSubmit={save} noValidate>
    <h2>העדפות חישוב</h2>
    <label className="calc-field">יעד אישי ליחס ההחזר (%)
      <input dir="ltr" type="number" min="0" max="100" step="any" value={target} onChange={event => setTarget(event.target.value)} />
    </label>
    <label className="calc-field">עיגול סכומים לתצוגה
      <select value={digits} onChange={event => setDigits(event.target.value === '0' ? 0 : 2)}>
        <option value="2">שקלים ואגורות</option>
        <option value="0">שקלים שלמים</option>
      </select>
    </label>
    <button className="pill mix-action" type="submit" disabled={vault.busy}>שמירת הגדרות</button>
    {message && <p role="status">{message}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </form>
}
