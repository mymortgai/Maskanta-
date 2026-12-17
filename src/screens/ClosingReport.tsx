import { useEffect, useState } from 'react'
import { ArrowRight, Printer } from 'lucide-react'
import type { Vault } from '../storage/useVault'
import { formatMoney } from '../calculations/display'
import { reportTracks } from '../calculations/report'
import { summarizeMix } from '../calculations/mixInput'
import { offerColumns, offerSavings } from '../calculations/offerComparison'
import { appraisalCheck } from '../calculations/closing'
import { localDate } from '../storage/crm'
import { useBankData } from '../storage/BankData'
import { crmOf, dayLabel, Locked } from './crmShared'

const money = (value: number) => formatMoney(value, 0)
const percent = (value: number) => `${value.toLocaleString('he-IL', { maximumFractionDigits: 2 })}%`
const longDay = (date: string) => new Date(date + 'T12:00:00').toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

// The final-approval summary for the client: the bank and final tracks, the signing, insurance and payout.
// Saved as PDF through the browser's print dialog, so nothing leaves the device.
export function ClosingReport({ vault, clientId }: { vault: Vault; clientId: string }) {
  const crm = crmOf(vault)
  const client = crm?.clients.find(item => item.id === clientId)
  const { limits } = useBankData()
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!client) return
    const previous = document.title
    document.title = `סיכום אישור סופי · ${client.name}`
    return () => { document.title = previous }
  }, [client])

  const back = <a className="back" href={`#client/${clientId}/closing`}><ArrowRight size={17} aria-hidden="true" /> לתיק הלקוח</a>
  if (!crm) return <>{back}<h1>סיכום אישור סופי</h1><Locked vault={vault} /></>
  if (!client) return <>{back}<h1>סיכום אישור סופי</h1><p className="panel quiet">התיק לא נמצא.</p></>

  const offers = crm.proposals.filter(item => item.clientId === client.id && item.bank && (item.status === 'received' || item.status === 'chosen'))
  const chosen = offers.find(item => item.status === 'chosen')
  const summary = chosen?.mix && summarizeMix(chosen.mix)
  const tracks = chosen?.mix && summary ? reportTracks(chosen.mix) : undefined
  const savings = offerSavings(offerColumns(undefined, offers), chosen?.history)
  const closing = client.closing ?? {}
  const appraisal = closing.appraisal?.value ? appraisalCheck(client, closing.appraisal, limits, localDate()) : undefined
  const profile = vault.data?.workspace?.profile
  const today = new Date().toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })
  const bank = chosen?.bank ?? closing.approval?.bank
  const policies = ([['life', 'ביטוח חיים'], ['property', 'ביטוח מבנה']] as const).filter(([key]) => closing.insurance?.[key])
  const empty = !bank && !closing.signing && !closing.payout

  return (
    <>
      <div className="no-print">
        {back}
        <header className="page-header">
          <h1>סיכום אישור סופי</h1>
          <p>בהדפסה בוחרים „שמירה כ־PDF”, ואת הקובץ שולחים ללקוח. הדוח לא נשמר באפליקציה.</p>
        </header>
        <section className="panel calc-form report-options">
          <label className="calc-field">הערה ללקוח (רשות)
            <textarea value={note} maxLength={1200} rows={3} onChange={event => setNote(event.target.value)} />
          </label>
          <button type="button" className="calculate-button" disabled={empty} onClick={() => window.print()}>
            <Printer size={18} aria-hidden="true" /> הדפסה / שמירה כ־PDF
          </button>
          {empty && <p className="calc-warning">עדיין לא נבחר בנק ולא נרשמו פרטי אישור סופי.</p>}
        </section>
        <h2 className="report-preview-title">תצוגה מקדימה</h2>
      </div>
      <article className="report-sheet" aria-label="סיכום אישור סופי להדפסה">
        <header className="report-head">
          <div>
            <p className="report-kind">סיכום אישור סופי</p>
            <h2>{client.name}</h2>
            <p>{today}</p>
          </div>
          <div className="report-advisor">
            <img className={profile?.logo ? undefined : 'report-brand-logo'} src={profile?.logo || './logo.png'} alt="" />
            {profile?.name && <strong>{profile.name}</strong>}
            {profile?.phone && <bdi>{profile.phone}</bdi>}
            {profile?.email && <bdi>{profile.email}</bdi>}
          </div>
        </header>

        {bank && <section>
          <h3>המשכנתא · {bank}</h3>
          <dl className="report-facts">
            {closing.approval?.amount && <div><dt>סכום מאושר</dt><dd><bdi>{money(Number(closing.approval.amount))}</bdi></dd></div>}
            {closing.approval?.validUntil && <div><dt>האישור בתוקף עד</dt><dd>{dayLabel(closing.approval.validUntil)}</dd></div>}
            {summary && <>
              <div><dt>החזר חודשי ראשון</dt><dd><bdi>{money(summary.first)}</bdi></dd></div>
              <div><dt>החזר חודשי מרבי</dt><dd><bdi>{money(summary.peak)}</bdi></dd></div>
              <div><dt>סך תשלומים</dt><dd><bdi>{money(summary.total)}</bdi></dd></div>
            </>}
            {savings?.fromFirst !== undefined && <div><dt>חיסכון במשא ומתן מול הבנק</dt><dd><bdi>{money(savings.fromFirst)}</bdi></dd></div>}
          </dl>
          {tracks && <table className="report-table">
            <thead><tr><th scope="col">מסלול</th><th scope="col">סכום</th><th scope="col">ריבית</th><th scope="col">תקופה</th><th scope="col">החזר</th></tr></thead>
            <tbody>{tracks.map((track, index) => <tr key={index}>
              <th scope="row">{track.type}</th><td><bdi>{money(track.amount)}</bdi></td><td><bdi>{percent(track.rate)}</bdi></td>
              <td><bdi>{track.months / 12 % 1 ? `${track.months} ח׳` : `${track.months / 12} שנים`}</bdi></td><td>{track.repayment}</td>
            </tr>)}</tbody>
          </table>}
        </section>}

        {closing.appraisal?.value && <section>
          <h3>שמאות</h3>
          <dl className="report-facts">
            <div><dt>השווי שנקבע</dt><dd><bdi>{money(Number(closing.appraisal.value))}</bdi></dd></div>
            {appraisal?.ltv !== undefined && <div><dt>שיעור מימון</dt><dd><bdi>{percent(Number(appraisal.ltv.toFixed(2)))}</bdi></dd></div>}
          </dl>
        </section>}

        {closing.signing && <section>
          <h3>חתימות בבנק</h3>
          <dl className="report-facts">
            {closing.signing.date && <div><dt>מועד</dt><dd>{longDay(closing.signing.date)}{closing.signing.time && <>, <bdi>{closing.signing.time}</bdi></>}</dd></div>}
            {closing.signing.place && <div><dt>מקום</dt><dd>{closing.signing.place}</dd></div>}
          </dl>
          {closing.signing.bring && <>
            <p className="report-small">יש להביא:</p>
            <ul className="report-list">{closing.signing.bring.map(item => <li key={item}>{item}</li>)}</ul>
          </>}
        </section>}

        {policies.length > 0 && <section>
          <h3>ביטוחים</h3>
          <dl className="report-facts">{policies.map(([key, label]) => {
            const policy = closing.insurance![key]!
            return <div key={key}><dt>{label}{policy.company && ` · ${policy.company}`}</dt>
              <dd>{policy.premium && <><bdi>{money(Number(policy.premium))}</bdi> לחודש · </>}
                {key === 'property' && policy.viaBank ? 'דרך הבנק' : policy.pledged ? 'משועבד לבנק' : 'טרם שועבד'}</dd></div>
          })}</dl>
        </section>}

        {closing.payout && <section>
          <h3>העברת הכסף למוכר</h3>
          <table className="report-table">
            <thead><tr><th scope="col">פעימה</th><th scope="col">מועד</th><th scope="col">סכום</th><th scope="col">סטטוס</th></tr></thead>
            <tbody>{closing.payout.map((item, index) => <tr key={index}>
              <th scope="row">{index + 1}</th><td>{item.date ? dayLabel(item.date, { day: 'numeric', month: 'numeric', year: '2-digit' }) : '—'}</td>
              <td><bdi>{money(Number(item.amount) || 0)}</bdi></td><td>{item.done ? 'הועבר' : 'מתוכנן'}</td>
            </tr>)}</tbody>
          </table>
        </section>}

        {note.trim() && <section><h3>הערות</h3><p className="report-note">{note.trim()}</p></section>}

        <footer className="report-foot">
          <p>ההחזרים מחושבים בתרחיש בסיס לפי המסלולים שהוזנו. התנאים המחייבים הם אלה שבמסמכי ההלוואה של הבנק.</p>
        </footer>
      </article>
    </>
  )
}
