import { useState, type FormEvent } from 'react'
import { CalendarClock, CircleAlert, FileCheck, Paperclip, ShieldCheck, CircleCheck, MessageCircle, Pencil, Phone, Ruler, Stamp } from 'lucide-react'
import type { Vault } from '../storage/useVault'
import { addClosingDocuments, closingDocumentsTask, closingDocumentTitles, logged, localDate, saveAppraisal, saveApproval, saveInsurance, whatsappLink, type Appraisal, type Insurance, type Policy, type Client, type PrincipleApproval, type Proposal } from '../storage/crm'
import { useBankData } from '../storage/BankData'
import { appraisalCheck, approvalCheck, insuranceCheck } from '../calculations/closing'
import { formatMoney, groupDigits } from '../calculations/display'
import { summarizeMix } from '../calculations/mixInput'
import { dayLabel } from './crmShared'
import { caseAmountInput } from './ApplicationFields'

// The bank's approval in principle: when it was given, until when, for how much, and whether the bank changed the mix.
export function PrincipleApprovalCard({ vault, client, chosen }: { vault: Vault; client: Client; chosen?: Proposal }) {
  const approval = client.closing?.approval
  const offerAmount = chosen?.mix ? summarizeMix(chosen.mix)?.amount : undefined
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<PrincipleApproval>({})
  const check = approvalCheck(client, approval, offerAmount, localDate())
  const set = (change: Partial<PrincipleApproval>) => setForm(current => ({ ...current, ...change }))

  function open() {
    setForm(approval ?? {
      bank: chosen?.bank,
      amount: offerAmount !== undefined ? String(Math.round(offerAmount)) : client.loan || undefined,
      date: localDate(),
    })
    setEditing(true)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (await vault.crm(crm => saveApproval(crm, client.id, { ...form, changes: form.changed ? form.changes : undefined }))) setEditing(false)
  }

  if (editing) return (
    <form className="panel calc-form closing-card" onSubmit={save} aria-labelledby="principle-approval">
      <h2 id="principle-approval"><Stamp size={18} aria-hidden="true" />אישור עקרוני</h2>
      <div className="mix-fields">
        <label className="calc-field">בנק<input value={form.bank ?? ''} maxLength={60} onChange={event => set({ bank: event.target.value || undefined })} /></label>
        <label className="calc-field">סכום מאושר (₪)
          <input inputMode="numeric" value={groupDigits(form.amount ?? '')} onChange={event => set({ amount: caseAmountInput(event.target.value) || undefined })} />
        </label>
        <label className="calc-field">תאריך האישור
          <input type="date" max={localDate()} value={form.date ?? ''} onChange={event => set({ date: event.target.value || undefined })} />
        </label>
        <label className="calc-field">בתוקף עד
          <input type="date" min={form.date} value={form.validUntil ?? ''} onChange={event => set({ validUntil: event.target.value || undefined })} />
        </label>
      </div>
      <label className="mix-check">
        <input type="checkbox" checked={form.changed ?? false} onChange={event => set({ changed: event.target.checked })} />
        הבנק שינה את התמהיל או את התנאים מול ההצעה שנבחרה
      </label>
      {form.changed && <label className="calc-field">מה השתנה
        <textarea rows={2} maxLength={500} value={form.changes ?? ''} placeholder="למשל: הפריים הוגבל לשליש"
          onChange={event => set({ changes: event.target.value })} />
      </label>}
      <p className="financing-hint">שבוע לפני סוף התוקף תיפתח משימת תזכורת.</p>
      <div className="entry-actions">
        <button className="calculate-button" type="submit" disabled={vault.busy}>שמירת אישור</button>
        <button className="pill secondary-action" type="button" onClick={() => setEditing(false)}>ביטול</button>
      </div>
    </form>
  )

  return (
    <section className="panel closing-card" aria-labelledby="principle-approval">
      <div className="section-heading">
        <h2 id="principle-approval"><Stamp size={18} aria-hidden="true" />אישור עקרוני</h2>
        {approval && <button type="button" className="pill secondary-action" onClick={open}><Pencil size={15} aria-hidden="true" /> עריכה</button>}
      </div>
      {approval ? <>
        <dl className="case-facts">
          {approval.bank && <div><dt>בנק</dt><dd>{approval.bank}</dd></div>}
          <div><dt>סכום מאושר</dt><dd><bdi>{approval.amount ? formatMoney(Number(approval.amount), 0) : '—'}</bdi></dd></div>
          <div><dt>תאריך האישור</dt><dd>{approval.date ? dayLabel(approval.date) : '—'}</dd></div>
          <div><dt>בתוקף עד</dt><dd>{approval.validUntil ? dayLabel(approval.validUntil) : '—'}</dd></div>
        </dl>
        <Notes warnings={check.warnings} missing={check.missing} ok="האישור תואם להצעה שנבחרה ובתוקף." />
        {approval.changed && chosen && <a className="pill secondary-action quick-action" href={`#client/${client.id}/proposal/${chosen.id}`}>
          <Pencil size={15} aria-hidden="true" /> עדכון המסלולים בהצעה שנבחרה</a>}
      </> : <>
        <p className="quiet-text">{chosen ? `כשמגיע האישור העקרוני מ${chosen.bank}, רושמים כאן את הסכום והתוקף.` : 'רושמים כאן את האישור העקרוני מהבנק.'}</p>
        <button type="button" className="calculate-button" onClick={open}>רישום אישור עקרוני</button>
      </>}
    </section>
  )
}

function Notes({ warnings, missing, ok }: { warnings: string[]; missing: string[]; ok: string }) {
  return <ul className="feasibility-notes">
    {warnings.map(warning => <li key={warning} className="feasibility-warn"><CircleAlert size={17} aria-hidden="true" /><span>{warning}</span></li>)}
    {missing.length > 0 && <li><span>חסר: {missing.join(', ')}</span></li>}
    {warnings.length === 0 && missing.length === 0 && <li className="feasibility-ok"><CircleCheck size={17} aria-hidden="true" /><span>{ok}</span></li>}
  </ul>
}

// The appraisal: who appraises and when (the visit goes to the calendar), the fee, and the value that sets the financing.
export function AppraisalCard({ vault, client }: { vault: Vault; client: Client }) {
  const appraisal = client.closing?.appraisal
  const { limits } = useBankData()
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<Appraisal>({})
  const check = appraisalCheck(client, appraisal, limits, localDate())
  const set = (change: Partial<Appraisal>) => setForm(current => ({ ...current, ...change }))
  const whatsapp = appraisal?.phone ? whatsappLink(appraisal.phone) : undefined
  const preview = appraisalCheck(client, form, limits, localDate())

  function open() {
    const known = client.application?.submission?.appraiser
    setForm(appraisal ?? { name: known?.name || undefined, phone: known?.phone || undefined })
    setEditing(true)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (await vault.crm(crm => saveAppraisal(crm, client.id, form))) setEditing(false)
  }

  if (editing) return (
    <form className="panel calc-form closing-card" onSubmit={save} aria-labelledby="appraisal">
      <h2 id="appraisal"><Ruler size={18} aria-hidden="true" />שמאות</h2>
      <div className="mix-fields">
        <label className="calc-field">שם השמאי<input value={form.name ?? ''} maxLength={80} onChange={event => set({ name: event.target.value || undefined })} /></label>
        <label className="calc-field">טלפון השמאי<input type="tel" value={form.phone ?? ''} maxLength={30} onChange={event => set({ phone: event.target.value || undefined })} /></label>
        <label className="calc-field">תאריך הביקור<input type="date" value={form.date ?? ''} onChange={event => set({ date: event.target.value || undefined })} /></label>
        <label className="calc-field">שעה<input type="time" value={form.time ?? ''} onChange={event => set({ time: event.target.value || undefined })} /></label>
        <label className="calc-field">שכר טרחה (₪)
          <input inputMode="numeric" value={groupDigits(form.fee ?? '')} onChange={event => set({ fee: caseAmountInput(event.target.value) || undefined })} />
        </label>
        <label className="calc-field">השווי שנקבע (₪)
          <input inputMode="numeric" value={groupDigits(form.value ?? '')} onChange={event => set({ value: caseAmountInput(event.target.value).replace(/^0$/, '') || undefined })} />
        </label>
      </div>
      {form.value && preview.ltv !== undefined && <p className="financing-hint">שיעור מימון לפי השווי הזה: <bdi>{preview.ltv.toFixed(2)}%</bdi>
        {preview.ltvLimit !== undefined && <> מתוך <bdi>{preview.ltvLimit}%</bdi></>}</p>}
      <p className="financing-hint">ביקור עם תאריך ושעה נכנס ליומן. השווי שנקבע נשמר בתיק כשווי המוכר לבנק.</p>
      <div className="entry-actions">
        <button className="calculate-button" type="submit" disabled={vault.busy}>שמירת שמאות</button>
        <button className="pill secondary-action" type="button" onClick={() => setEditing(false)}>ביטול</button>
      </div>
    </form>
  )

  return (
    <section className="panel closing-card" aria-labelledby="appraisal">
      <div className="section-heading">
        <h2 id="appraisal"><Ruler size={18} aria-hidden="true" />שמאות</h2>
        {appraisal && <button type="button" className="pill secondary-action" onClick={open}><Pencil size={15} aria-hidden="true" /> עריכה</button>}
      </div>
      {appraisal ? <>
        {(appraisal.name || appraisal.phone) && <div className="negotiation-contact">
          <span>{appraisal.name}{appraisal.phone && <> · <bdi>{appraisal.phone}</bdi></>}</span>
          {appraisal.phone && <a className="icon-button" href={`tel:${appraisal.phone.replace(/[^\d+]/g, '')}`} aria-label="חיוג אל השמאי"><Phone size={18} /></a>}
          {whatsapp && <a className="icon-button" href={whatsapp} target="_blank" rel="noreferrer" aria-label="וואטסאפ אל השמאי"><MessageCircle size={18} /></a>}
        </div>}
        <dl className="case-facts">
          <div><dt>ביקור</dt><dd>{appraisal.date ? <><CalendarClock size={15} aria-hidden="true" /> {dayLabel(appraisal.date)} <bdi>{appraisal.time}</bdi></> : '—'}</dd></div>
          {appraisal.fee && <div><dt>שכר טרחה</dt><dd><bdi>{formatMoney(Number(appraisal.fee), 0)}</bdi></dd></div>}
          <div><dt>השווי שנקבע</dt><dd><bdi>{appraisal.value ? formatMoney(Number(appraisal.value), 0) : '—'}</bdi></dd></div>
          {check.ltv !== undefined && <div><dt>שיעור מימון לפי השמאות</dt><dd><bdi>{check.ltv.toFixed(2)}%</bdi>
            {check.ltvLimit !== undefined && <> מתוך <bdi>{check.ltvLimit}%</bdi></>}</dd></div>}
          {check.maxLoan !== undefined && <div><dt>הלוואה מרבית לפי השמאות</dt><dd><bdi>{formatMoney(check.maxLoan, 0)}</bdi></dd></div>}
        </dl>
        <Notes warnings={check.warnings} missing={check.missing} ok="השמאות תומכת בהלוואה המבוקשת." />
      </> : <>
        <p className="quiet-text">רושמים את השמאי ומועד הביקור, ואחרי הביקור את השווי שנקבע.</p>
        <button type="button" className="calculate-button" onClick={open}>רישום שמאות</button>
      </>}
    </section>
  )
}

const policyLabels = { life: 'ביטוח חיים', property: 'ביטוח מבנה' } as const

function PolicyFields({ kind, value, onChange }: { kind: keyof Insurance; value: Policy; onChange: (change: Partial<Policy>) => void }) {
  const viaBank = kind === 'property' && value.viaBank
  return <fieldset className="calc-field-group">
    <legend>{policyLabels[kind]}</legend>
    {kind === 'property' && <label className="mix-check">
      <input type="checkbox" checked={value.viaBank ?? false} onChange={event => onChange({ viaBank: event.target.checked })} />
      ביטוח המבנה דרך הבנק
    </label>}
    <div className="mix-fields">
      {!viaBank && <label className="calc-field">חברת הביטוח
        <input value={value.company ?? ''} maxLength={80} onChange={event => onChange({ company: event.target.value || undefined })} />
      </label>}
      <label className="calc-field">פרמיה חודשית (₪)
        <input inputMode="numeric" value={groupDigits(value.premium ?? '')} onChange={event => onChange({ premium: caseAmountInput(event.target.value) || undefined })} />
      </label>
    </div>
    {!viaBank && <>
      <label className="mix-check">
        <input type="checkbox" checked={value.pledged ?? false} onChange={event => onChange({ pledged: event.target.checked })} />
        הפוליסה שועבדה לבנק
      </label>
      {value.pledged && <label className="calc-field">תאריך השעבוד
        <input type="date" max={localDate()} value={value.pledgeDate ?? ''} onChange={event => onChange({ pledgeDate: event.target.value || undefined })} />
      </label>}
    </>}
  </fieldset>
}

// Life and property insurance: company, monthly premium and the pledge to the bank.
export function InsuranceCard({ vault, client, chosen }: { vault: Vault; client: Client; chosen?: Proposal }) {
  const insurance = client.closing?.insurance
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<Insurance>({})
  const check = insuranceCheck(insurance, chosen?.costs?.insurance)
  const setPolicy = (kind: keyof Insurance, change: Partial<Policy>) =>
    setForm(current => ({ ...current, [kind]: { ...current[kind], ...change } }))

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (await vault.crm(crm => saveInsurance(crm, client.id, form))) setEditing(false)
  }

  if (editing) return (
    <form className="panel calc-form closing-card" onSubmit={save} aria-labelledby="insurance">
      <h2 id="insurance"><ShieldCheck size={18} aria-hidden="true" />ביטוחים</h2>
      {(['life', 'property'] as const).map(kind => <PolicyFields key={kind} kind={kind} value={form[kind] ?? {}}
        onChange={change => setPolicy(kind, change)} />)}
      {chosen?.costs?.insurance && <p className="financing-hint">
        הבנק הציע ביטוחים ב־<bdi>{formatMoney(Number(chosen.costs.insurance), 0)}</bdi> לחודש.</p>}
      <div className="entry-actions">
        <button className="calculate-button" type="submit" disabled={vault.busy}>שמירת ביטוחים</button>
        <button className="pill secondary-action" type="button" onClick={() => setEditing(false)}>ביטול</button>
      </div>
    </form>
  )

  const line = (kind: keyof Insurance) => {
    const policy = insurance?.[kind]
    if (!policy) return <div key={kind}><dt>{policyLabels[kind]}</dt><dd>—</dd></div>
    const status = kind === 'property' && policy.viaBank ? 'דרך הבנק'
      : policy.pledged ? `שועבד${policy.pledgeDate ? ` ${dayLabel(policy.pledgeDate)}` : ''}` : 'לא שועבד'
    return <div key={kind}><dt>{policyLabels[kind]}{policy.company && ` · ${policy.company}`}</dt>
      <dd>{policy.premium && <><bdi>{formatMoney(Number(policy.premium), 0)}</bdi> · </>}{status}</dd></div>
  }

  return (
    <section className="panel closing-card" aria-labelledby="insurance">
      <div className="section-heading">
        <h2 id="insurance"><ShieldCheck size={18} aria-hidden="true" />ביטוחים</h2>
        {insurance && <button type="button" className="pill secondary-action" onClick={() => { setForm(insurance); setEditing(true) }}>
          <Pencil size={15} aria-hidden="true" /> עריכה</button>}
      </div>
      {insurance ? <>
        <dl className="case-facts">
          {line('life')}
          {line('property')}
          {check.monthly !== undefined && <div><dt>סך פרמיות לחודש</dt><dd><bdi>{formatMoney(check.monthly, 0)}</bdi></dd></div>}
        </dl>
        <Notes warnings={check.warnings} missing={check.missing} ok="שני הביטוחים קיימים ומשועבדים לבנק." />
      </> : <>
        <p className="quiet-text">רושמים את ביטוח החיים וביטוח המבנה, ומסמנים כשהם משועבדים לבנק.</p>
        <button type="button" className="calculate-button" onClick={() => { setForm({}); setEditing(true) }}>רישום ביטוחים</button>
      </>}
    </section>
  )
}

// The documents the bank needs before signing: a checklist kept with the case's documents, where PDFs are attached.
export function ClosingDocumentsCard({ vault, client }: { vault: Vault; client: Client }) {
  const items = (client.documents ?? []).filter(item => item.stage === 'closing')
  const received = items.filter(item => item.received).length
  const missingTitles = closingDocumentTitles(client).filter(title => !(client.documents ?? []).some(item => item.title === title))

  const toggle = (id: string, done: boolean) => vault.crm(crm => {
    const now = Date.now()
    const clients = crm.clients.map(item => {
      if (item.id !== client.id) return item
      const documents = (item.documents ?? []).map(doc => doc.id === id ? { ...doc, received: done, at: done ? now : undefined } : doc)
      const title = documents.find(doc => doc.id === id)?.title
      const next = { ...item, documents, updated: now }
      return done && title ? logged(next, `התקבל מסמך: ${title}`, now) : next
    })
    const all = clients.find(item => item.id === client.id)?.documents?.filter(doc => doc.stage === 'closing') ?? []
    const complete = all.length > 0 && all.every(doc => doc.received)
    return {
      ...crm, clients,
      tasks: complete ? crm.tasks.map(task => task.clientId === client.id && !task.done && task.title === closingDocumentsTask ? { ...task, done: true } : task) : crm.tasks,
    }
  })

  return (
    <section className="panel closing-card" aria-labelledby="closing-documents">
      <h2 id="closing-documents"><FileCheck size={18} aria-hidden="true" />מסמכים לבנק</h2>
      {items.length === 0 ? <>
        <p className="quiet-text">רשימת המסמכים שהבנק מבקש לפני החתימה, לפי סוג העסקה והביטוחים.</p>
        <button type="button" className="calculate-button" disabled={vault.busy}
          onClick={() => void vault.crm(crm => ({ ...crm, clients: crm.clients.map(item => item.id === client.id ? addClosingDocuments(item) : item) }))}>
          יצירת רשימת מסמכים לבנק</button>
      </> : <>
        <p className="doc-progress"><strong>התקבלו <bdi>{received}</bdi> מתוך <bdi>{items.length}</bdi></strong></p>
        <div className="stage-bar" role="img" aria-label={`התקבלו ${received} מתוך ${items.length} מסמכים לבנק`}>
          {items.map(item => <span key={item.id} className={item.received ? 'done' : undefined} />)}
        </div>
        <ul className="doc-list">{items.map(item => <li key={item.id}>
          <label className="mix-check">
            <input type="checkbox" checked={item.received} disabled={vault.busy || Boolean(item.file)}
              onChange={event => void toggle(item.id, event.target.checked)} />
            <span>{item.title}{item.received && item.at && <small> · {new Date(item.at).toLocaleDateString('he-IL')}</small>}</span>
          </label>
          {item.file && <Paperclip size={16} aria-label="מצורף PDF" />}
        </li>)}</ul>
        {received === items.length && <Notes warnings={[]} missing={[]} ok="כל המסמכים לבנק התקבלו." />}
        <div className="entry-actions">
          <a className="pill secondary-action" href={`#client/${client.id}/documents`}><Paperclip size={15} aria-hidden="true" /> צירוף PDF במסמכים</a>
          {missingTitles.length > 0 && <button type="button" className="pill secondary-action" disabled={vault.busy}
            onClick={() => void vault.crm(crm => ({ ...crm, clients: crm.clients.map(item => item.id === client.id ? addClosingDocuments(item) : item) }))}>
            הוספת {missingTitles.length} מסמכים חסרים לרשימה</button>}
        </div>
      </>}
    </section>
  )
}
