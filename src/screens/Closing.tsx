import { useState, type FormEvent } from 'react'
import { CircleAlert, CircleCheck, Pencil, Stamp } from 'lucide-react'
import type { Vault } from '../storage/useVault'
import { localDate, saveApproval, type Client, type PrincipleApproval, type Proposal } from '../storage/crm'
import { approvalCheck } from '../calculations/closing'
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
        <ul className="feasibility-notes">
          {check.warnings.map(warning => <li key={warning} className="feasibility-warn"><CircleAlert size={17} aria-hidden="true" /><span>{warning}</span></li>)}
          {check.missing.length > 0 && <li><span>חסר: {check.missing.join(', ')}</span></li>}
          {check.warnings.length === 0 && check.missing.length === 0 && <li className="feasibility-ok">
            <CircleCheck size={17} aria-hidden="true" /><span>האישור תואם להצעה שנבחרה ובתוקף.</span></li>}
        </ul>
        {approval.changed && chosen && <a className="pill secondary-action quick-action" href={`#client/${client.id}/proposal/${chosen.id}`}>
          <Pencil size={15} aria-hidden="true" /> עדכון המסלולים בהצעה שנבחרה</a>}
      </> : <>
        <p className="quiet-text">{chosen ? `כשמגיע האישור העקרוני מ${chosen.bank}, רושמים כאן את הסכום והתוקף.` : 'רושמים כאן את האישור העקרוני מהבנק.'}</p>
        <button type="button" className="calculate-button" onClick={open}>רישום אישור עקרוני</button>
      </>}
    </section>
  )
}
