import { useState, type FormEvent } from 'react'
import { ChevronDown, Coins, Handshake, Pencil, UserRound } from 'lucide-react'
import type { Vault } from '../storage/useVault'
import {
  feeKindLabels, feeStatusLabels, localDate, saveFee, settleFee, stageLabels,
  type Client, type Crm, type Fee, type FeeKind, type FeeStatus,
} from '../storage/crm'
import { asksFeeOutcome, feeAmount, feeStatus, incomePeriodLabels, incomeSummary, inPeriod, type IncomePeriod } from '../calculations/fees'
import { groupDigits } from '../calculations/display'
import { caseAmountInput } from './ApplicationFields'
import { dayLabel, money } from './crmShared'

const statusButtons: Record<FeeStatus, string> = { ...feeStatusLabels, lost: 'לא יתקבל' }
const shortDate = (date: string) => dayLabel(date, { day: 'numeric', month: 'numeric' })
const shekels = (amount: number) => `${amount.toLocaleString('he-IL')} ₪`

/** The fee's amount and status, for the case header and the clients list. */
export function FeeChip({ client }: { client: Pick<Client, 'stage' | 'fee'> }) {
  const status = feeStatus(client)
  if (!client.fee || !status) return null
  const amount = feeAmount(client.fee)
  return <span className={`fee-chip ${status}`}>{amount ? <><bdi>{shekels(amount)}</bdi> · </> : null}{feeStatusLabels[status]}</span>
}

/** Once a case closes with its fee still expected: did it arrive? */
export function FeeOutcome({ vault, client }: { vault: Vault; client: Client }) {
  if (!asksFeeOutcome(client) || !client.fee) return null
  const amount = feeAmount(client.fee)
  const answer = (value: 'received' | 'pending' | 'lost') => void vault.crm(crm => settleFee(crm, client.id, value))
  return (
    <section className="fee-ask" aria-labelledby="fee-ask">
      <h2 id="fee-ask">התיק נסגר. קיבלת את שכר הטרחה{amount ? <> (<bdi>{shekels(amount)}</bdi>)</> : null}?</h2>
      <div className="fee-ask-actions">
        <button type="button" className="calculate-button" disabled={vault.busy} onClick={() => answer('received')}>כן, התקבל</button>
        <button type="button" className="pill secondary-action" disabled={vault.busy} onClick={() => answer('pending')}>עדיין לא</button>
        <button type="button" className="pill secondary-action" disabled={vault.busy} onClick={() => answer('lost')}>לא אקבל</button>
      </div>
      <p className="financing-hint">„עדיין לא” פותח משימה לגבות את שכר הטרחה בעוד 14 יום.</p>
    </section>
  )
}

/** The case's fee: shared or own, how much, on what condition, and whether it was paid. */
export function FeeCard({ vault, client, folded = false }: { vault: Vault; client: Client; folded?: boolean }) {
  const fee = client.fee
  const [form, setForm] = useState<Fee>()
  // A folded card stays open after editing, so the saved details show.
  const [unfolded, setUnfolded] = useState(false)
  const set = (change: Partial<Fee>) => setForm(current => current && { ...current, ...change })

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (form && await vault.crm(crm => saveFee(crm, client.id, form))) setForm(undefined)
  }

  if (form) return (
    <form className="panel calc-form fee-card" onSubmit={save} aria-labelledby="fee-card">
      <h2 id="fee-card"><Coins size={18} aria-hidden="true" />שכר טרחה</h2>
      <div className="fee-kind" role="group" aria-label="סוג התיק">
        {(Object.keys(feeKindLabels) as FeeKind[]).map(kind =>
          <button key={kind} type="button" aria-pressed={form.kind === kind} onClick={() => set({ kind })}>{feeKindLabels[kind]}</button>)}
      </div>
      {form.kind === 'shared' && <label className="calc-field">שותף
        <input value={form.partner ?? ''} maxLength={80} onChange={event => set({ partner: event.target.value })} />
      </label>}
      <label className="calc-field">הסכום שאני מקבל (₪)
        <input inputMode="numeric" value={groupDigits(form.amount ?? '')} placeholder="למשל 2,000"
          onChange={event => set({ amount: caseAmountInput(event.target.value) || undefined })} />
      </label>
      <label className="calc-field">תנאי לתשלום (רשות)
        <textarea rows={2} maxLength={300} value={form.condition ?? ''} placeholder="למשל: רק אם האישור יוצא עד סוף החודש"
          onChange={event => set({ condition: event.target.value })} />
      </label>
      <fieldset className="fee-status">
        <legend>סטטוס</legend>
        <div role="group">
          {(Object.keys(statusButtons) as FeeStatus[]).map(status =>
            <button key={status} type="button" aria-pressed={form.status === status} onClick={() => set({ status })}>{statusButtons[status]}</button>)}
        </div>
      </fieldset>
      {form.status === 'received' && <div className="mix-fields">
        <label className="calc-field">תאריך קבלה
          <input type="date" max={localDate()} value={form.settledAt ?? localDate()} onChange={event => set({ settledAt: event.target.value || undefined })} />
        </label>
        <label className="calc-field">סכום שהתקבל (₪)
          <input inputMode="numeric" value={groupDigits(form.receivedAmount ?? form.amount ?? '')}
            onChange={event => set({ receivedAmount: caseAmountInput(event.target.value) || undefined })} />
        </label>
      </div>}
      <div className="entry-actions">
        <button className="calculate-button" type="submit" disabled={vault.busy}>שמירה</button>
        <button className="pill secondary-action" type="button" onClick={() => setForm(undefined)}>ביטול</button>
        {fee && <button className="pill secondary-action" type="button" disabled={vault.busy}
          onClick={() => { if (window.confirm('למחוק את שכר הטרחה של התיק?')) void vault.crm(crm => saveFee(crm, client.id, undefined)).then(done => done && setForm(undefined)) }}>מחיקה</button>}
      </div>
    </form>
  )

  const status = feeStatus(client)
  const edit = fee && <button type="button" className="pill secondary-action" onClick={() => setForm({ ...fee, ...(fee.status !== 'received' && fee.status !== 'lost' && { settledAt: undefined }) })}>
    <Pencil size={14} aria-hidden="true" />עריכה</button>
  const body = !fee || !status ? <>
    <p className="quiet-text">עוד לא הוגדר כמה אני מקבל מהתיק.</p>
    <button type="button" className="pill secondary-action" onClick={() => setForm({ kind: client.handoff ? 'shared' : 'own', status: 'expected' })}>הגדרת שכר טרחה</button>
  </> : <dl className="case-facts">
    <div><dt>סוג</dt><dd>{feeKindLabels[fee.kind]}{fee.partner && <> · {fee.partner}</>}</dd></div>
    <div><dt>הסכום שאני מקבל</dt><dd><bdi>{money(fee.amount ?? '') || '—'}</bdi></dd></div>
    <div><dt>סטטוס</dt><dd><FeeChip client={client} />{fee.settledAt && <> · <bdi>{shortDate(fee.settledAt)}</bdi></>}</dd></div>
    {fee.status === 'received' && fee.receivedAmount && fee.receivedAmount !== fee.amount &&
      <div><dt>התקבל בפועל</dt><dd><bdi>{money(fee.receivedAmount)}</bdi></dd></div>}
    {fee.condition && <div className="fee-condition"><dt>תנאי לתשלום</dt><dd>{fee.condition}</dd></div>}
  </dl>
  if (folded) return (
    <details className="panel overview-disclosure fee-card fee-card-folded" open={unfolded} onToggle={event => setUnfolded(event.currentTarget.open)}>
      <summary><strong><Coins size={18} aria-hidden="true" />שכר טרחה</strong>
        {fee && status ? <FeeChip client={client} /> : <span className="quiet-text">לא הוגדר</span>}
        <ChevronDown size={18} aria-hidden="true" /></summary>
      {body}
      {edit && <div className="entry-actions">{edit}</div>}
    </details>
  )
  return (
    <section className="panel fee-card" aria-labelledby="fee-card">
      <div className="section-heading">
        <h2 id="fee-card"><Coins size={18} aria-hidden="true" />שכר טרחה</h2>
        {fee && <button type="button" className="pill secondary-action" onClick={() => setForm({ ...fee, ...(fee.status !== 'received' && fee.status !== 'lost' && { settledAt: undefined }) })}>
          <Pencil size={14} aria-hidden="true" />עריכה</button>}
      </div>
      {!fee || !status ? <>
        <p className="quiet-text">עוד לא הוגדר כמה אני מקבל מהתיק.</p>
        <button type="button" className="pill secondary-action" onClick={() => setForm({ kind: client.handoff ? 'shared' : 'own', status: 'expected' })}>הגדרת שכר טרחה</button>
      </> : <dl className="case-facts">
        <div><dt>סוג</dt><dd>{feeKindLabels[fee.kind]}{fee.partner && <> · {fee.partner}</>}</dd></div>
        <div><dt>הסכום שאני מקבל</dt><dd><bdi>{money(fee.amount ?? '') || '—'}</bdi></dd></div>
        <div><dt>סטטוס</dt><dd><FeeChip client={client} />{fee.settledAt && <> · <bdi>{shortDate(fee.settledAt)}</bdi></>}</dd></div>
        {fee.status === 'received' && fee.receivedAmount && fee.receivedAmount !== fee.amount &&
          <div><dt>התקבל בפועל</dt><dd><bdi>{money(fee.receivedAmount)}</bdi></dd></div>}
        {fee.condition && <div className="fee-condition"><dt>תנאי לתשלום</dt><dd>{fee.condition}</dd></div>}
      </dl>}
    </section>
  )
}

const kindIcon = (kind: FeeKind) => kind === 'shared' ? <Handshake size={14} aria-hidden="true" /> : <UserRound size={14} aria-hidden="true" />
const statusOrder: FeeStatus[] = ['pending', 'expected', 'received', 'lost']

/** Income from the advisor's fees, split into shared and own cases. */
export function Income({ crm }: { crm: Crm }) {
  const today = localDate()
  const [period, setPeriod] = useState<IncomePeriod>('year')
  const [kind, setKind] = useState<FeeKind | ''>('')
  const summary = incomeSummary(crm.clients, period, today)
  const receivedLabel = period === 'month' ? 'התקבל החודש' : period === 'year' ? 'התקבל השנה' : 'התקבל'
  const rows = crm.clients.flatMap(client => {
    const status = feeStatus(client)
    if (!client.fee || !status || (kind && client.fee.kind !== kind)) return []
    if ((status === 'received' || status === 'lost') && !inPeriod(client.fee.settledAt, period, today)) return []
    return [{ client, fee: client.fee, status }]
  }).sort((a, b) => statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status) || (b.fee.settledAt ?? '').localeCompare(a.fee.settledAt ?? ''))
  const hasFees = crm.clients.some(client => client.fee)

  return (
    <div className="income-layout wide-layout">
      <div className="income-overview">
      <div className="client-status income-period" role="group" aria-label="תקופה">
        {(Object.keys(incomePeriodLabels) as IncomePeriod[]).map(item =>
          <button key={item} type="button" aria-pressed={period === item} onClick={() => setPeriod(item)}>{incomePeriodLabels[item]}</button>)}
      </div>
      <section className="panel section" aria-labelledby="income-summary">
        <h2 id="income-summary">סיכום הכנסות</h2>
        <div className="income-kpis">
          <div><span>צפוי מתיקים פתוחים</span><strong><bdi>{shekels(summary.expected.amount)}</bdi></strong></div>
          <div className="pending"><span>ממתין לתשלום</span><strong><bdi>{shekels(summary.pending.amount)}</bdi></strong>
            {summary.pending.count > 0 && <small>{summary.pending.count === 1 ? 'תיק אחד' : `${summary.pending.count} תיקים`}</small>}</div>
          <div className="received"><span>{receivedLabel}</span><strong><bdi>{shekels(summary.received.amount)}</bdi></strong></div>
          <div><span>לא התקבל</span><strong><bdi>{shekels(summary.lost.amount)}</bdi></strong></div>
        </div>
        <div className="income-split">
          {(Object.keys(feeKindLabels) as FeeKind[]).map(item => <div key={item}>
            <strong>{kindIcon(item)}{item === 'shared' ? 'תיקים משותפים' : 'התיקים שלי'}</strong>
            <p><span>התקבל</span><bdi>{shekels(summary.byKind[item].received)}</bdi></p>
            <p><span>ממתין</span><bdi>{shekels(summary.byKind[item].pending)}</bdi></p>
            <p><span>צפוי</span><bdi>{shekels(summary.byKind[item].expected)}</bdi></p>
          </div>)}
        </div>
      </section>
      </div>
      <section className="panel section income-cases" aria-labelledby="income-cases">
        <h2 id="income-cases">תיקים</h2>
        <div className="income-kind" role="group" aria-label="סינון לפי סוג תיק">
          {([['', 'הכול'], ['shared', 'משותפים'], ['own', 'שלי']] as const).map(([value, label]) =>
            <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>{label}</button>)}
        </div>
        {rows.length === 0 ? <p className="quiet-text">{hasFees ? 'אין תיקים בתקופה הזו.' : 'עדיין לא הוגדר שכר טרחה באף תיק. מגדירים אותו בסקירת התיק.'}</p> :
          <ul className="row-list">{rows.map(({ client, fee, status }) => (
            <li key={client.id}>
              <a className="row-link income-row" href={`#client/${client.id}`}>
                <span className="row-main">
                  <strong>{client.name}</strong>
                  <small>{kindIcon(fee.kind)}{fee.kind === 'shared' ? fee.partner || 'משותף' : 'שלי'} · {client.stage === 'closed' && client.closedAt
                    ? `נסגר ${shortDate(localDate(new Date(client.closedAt)))}` : stageLabels[client.stage]}</small>
                </span>
                <span className="income-amount">
                  <bdi>{shekels(feeAmount(fee))}</bdi>
                  <span className={`fee-chip ${status}`}>{feeStatusLabels[status]}{fee.settledAt && status === 'received' && <> <bdi>{shortDate(fee.settledAt)}</bdi></>}</span>
                </span>
              </a>
            </li>
          ))}</ul>}
      </section>
    </div>
  )
}

