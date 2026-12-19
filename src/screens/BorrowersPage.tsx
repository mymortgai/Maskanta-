import { useState, type ReactNode } from 'react'
import { Briefcase, Cake, IdCard, Mail, MapPin, MessageCircle, Pencil, Phone } from 'lucide-react'
import { employmentLabels, localDate, whatsappLink, yearsSince, type Borrower, type Client, type Employment } from '../storage/crm'

const dateLabel = (date?: string) => date ? date.split('-').reverse().join('.') : ''
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('')
const need = <small className="field-need">נדרש</small>
const optional = <small>רשות</small>

/** The first borrower's name and phone are the case's, unless the case was given its own. */
export function primaryLinks(form: Client) {
  const first = form.borrowers[0]
  return {
    name: !first.name.trim() || first.name.trim() === form.name.trim(),
    phone: !first.phone?.trim() || first.phone.trim() === form.phone.trim(),
  }
}

function Row({ icon, label, value, missing, children }: {
  icon: ReactNode; label: string; value?: ReactNode; missing?: 'need' | 'optional'; children?: ReactNode
}) {
  return <div className="person-row">
    <span className="person-row-icon" aria-hidden="true">{icon}</span>
    <dt>{label}</dt>
    <dd>{value || (missing === 'need' ? <span className="person-missing">חסר</span> : <span className="quiet-text">—</span>)}</dd>
    {children}
  </div>
}

/** The borrowers as cards to read: who they are and how to reach them. */
export function BorrowersView({ client, onEdit }: { client: Client; onEdit: () => void }) {
  return <>
    {client.borrowers.map((borrower, index) => {
      const name = (index === 0 ? borrower.name.trim() || client.name : borrower.name.trim()) || `לווה ${index + 1}`
      const phone = (index === 0 ? borrower.phone?.trim() || client.phone : borrower.phone?.trim()) ?? ''
      const whatsapp = whatsappLink(phone)
      const age = yearsSince(borrower.birthDate)
      return <section className="panel person-card" key={index} aria-label={`לווה ${index + 1}`}>
        <header className="person-head">
          <span className="person-avatar" aria-hidden="true">{initials(name)}</span>
          <span className="person-title">
            <strong>{name}</strong>
            <small>לווה {index + 1}{age !== undefined && <> · גיל <bdi>{age}</bdi></>}</small>
          </span>
          {index === 0 && <button type="button" className="pill secondary-action person-edit" onClick={onEdit}>
            <Pencil size={15} aria-hidden="true" />עריכה</button>}
        </header>
        <dl className="person-rows">
          <Row icon={<IdCard size={17} />} label="מספר זהות"
            value={borrower.identityNumber && <bdi>•••••{borrower.identityNumber.slice(-4)}</bdi>} />
          <Row icon={<Cake size={17} />} label="תאריך לידה" missing="need"
            value={borrower.birthDate && <bdi>{dateLabel(borrower.birthDate)}</bdi>} />
          <Row icon={<Phone size={17} />} label="טלפון" missing={index === 0 ? 'need' : 'optional'}
            value={phone && <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} dir="ltr">{phone}</a>}>
            {whatsapp && <a className="icon-button person-action" href={whatsapp} target="_blank" rel="noreferrer"
              aria-label={`וואטסאפ אל ${name}`}><MessageCircle size={17} /></a>}
          </Row>
          <Row icon={<Mail size={17} />} label="דוא״ל" value={borrower.email && <a href={`mailto:${borrower.email}`} dir="ltr">{borrower.email}</a>} />
          <Row icon={<MapPin size={17} />} label="כתובת" value={borrower.address} />
          <Row icon={<Briefcase size={17} />} label="תעסוקה" value={<span className="person-work">
            <span>{[employmentLabels[borrower.employment], borrower.jobTitle?.trim()].filter(Boolean).join(' · ')}</span>
            {(borrower.employer?.trim() || borrower.employmentStart) && <small>
              {borrower.employer?.trim()}{borrower.employer?.trim() && borrower.employmentStart && ' · '}
              {borrower.employmentStart && <>מתאריך <bdi>{dateLabel(borrower.employmentStart)}</bdi></>}</small>}
          </span>} />
        </dl>
      </section>
    })}
  </>
}

/** One borrower's details to edit: personal, contact, then employment. */
export function BorrowerEditFields({ form, index, canEditIdentity, onBorrower, onCase }: {
  form: Client
  index: number
  canEditIdentity: boolean
  onBorrower: (change: Partial<Borrower>) => void
  onCase: (change: Partial<Client>) => void
}) {
  const borrower = form.borrowers[index]
  const [identityVisible, setIdentityVisible] = useState(false)
  const age = yearsSince(borrower.birthDate)
  const links = index === 0 ? primaryLinks(form) : undefined
  const name = links?.name ? form.name : borrower.name
  const phone = links?.phone ? form.phone : borrower.phone ?? ''
  const setName = (value: string) => links?.name ? onCase({ name: value, borrowers: form.borrowers.map((item, position) =>
    position === 0 ? { ...item, name: value } : item) }) : onBorrower({ name: value })
  const setPhone = (value: string) => links?.phone ? onCase({ phone: value, borrowers: form.borrowers.map((item, position) =>
    position === 0 ? { ...item, phone: value } : item) }) : onBorrower({ phone: value })
  return <>
    {links && !links.name && <label className="calc-field"><span>שם התיק {optional}</span>
      <input value={form.name} maxLength={80} required onChange={event => onCase({ name: event.target.value })} /></label>}
    <h3 className="person-group">פרטים אישיים</h3>
    <div className="mix-fields">
      <label className="calc-field"><span>שם {need}</span>
        <input value={name} maxLength={80} required={index === 0} onChange={event => setName(event.target.value)} /></label>
      <label className="calc-field"><span>תאריך לידה {need}{age !== undefined && <small className="field-note"> · גיל <bdi>{age}</bdi></small>}</span>
        <input type="date" max={localDate()} value={borrower.birthDate ?? ''}
          onChange={event => onBorrower({ birthDate: event.target.value || undefined })} />
      </label>
    </div>
    <div className="calc-form application-identity">
      {canEditIdentity ? <>
        {identityVisible ? <label className="calc-field">מספר תעודת זהות
          <input value={borrower.identityNumber ?? ''} inputMode="numeric" autoComplete="off" dir="ltr" maxLength={9}
            onChange={event => onBorrower({ identityNumber: event.target.value.replace(/\D/g, '').slice(0, 9) || undefined })} />
        </label> : <p>מספר תעודת זהות {borrower.identityNumber
          ? <bdi>•••••{borrower.identityNumber.slice(-4)}</bdi> : 'טרם הוזן'}</p>}
        <button type="button" className="pill secondary-action" onClick={() => setIdentityVisible(!identityVisible)}>
          {identityVisible ? 'הסתרת מספר זהות' : 'הצגה או עריכה של מספר זהות'}
        </button>
      </> : <p className="financing-hint">להזנת מספר זהות יש לפתוח את הכספת עם קוד בן 12 תווים לפחות.</p>}
    </div>
    <h3 className="person-group">פרטי קשר</h3>
    <div className="mix-fields">
      <label className="calc-field"><span>טלפון {index === 0 ? need : optional}</span>
        <input type="tel" inputMode="tel" dir="ltr" value={phone} maxLength={30} onChange={event => setPhone(event.target.value)} /></label>
      <label className="calc-field"><span>דוא״ל {optional}</span>
        <input type="email" inputMode="email" dir="ltr" value={borrower.email ?? ''} maxLength={120}
          onChange={event => onBorrower({ email: event.target.value })} /></label>
      <label className="calc-field person-wide"><span>כתובת מגורים {optional}</span>
        <input value={borrower.address ?? ''} maxLength={160} onChange={event => onBorrower({ address: event.target.value })} /></label>
    </div>
    <h3 className="person-group">תעסוקה</h3>
    <EmploymentFields borrower={borrower} onChange={onBorrower} />
  </>
}

/** Where the borrower works. */
export function EmploymentFields({ borrower, onChange }: { borrower: Borrower; onChange: (change: Partial<Borrower>) => void }) {
  return <div className="mix-fields">
    <label className="calc-field">תעסוקה
      <select value={borrower.employment} onChange={event => onChange({ employment: event.target.value as Employment })}>
        {(Object.keys(employmentLabels) as Employment[]).map(item => <option key={item} value={item}>{employmentLabels[item]}</option>)}
      </select>
    </label>
    <label className="calc-field">מקום עבודה<input value={borrower.employer ?? ''} maxLength={100} onChange={event => onChange({ employer: event.target.value })} /></label>
    <label className="calc-field">תפקיד<input value={borrower.jobTitle ?? ''} maxLength={100} onChange={event => onChange({ jobTitle: event.target.value })} /></label>
    <label className="calc-field">תאריך תחילת עבודה
      <input type="date" value={borrower.employmentStart ?? ''} onChange={event => onChange({ employmentStart: event.target.value || undefined })} />
    </label>
  </div>
}
