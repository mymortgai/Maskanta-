import { formatMoney } from '../calculations/display'
import { trackTypes, type Track } from '../calculations/schedule'
import { AdvisorReportBrand } from './AdvisorReportBrand'
import type { Alternative, MixOutput } from './MixResults'

const percent = new Intl.NumberFormat('he-IL', { style: 'percent', maximumFractionDigits: 3 })
const repaymentLabels = { annuity: 'שפיצר', equal: 'קרן שווה', balloon: 'בלון' }
const graceLabels = { none: '—', interest: 'חלקי', full: 'מלא' }

export function MixPrintReport({ output, tracks, total, alternatives, annualIndex, digits, profile }: {
  output: MixOutput; tracks: Track[]; total: number; alternatives: Alternative[]; annualIndex: number
  digits?: 0 | 2; profile?: { phone?: string; email?: string }
}) {
  const money = (value: number) => <bdi>{formatMoney(value, digits)}</bdi>
  return <article className="report-sheet mix-print-report" aria-label="סיכום תמהיל להדפסה">
    <table className="application-print-page" role="presentation">
      <thead><tr><td><AdvisorReportBrand phone={profile?.phone} email={profile?.email} /></td></tr></thead>
      <tbody><tr><td>
        <header className="application-masthead">
          <h2>סיכום תמהיל משכנתא</h2>
          <p>{new Intl.DateTimeFormat('he-IL', { dateStyle: 'long' }).format(new Date())}</p>
        </header>
        <section className="mix-print-section">
          <h3>נתוני מימון · תרחיש בסיס</h3>
          <dl className="report-facts">
            {([
              ['סכום ההלוואה', total], ['החזר חודשי ראשון', output.first], ['החזר חודשי מרבי', output.peak],
              ['סך תשלומים', output.total], ['סך ריבית', output.interest], ['שינוי קרן מהצמדה', output.index],
            ] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money(value)}</dd></div>)}
          </dl>
          <p className="report-small">מדד שנתי בבסיס <bdi>{percent.format(annualIndex / 100)}</bdi></p>
        </section>
        <section className="mix-print-section">
          <h3>חלוקת ההלוואה</h3>
          <table className="report-table">
            <thead><tr>{['מסלול', 'סכום וחלק יחסי', 'ריבית שנתית', 'חודשים', 'שיטת החזר', 'גרייס'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{tracks.map((track, index) => <tr key={index}>
              <th scope="row">{index + 1}. {trackTypes[track.type]}</th>
              <td>{money(track.amount)} · <bdi>{percent.format(track.amount / total)}</bdi></td>
              <td><bdi>{percent.format(track.annualRate / 100)}</bdi></td><td>{track.months}</td>
              <td>{repaymentLabels[track.repayment]}</td>
              <td>{track.grace === 'none' ? '—' : `${graceLabels[track.grace]} · ${track.graceMonths} חודשים`}</td>
            </tr>)}</tbody>
          </table>
        </section>
        {alternatives.length > 0 && <section className="mix-print-section">
          <h3>תרחישי שינוי</h3>
          <table className="report-table">
            <thead><tr><th scope="col">תרחיש</th><th scope="col">החזר מרבי</th><th scope="col">סך תשלומים</th></tr></thead>
            <tbody>{alternatives.map(({ label, mix }) => <tr key={label}>
              <th scope="row">{label}</th><td>{money(mix.peak)}</td><td>{money(mix.total)}</td>
            </tr>)}</tbody>
          </table>
        </section>}
        <footer className="report-foot">הנתונים מבוססים על הנחות החישוב ולפני עמלות וביטוח. התוצאות הן סימולציה ואינן אישור בנקאי.</footer>
      </td></tr></tbody>
    </table>
    <table className="report-table mix-print-schedule" aria-label="לוח סילוקין חודשי · תרחיש בסיס">
      <thead>
        <tr className="mix-print-schedule-brand"><td colSpan={7}>
          <AdvisorReportBrand phone={profile?.phone} email={profile?.email} />
          <h3>לוח סילוקין חודשי · תרחיש בסיס</h3>
        </td></tr>
        <tr>{['חודש', 'תשלום', 'קרן ששולמה', 'ריבית ששולמה', 'ריבית שנצברה', 'הצמדה', 'יתרה'].map(label =>
          <th key={label} scope="col">{label}</th>)}</tr>
      </thead>
      <tbody>{output.rows.map(row => <tr key={row.month}>
        <th scope="row">{row.month}</th>
        {[row.payment, row.principal, row.interest, row.accruedInterest, row.index, row.balance].map((value, index) =>
          <td key={index}>{money(value)}</td>)}
      </tr>)}</tbody>
    </table>
  </article>
}
