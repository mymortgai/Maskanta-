import { CircleAlert, CircleCheck, Pencil } from 'lucide-react'
import { submissionReadiness } from '../calculations/submissionReadiness'
import { formatMoney } from '../calculations/display'
import { localDate, purchaseTypeLabels, type Client } from '../storage/crm'
import { dayLabel } from './crmShared'

// Whether the case has what the banks need, shown above the submit button.
export function SubmissionReadiness({ client, hasRequestedMix, mixToChoose = false }: { client: Client; hasRequestedMix: boolean; mixToChoose?: boolean }) {
  const ready = submissionReadiness(client, hasRequestedMix, localDate(), mixToChoose)
  const { submission } = ready
  const property = [submission.block && `גוש ${submission.block}`, submission.parcel && `חלקה ${submission.parcel}`,
    submission.subParcel && `תת־חלקה ${submission.subParcel}`, submission.rooms && `${submission.rooms} חדרים`,
    submission.area && `${submission.area} מ״ר`].filter(Boolean).join(' · ')
  return (
    <section className="panel feasibility-check" aria-labelledby={`submission-${client.id}`}>
      <div className="section-heading"><h2 id={`submission-${client.id}`}>מוכנות להגשה</h2>
        <a href={`#client/${client.id}/data`}><Pencil size={15} aria-hidden="true" /> עריכה בנתונים</a>
      </div>
      <ul className="feasibility-notes">
        {property && <li><span>{property}</span></li>}
        {submission.purchaseType && <li><span>סוג הרכישה: {purchaseTypeLabels[submission.purchaseType]}</span></li>}
        {submission.contractDate && <li><span>חתימת החוזה: <bdi>{dayLabel(submission.contractDate, { dateStyle: 'long' })}</bdi></span></li>}
        {(submission.payments?.length ?? 0) > 0 && <li><span>{submission.payments!.length === 1 ? 'תשלום אחד' : `${submission.payments!.length} תשלומים`} למוכר, סך <bdi>{formatMoney(ready.scheduled, 0)}</bdi>
          {ready.nextPayment && <> · הבא ב־<bdi>{dayLabel(ready.nextPayment, { dateStyle: 'long' })}</bdi></>}</span></li>}
        {submission.lawyer?.name && <li><span>עו״ד {submission.lawyer.name}{submission.lawyer.phone && <> · <bdi>{submission.lawyer.phone}</bdi></>}</span></li>}
        {submission.homeBank && <li><span>החשבון מתנהל ב{submission.homeBank}</span></li>}
        {submission.targetBanks?.length ? <li><span>להגשה: {submission.targetBanks.join(', ')}</span></li> : null}
        {ready.documents.total > 0 && <li><span>מסמכים: <bdi>{ready.documents.received}</bdi> מתוך <bdi>{ready.documents.total}</bdi> התקבלו</span></li>}
        {ready.scheduleMismatch && <li className="feasibility-warn"><CircleAlert size={17} aria-hidden="true" />
          <span>סך התשלומים למוכר שונה ממחיר הרכישה, <bdi>{formatMoney(ready.price ?? 0, 0)}</bdi>.</span></li>}
        {ready.missing.length === 0 && <li className="feasibility-ok"><CircleCheck size={17} aria-hidden="true" /><span>התיק מוכן להגשה.</span></li>}
      </ul>
      {ready.missing.length > 0 && <p className="financing-hint">חסר להגשה: {ready.missing.join(', ')}.</p>}
    </section>
  )
}
