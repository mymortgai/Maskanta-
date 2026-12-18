import { useEffect, useState } from 'react'
import { ArrowRight, Printer } from 'lucide-react'
import type { Vault } from '../storage/useVault'
import { formatMoney } from '../calculations/display'
import { caseReport, type ReportColumn } from '../calculations/report'
import { crmOf, dayLabel, Locked } from './crmShared'
import { caseMixes, mixName, requestedMix } from '../storage/crm'
import { summarizeMix } from '../calculations/mixInput'
import { useBankData } from '../storage/BankData'
import { MixCompareView } from './MixCompareView'

const percent = (value: number) => `${value.toLocaleString('he-IL', { maximumFractionDigits: 2 })}%`
const money = (value: number) => formatMoney(value, 0)
const metrics = [
  ['החזר חודשי ראשון', 'first'], ['החזר חודשי מרבי', 'peak'], ['סך תשלומים', 'total'], ['סך ריבית והצמדה', 'interest'], ['החזר לכל ₪', 'perShekel'],
] as const

// A printable report for the client: the advisor's details, the requested mix and the offers.
// Saving it as PDF goes through the browser's print dialog, so nothing leaves the device.
export function Report({ vault, clientId }: { vault: Vault; clientId: string }) {
  const crm = crmOf(vault)
  const client = crm?.clients.find(item => item.id === clientId)
  const [note, setNote] = useState('')
  const [showOffers, setShowOffers] = useState(true)
  const [showMixes, setShowMixes] = useState(true)
  const { limits } = useBankData()

  useEffect(() => {
    if (!client) return
    const previous = document.title
    document.title = `דוח משכנתא · ${client.name}`
    return () => { document.title = previous }
  }, [client])

  const back = <a className="back" href={`#client/${clientId}/offers`}><ArrowRight size={17} aria-hidden="true" /> לתיק הלקוח</a>
  if (!crm) return <>{back}<h1>דוח ללקוח</h1><Locked vault={vault} /></>
  if (!client) return <>{back}<h1>דוח ללקוח</h1><p className="panel quiet">התיק לא נמצא.</p></>
  const report = caseReport(client, crm)
  const profile = vault.data?.workspace?.profile
  const today = new Date().toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })
  const empty = !report.requested && report.offers.length === 0
  const mixes = caseMixes(crm, client.id).map((item, index) => ({ id: item.id, name: mixName(item, index), mix: item.mix }))
  const comparable = mixes.filter(item => item.mix && summarizeMix(item.mix)).length > 1

  return (
    <>
      <div className="no-print">
        {back}
        <header className="page-header">
          <h1>דוח ללקוח</h1>
          <p>בהדפסה בוחרים „שמירה כ־PDF”, ואת הקובץ שולחים ללקוח בוואטסאפ או במייל. הדוח לא נשמר באפליקציה.</p>
        </header>
        <section className="panel calc-form report-options">
          <label className="calc-field">הערה ללקוח (רשות)
            <textarea value={note} maxLength={1200} rows={3} onChange={event => setNote(event.target.value)} />
          </label>
          {comparable && <label className="mix-check">
            <input type="checkbox" checked={showMixes} onChange={event => setShowMixes(event.target.checked)} />השוואת תמהילים
          </label>}
          {report.offers.length > 0 && <label className="mix-check">
            <input type="checkbox" checked={showOffers} onChange={event => setShowOffers(event.target.checked)} />השוואת הצעות הבנקים
          </label>}
          {!profile?.name && <p className="financing-hint">אפשר להוסיף שם, טלפון ולוגו בהגדרות ← פרופיל יועץ.</p>}
          <button type="button" className="calculate-button" disabled={empty} onClick={() => window.print()}>
            <Printer size={18} aria-hidden="true" /> הדפסה / שמירה כ־PDF
          </button>
          {empty && <p className="calc-warning">אין עדיין תמהיל שלם או הצעה שהתקבלה. בנה תמהיל בתיק ובחר אותו להגשה.</p>}
        </section>
        <h2 className="report-preview-title">תצוגה מקדימה</h2>
      </div>
      <article className="report-sheet" aria-label="הדוח">
        <header className="report-head">
          <div>
            <p className="report-kind">סיכום תמהיל משכנתא</p>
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

        {(client.price || client.recognizedValue || client.loan) && <section>
          <h3>נתוני העסקה</h3>
          <dl className="report-facts">
            {client.price && <div><dt>מחיר הרכישה</dt><dd><bdi>{money(Number(client.price))}</bdi></dd></div>}
            {client.recognizedValue && <div><dt>שווי מוכר לבנק</dt><dd><bdi>{money(Number(client.recognizedValue))}</bdi></dd></div>}
            {client.loan && <div><dt>סכום ההלוואה</dt><dd><bdi>{money(Number(client.loan))}</bdi></dd></div>}
            {report.ltv !== undefined && <div><dt>{client.recognizedValue ? 'שיעור מימון' : 'שיעור מימון משוער לפי מחיר הרכישה'}</dt><dd><bdi>{percent(report.ltv)}</bdi></dd></div>}
          </dl>
        </section>}

        {report.requested && <section>
          <h3>התמהיל שהוגש לבנקים</h3>
          <table className="report-table">
            <thead><tr><th scope="col">מסלול</th><th scope="col">סכום</th><th scope="col">חלק</th><th scope="col">ריבית</th><th scope="col">תקופה</th><th scope="col">החזר</th></tr></thead>
            <tbody>{report.requested.tracks.map((track, index) => <tr key={index}>
              <th scope="row">{track.type}</th><td><bdi>{money(track.amount)}</bdi></td><td><bdi>{percent(track.share)}</bdi></td>
              <td><bdi>{percent(track.rate)}</bdi></td><td><bdi>{track.months / 12 % 1 ? `${track.months} ח׳` : `${track.months / 12} שנים`}</bdi></td><td>{track.repayment}</td>
            </tr>)}</tbody>
          </table>
          <dl className="report-facts">
            <div><dt>החזר חודשי ראשון</dt><dd><bdi>{money(report.requested.summary.first)}</bdi></dd></div>
            <div><dt>החזר חודשי מרבי</dt><dd><bdi>{money(report.requested.summary.peak)}</bdi></dd></div>
            <div><dt>סך תשלומים</dt><dd><bdi>{money(report.requested.summary.total)}</bdi></dd></div>
          </dl>
        </section>}

        {comparable && showMixes && <section className="report-mixes">
          <h3>השוואת תמהילים</h3>
          <MixCompareView client={client} mixes={mixes} selectedId={requestedMix(crm, client.id)?.id}
            limits={limits} target={vault.data?.preferences?.target} />
        </section>}

        {report.chosen && <section className="report-chosen">
          <h3>ההצעה שנבחרה · {report.chosen.column.bank}</h3>
          {report.chosen.column.reason && <p>{report.chosen.column.reason}</p>}
          <dl className="report-facts">
            <div><dt>החזר חודשי ראשון</dt><dd><bdi>{money(report.chosen.column.summary.first)}</bdi></dd></div>
            <div><dt>החזר חודשי מרבי</dt><dd><bdi>{money(report.chosen.column.summary.peak)}</bdi></dd></div>
            <div><dt>סך תשלומים</dt><dd><bdi>{money(report.chosen.column.summary.total)}</bdi></dd></div>
            {report.chosen.savings?.fromFirst !== undefined && <div><dt>חיסכון במשא ומתן מול הבנק</dt>
              <dd><bdi>{money(report.chosen.savings.fromFirst)}</bdi></dd></div>}
            {report.chosen.savings?.fromCostliest && <div><dt>חיסכון לעומת ההצעה של {report.chosen.savings.fromCostliest.bank}</dt>
              <dd><bdi>{money(report.chosen.savings.fromCostliest.amount)}</bdi></dd></div>}
          </dl>
          {(report.chosen.savings?.fromFirst !== undefined || report.chosen.savings?.fromCostliest) &&
            <p className="report-small">החיסכון מחושב לפי סך התשלומים לאורך כל תקופת ההלוואה, בתרחיש הבסיס.</p>}
        </section>}

        {showOffers && report.offers.length > 0 && <Offers offers={report.offers} rates={report.rates} />}

        {note.trim() && <section><h3>הערות</h3><p className="report-note">{note.trim()}</p></section>}

        <footer className="report-foot">
          <p>החישוב הוא סימולציה בתרחיש בסיס{report.requested ? ` (מדד שנתי ${percent(report.requested.index)}, ריביות ללא שינוי)` : ''}{report.offers.some(offer => offer.extra !== undefined) ? '. העלות הכוללת כוללת את העמלות והביטוחים שהוזנו' : ', לפני עמלות וביטוחים'}. הוא אינו הצעה או אישור בנקאי, והתנאים הסופיים נקבעים בבנק.</p>
        </footer>
      </article>
    </>
  )
}

const rateText = (cell?: { rate: number; margin?: number }) => !cell || !Number.isFinite(cell.rate) ? '—'
  : `${percent(Number(cell.rate.toFixed(2)))}${cell.margin !== undefined ? ` (P${cell.margin >= 0 ? '+' : '−'}${Math.abs(cell.margin).toFixed(2)})` : ''}`

function Offers({ offers, rates }: { offers: ReportColumn[]; rates?: ReturnType<typeof caseReport>['rates'] }) {
  const lowest = (value: (offer: ReportColumn) => number | undefined) => {
    const known = offers.map(value).filter((item): item is number => item !== undefined)
    return known.length > 1 ? Math.min(...known) : undefined
  }
  const row = (label: string, value: (offer: ReportColumn) => number | undefined) => {
    const best = lowest(value)
    return <tr><th scope="row">{label}</th>{offers.map(offer => {
      const result = value(offer)
      return <td key={offer.id} className={result !== undefined && result === best ? 'best' : undefined}><bdi>{result === undefined ? '—' : money(result)}</bdi></td>
    })}</tr>
  }
  return (
    <section>
      <h3>השוואת הצעות הבנקים</h3>
      <table className="report-table">
        <thead><tr><th scope="col">נתון</th>{offers.map(offer => <th scope="col" key={offer.id}>{offer.bank}{offer.chosen && ' ✓'}</th>)}</tr></thead>
        <tbody>
          {metrics.map(([label, key]) => {
            const best = Math.min(...offers.map(offer => offer.summary[key]))
            return <tr key={key}><th scope="row">{label}</th>{offers.map(offer => (
              <td key={offer.id} className={offers.length > 1 && offer.summary[key] === best ? 'best' : undefined}>
                <bdi>{key === 'perShekel' ? offer.summary[key].toFixed(2) : money(offer.summary[key])}</bdi>
              </td>
            ))}</tr>
          })}
          {row('החזר מרבי בתרחיש קיצון', offer => offer.stressPeak)}
          {offers.some(offer => offer.extra !== undefined) && <>
            {row('עמלות וביטוחים', offer => offer.extra)}
            {row('עלות כוללת', offer => offer.totalCost)}
          </>}
          {offers.some(offer => offer.validUntil) && <tr><th scope="row">בתוקף עד</th>{offers.map(offer => (
            <td key={offer.id}>{offer.validUntil ? dayLabel(offer.validUntil, { day: 'numeric', month: 'numeric', year: '2-digit' }) : '—'}</td>
          ))}</tr>}
        </tbody>
      </table>
      {offers.some(offer => offer.chosen) && <p className="report-small">✓ ההצעה שנבחרה.</p>}
      <p className="report-small">תרחיש קיצון: פריים עולה ב־2% ומדד 3% בשנה, מהשנה השנייה.</p>
      {rates && <>
        <h3>ריביות לפי מסלול</h3>
        <table className="report-table">
          <thead><tr><th scope="col">מסלול</th>{rates.columns.map(column => <th scope="col" key={column.id}>{column.bank}</th>)}</tr></thead>
          <tbody>{rates.rows.map(item => <tr key={item.key}><th scope="row">{item.label}</th>{item.cells.map((cell, index) => (
            <td key={rates.columns[index].id} className={!rates.columns[index].requested && cell && cell.rate === item.best ? 'best' : undefined}>
              <bdi>{rateText(cell)}</bdi></td>
          ))}</tr>)}</tbody>
        </table>
      </>}
      {offers.some(offer => offer.conditions) && <>
        <h3>תנאי הבנקים</h3>
        <ul className="report-list">{offers.filter(offer => offer.conditions).map(offer => <li key={offer.id}><strong>{offer.bank}:</strong> {offer.conditions}</li>)}</ul>
      </>}
    </section>
  )
}
