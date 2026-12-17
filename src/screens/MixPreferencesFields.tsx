import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { groupDigits } from '../calculations/display'
import {
  expectedChangeLabels, riskLabels, type MixPreferences, type RefinanceTrack,
} from '../storage/crm'
import { caseAmountInput } from './ApplicationFields'

const emptyTrack: RefinanceTrack = { kind: '', balance: '', rate: '', monthsLeft: '' }
const rateInput = (value: string) => {
  const [whole = '', fraction] = value.replace(/[^\d.]/g, '').split('.')
  return fraction === undefined ? whole.slice(0, 2) : `${whole.slice(0, 2)}.${fraction.slice(0, 3)}`
}
const digits = (value: string, size: number) => value.replace(/\D/g, '').slice(0, size)

// The client's wishes for the mix: payment, term, risk, expected changes, bridging and refinancing.
export function MixPreferencesFields({ value, onChange }: {
  value?: MixPreferences
  onChange: (next: MixPreferences) => void
}) {
  const preferences = value ?? {}
  const set = (change: Partial<MixPreferences>) => onChange({ ...preferences, ...change })
  const changes = preferences.changes ?? []
  const tracks = preferences.refinance?.tracks ?? []
  const setTracks = (next: RefinanceTrack[]) => set({ refinance: { tracks: next } })
  // Opens on its own when the case already holds preferences; afterwards the advisor decides.
  const [startOpen] = useState(() => Object.values(preferences).some(item => item !== undefined))

  return (
    <details className="panel overview-disclosure" open={startOpen || undefined}>
      <summary><strong>לבניית תמהיל</strong><ChevronDown size={16} aria-hidden="true" /></summary>
      <div className="calc-form">
        <div className="mix-fields">
          <label className="calc-field">החזר חודשי רצוי (₪)
            <input inputMode="numeric" value={groupDigits(preferences.desiredPayment ?? '')}
              onChange={event => set({ desiredPayment: caseAmountInput(event.target.value) || undefined })} />
          </label>
          <label className="calc-field">החזר מקסימלי שהלקוח מוכן לשלם (₪)
            <input inputMode="numeric" value={groupDigits(preferences.maxPayment ?? '')}
              onChange={event => set({ maxPayment: caseAmountInput(event.target.value) || undefined })} />
          </label>
          <label className="calc-field">תקופה רצויה (שנים)
            <input inputMode="numeric" maxLength={2} value={preferences.termYears ?? ''} onChange={event => {
              const years = digits(event.target.value, 2)
              set({ termYears: years && Number(years) >= 1 && Number(years) <= 30 ? years : undefined })
            }} />
          </label>
          <label className="calc-field">העדפת סיכון
            <select value={preferences.risk ?? ''} onChange={event => set({
              risk: (event.target.value || undefined) as MixPreferences['risk'],
            })}>
              <option value="">בחירה</option>
              {Object.entries(riskLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div>
        <label className="mix-check">
          <input type="checkbox" checked={preferences.avoidIndexed ?? false}
            onChange={event => set({ avoidIndexed: event.target.checked || undefined })} />
          להימנע ממסלולים צמודי מדד
        </label>
        <label className="mix-check">
          <input type="checkbox" checked={preferences.limitPrime ?? false}
            onChange={event => set({ limitPrime: event.target.checked || undefined })} />
          להגביל את חלק הפריים לשליש לכל היותר
        </label>

        <fieldset className="calc-field-group">
          <legend>שינויים צפויים בשנים הקרובות</legend>
          {(Object.keys(expectedChangeLabels) as (keyof typeof expectedChangeLabels)[]).map(key =>
            <label className="mix-check" key={key}>
              <input type="checkbox" checked={changes.includes(key)} onChange={event => {
                const next = event.target.checked ? [...changes, key] : changes.filter(item => item !== key)
                set({ changes: next.length ? next : undefined })
              }} />
              {expectedChangeLabels[key]}
            </label>)}
          {changes.length > 0 && <label className="calc-field">פירוט (מתי ובאיזה סכום)
            <textarea rows={2} maxLength={500} value={preferences.changeNotes ?? ''}
              onChange={event => set({ changeNotes: event.target.value || undefined })} />
          </label>}
        </fieldset>

        <label className="mix-check">
          <input type="checkbox" checked={Boolean(preferences.bridge)}
            onChange={event => set({ bridge: event.target.checked ? { amount: '', months: '' } : undefined })} />
          צריך הלוואת גישור (למשל עד מכירת הדירה הקיימת)
        </label>
        {preferences.bridge && <div className="mix-fields">
          <label className="calc-field">סכום הגישור (₪)
            <input inputMode="numeric" value={groupDigits(preferences.bridge.amount)}
              onChange={event => set({ bridge: { ...preferences.bridge!, amount: caseAmountInput(event.target.value) } })} />
          </label>
          <label className="calc-field">לכמה חודשים
            <input inputMode="numeric" maxLength={3} value={preferences.bridge.months}
              onChange={event => set({ bridge: { ...preferences.bridge!, months: digits(event.target.value, 3) } })} />
          </label>
        </div>}

        <label className="mix-check">
          <input type="checkbox" checked={Boolean(preferences.refinance)}
            onChange={event => set({ refinance: event.target.checked ? { tracks: [emptyTrack] } : undefined })} />
          מחזור משכנתא קיימת
        </label>
        {preferences.refinance && <div className="calc-form">
          {tracks.map((track, index) => {
            const change = (patch: Partial<RefinanceTrack>) => setTracks(tracks.map((item, position) => position === index ? { ...item, ...patch } : item))
            return <div className="calc-form application-income" key={index}>
              <div className="mix-fields">
                <label className="calc-field">מסלול קיים {index + 1}
                  <input maxLength={60} value={track.kind} placeholder="למשל: פריים" onChange={event => change({ kind: event.target.value })} />
                </label>
                <label className="calc-field">יתרה (₪)
                  <input inputMode="numeric" value={groupDigits(track.balance)} onChange={event => change({ balance: caseAmountInput(event.target.value) })} />
                </label>
                <label className="calc-field">ריבית (%)
                  <input inputMode="decimal" dir="ltr" value={track.rate} onChange={event => change({ rate: rateInput(event.target.value) })} />
                </label>
                <label className="calc-field">חודשים שנותרו
                  <input inputMode="numeric" maxLength={3} value={track.monthsLeft} onChange={event => change({ monthsLeft: digits(event.target.value, 3) })} />
                </label>
              </div>
              {tracks.length > 1 && <button type="button" className="pill secondary-action"
                onClick={() => setTracks(tracks.filter((_, position) => position !== index))}>הסרת מסלול</button>}
            </div>
          })}
          {tracks.length < 10 && <button type="button" className="pill secondary-action"
            onClick={() => setTracks([...tracks, emptyTrack])}>הוספת מסלול קיים</button>}
          {tracks.some(track => track.balance) && <p className="financing-hint">
            יתרה כוללת למחזור: <bdi>{groupDigits(String(tracks.reduce((sum, track) => sum + (Number(track.balance) || 0), 0)))} ₪</bdi>
          </p>}
        </div>}
      </div>
    </details>
  )
}
