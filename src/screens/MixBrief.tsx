import { CircleAlert, Pencil } from 'lucide-react'
import { mixBrief } from '../calculations/mixBrief'
import { formatMoney } from '../calculations/display'
import { expectedChangeLabels, localDate, riskLabels, type Client, type Proposal } from '../storage/crm'
import { useBankData } from '../storage/BankData'

const cash = (value?: number) => value === undefined ? '—' : formatMoney(Math.round(value), 0)

// The client's wishes for the mix next to what the case allows and what the requested mix gives.
export function MixBrief({ client, mix, target }: { client: Client; mix?: Proposal['mix']; target?: number }) {
  const { limits } = useBankData()
  const brief = mixBrief(client, mix, limits, target, localDate())
  const { preferences } = brief
  const refinance = preferences.refinance?.tracks.reduce((sum, track) => sum + (Number(track.balance) || 0), 0)
  return (
    <section className="panel feasibility-check" aria-labelledby={`mix-brief-${client.id}`}>
      <div className="section-heading"><h2 id={`mix-brief-${client.id}`}>העדפות הלקוח לתמהיל</h2>
        <a href={`#client/${client.id}/data`}><Pencil size={15} aria-hidden="true" /> עריכה בנתונים</a>
      </div>
      <dl className="case-facts application-totals">
        <div><dt>החזר רצוי</dt><dd><bdi>{brief.desired === undefined ? '—' : cash(brief.desired)}</bdi></dd></div>
        <div><dt>החזר מקסימלי של הלקוח</dt><dd><bdi>{brief.ceiling === undefined ? '—' : cash(brief.ceiling)}</bdi></dd></div>
        <div><dt>החזר מרבי לפי ההכנסה</dt><dd><bdi>{cash(brief.allowed)}</bdi></dd></div>
        <div><dt>החזר ראשון בתמהיל המבוקש</dt><dd><bdi>{cash(brief.first)}</bdi></dd></div>
      </dl>
      <ul className="feasibility-notes">
        {preferences.termYears && <li><span>תקופה רצויה: <bdi>{preferences.termYears}</bdi> שנים</span></li>}
        {preferences.risk && <li><span>{riskLabels[preferences.risk]}</span></li>}
        {preferences.avoidIndexed && <li><span>להימנע ממסלולים צמודי מדד</span></li>}
        {preferences.limitPrime && <li><span>פריים עד שליש מהתמהיל</span></li>}
        {preferences.changes?.length ? <li><span>שינויים צפויים: {preferences.changes.map(item => expectedChangeLabels[item]).join(', ')}
          {preferences.changeNotes && ` · ${preferences.changeNotes}`}</span></li> : null}
        {preferences.bridge && <li><span>הלוואת גישור: <bdi>{cash(Number(preferences.bridge.amount) || undefined)}</bdi>
          {preferences.bridge.months && <> ל־<bdi>{preferences.bridge.months}</bdi> חודשים</>}</span></li>}
        {preferences.refinance && <li><span>מחזור: {preferences.refinance.tracks.length === 1 ? 'מסלול אחד' : `${preferences.refinance.tracks.length} מסלולים`}, יתרה <bdi>{cash(refinance || undefined)}</bdi></span></li>}
        {brief.warnings.map(item => <li className="feasibility-warn" key={item}><CircleAlert size={17} aria-hidden="true" /><span>{item}</span></li>)}
      </ul>
      {brief.missing.length > 0 && <p className="financing-hint">חסר: {brief.missing.join(', ')}.</p>}
    </section>
  )
}
