import type { Limits } from '../storage/preferences'
import { formatMoney } from '../calculations/display'
import { useState, type Ref } from 'react'
import { balanceOnDate, buildMix, isVariable, trackTypes, type Track } from '../calculations/schedule'

export type MixOutput = ReturnType<typeof buildMix>
export type Alternative = { label: string; mix: MixOutput }

const percent = new Intl.NumberFormat('he-IL', { style: 'percent', maximumFractionDigits: 3 })

export function MixResults({ output, alternatives, tracks, total, digits, limits, summaryRef }: {
  output: MixOutput
  alternatives: Alternative[]
  tracks: Track[]
  total: number
  digits?: 0 | 2
  limits?: Limits
  summaryRef: Ref<HTMLElement>
}) {
  const [selection, setSelection] = useState('all')
  const [scenario, setScenario] = useState('בסיס')
  const [firstPayment, setFirstPayment] = useState('')
  const [balanceDate, setBalanceDate] = useState('')
  const scenarioOptions = [{ label: 'בסיס', mix: output }, ...alternatives.filter(item => item.label !== 'תמהיל להשוואה')]
  const selected = scenarioOptions.find(item => item.label === scenario) ?? scenarioOptions[0]
  const rows = selection === 'all' ? selected.mix.rows : selected.mix.schedules[Number(selection)] ?? selected.mix.rows
  const openingBalance = selection === 'all' ? total : tracks[Number(selection)]?.amount ?? total
  const datedBalance = firstPayment && balanceDate ? balanceOnDate(rows, openingBalance, firstPayment, balanceDate) : undefined
  const payment = (value: number) => <bdi>{formatMoney(value, digits)}</bdi>
  const metrics = [
    ['החזר ראשון', output.first], ['החזר מרבי בתרחיש הבסיס', output.peak],
    ['סך תשלומים בתרחיש הבסיס', output.total], ['סך ריבית שנצברה', output.interest],
    ['שינוי קרן מהצמדה', output.index], ['יתרת קרן בסוף התקופה', output.rows[output.rows.length - 1]?.balance ?? 0],
  ] as const
  const comparison = [{ label: 'בסיס', mix: output }, ...alternatives]
  const maxPeak = Math.max(1, ...comparison.map(item => item.mix.peak))

  const variableShare = tracks.filter(track => isVariable(track.type)).reduce((sum, track) => sum + track.amount, 0) / total
  const exceedsVariable = limits?.variable !== undefined && variableShare - limits.variable / 100 > 1e-9
  const exceedsTerm = limits?.months !== undefined && output.rows.length > limits.months

  return (
    <div className="mix-results" aria-live="polite">
      <section className="panel calc-result calculator-highlight" ref={summaryRef} tabIndex={-1}>
        <h2>סיכום התמהיל · בסיס</h2>
        <dl className="exercise-data mix-summary-metrics">
          {metrics.slice(0, 3).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{payment(value)}</dd></div>)}
        </dl>
        <details className="mix-extra-metrics">
          <summary>פירוט ריבית, הצמדה ויתרה</summary>
          <dl className="report-facts">
            {metrics.slice(3).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{payment(value)}</dd></div>)}
          </dl>
        </details>
        {exceedsVariable && <p className="calc-warning">מסלולים בריבית משתנה הם <bdi>{percent.format(variableShare)}</bdi> מהתמהיל. המגבלה שהוזנה היא {limits?.variable}%.</p>}
        {exceedsTerm && <p className="calc-warning">תקופת התמהיל היא {output.rows.length} חודשים. המגבלה שהוזנה היא {limits?.months} חודשים.</p>}
        {(exceedsVariable || exceedsTerm) && <p>מקור המגבלות: {limits?.source} · <bdi>{limits?.date}</bdi></p>}
        <p>סימולציה — אינה אישור בנקאי</p>
      </section>
      <section className="panel">
        <h2>חלוקת ההלוואה</h2>
        <div className="mix-distribution" aria-hidden="true">{tracks.map((track, index) =>
          <span key={index} style={{ flexGrow: track.amount / total }} />)}</div>
        <dl className="exercise-data">
          {tracks.map((track, index) => <div key={index}>
            <dt>{index + 1}. {trackTypes[track.type]}</dt>
            <dd>{payment(track.amount)} · <bdi>{percent.format(track.amount / total)}</bdi></dd>
          </div>)}
        </dl>
      </section>
      {alternatives.length > 0 && <details className="panel">
        <summary>תרחישים והשוואה</summary>
        <ul className="mix-bars">
          {comparison.map(({ label, mix }) => <li key={label}>
            <strong>{label}</strong>
            <div className="mix-bar" aria-hidden="true"><span style={{ width: (mix.peak / maxPeak * 100) + '%' }} /></div>
            <small>מרבי {payment(mix.peak)} · סך הכול {payment(mix.total)}</small>
          </li>)}
        </ul>
      </details>}
      <details className="panel">
        <summary>לוח סילוקין חודשי</summary>
        {scenarioOptions.length > 1 && <label className="calc-field schedule-picker">
          <span>תרחיש ללוח</span>
          <select value={selected.label} onChange={event => setScenario(event.target.value)}>
            {scenarioOptions.map(item => <option key={item.label}>{item.label}</option>)}
          </select>
        </label>}
        <label className="calc-field schedule-picker">
          <span>תצוגת לוח</span>
          <select value={selection} onChange={event => setSelection(event.target.value)}>
            <option value="all">תמהיל מלא</option>
            {tracks.map((track, index) => <option key={index} value={index}>{index + 1}. {trackTypes[track.type]}</option>)}
          </select>
        </label>
        <details className="schedule-picker">
          <summary>יתרת קרן לתאריך</summary>
          <div className="mix-fields schedule-picker">
            <label className="calc-field">תאריך תשלום ראשון
              <input type="date" value={firstPayment} onChange={event => setFirstPayment(event.target.value)} />
            </label>
            <label className="calc-field">תאריך לבדיקת יתרה
              <input type="date" value={balanceDate} onChange={event => setBalanceDate(event.target.value)} />
            </label>
          </div>
          {datedBalance && <p className="schedule-picker" role="status">
            יתרת קרן {payment(datedBalance.balance)} · אחרי {datedBalance.paymentsMade} תשלומים לפי הלוח.
          </p>}
          <p className="schedule-picker">היתרה מחושבת לפי התשלום האחרון עד לתאריך. אם יום התשלום אינו קיים בחודש, משתמשים ביום האחרון באותו חודש.</p>
        </details>
        <div className="schedule-scroll" tabIndex={0} role="region" aria-label="לוח סילוקין חודשי">
          <table className="schedule-table">
            <thead><tr>{['חודש', 'תשלום', 'קרן ששולמה', 'ריבית ששולמה', 'ריבית שנצברה', 'הצמדה', 'יתרה'].map(label =>
              <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{rows.map(row => <tr key={row.month}>
              <th scope="row">{row.month}</th>
              {[row.payment, row.principal, row.interest, row.accruedInterest, row.index, row.balance].map((value, index) =>
                <td key={index}>{payment(value)}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
