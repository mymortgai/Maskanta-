import { Layers } from 'lucide-react'
import type { Grace, Repayment, Track, TrackType } from '../calculations/schedule'
import { isVariable, trackTypes } from '../calculations/schedule'

export type DraftTrack = {
  id: number
  type: TrackType
  allocation: 'amount' | 'percent'
  share: string
  months: string
  rate: string
  useAnchor: boolean
  anchor: string
  margin: string
  reset: string
  repayment: Repayment
  grace: Grace
  graceMonths: string
}

export const defaultTrack = (id: number): DraftTrack => ({
  id, type: 'fixed', allocation: 'amount', share: '', months: '360', rate: '',
  useAnchor: false, anchor: '', margin: '0', reset: '60', repayment: 'annuity', grace: 'none', graceMonths: '0',
})

export function readNumber(text: string) {
  const value = text.trim()
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)) return NaN
  const number = Number(value.replace(/,/g, ''))
  return Number.isFinite(number) && Math.abs(number) <= Number.MAX_SAFE_INTEGER ? number : NaN
}

export function readTrack(draft: DraftTrack, total: number): Track {
  const share = readNumber(draft.share)
  if (!(share > 0) || (draft.allocation === 'percent' && share > 100)) throw new RangeError('יש להזין סכום חיובי או אחוז בין 0 ל־100.')
  const annualRate = isVariable(draft.type) && draft.useAnchor
    ? readNumber(draft.anchor) + readNumber(draft.margin) + (draft.type === 'prime' ? 1.5 : 0)
    : readNumber(draft.rate)
  return {
    type: draft.type,
    amount: draft.allocation === 'percent' ? total * (share / 100) : share,
    months: readNumber(draft.months), annualRate, repayment: draft.repayment,
    resetMonths: readNumber(draft.reset), grace: draft.grace,
    graceMonths: draft.grace === 'none' ? 0 : readNumber(draft.graceMonths),
  }
}

export function NumericField({ label, value, onChange, mode = 'decimal', unit, placeholder }: {
  label: string
  value: string
  onChange: (value: string) => void
  mode?: 'decimal' | 'numeric' | 'text'
  unit?: string
  placeholder?: string
}) {
  return (
    <label className="calc-field">
      <span>{label}</span>
      <span className="calc-input">
        <input dir="ltr" type="text" inputMode={mode} maxLength={30} value={value} placeholder={placeholder}
          onChange={event => onChange(event.target.value)} />
        {unit && <span aria-hidden="true">{unit}</span>}
      </span>
    </label>
  )
}

export function TrackFields({ draft, position, onChange, onRemove }: {
  draft: DraftTrack
  position: number
  onChange: (change: Partial<DraftTrack>) => void
  onRemove?: () => void
}) {
  return (
    <fieldset className="panel mix-track">
      <legend><span className="mix-track-label"><Layers size={16} aria-hidden="true" /> מסלול {position}</span></legend>
      <label className="calc-field">
        <span>סוג מסלול</span>
        <select value={draft.type} onChange={event => onChange({ type: event.target.value as TrackType })}>
          {Object.entries(trackTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <div className="mix-fields">
        <label className="calc-field">
          <span>יחידת חלוקה</span>
          <select value={draft.allocation} onChange={event => onChange({ allocation: event.target.value as DraftTrack['allocation'], share: '' })}>
            <option value="amount">שקלים</option><option value="percent">אחוז מההלוואה</option>
          </select>
        </label>
        <NumericField label={draft.allocation === 'amount' ? 'סכום מסלול (₪)' : 'אחוז מההלוואה'} value={draft.share} unit={draft.allocation === 'amount' ? '₪' : '%'}
          onChange={share => onChange({ share })} />
        <NumericField label="תקופה בחודשים" unit="חודשים" value={draft.months} mode="numeric" onChange={months => onChange({ months })} />
        {isVariable(draft.type) && draft.useAnchor
          ? <>
              <NumericField label={draft.type === 'prime' ? 'ריבית בנק ישראל (%)' : 'ריבית עוגן (%)'}
                value={draft.anchor} onChange={anchor => onChange({ anchor })} />
              <NumericField label="מרווח (נק׳ אחוז)" mode="text" value={draft.margin} onChange={margin => onChange({ margin })} />
            </>
          : <NumericField label="ריבית שנתית נומינלית (%)" unit="%" value={draft.rate} onChange={rate => onChange({ rate })} />}
        {isVariable(draft.type) && draft.type !== 'prime' &&
          <NumericField label="עדכון ריבית כל כמה חודשים" mode="numeric" value={draft.reset} onChange={reset => onChange({ reset })} />}
        <label className="calc-field">
          <span>שיטת פירעון</span>
          <select value={draft.repayment} onChange={event => onChange({ repayment: event.target.value as Repayment })}>
            <option value="annuity">שפיצר</option><option value="equal">קרן שווה</option><option value="balloon">בלון</option>
          </select>
        </label>
        <label className="calc-field">
          <span>גרייס בתחילת המסלול</span>
          <select value={draft.grace} onChange={event => onChange({ grace: event.target.value as Grace })}>
            <option value="none">ללא גרייס</option><option value="interest">חלקי · ריבית בלבד</option>
            <option value="full">מלא · ללא תשלום</option>
          </select>
        </label>
        {draft.grace !== 'none' && <NumericField label="חודשי גרייס" mode="numeric" value={draft.graceMonths}
          onChange={graceMonths => onChange({ graceMonths })} />}
      </div>
      {isVariable(draft.type) && <label className="mix-check">
        <input type="checkbox" checked={draft.useAnchor} onChange={event => onChange({ useAnchor: event.target.checked })} />
        הזנת עוגן ומרווח
      </label>}
      {onRemove && <button type="button" className="pill mix-remove" onClick={onRemove}>הסרת מסלול {position}</button>}
    </fieldset>
  )
}
