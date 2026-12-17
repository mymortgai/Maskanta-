import { bankList } from '../storage/workspace'
import { Fragment, useState, type FormEvent } from 'react'
import { Check, ChevronDown, Stamp, CircleAlert, Copy, FileText, Layers, MessageCircle, Paperclip, Pencil, Phone, Plus, Send, Trash2, X } from 'lucide-react'
import { maxAttachment } from '../storage/webVault'
import type { Vault } from '../storage/useVault'
import { formatMoney, groupDigits } from '../calculations/display'
import { leaders, negotiationPoints, offerColumns, offerSavings, rateRows, stressPeak, type OfferColumn } from '../calculations/offerComparison'
import { mixBrief, trackShares } from '../calculations/mixBrief'
import { useBankData } from '../storage/BankData'
import { summarizeMix } from '../calculations/mixInput'
import {
  chooseOffer, daysLeft, localDate, logged, proposalStatuses, receiveOffer, requestedMix, submitToBanks, caseMixes, mixName, saveCaseMix, maxCaseMixes, renameMix, selectMix, duplicateMix, removeMix, withOfferEvent, finishNegotiation, stages, whatsappLink,
  type Client, type Crm, type OfferCosts, type Proposal,
} from '../storage/crm'
import { dayLabel } from './crmShared'
import { stageTemplates } from '../storage/workspace'
import { MixBrief } from './MixBrief'
import { SubmissionReadiness } from './SubmissionReadiness'
import { preferredMonths } from '../calculations/mixBrief'

const editor = (client: Client, id: string) => `#client/${client.id}/proposal/${id}`

export function Proposals({ vault, client, crm }: { vault: Vault; client: Client; crm: Crm }) {
  const requested = requestedMix(crm, client.id)
  const offers = crm.proposals.filter(item => item.clientId === client.id && item.bank)
  const requestedSummary = requested?.mix && summarizeMix(requested.mix)
  const columns = offerColumns(undefined, offers.filter(item => item.status === 'received' || item.status === 'chosen'))
  const chosen = offers.find(item => item.status === 'chosen')
  // The final-approval cards open once a bank is chosen, or when the case is already in final approval.
  const closingOpen = Boolean(chosen) || stages.indexOf(client.stage) >= stages.indexOf('approval')

  return (
    <div className="case-section">
      <MixBrief client={client} mix={requested?.mix} target={vault.data?.preferences?.target} />
      <CaseMixes vault={vault} client={client} crm={crm} submitted={offers.length > 0} />
      <SubmissionReadiness client={client} hasRequestedMix={Boolean(requestedSummary)}
        mixToChoose={!requested && caseMixes(crm, client.id).length > 1} />
      <Submit vault={vault} client={client} offers={offers} />
      {offers.map(offer => <OfferCard key={offer.id} vault={vault} client={client} offer={offer}
        points={negotiationPoints(columns, offer.id)} />)}
      <Comparison client={client} requested={requested} offers={offers} target={vault.data?.preferences?.target} />
      <FinishNegotiation vault={vault} client={client} offers={offers} columns={columns} />
      {closingOpen && <a className="pill secondary-action quick-action" href={`#client/${client.id}/closing`}>
        <Stamp size={16} aria-hidden="true" />לאישור הסופי: אישור עקרוני, שמאות, ביטוחים, חתימות</a>}
      {requestedSummary || offers.some(item => item.status === 'received' || item.status === 'chosen')
        ? <a className="pill secondary-action quick-action" href={`#client/${client.id}/report`}><FileText size={16} aria-hidden="true" />דוח ללקוח (PDF)</a> : null}
    </div>
  )
}

function MixFacts({ mix, summary }: { mix: NonNullable<Proposal['mix']>; summary: ReturnType<typeof summarizeMix> }) {
  return summary ? <dl className="case-facts">
    <div><dt>סכום</dt><dd><bdi>{formatMoney(summary.amount, 0)}</bdi></dd></div>
    <div><dt>מסלולים</dt><dd><bdi>{mix.tracks.length}</bdi></dd></div>
    <div><dt>החזר ראשון</dt><dd><bdi>{formatMoney(summary.first, 0)}</bdi></dd></div>
    <div><dt>סך תשלומים</dt><dd><bdi>{formatMoney(summary.total, 0)}</bdi></dd></div>
  </dl> : <p className="quiet-text">התמהיל לא שלם. פתח לעריכה והשלם סכומים וריביות.</p>
}

// The mixes built for the case: each can be edited, copied or removed, and one is chosen for submission.
function CaseMixes({ vault, client, crm, submitted }: { vault: Vault; client: Client; crm: Crm; submitted: boolean }) {
  const mixes = caseMixes(crm, client.id)
  const selected = requestedMix(crm, client.id)
  const [renaming, setRenaming] = useState<string>()
  const [name, setName] = useState('')
  const [confirm, setConfirm] = useState<{ id: string; action: 'remove' | 'select' }>()
  const act = (change: (current: Crm) => Crm) => vault.crm(change).then(done => { if (done) setConfirm(undefined); return done })

  return (
    <section className="panel case-mixes" aria-labelledby={`mixes-${client.id}`}>
      <div className="section-heading"><h2 id={`mixes-${client.id}`}>תמהילים</h2>
        {mixes.length < maxCaseMixes && <a href={editor(client, 'new')}>{mixes.length
          ? <><Plus size={15} aria-hidden="true" /> תמהיל חדש</> : <><Layers size={15} aria-hidden="true" /> בניית תמהיל</>}</a>}
      </div>
      {mixes.length === 0 && <p className="quiet-text">עדיין לא נבנה תמהיל לתיק. אפשר לבנות כמה תמהילים, להשוות ביניהם ולבחור את התמהיל שמגישים לבנקים.</p>}
      {mixes.length > 1 && !selected && <p className="calc-warning">יש לבחור את התמהיל שמגישים לבנקים.</p>}
      <ul className="case-mix-list">{mixes.map((mix, index) => {
        const isSelected = selected?.id === mix.id
        const title = mixName(mix, index)
        return <li key={mix.id} className={isSelected ? 'case-mix selected' : 'case-mix'}>
          <div className="case-mix-head">
            <h3>{title}</h3>
            {isSelected && <span className="stage-chip status-chosen"><Check size={13} aria-hidden="true" /> נבחר להגשה</span>}
          </div>
          {mix.mix && <MixFacts mix={mix.mix} summary={summarizeMix(mix.mix)} />}
          {renaming === mix.id && <form className="calc-form" onSubmit={event => {
            event.preventDefault()
            void act(current => renameMix(current, mix.id, name)).then(done => done && setRenaming(undefined))
          }}>
            <label className="calc-field">שם התמהיל<input value={name} maxLength={60} required onChange={event => setName(event.target.value)} /></label>
            <div className="entry-actions">
              <button className="pill secondary-action" type="submit" disabled={vault.busy || !name.trim()}>שמירת השם</button>
              <button className="pill secondary-action" type="button" onClick={() => setRenaming(undefined)}>ביטול</button>
            </div>
          </form>}
          {confirm?.id === mix.id && <div className="case-mix-confirm" role="alert">
            <p>{confirm.action === 'remove' ? `למחוק את ${title}?`
              : 'ההצעות שכבר התקבלו מהבנקים מתייחסות לתמהיל הקודם. לבחור את התמהיל הזה להגשה בכל זאת?'}</p>
            <div className="entry-actions">
              <button type="button" className={`pill secondary-action${confirm.action === 'remove' ? ' mix-remove' : ''}`} disabled={vault.busy}
                onClick={() => void act(current => confirm.action === 'remove' ? removeMix(current, client.id, mix.id) : selectMix(current, client.id, mix.id))}>
                {confirm.action === 'remove' ? 'אישור מחיקה' : 'אישור בחירה'}</button>
              <button type="button" className="pill secondary-action" onClick={() => setConfirm(undefined)}>ביטול</button>
            </div>
          </div>}
          <div className="entry-actions case-mix-actions">
            <a className="pill secondary-action" href={editor(client, mix.id)}><Pencil size={15} aria-hidden="true" /> עריכה</a>
            {!isSelected && <button type="button" className="pill secondary-action" disabled={vault.busy} onClick={() => submitted
              ? setConfirm({ id: mix.id, action: 'select' }) : void act(current => selectMix(current, client.id, mix.id))}>
              <Check size={15} aria-hidden="true" /> בחירה להגשה</button>}
            {mixes.length < maxCaseMixes && mix.mix && <button type="button" className="pill secondary-action" disabled={vault.busy}
              onClick={() => void act(current => duplicateMix(current, client.id, mix.id))}><Copy size={15} aria-hidden="true" /> שכפול</button>}
            <button type="button" className="pill secondary-action" onClick={() => { setName(title); setRenaming(mix.id) }}>שינוי שם</button>
            <button type="button" className="pill secondary-action mix-remove" onClick={() => setConfirm({ id: mix.id, action: 'remove' })}>
              <Trash2 size={15} aria-hidden="true" /> מחיקה</button>
          </div>
        </li>
      })}</ul>
      {mixes.length > 1 && <MixComparison mixes={mixes} selectedId={selected?.id} />}
    </section>
  )
}

// The case's mixes side by side; the lowest value in each row is marked.
function MixComparison({ mixes, selectedId }: { mixes: Proposal[]; selectedId?: string }) {
  const columns = mixes.flatMap((item, index) => {
    const summary = item.mix && summarizeMix(item.mix)
    return item.mix && summary ? [{ id: item.id, name: mixName(item, index), summary, stress: stressPeak(item.mix), shares: trackShares(item.mix) }] : []
  })
  if (columns.length < 2) return <p className="financing-hint">ההשוואה מוצגת כשיש לפחות שני תמהילים שלמים.</p>
  const row = (label: string, value: (column: (typeof columns)[number]) => number | undefined, format = (number: number) => formatMoney(number, 0), lowest = true) => {
    const known = columns.map(value).filter((item): item is number => item !== undefined)
    const best = lowest && known.length > 1 ? Math.min(...known) : undefined
    return <tr><th scope="row">{label}</th>{columns.map(column => {
      const result = value(column)
      return <td key={column.id} className={result !== undefined && result === best ? 'best' : undefined}><bdi>{result === undefined ? '—' : format(result)}</bdi></td>
    })}</tr>
  }
  const percent = (number: number) => `${Math.round(number)}%`
  return <>
    <h3 className="case-mix-compare-title">השוואה בין התמהילים</h3>
    <p className="financing-hint">הערך הנמוך בכל שורה מודגש. תרחיש קיצון: פריים עולה ב־2% ומדד 3% בשנה, מהשנה השנייה.</p>
    <div className="schedule-scroll compare-scroll" tabIndex={0} role="region" aria-label="טבלת השוואת תמהילים">
      <table className="schedule-table compare-table">
        <thead><tr><th scope="col">מדד</th>{columns.map(column => <th scope="col" key={column.id}>{column.name}{column.id === selectedId && ' ✓'}</th>)}</tr></thead>
        <tbody>
          {metrics.map(([label, key]) => <Fragment key={key}>{row(label, column => column.summary[key],
            key === 'perShekel' ? number => number.toFixed(2) : undefined)}</Fragment>)}
          {row('החזר מרבי בתרחיש קיצון', column => column.stress)}
          {row('חלק הפריים', column => column.shares?.prime, percent, false)}
          {row('חלק צמוד למדד', column => column.shares?.indexed, percent, false)}
        </tbody>
      </table>
    </div>
  </>
}

function Submit({ vault, client, offers }: { vault: Vault; client: Client; offers: Proposal[] }) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [other, setOther] = useState('')
  const used = new Set(offers.map(item => item.bank))
  const names = [...picked, ...(other.trim() ? [other.trim()] : [])].filter(name => !used.has(name))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (names.length && await vault.crm(crm => submitToBanks(crm, client.id, names))) {
      setOpen(false)
      setPicked([])
      setOther('')
    }
  }

  if (!open) return <button className="pill secondary-action quick-action" onClick={() => {
    // Start from the banks chosen in the case data, leaving out any already submitted to.
    const listed = bankList(vault.data?.workspace)
    setPicked((client.application?.submission?.targetBanks ?? []).filter(bank => listed.includes(bank) && !used.has(bank)))
    setOpen(true)
  }}>
    <Send size={16} aria-hidden="true" /> {offers.length ? 'הגשה לבנק נוסף' : 'הגשה לבנקים'}
  </button>
  return (
    <form className="panel calc-form" onSubmit={submit}>
      <h2>הגשה לבנקים</h2>
      <fieldset className="bank-picks">
        <legend className="visually-hidden">בנקים</legend>
        {bankList(vault.data?.workspace).map(bank => <label key={bank} className="mix-check">
          <input type="checkbox" disabled={used.has(bank)} checked={used.has(bank) || picked.includes(bank)}
            onChange={event => setPicked(event.target.checked ? [...picked, bank] : picked.filter(item => item !== bank))} />
          {bank}{used.has(bank) && <small> · כבר הוגש</small>}
        </label>)}
      </fieldset>
      <label className="calc-field">בנק אחר<input value={other} maxLength={60} onChange={event => setOther(event.target.value)} /></label>
      <p className="financing-hint">לכל בנק נפתחת הצעה עם עותק של התמהיל שנבחר להגשה, ומשימת מעקב בעוד 5 ימים.</p>
      <div className="entry-actions">
        <button className="calculate-button" type="submit" disabled={vault.busy || !names.length}>הגשה ל־{names.length || '…'} בנקים</button>
        <button className="pill secondary-action" type="button" onClick={() => setOpen(false)}>ביטול</button>
      </div>
    </form>
  )
}

function OfferCard({ vault, client, offer, points }: { vault: Vault; client: Client; offer: Proposal; points: string[] }) {
  const [receiving, setReceiving] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [reason, setReason] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [removing, setRemoving] = useState(false)
  const summary = offer.mix && summarizeMix(offer.mix)
  const left = offer.validUntil ? daysLeft(offer.validUntil) : undefined
  const change = (update: (item: Proposal) => Proposal, note?: string) => vault.crm(crm => ({
    ...crm,
    proposals: crm.proposals.map(item => item.id === offer.id ? { ...update(item), updated: Date.now() } : item),
    clients: note ? crm.clients.map(item => item.id === client.id ? logged(item, note) : item) : crm.clients,
  }))

  return (
    <article className={`panel offer offer-${offer.status}`}>
      <div className="section-heading">
        <h2>{offer.bank}</h2>
        <span className={`stage-chip status-${offer.status}`}>{offer.status === 'received' && stages.indexOf(client.stage) >= stages.indexOf('approval')
          ? 'לא נבחרה' : proposalStatuses[offer.status]}</span>
      </div>
      <p className="financing-hint">
        {offer.sent && <>הוגש {dayLabel(offer.sent)}</>}
        {offer.received && <> · התקבל {dayLabel(offer.received)}</>}
        {offer.validUntil && <> · בתוקף עד {dayLabel(offer.validUntil)}</>}
      </p>
      {left !== undefined && offer.status !== 'declined' && left <= 3 &&
        <p className="calc-warning">{left < 0 ? 'תוקף ההצעה פג.' : left === 0 ? 'ההצעה בתוקף עד היום.' : `נותרו ${left} ימים לתוקף ההצעה.`}</p>}
      {offer.status !== 'waiting' && offer.mix && <MixFacts mix={offer.mix} summary={summary} />}
      {<OfferFile vault={vault} offer={offer} />}
      {offer.status !== 'waiting' && offer.status !== 'declined' && <OfferTerms vault={vault} offer={offer} />}
      {offer.reason && <p className="financing-hint">סיבת הבחירה: {offer.reason}</p>}
      {offer.status !== 'declined' && <Negotiation vault={vault} offer={offer} points={points} />}
      {choosing && <form className="calc-form offer-choose" onSubmit={async event => {
        event.preventDefault()
        if (await vault.crm(crm => chooseOffer(crm, offer.id, undefined, undefined, reason))) setChoosing(false)
      }}>
        <label className="calc-field">למה בוחרים ב{offer.bank}? <small>רשות</small>
          <textarea rows={2} maxLength={300} value={reason} placeholder="למשל: העלות הכוללת הנמוכה ביותר"
            onChange={event => setReason(event.target.value)} />
        </label>
        <div className="entry-actions">
          <button className="calculate-button" type="submit" disabled={vault.busy}><Check size={15} aria-hidden="true" /> אישור הבחירה</button>
          <button className="pill secondary-action" type="button" onClick={() => setChoosing(false)}>ביטול</button>
        </div>
      </form>}      {receiving ? <form className="calc-form" onSubmit={async event => {
        event.preventDefault()
        if (await vault.crm(crm => receiveOffer(crm, offer.id, validUntil || undefined))) window.location.hash = editor(client, offer.id).slice(1)
      }}>
        <label className="calc-field">בתוקף עד<input type="date" min={localDate()} value={validUntil} onChange={event => setValidUntil(event.target.value)} /></label>
        <p className="financing-hint">אחרי השמירה ייפתח התמהיל לעדכון הריביות והמסלולים של הבנק.</p>
        <div className="entry-actions">
          <button className="pill secondary-action" type="submit" disabled={vault.busy}>שמירה והזנת ריביות</button>
          <button className="pill secondary-action" type="button" onClick={() => setReceiving(false)}>ביטול</button>
        </div>
      </form> : !choosing && <div className="entry-actions">
        {offer.status === 'waiting' && <button className="pill secondary-action" onClick={() => setReceiving(true)}>התקבלה הצעה</button>}
        {offer.status !== 'waiting' && <a className="pill secondary-action cancel-link" href={editor(client, offer.id)}><Pencil size={15} aria-hidden="true" />&nbsp;ריביות ומסלולים</a>}
        {offer.status === 'received' && <button className="pill secondary-action" disabled={vault.busy}
          onClick={() => setChoosing(true)}><Check size={15} aria-hidden="true" /> בחירה</button>}
        {(offer.status === 'received' || offer.status === 'waiting') && <button className="pill secondary-action" disabled={vault.busy}
          onClick={() => void change(item => ({ ...item, status: 'declined' }), `הצעת ${offer.bank} נדחתה`)}>דחייה</button>}
        {offer.status === 'declined' && <button className="pill secondary-action" disabled={vault.busy}
          onClick={() => void change(item => ({ ...item, status: item.received ? 'received' : 'waiting' }))}>החזרה</button>}
        <button className="icon-button quiet-button" aria-label={`מחיקת ההצעה של ${offer.bank}`} onClick={() => setRemoving(true)}><Trash2 size={17} aria-hidden="true" /></button>
      </div>}
      {removing && <div className="saved-confirm">
        <p>למחוק את ההצעה של {offer.bank}?</p>
        <div className="entry-actions">
          <button className="pill secondary-action mix-remove" disabled={vault.busy} onClick={() => void vault.crm(crm =>
            ({ ...crm, proposals: crm.proposals.filter(item => item.id !== offer.id) }))}>אישור מחיקה</button>
          <button className="pill secondary-action" onClick={() => setRemoving(false)}>ביטול</button>
        </div>
      </div>}
    </article>
  )
}

const metrics = [
  ['החזר ראשון', 'first'], ['החזר מרבי', 'peak'], ['סך תשלומים', 'total'], ['סך ריבית', 'interest'], ['החזר לכל ₪', 'perShekel'],
] as const

const rateText = (cell?: { rate: number; margin?: number }) => !cell || !Number.isFinite(cell.rate) ? '—'
  : `${cell.rate.toFixed(2)}%${cell.margin !== undefined ? ` (P${cell.margin >= 0 ? '+' : '−'}${Math.abs(cell.margin).toFixed(2)})` : ''}`

function Comparison({ client, requested, offers, target }: { client: Client; requested?: Proposal; offers: Proposal[]; target?: number }) {
  const { limits } = useBankData()
  const columns = offerColumns(requested, offers.filter(item => item.status !== 'declined' && item.status !== 'waiting'))
  if (columns.length < 2) return null
  const amounts = new Set(columns.map(column => Math.round(column.summary.amount)))
  const rows = rateRows(columns)
  const lead = leaders(columns)
  const flags = columns.filter(column => !column.requested).flatMap(column => {
    const warnings = mixBrief(client, column.mix, limits, target, localDate()).mixWarnings
    return warnings.length ? [{ bank: column.bank, warnings }] : []
  })
  const row = (label: string, value: (column: OfferColumn) => number | undefined, format = (number: number) => formatMoney(number, 0)) => {
    const known = columns.filter(column => !column.requested).map(value).filter((item): item is number => item !== undefined)
    const best = known.length > 1 ? Math.min(...known) : undefined
    return <tr><th scope="row">{label}</th>{columns.map(column => {
      const result = value(column)
      return <td key={column.id} className={!column.requested && result !== undefined && result === best ? 'best' : undefined}>
        <bdi>{result === undefined ? '—' : format(result)}</bdi></td>
    })}</tr>
  }
  return (
    <section className="panel">
      <h2>השוואת הצעות</h2>
      {lead.length > 0 && <ul className="compare-leaders">{lead.map(item => <li key={item.label}>{item.label}: <strong>{item.bank}</strong></li>)}</ul>}
      <p className="financing-hint">הערך הנמוך בכל שורה מודגש. תרחיש קיצון: פריים עולה ב־2% ומדד 3% בשנה, מהשנה השנייה.</p>
      {columns.some(column => column.extra !== undefined) && columns.some(column => !column.requested && column.extra === undefined) &&
        <p className="financing-hint">לחלק מההצעות לא הוזנו עמלות וביטוחים, ולכן העלות הכוללת שלהן לא מחושבת.</p>}
      {amounts.size > 1 && <p className="calc-warning">הסכומים שונים בין ההצעות. כדאי להשוות לפי „החזר לכל ₪”.</p>}
      <div className="schedule-scroll compare-scroll" tabIndex={0} role="region" aria-label="טבלת השוואת הצעות">
        <table className="schedule-table compare-table">
          <thead><tr><th scope="col">מדד</th>{columns.map(column => <th scope="col" key={column.id}>{column.bank}{column.chosen && ' ✓'}</th>)}</tr></thead>
          <tbody>
            {metrics.map(([label, key]) => <Fragment key={key}>{row(label, column => column.summary[key],
              key === 'perShekel' ? number => number.toFixed(2) : undefined)}</Fragment>)}
            {row('החזר מרבי בתרחיש קיצון', column => column.stressPeak)}
            {columns.some(column => column.extra !== undefined) && <>
              {row('עמלות וביטוחים', column => column.requested ? undefined : column.extra)}
              {row('עלות כוללת', column => column.requested ? undefined : column.totalCost)}
            </>}
          </tbody>
        </table>
      </div>
      <h3>ריביות לפי מסלול</h3>
      <div className="schedule-scroll compare-scroll" tabIndex={0} role="region" aria-label="ריביות לפי מסלול">
        <table className="schedule-table compare-table">
          <thead><tr><th scope="col">מסלול</th>{columns.map(column => <th scope="col" key={column.id}>{column.bank}</th>)}</tr></thead>
          <tbody>{rows.map(item => <tr key={item.key}><th scope="row">{item.label}</th>{item.cells.map((cell, index) => (
            <td key={columns[index].id} className={!columns[index].requested && cell && cell.rate === item.best ? 'best' : undefined}>
              <bdi>{rateText(cell)}</bdi>
            </td>
          ))}</tr>)}</tbody>
        </table>
      </div>
      {flags.map(item => <div key={item.bank} className="feasibility-notes compare-flags">
        {item.warnings.map(warning => <p key={warning} className="feasibility-warn"><CircleAlert size={17} aria-hidden="true" /><span>{item.bank}: {warning}</span></p>)}
      </div>)}
      {columns.some(column => column.conditions) && <>
        <h3>תנאים והערות</h3>
        <ul className="compare-conditions">{columns.filter(column => column.conditions).map(column =>
          <li key={column.id}><strong>{column.bank}:</strong> {column.conditions}</li>)}</ul>
      </>}
    </section>
  )
}

// Fees, monthly insurance and conditions the bank attached to its offer.
function OfferTerms({ vault, offer }: { vault: Vault; offer: Proposal }) {
  const [open, setOpen] = useState(false)
  const [costs, setCosts] = useState<OfferCosts>(offer.costs ?? {})
  const [conditions, setConditions] = useState(offer.conditions ?? '')
  const summary = [offer.costs?.opening && `פתיחת תיק ${formatMoney(Number(offer.costs.opening), 0)}`,
    offer.costs?.appraisal && `שמאות ${formatMoney(Number(offer.costs.appraisal), 0)}`,
    offer.costs?.insurance && `ביטוחים ${formatMoney(Number(offer.costs.insurance), 0)} לחודש`].filter(Boolean).join(' · ')
  if (!open) return <div className="offer-terms">
    {summary && <p className="financing-hint">{summary}</p>}
    {offer.conditions && <p className="financing-hint">תנאים: {offer.conditions}</p>}
    <button type="button" className="pill secondary-action" onClick={() => setOpen(true)}>עמלות, ביטוחים ותנאים</button>
  </div>
  const field = (key: keyof OfferCosts, label: string) => <label className="calc-field">{label}
    <input inputMode="numeric" value={groupDigits(costs[key] ?? '')} onChange={event => {
      const value = event.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12)
      setCosts(current => ({ ...current, [key]: value || undefined }))
    }} />
  </label>
  return (
    <form className="calc-form offer-terms" onSubmit={async event => {
      event.preventDefault()
      const kept = Object.fromEntries(Object.entries(costs).filter(([, value]) => value)) as OfferCosts
      if (await vault.crm(crm => ({ ...crm, proposals: crm.proposals.map(item => item.id !== offer.id ? item : {
        ...item, costs: Object.keys(kept).length ? kept : undefined, conditions: conditions.trim() || undefined, updated: Date.now(),
      }) }))) setOpen(false)
    }}>
      <div className="mix-fields">
        {field('opening', 'עמלת פתיחת תיק (₪)')}
        {field('appraisal', 'שמאות (₪)')}
        {field('insurance', 'ביטוח חיים ומבנה לחודש (₪)')}
      </div>
      <label className="calc-field">תנאים והערות
        <textarea rows={2} maxLength={500} value={conditions} placeholder="למשל: חובת העברת משכורת" onChange={event => setConditions(event.target.value)} />
      </label>
      <div className="entry-actions">
        <button className="pill secondary-action" type="submit" disabled={vault.busy}>שמירה</button>
        <button className="pill secondary-action" type="button" onClick={() => setOpen(false)}>ביטול</button>
      </div>
    </form>
  )
}

export function proposalTarget(vault: Vault, client: Client, crm: Crm, id: string, freshId: string) {
  const requested = requestedMix(crm, client.id)
  // 'new' starts a mix; 'requested' opens the mix selected for submission, or starts one when the case has none.
  const mixId = id === 'new' ? freshId : id === 'requested' ? requested?.id ?? freshId : id
  const proposal = crm.proposals.find(item => item.id === mixId && item.clientId === client.id)
  if (!proposal && id !== 'new' && id !== 'requested') return
  const mixes = caseMixes(crm, client.id)
  const initial = proposal?.mix ?? (proposal?.bank && requested?.mix ? requested.mix : undefined)
  return {
    initial: { kind: 'mix' as const, ...(initial ?? {
      total: client.loan, index: '0', scenarios: false, changeMonth: '13', rateIncrease: '2', indexIncrease: '2',
      custom: false, customIndex: '0', customRate: '0',
      tracks: [{ id: 1, type: 'fixed' as const, allocation: 'amount' as const, share: client.loan, months: preferredMonths(client.application?.mixPreferences), rate: '',
        useAnchor: false, anchor: '', margin: '0', reset: '60', repayment: 'annuity' as const, grace: 'none' as const, graceMonths: '0' }],
    }) },
    target: {
      title: proposal?.bank ? `הצעת ${proposal.bank}` : proposal ? mixName(proposal, mixes.indexOf(proposal)) : 'תמהיל חדש',
      subtitle: `${client.name} · ${proposal?.bank ? 'עדכן את המסלולים והריביות כפי שהבנק הציע.' : 'כל תמהיל נשמר בתיק. בוחרים בתיק את התמהיל שמגישים לבנקים.'}`,
      save: (mix: NonNullable<Proposal['mix']>) => vault.crm(current => {
        const now = Date.now()
        const existing = current.proposals.find(item => item.id === mixId)
        if (!existing?.bank) return saveCaseMix(current, client.id, mixId, mix, undefined, now)
        // Each saved version of a bank's offer goes to its history: the first is the bank's offer, the later ones its improvements.
        const version = summarizeMix(mix)
        const proposals = current.proposals.map(item => item.id !== existing.id ? item
          : version && existing.status !== 'waiting'
            ? withOfferEvent({ ...item, mix }, { at: now, kind: 'update', text: item.history?.some(event => event.kind === 'update') ? 'עדכון ההצעה' : 'ההצעה הראשונה',
              first: Math.round(version.first), total: Math.round(version.total) })
            : { ...item, mix, updated: now })
        return { ...current, proposals, clients: current.clients.map(item => item.id === client.id ? logged(item, `עודכנה הצעת ${existing.bank}`, now) : item) }
      }),
    },
  }
}

const size = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))}KB` : `${(bytes / 1024 / 1024).toFixed(1)}MB`

// The bank's offer document: attached as PDF, stored encrypted in this browser, opened on demand.
function OfferFile({ vault, offer }: { vault: Vault; offer: Proposal }) {
  const [problem, setProblem] = useState('')
  const picker = (label: string) => <label className="pill secondary-action file-pick">
    <Paperclip size={15} aria-hidden="true" />{label}
    <input type="file" accept="application/pdf,.pdf" className="visually-hidden" disabled={vault.busy} onChange={event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      setProblem('')
      if (!file) return
      if (file.size > maxAttachment) return setProblem('הקובץ גדול מ־10MB.')
      void file.arrayBuffer().then(buffer => vault.attachOffer(offer.id, file.name, new Uint8Array(buffer)))
    }} />
  </label>

  async function open() {
    if (!offer.file) return
    const bytes = await vault.readFile(offer.file.id)
    if (!bytes) return
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
    const link = document.createElement('a')
    link.href = url
    link.download = offer.file.name
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  return (
    <div className="offer-file">
      {offer.file ? <>
        <button type="button" className="offer-file-open" disabled={vault.busy} onClick={() => void open()}>
          <FileText size={18} aria-hidden="true" />
          <span><strong>{offer.file.name}</strong><small>{size(offer.file.size)} · צורף {new Date(offer.file.added).toLocaleDateString('he-IL')}</small></span>
        </button>
        {picker('החלפה')}
        <button type="button" className="icon-button quiet-button" aria-label={`הסרת הקובץ של ${offer.bank}`} disabled={vault.busy}
          onClick={() => void vault.crm(crm => ({ ...crm, proposals: crm.proposals.map(item => item.id === offer.id ? { ...item, file: undefined, updated: Date.now() } : item) }))}>
          <X size={17} aria-hidden="true" /></button>
      </> : picker('צירוף PDF מהבנק')}
      {problem && <p className="form-error" role="alert">{problem}</p>}
    </div>
  )
}

const when = (at: number) => new Date(at).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' })

// Negotiating with one bank: its banker, what to ask for, calls and the versions of its offer.
function Negotiation({ vault, offer, points }: { vault: Vault; offer: Proposal; points: string[] }) {
  const [editingContact, setEditingContact] = useState(false)
  const [name, setName] = useState(offer.contact?.name ?? '')
  const [phone, setPhone] = useState(offer.contact?.phone ?? '')
  const [call, setCall] = useState('')
  const [copied, setCopied] = useState(false)
  const history = offer.history ?? []
  const versions = history.filter(event => event.kind === 'update')
  const whatsapp = offer.contact?.phone ? whatsappLink(offer.contact.phone) : undefined
  const save = (update: (item: Proposal) => Proposal) => vault.crm(crm => ({
    ...crm, proposals: crm.proposals.map(item => item.id === offer.id ? update(item) : item),
  }))

  return (
    <details className="overview-disclosure negotiation">
      <summary><strong>משא ומתן</strong>{points.length > 0 && <small> · <bdi>{points.length}</bdi> נקודות</small>}
        <ChevronDown size={16} aria-hidden="true" /></summary>
      <div className="calc-form">
        <h3>בנקאי</h3>
        {editingContact ? <form className="calc-form" onSubmit={async event => {
          event.preventDefault()
          const contact = name.trim() || phone.trim() ? { name: name.trim(), phone: phone.trim() } : undefined
          if (await save(item => ({ ...item, contact, updated: Date.now() }))) setEditingContact(false)
        }}>
          <div className="mix-fields">
            <label className="calc-field">שם הבנקאי<input value={name} maxLength={80} onChange={event => setName(event.target.value)} /></label>
            <label className="calc-field">טלפון<input type="tel" value={phone} maxLength={30} onChange={event => setPhone(event.target.value)} /></label>
          </div>
          <div className="entry-actions">
            <button className="pill secondary-action" type="submit" disabled={vault.busy}>שמירה</button>
            <button className="pill secondary-action" type="button" onClick={() => setEditingContact(false)}>ביטול</button>
          </div>
        </form> : <div className="negotiation-contact">
          {offer.contact ? <span>{offer.contact.name}{offer.contact.phone && <> · <bdi>{offer.contact.phone}</bdi></>}</span>
            : <span className="quiet-text">לא הוזן בנקאי.</span>}
          {offer.contact?.phone && <a className="icon-button" href={`tel:${offer.contact.phone.replace(/[^\d+]/g, '')}`}
            aria-label={`חיוג אל הבנקאי ב${offer.bank}`}><Phone size={18} /></a>}
          {whatsapp && <a className="icon-button" href={whatsapp} target="_blank" rel="noreferrer"
            aria-label={`וואטסאפ אל הבנקאי ב${offer.bank}`}><MessageCircle size={18} /></a>}
          <button type="button" className="pill secondary-action" onClick={() => setEditingContact(true)}>{offer.contact ? 'עריכה' : 'הוספת בנקאי'}</button>
        </div>}

        {points.length > 0 && <>
          <h3>נקודות למשא ומתן</h3>
          <ul className="negotiation-points">{points.map(point => <li key={point}>{point}</li>)}</ul>
          <button type="button" className="pill secondary-action" onClick={() => {
            void navigator.clipboard?.writeText(`בקשה לשיפור ההצעה:\n${points.map(point => `• ${point}`).join('\n')}`)
              .then(() => setCopied(true))
          }}><Copy size={15} aria-hidden="true" /> העתקה לשליחה לבנקאי</button>
          {copied && <p role="status" className="financing-hint">הנקודות הועתקו.</p>}
        </>}

        {versions.length > 0 && <>
          <h3>גרסאות ההצעה</h3>
          <ol className="negotiation-versions">{versions.map((event, index) => {
            const previous = versions[index - 1]?.total
            const saved = previous !== undefined && event.total !== undefined ? previous - event.total : undefined
            return <li key={event.at}>
              <span>{when(event.at)} · {event.text}</span>
              <span>החזר ראשון <bdi>{event.first === undefined ? '—' : formatMoney(event.first, 0)}</bdi> · סך תשלומים <bdi>{event.total === undefined ? '—' : formatMoney(event.total, 0)}</bdi>
                {saved !== undefined && saved > 0 && <strong className="feasibility-ok"> · חיסכון <bdi>{formatMoney(saved, 0)}</bdi></strong>}</span>
            </li>
          })}</ol>
        </>}

        <h3>יומן שיחות</h3>
        <form className="inline-add" onSubmit={async event => {
          event.preventDefault()
          if (call.trim() && await save(item => withOfferEvent(item, { at: Date.now(), kind: 'call', text: call.trim() }))) setCall('')
        }}>
          <label className="calc-field">מה נאמר<input value={call} maxLength={500} placeholder="למשל: ביקשתי הורדה בפריים" onChange={event => setCall(event.target.value)} /></label>
          <button className="pill secondary-action" type="submit" disabled={vault.busy || !call.trim()}><Plus size={16} aria-hidden="true" />רישום</button>
        </form>
        {history.some(event => event.kind === 'call') && <ul className="negotiation-calls">
          {history.filter(event => event.kind === 'call').reverse().map(event => <li key={event.at}>
            <time dateTime={new Date(event.at).toISOString()}>{when(event.at)}</time><span>{event.text}</span>
          </li>)}
        </ul>}
      </div>
    </details>
  )
}

// Ends the negotiation once a bank is chosen: shows what was saved and moves the case to final approval.
function FinishNegotiation({ vault, client, offers, columns }: { vault: Vault; client: Client; offers: Proposal[]; columns: OfferColumn[] }) {
  const chosen = offers.find(item => item.status === 'chosen')
  if (!chosen || stages.indexOf(client.stage) >= stages.indexOf('approval')) return null
  const savings = offerSavings(columns, chosen.history)
  const waiting = offers.filter(item => item.status === 'waiting').length
  return (
    <section className="panel finish-negotiation">
      <h2>סיום משא ומתן</h2>
      <p>נבחרה ההצעה של <strong>{chosen.bank}</strong>{chosen.reason && <> · {chosen.reason}</>}</p>
      {savings?.fromFirst !== undefined && <p className="feasibility-ok">חיסכון לעומת ההצעה הראשונה של הבנק: <bdi>{formatMoney(savings.fromFirst, 0)}</bdi></p>}
      {savings?.fromCostliest && <p className="feasibility-ok">חיסכון לעומת ההצעה של {savings.fromCostliest.bank}: <bdi>{formatMoney(savings.fromCostliest.amount, 0)}</bdi></p>}
      <p className="financing-hint">{waiting > 0 && `${waiting} הצעות שעדיין ממתינות יסומנו כנדחו. `}משימות המעקב של שאר הבנקים ייסגרו, והתיק יעבור לאישור סופי.</p>
      <button type="button" className="calculate-button" disabled={vault.busy}
        onClick={() => void vault.crm(crm => finishNegotiation(crm, client.id, undefined, undefined, stageTemplates(vault.data?.workspace)))}>
        סיום משא ומתן ומעבר לאישור סופי
      </button>
    </section>
  )
}
