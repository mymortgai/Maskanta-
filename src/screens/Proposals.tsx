import { bankList } from '../storage/workspace'
import { useState, type FormEvent } from 'react'
import { Check, FileText, Layers, Paperclip, Pencil, Send, Trash2, X } from 'lucide-react'
import { maxAttachment } from '../storage/webVault'
import type { Vault } from '../storage/useVault'
import { formatMoney } from '../calculations/display'
import { summarizeMix } from '../calculations/mixInput'
import {
  chooseOffer, daysLeft, localDate, logged, newId, proposalStatuses, receiveOffer, requestedMix, submitToBanks,
  type Client, type Crm, type Proposal,
} from '../storage/crm'
import { dayLabel } from './crmShared'
import { MixBrief } from './MixBrief'
import { SubmissionReadiness } from './SubmissionReadiness'
import { preferredMonths } from '../calculations/mixBrief'

const editor = (client: Client, id: string) => `#client/${client.id}/proposal/${id}`

export function Proposals({ vault, client, crm }: { vault: Vault; client: Client; crm: Crm }) {
  const requested = requestedMix(crm, client.id)
  const offers = crm.proposals.filter(item => item.clientId === client.id && item.bank)
  const requestedSummary = requested?.mix && summarizeMix(requested.mix)

  return (
    <div className="case-section">
      <MixBrief client={client} mix={requested?.mix} target={vault.data?.preferences?.target} />
      <section className="panel">
        <div className="section-heading"><h2>תמהיל מבוקש</h2>
          <a href={editor(client, 'requested')}>{requested?.mix ? <><Pencil size={15} aria-hidden="true" /> עריכה</> : <><Layers size={15} aria-hidden="true" /> בניית תמהיל</>}</a>
        </div>
        {requested?.mix ? <MixFacts mix={requested.mix} summary={requestedSummary} />
          : <p className="quiet-text">עדיין לא נבנה תמהיל לתיק. סכום ההלוואה מהתיק ימולא אוטומטית.</p>}
      </section>
      <SubmissionReadiness client={client} hasRequestedMix={Boolean(requestedSummary)} />
      <Submit vault={vault} client={client} offers={offers} />
      {offers.map(offer => <OfferCard key={offer.id} vault={vault} client={client} offer={offer} />)}
      <Comparison requested={requested} offers={offers} />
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
      <p className="financing-hint">לכל בנק נפתחת הצעה עם עותק של התמהיל המבוקש, ומשימת מעקב בעוד 5 ימים.</p>
      <div className="entry-actions">
        <button className="calculate-button" type="submit" disabled={vault.busy || !names.length}>הגשה ל־{names.length || '…'} בנקים</button>
        <button className="pill secondary-action" type="button" onClick={() => setOpen(false)}>ביטול</button>
      </div>
    </form>
  )
}

function OfferCard({ vault, client, offer }: { vault: Vault; client: Client; offer: Proposal }) {
  const [receiving, setReceiving] = useState(false)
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
        <span className={`stage-chip status-${offer.status}`}>{proposalStatuses[offer.status]}</span>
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
      {receiving ? <form className="calc-form" onSubmit={async event => {
        event.preventDefault()
        if (await vault.crm(crm => receiveOffer(crm, offer.id, validUntil || undefined))) window.location.hash = editor(client, offer.id).slice(1)
      }}>
        <label className="calc-field">בתוקף עד<input type="date" min={localDate()} value={validUntil} onChange={event => setValidUntil(event.target.value)} /></label>
        <p className="financing-hint">אחרי השמירה ייפתח התמהיל לעדכון הריביות והמסלולים של הבנק.</p>
        <div className="entry-actions">
          <button className="pill secondary-action" type="submit" disabled={vault.busy}>שמירה והזנת ריביות</button>
          <button className="pill secondary-action" type="button" onClick={() => setReceiving(false)}>ביטול</button>
        </div>
      </form> : <div className="entry-actions">
        {offer.status === 'waiting' && <button className="pill secondary-action" onClick={() => setReceiving(true)}>התקבלה הצעה</button>}
        {offer.status !== 'waiting' && <a className="pill secondary-action cancel-link" href={editor(client, offer.id)}><Pencil size={15} aria-hidden="true" />&nbsp;ריביות ומסלולים</a>}
        {offer.status === 'received' && <button className="pill secondary-action" disabled={vault.busy}
          onClick={() => void vault.crm(crm => chooseOffer(crm, offer.id))}><Check size={15} aria-hidden="true" /> בחירה</button>}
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

function Comparison({ requested, offers }: { requested?: Proposal; offers: Proposal[] }) {
  const columns = [...(requested ? [{ ...requested, bank: 'מבוקש' }] : []), ...offers.filter(item => item.status !== 'declined' && item.status !== 'waiting')]
    .flatMap(item => {
      const summary = item.mix && summarizeMix(item.mix)
      return summary ? [{ item, summary }] : []
    })
  if (columns.length < 2) return null
  const amounts = new Set(columns.map(column => Math.round(column.summary.amount)))
  return (
    <section className="panel">
      <h2>השוואת הצעות</h2>
      <p className="financing-hint">בתרחיש הבסיס, לפני עמלות וביטוח. הערך הנמוך בכל שורה מודגש.</p>
      {amounts.size > 1 && <p className="calc-warning">הסכומים שונים בין ההצעות. כדאי להשוות לפי „החזר לכל ₪”.</p>}
      <div className="schedule-scroll compare-scroll" tabIndex={0} role="region" aria-label="טבלת השוואת הצעות">
        <table className="schedule-table compare-table">
          <thead><tr><th scope="col">מדד</th>{columns.map(({ item }) => <th scope="col" key={item.id}>{item.bank}{item.status === 'chosen' && ' ✓'}</th>)}</tr></thead>
          <tbody>{metrics.map(([label, key]) => {
            const best = Math.min(...columns.map(column => column.summary[key]))
            return <tr key={key}><th scope="row">{label}</th>{columns.map(({ item, summary }) => (
              <td key={item.id} className={summary[key] === best ? 'best' : undefined}>
                <bdi>{key === 'perShekel' ? summary[key].toFixed(2) : formatMoney(summary[key], 0)}</bdi>
              </td>
            ))}</tr>
          })}</tbody>
        </table>
      </div>
    </section>
  )
}

export function proposalTarget(vault: Vault, client: Client, crm: Crm, id: string) {
  const proposal = id === 'requested' ? requestedMix(crm, client.id) : crm.proposals.find(item => item.id === id && item.clientId === client.id)
  if (id !== 'requested' && !proposal) return
  const base = requestedMix(crm, client.id)?.mix
  const initial = proposal?.mix ?? (id !== 'requested' && base ? base : undefined)
  return {
    initial: { kind: 'mix' as const, ...(initial ?? {
      total: client.loan, index: '0', scenarios: false, changeMonth: '13', rateIncrease: '2', indexIncrease: '2',
      custom: false, customIndex: '0', customRate: '0',
      tracks: [{ id: 1, type: 'fixed' as const, allocation: 'amount' as const, share: client.loan, months: preferredMonths(client.application?.mixPreferences), rate: '',
        useAnchor: false, anchor: '', margin: '0', reset: '60', repayment: 'annuity' as const, grace: 'none' as const, graceMonths: '0' }],
    }) },
    target: {
      title: proposal?.bank ? `הצעת ${proposal.bank}` : 'תמהיל מבוקש',
      subtitle: `${client.name} · ${proposal?.bank ? 'עדכן את המסלולים והריביות כפי שהבנק הציע.' : 'התמהיל שמגישים לבנקים.'}`,
      save: (mix: NonNullable<Proposal['mix']>) => vault.crm(current => {
        const now = Date.now()
        const existing = id === 'requested' ? requestedMix(current, client.id) : current.proposals.find(item => item.id === id)
        const proposals = existing
          ? current.proposals.map(item => item.id === existing.id ? { ...item, mix, updated: now } : item)
          : [...current.proposals, { id: newId(), clientId: client.id, bank: '', status: 'received' as const, notes: '', mix, updated: now }]
        const note = existing?.bank ? `עודכנה הצעת ${existing.bank}` : 'התמהיל המבוקש עודכן'
        return { ...current, proposals, clients: current.clients.map(item => item.id === client.id ? logged(item, note, now) : item) }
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
