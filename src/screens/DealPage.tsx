import { Building2, CircleAlert, Home, Landmark, MapPin, Pencil, Target } from 'lucide-react'
import { localDate, purchaseTypeLabels, type Client } from '../storage/crm'
import { dealTypes } from '../storage/preferences'
import { useBankData } from '../storage/BankData'
import { feasibility } from '../calculations/clientInput'
import { formatMoney } from '../calculations/display'
import { purchaseKindOf } from './ApplicationEditor'

const cash = (value: string | undefined) => {
  const number = Number(value)
  return value?.trim() && Number.isFinite(number) ? formatMoney(Math.round(number), 0) : ''
}

/** The deal as a card to read: the amounts, how much is financed against the limit, and the property. */
export function DealView({ client, target, onEdit }: { client: Client; target?: number; onEdit: () => void }) {
  const { limits } = useBankData()
  const application = client.application ?? {}
  const result = feasibility(client, limits, target, localDate())
  const price = Number(client.price) || 0
  const loan = Number(client.loan) || 0
  const equity = Number(application.equity) || 0
  const gap = price && loan ? price - loan : undefined
  const short = gap !== undefined && application.equity?.trim() && equity < gap
  const fill = result.ltv !== undefined && result.ltvLimit ? Math.min(100, result.ltv / result.ltvLimit * 100) : undefined
  const rows = [
    { icon: <Home size={17} />, label: 'סוג הנכס', value: application.propertyType && dealTypes[application.propertyType], need: true },
    { icon: <Landmark size={17} />, label: 'שווי מוכר לבנק', value: cash(client.recognizedValue) },
    { icon: <Target size={17} />, label: 'מטרת ההלוואה', value: application.purpose?.trim() },
    { icon: <Building2 size={17} />, label: 'סוג עסקה', value: (() => { const kind = purchaseKindOf(application); return kind ? purchaseTypeLabels[kind] : application.dealType?.trim() })() },
    { icon: <MapPin size={17} />, label: 'מיקום הנכס', value: application.propertyLocation?.trim() },
  ]
  return <section className="panel person-card deal-card" aria-label="עסקה ונכס">
    <header className="person-head deal-head">
      <span className="person-title"><strong>העסקה</strong>
        <small>{application.propertyType ? dealTypes[application.propertyType] : 'סוג הנכס לא נבחר'}
          {application.propertyLocation?.trim() && <> · {application.propertyLocation}</>}</small></span>
      <button type="button" className="pill secondary-action person-edit" onClick={onEdit}><Pencil size={15} aria-hidden="true" />עריכה</button>
    </header>
    <dl className="deal-amounts">
      <div><dt>מחיר הרכישה</dt><dd><bdi>{cash(client.price) || '—'}</bdi></dd></div>
      <div><dt>סכום ההלוואה</dt><dd><bdi>{cash(client.loan) || '—'}</bdi></dd></div>
      <div><dt>הון עצמי</dt><dd><bdi>{cash(application.equity) || '—'}</bdi></dd></div>
    </dl>
    {result.ltv !== undefined && <div className={`deal-ltv${result.ltvOver ? ' over' : ''}`}>
      <p><span>שיעור מימון{client.recognizedValue?.trim() ? ' לפי שווי מוכר' : ''}</span>
        <strong><bdi>{result.ltv.toFixed(1)}%</bdi>{result.ltvLimit !== undefined && <small> מתוך <bdi>{result.ltvLimit}%</bdi></small>}</strong></p>
      {fill !== undefined && <div className="deal-ltv-bar" role="img" aria-label={`${result.ltv.toFixed(1)}% מתוך ${result.ltvLimit}%`}>
        <span style={{ width: `${fill}%` }} /></div>}
    </div>}
    {short && <p className="deal-note"><CircleAlert size={16} aria-hidden="true" />
      ההון העצמי קטן מההפרש בין המחיר להלוואה (<bdi>{formatMoney(gap ?? 0, 0)}</bdi>).</p>}
    <dl className="person-rows">
      {rows.map(row => <div className="person-row" key={row.label}>
        <span className="person-row-icon" aria-hidden="true">{row.icon}</span>
        <dt>{row.label}</dt>
        <dd>{row.value || (row.need ? <span className="person-missing">חסר</span> : <span className="quiet-text">—</span>)}</dd>
      </div>)}
    </dl>
  </section>
}
