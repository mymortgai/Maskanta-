import { dealTypes, validDate, type DealType } from './preferences.ts'
import type { DraftTrack } from '../types.ts'

// Client cases, meetings and tasks. Borrowers' ID numbers and client documents are stored,
// encrypted in this browser only; card and bank account numbers are not part of the model.

export const stages = [
  'first-meeting', 'feasibility', 'mix', 'submitted', 'offers', 'negotiation', 'approval', 'closed',
] as const
export type Stage = (typeof stages)[number]

export const stageLabels: Record<Stage, string> = {
  'first-meeting': 'פגישה ראשונה',
  feasibility: 'בדיקת היתכנות',
  mix: 'בניית תמהיל',
  submitted: 'הגשה לבנקים',
  offers: 'קבלת הצעות והשוואה',
  negotiation: 'משא ומתן ובחירת בנק',
  approval: 'אישור סופי',
  closed: 'סגירה',
}

export const employmentLabels = { salaried: 'שכיר', self: 'עצמאי', pension: 'פנסיונר', other: 'אחר' } as const
export type Employment = keyof typeof employmentLabels

export const meetingTypes = {
  intro: 'היכרות', mix: 'בניית תמהיל', bank: 'פגישה בבנק', signing: 'חתימות', phone: 'שיחת טלפון', appraisal: 'ביקור שמאי', other: 'אחר',
} as const
export type MeetingType = keyof typeof meetingTypes

export function yearsSince(date: string | undefined, today = localDate()) {
  if (!date || !validDate(date) || date > today) return
  return Number(today.slice(0, 4)) - Number(date.slice(0, 4)) - (today.slice(5) < date.slice(5) ? 1 : 0)
}

export const maritalStatusLabels = { single: 'רווק/ה', married: 'נשוי/אה', partners: 'ידועים בציבור', divorced: 'גרוש/ה', widowed: 'אלמן/ה', separated: 'פרוד/ה' } as const
export const creditHistoryLabels = { clean: 'תקינה', issues: 'היו בעיות' } as const
export const maxLoans = 10
export const purchaseTypeLabels = { contractor: 'מקבלן', 'second-hand': 'יד שנייה' } as const
export const maxPayments = 12
export const riskLabels = {
  stable: 'יציבות: החזר קבוע וצפוי', balanced: 'איזון בין יציבות לחיסכון', saving: 'חיסכון: מוכן לשינויים בהחזר',
} as const
export const expectedChangeLabels = {
  early: 'פירעון מוקדם צפוי', sale: 'מכירת נכס', inheritance: 'ירושה או סכום צפוי',
  'income-up': 'עלייה צפויה בהכנסה', 'income-down': 'ירידה צפויה בהכנסה',
} as const
export const serviceTypeLabels = { military: 'שירות חובה', civilian: 'שירות לאומי / אזרחי', none: 'ללא שירות' } as const

export type Borrower = {
  name: string
  income: string
  employment: Employment
  commitments: string
  identityNumber?: string
  siblings?: string
  serviceType?: keyof typeof serviceTypeLabels
  serviceMonths?: string
  phone?: string
  email?: string
  address?: string
  employer?: string
  jobTitle?: string
  employmentStart?: string
  payslips?: string[]
  usePayslipAverage?: boolean
  additionalIncome?: { source: string; amount: string }[]
  birthDate?: string
  // Existing loans; when listed, their monthly payments make up `commitments`.
  loans?: ExistingLoan[]
  // A self-employed borrower's annual net income from the last two tax assessments.
  assessments?: string[]
  useAssessmentAverage?: boolean
}
export type ExistingLoan = { kind: string; monthly: string; ends?: string }

// A guarantor: a regular one only signs; a supporting one's income also counts toward the repayment ratio.
export const guarantorKindLabels = { regular: 'ערב רגיל', supporting: 'ערב תומך' } as const
export const guarantorRelationLabels = {
  parent: 'הורה', sibling: 'אח/אחות', relative: 'קרוב משפחה אחר', friend: 'חבר/ה', other: 'אחר',
} as const
export const maxGuarantors = 2
export type Guarantor = Borrower & {
  kind: keyof typeof guarantorKindLabels
  relation?: keyof typeof guarantorRelationLabels
  maritalStatus?: keyof typeof maritalStatusLabels
  ownsProperty?: boolean
}
export type Application = {
  purpose?: string
  dealType?: string
  propertyLocation?: string
  equity?: string
  maritalStatus?: keyof typeof maritalStatusLabels
  marriageDate?: string
  childrenUnder21?: string
  eligibilityNotes?: string
  propertyType?: DealType
  creditHistory?: keyof typeof creditHistoryLabels
  creditNotes?: string
  mixPreferences?: MixPreferences
  submission?: Submission
}
// What the banks need: property registration, the purchase, the payment schedule and the people involved.
// The account's bank is kept by name only; account numbers are not part of the model.
export type Submission = {
  block?: string
  parcel?: string
  subParcel?: string
  rooms?: string
  area?: string
  purchaseType?: keyof typeof purchaseTypeLabels
  contractDate?: string
  payments?: SellerPayment[]
  lawyer?: Contact
  appraiser?: Contact
  seller?: Contact
  homeBank?: string
  targetBanks?: string[]
}
export type SellerPayment = { date?: string; amount: string }
export type Contact = { name: string; phone: string }
// What the client wants from the mix, gathered before it is built.
export type MixPreferences = {
  desiredPayment?: string
  maxPayment?: string
  termYears?: string
  risk?: keyof typeof riskLabels
  avoidIndexed?: boolean
  limitPrime?: boolean
  changes?: (keyof typeof expectedChangeLabels)[]
  changeNotes?: string
  bridge?: { amount: string; months: string }
  refinance?: { tracks: RefinanceTrack[] }
}
/** The bank's approval in principle; `changed` marks an approval that differs from the chosen offer. */
export type PrincipleApproval = { bank?: string; date?: string; validUntil?: string; amount?: string; changed?: boolean; changes?: string }
/** The appraisal: the appraiser, the visit (kept in the calendar as `meetingId`), the fee and the value set. */
export type Appraisal = { name?: string; phone?: string; date?: string; time?: string; fee?: string; value?: string; meetingId?: string }
/** A life or property policy and its pledge to the bank. Property insurance can be bought through the bank. */
export type Policy = { company?: string; premium?: string; pledged?: boolean; pledgeDate?: string; viaBank?: boolean }
export type Insurance = { life?: Policy; property?: Policy }
export const insuranceTask = 'ביטוח חיים וביטוח מבנה'
/** Signing at the bank: when and where (kept in the calendar as `meetingId`) and what the borrowers bring. */
export type Signing = { date?: string; time?: string; place?: string; bring?: string[]; meetingId?: string }
export const maxBringItems = 15
export const signingTask = 'לתאם חתימות'
/** The loan paid out to the seller: one tranche, or several following the purchase payments. */
export type Tranche = { date?: string; amount: string; done?: boolean }
export const trancheTask = 'העברת פעימה'
export type Closing = { approval?: PrincipleApproval; appraisal?: Appraisal; insurance?: Insurance; signing?: Signing; payout?: Tranche[] }
export const approvalReminder = 'תוקף האישור העקרוני מסתיים'

export type RefinanceTrack = { kind: string; balance: string; rate: string; monthsLeft: string }
export type LogItem = { at: number; text: string }
// `stage: 'closing'` marks the documents the bank needs for final approval.
export type DocumentItem = { id: string; title: string; received: boolean; at?: number; file?: Attachment; stage?: 'closing' | 'guarantor' }
// The advisor's fee for a case: a shekel amount, kept apart for shared (partner) cases and own cases.
export const feeKindLabels = { shared: 'תיק משותף', own: 'תיק שלי' } as const
export type FeeKind = keyof typeof feeKindLabels
export const feeStatusLabels = { expected: 'צפוי', pending: 'ממתין', received: 'התקבל', lost: 'לא התקבל' } as const
export type FeeStatus = keyof typeof feeStatusLabels
// `settledAt` is the day the fee was received, or marked as one that will not be paid.
export type Fee = {
  kind: FeeKind; partner?: string; amount?: string; condition?: string; status: FeeStatus
  settledAt?: string; receivedAmount?: string
}
export const feeTask = 'לגבות שכר טרחה'

export type Client = {
  id: string
  name: string
  phone: string
  stage: Stage
  closedAt?: number
  loan: string
  price: string
  recognizedValue?: string
  application?: Application
  // `feeAgreement` is kept only in older data; the fee itself lives in `fee`.
  handoff?: { receivedStage: Stage; context: string; feeAgreement?: string }
  fee?: Fee
  // Final approval: the bank's approval in principle, and later appraisal, insurance, signing and payout.
  closing?: Closing
  nextStep: string
  nextDate?: string
  notes: string
  borrowers: Borrower[]
  guarantors?: Guarantor[]
  log: LogItem[]
  // Checklist and encrypted file references.
  documents?: DocumentItem[]
  created: number
  updated: number
}
export type Meeting = {
  id: string
  clientId?: string
  type: MeetingType
  date: string
  time: string
  minutes: number
  location: string
  notes: string
  summary?: string
}
// A task's status is open, in progress or done. `done` stays the source of truth for older data;
// `progress` marks a task the advisor is working on. `stage` files the task under a case stage.
export const taskWaitingLabels = { client: 'לקוח', bank: 'בנק', partner: 'יועץ שותף', other: 'גורם אחר' } as const
export type TaskWaiting = keyof typeof taskWaitingLabels
export type Task = {
  id: string; clientId?: string; title: string; due?: string; done: boolean; created: number
  stage?: Stage; progress?: boolean
  priority?: 'urgent'; note?: string; waitingFor?: TaskWaiting; followUp?: string
  checklist?: { id: string; title: string; done: boolean }[]
  outcome?: string
}
export type TaskStatus = 'open' | 'progress' | 'done'
export const taskStatusLabels: Record<TaskStatus, string> = { open: 'פתוח', progress: 'בטיפול', done: 'בוצע' }
export const taskStatus = (task: Pick<Task, 'done' | 'progress'>): TaskStatus => task.done ? 'done' : task.progress ? 'progress' : 'open'
export function withStatus(task: Task, status: TaskStatus): Task {
  const next: Task = { ...task, done: status === 'done' }
  delete next.progress
  if (status === 'progress') next.progress = true
  return next
}
export const banks = ['בנק הפועלים', 'מזרחי טפחות', 'בנק לאומי', 'בנק דיסקונט', 'בנק ירושלים'] as const

export const proposalStatuses = { waiting: 'ממתינה לתשובה', received: 'התקבלה', chosen: 'נבחרה', declined: 'נדחתה' } as const
export type ProposalStatus = keyof typeof proposalStatuses

// The requested mix (bank is empty) and each bank's offer. `mix` keeps the mix builder's own fields.
export type ProposalMix = {
  total: string; index: string; tracks: DraftTrack[]; scenarios: boolean; changeMonth: string
  rateIncrease: string; indexIncrease: string; custom: boolean; customIndex: string; customRate: string
}
export type Proposal = {
  id: string
  clientId: string
  bank: string
  status: ProposalStatus
  sent?: string
  received?: string
  validUntil?: string
  notes: string
  mix?: ProposalMix
  // A mix the advisor built for the case (no bank): its name, and whether it is the one submitted to banks.
  title?: string
  selected?: true
  // The bank's offer document, kept encrypted apart from the vault.
  file?: Attachment
  // One-off costs and the monthly insurance quoted with the offer, and its conditions.
  costs?: OfferCosts
  conditions?: string
  // Negotiation: the banker, calls and each version of the offer, and why it was chosen.
  contact?: Contact
  history?: OfferEvent[]
  reason?: string
  updated: number
}
/** A call with the bank, or a version of its offer recorded when its rates were updated. */
export type OfferEvent = { at: number; kind: 'call' | 'update'; text: string; first?: number; total?: number }
export const maxOfferEvents = 60
export type OfferCosts = { opening?: string; appraisal?: string; insurance?: string }
export type Attachment = { id: string; name: string; size: number; added: number }
export type Crm = { clients: Client[]; meetings: Meeting[]; tasks: Task[]; proposals: Proposal[] }

export const maxBorrowers = 4
const maxLog = 200

export function newId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8, '0')).join('')
}

export function localDate(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function addDays(date: string, days: number) {
  const value = new Date(date + 'T12:00:00')
  value.setDate(value.getDate() + days)
  return localDate(value)
}

export function blankClient(name: string, now = Date.now()): Client {
  return {
    id: newId(), name: name.trim(), phone: '', stage: 'first-meeting', loan: '', price: '', nextStep: '', notes: '',
    borrowers: [{ name: name.trim(), income: '', employment: 'salaried', commitments: '' }],
    log: [{ at: now, text: 'התיק נפתח' }], created: now, updated: now,
  }
}

export function logged(client: Client, text: string, now = Date.now()): Client {
  return { ...client, updated: now, log: [{ at: now, text }, ...client.log].slice(0, maxLog) }
}

// A starting checklist of documents for the case, by the borrowers' employment.
export function documentChecklist(client: Client): DocumentItem[] {
  const kinds = new Set(client.borrowers.map(borrower => borrower.employment))
  const titles = [
    'צילום תעודות זהות וספח',
    ...kinds.has('salaried') ? ['3 תלושי שכר אחרונים', 'טופס 106 אחרון'] : [],
    ...kinds.has('self') ? ['שומות מס לשנתיים האחרונות', 'אישור רו״ח על הכנסה שוטפת'] : [],
    ...kinds.has('pension') ? ['אישור על קצבת פנסיה'] : [],
    ...kinds.has('other') ? ['אישור על מקור ההכנסה'] : [],
    'דפי עו״ש ל־3 חודשים אחרונים',
    ...client.borrowers.some(borrower => Number(borrower.commitments) > 0) ? ['דוח יתרות הלוואות קיימות'] : [],
    'אישור על הון עצמי ומקורותיו',
    'חוזה רכישה או זיכרון דברים',
    'נסח טאבו או אישור זכויות',
  ]
  return titles.map(title => ({ id: newId(), title, received: false }))
}

export const guarantorLabel = (guarantor: Guarantor, index: number) =>
  `ערב ${index + 1}${guarantor.name.trim() ? ` · ${guarantor.name.trim().slice(0, 30)}` : ''}`

// The documents the bank asks of each guarantor, by their employment.
export function guarantorDocumentTitles(client: Client) {
  return (client.guarantors ?? []).flatMap((guarantor, index) => {
    const label = guarantorLabel(guarantor, index)
    const income = {
      salaried: ['3 תלושי שכר אחרונים'], self: ['שומות מס לשנתיים האחרונות'],
      pension: ['אישור על קצבת פנסיה'], other: ['אישור על מקור ההכנסה'],
    }[guarantor.employment]
    return ['צילום תעודת זהות וספח', ...income, 'דפי עו״ש ל־3 חודשים אחרונים', 'דוח נתוני אשראי']
      .map(title => `${label}: ${title}`)
  })
}

/** Adds the guarantors' documents the case does not list yet. */
export function addGuarantorDocuments(client: Client, now = Date.now()): Client {
  const listed = new Set((client.documents ?? []).map(item => item.title))
  const fresh = guarantorDocumentTitles(client).filter(title => !listed.has(title))
    .map(title => ({ id: newId(), title, received: false, stage: 'guarantor' as const }))
  const documents = [...client.documents ?? [], ...fresh].slice(0, 60)
  return logged({ ...client, documents }, 'נפתחה רשימת מסמכי ערבים', now)
}

export const closingDocumentsTask = 'להשלים מסמכים לבנק'

// The documents the bank asks for before signing, by the deal and the insurance.
export function closingDocumentTitles(client: Client) {
  const insurance = client.closing?.insurance
  return [
    'צילום תעודות זהות וספח של כל הלווים',
    'נסח טאבו או אישור זכויות עדכני',
    'הערת אזהרה לטובת הבנק',
    'ייפוי כוח בלתי חוזר',
    'התחייבות לרישום משכנתא',
    ...client.application?.submission?.purchaseType === 'contractor' ? ['מכתב החרגה וערבות חוק מכר'] : [],
    'אישור שעבוד ביטוח חיים',
    ...insurance?.property?.viaBank ? [] : ['אישור שעבוד ביטוח מבנה'],
    'אישור על יתרת ההון העצמי',
  ]
}

/** Adds the final-approval documents the case does not list yet. */
export function addClosingDocuments(client: Client, now = Date.now()): Client {
  const listed = new Set((client.documents ?? []).map(item => item.title))
  const fresh = closingDocumentTitles(client).filter(title => !listed.has(title))
    .map(title => ({ id: newId(), title, received: false, stage: 'closing' as const }))
  const documents = [...client.documents ?? [], ...fresh].slice(0, 60)
  return logged({ ...client, documents }, 'נפתחה רשימת מסמכים לבנק', now)
}

// Tasks opened automatically when a case enters a stage.
export const stageTasks: Partial<Record<Stage, { title: string; days: number }[]>> = {
  feasibility: [{ title: 'לבדוק הכנסות, התחייבויות ויחס החזר', days: 2 }],
  mix: [{ title: 'לבנות תמהילים ולבחור תמהיל להגשה', days: 3 }],
  submitted: [{ title: 'לעקוב אחרי הצעות הבנקים', days: 5 }],
  offers: [{ title: 'להשוות הצעות ולבדוק תוקף', days: 2 }],
  approval: [
    { title: 'לתאם שמאות', days: 3 },
    { title: 'ביטוח חיים וביטוח מבנה', days: 7 },
    { title: 'להשלים מסמכים לבנק', days: 7 },
    { title: 'לתאם חתימות', days: 10 },
  ],
}

export function moveStage(crm: Crm, clientId: string, stage: Stage, today = localDate(), now = Date.now(),
  templates: Partial<Record<Stage, { title: string; days: number }[]>> = stageTasks): Crm {
  const client = crm.clients.find(item => item.id === clientId)
  if (!client || client.stage === stage) return crm
  const tasks = (client.handoff ? [] : templates[stage] ?? []).map(item => ({
    id: newId(), clientId, title: item.title, due: addDays(today, item.days), done: false, created: now, stage,
  }))
  return {
    ...crm,
    clients: crm.clients.map(item => item.id === clientId ? logged({ ...item, stage, closedAt: stage === 'closed' ? now : undefined }, `מעבר לשלב: ${stageLabels[stage]}`, now) : item),
    tasks: [...tasks, ...crm.tasks],
  }
}

export function correctStage(crm: Crm, clientId: string, stage: Stage, now = Date.now()): Crm {
  const client = crm.clients.find(item => item.id === clientId)
  if (!client || client.stage === stage) return crm
  return {
    ...crm,
    clients: crm.clients.map(item => item.id === clientId
      ? logged({ ...item, stage, closedAt: stage === 'closed' ? now : undefined }, `תיקון שלב: ${stageLabels[item.stage]} ← ${stageLabels[stage]}`, now)
      : item),
  }
}

// The attachment ids the data still refers to; any other stored file can be removed.
export function attachments(crm: { clients?: Client[]; proposals?: Proposal[] }): Attachment[] {
  return [
    ...(crm.proposals ?? []).flatMap(item => item.file ? [item.file] : []),
    ...(crm.clients ?? []).flatMap(client => (client.documents ?? []).flatMap(item => item.file ? [item.file] : [])),
  ]
}

export function attachmentsInUse(crm: Parameters<typeof attachments>[0]) {
  return new Set(attachments(crm).map(file => file.id))
}

/** The mixes built for a case, in the order they were added. */
export const caseMixes = (crm: Crm, clientId: string) => crm.proposals.filter(item => item.clientId === clientId && !item.bank)

export const maxCaseMixes = 10
export const mixName = (mix: Proposal, index: number) => mix.title?.trim() || `תמהיל ${index + 1}`

/** The mix submitted to banks: the one selected, or the case's only mix. */
export function requestedMix(crm: Crm, clientId: string) {
  const mixes = caseMixes(crm, clientId)
  return mixes.find(item => item.selected) ?? (mixes.length === 1 ? mixes[0] : undefined)
}

/**
 * Adds or updates a case mix. When a second mix joins a case whose only mix was submitted
 * implicitly, that one is marked as selected, so the choice does not change by itself.
 */
export function saveCaseMix(crm: Crm, clientId: string, id: string, mix: ProposalMix, title?: string, now = Date.now()): Crm {
  const mixes = caseMixes(crm, clientId)
  const existing = mixes.find(item => item.id === id)
  if (!existing && mixes.length >= maxCaseMixes) return crm
  const implicit = !existing && mixes.length === 1 && !mixes[0].selected ? mixes[0].id : undefined
  const name = title?.trim().slice(0, 60)
  const proposals = existing
    ? crm.proposals.map(item => item.id === id ? { ...item, mix, ...name && { title: name }, updated: now } : item)
    : [...crm.proposals.map(item => item.id === implicit ? { ...item, selected: true as const } : item),
      { id, clientId, bank: '', status: 'received' as const, notes: '', mix, title: name || `תמהיל ${mixes.length + 1}`, updated: now }]
  const note = existing ? `עודכן ${mixName(existing, mixes.indexOf(existing))}` : `נבנה ${name || `תמהיל ${mixes.length + 1}`}`
  return { ...crm, proposals, clients: crm.clients.map(item => item.id === clientId ? logged(item, note, now) : item) }
}

function unselected(item: Proposal): Proposal {
  const next = { ...item }
  delete next.selected
  return next
}

/** Marks one of the case's mixes as the one submitted to banks. */
export function selectMix(crm: Crm, clientId: string, id: string, now = Date.now()): Crm {
  const mixes = caseMixes(crm, clientId)
  const index = mixes.findIndex(item => item.id === id)
  if (index === -1) return crm
  const ids = new Set(mixes.map(item => item.id))
  const proposals = crm.proposals.map(item => !ids.has(item.id) ? item
    : item.id === id ? { ...item, selected: true as const } : unselected(item))
  return { ...crm, proposals, clients: crm.clients.map(item => item.id === clientId
    ? logged(item, `נבחר להגשה: ${mixName(mixes[index], index)}`, now) : item) }
}

/** Renames, copies or removes one of the case's mixes. */
export function renameMix(crm: Crm, id: string, title: string, now = Date.now()): Crm {
  const name = title.trim().slice(0, 60)
  return name ? { ...crm, proposals: crm.proposals.map(item => item.id === id && !item.bank ? { ...item, title: name, updated: now } : item) } : crm
}

export function duplicateMix(crm: Crm, clientId: string, id: string, now = Date.now()): Crm {
  const mixes = caseMixes(crm, clientId)
  const index = mixes.findIndex(item => item.id === id)
  const source = mixes[index]
  if (!source?.mix) return crm
  return saveCaseMix(crm, clientId, newId(), structuredClone(source.mix), `${mixName(source, index)} (עותק)`.slice(0, 60), now)
}

export function removeMix(crm: Crm, clientId: string, id: string, now = Date.now()): Crm {
  const mixes = caseMixes(crm, clientId)
  const index = mixes.findIndex(item => item.id === id)
  if (index === -1) return crm
  return { ...crm, proposals: crm.proposals.filter(item => item.id !== id),
    clients: crm.clients.map(item => item.id === clientId ? logged(item, `נמחק ${mixName(mixes[index], index)}`, now) : item) }
}

// Submits the requested mix to banks: one waiting offer and one follow-up task per bank.
export function submitToBanks(crm: Crm, clientId: string, names: string[], today = localDate(), now = Date.now()): Crm {
  const requested = requestedMix(crm, clientId)
  const existing = new Set(crm.proposals.filter(item => item.clientId === clientId).map(item => item.bank))
  const fresh = names.map(name => name.trim()).filter(name => name && !existing.has(name))
  if (!fresh.length) return crm
  const proposals: Proposal[] = fresh.map(bank => ({
    id: newId(), clientId, bank, status: 'waiting', sent: today, notes: '', updated: now,
    ...requested?.mix && { mix: structuredClone(requested.mix) },
  }))
  const tasks: Task[] = fresh.map(bank => ({
    id: newId(), clientId, title: `מעקב הצעה · ${bank}`, due: addDays(today, 5), done: false, created: now, stage: 'submitted',
  }))
  let next: Crm = { ...crm, proposals: [...crm.proposals, ...proposals], tasks: [...tasks, ...crm.tasks] }
  next = { ...next, clients: next.clients.map(item => item.id === clientId ? logged(item, `הוגש ל: ${fresh.join(', ')}`, now) : item) }
  const client = next.clients.find(item => item.id === clientId)
  if (client && stages.indexOf(client.stage) < stages.indexOf('submitted')) next = moveStage(next, clientId, 'submitted', today, now)
  return next
}

// Records a bank's answer, closes its follow-up task and reminds two days before the offer expires.
export function receiveOffer(crm: Crm, proposalId: string, validUntil: string | undefined, today = localDate(), now = Date.now()): Crm {
  const offer = crm.proposals.find(item => item.id === proposalId)
  if (!offer || !offer.bank) return crm
  const followUp = `מעקב הצעה · ${offer.bank}`
  const tasks = crm.tasks.map(task => task.clientId === offer.clientId && task.title === followUp ? { ...task, done: true } : task)
  if (validUntil) {
    const remind = addDays(validUntil, -2)
    tasks.unshift({ id: newId(), clientId: offer.clientId, title: `תוקף הצעת ${offer.bank} מסתיים`,
      due: remind < today ? today : remind, done: false, created: now, stage: 'offers' })
  }
  let next: Crm = {
    ...crm, tasks,
    proposals: crm.proposals.map(item => item.id === proposalId
      ? { ...item, status: 'received', received: today, ...validUntil && { validUntil }, updated: now } : item),
    clients: crm.clients.map(item => item.id === offer.clientId ? logged(item, `התקבלה הצעה מ${offer.bank}`, now) : item),
  }
  const client = next.clients.find(item => item.id === offer.clientId)
  if (client && stages.indexOf(client.stage) < stages.indexOf('offers')) next = moveStage(next, offer.clientId, 'offers', today, now)
  return next
}

export function chooseOffer(crm: Crm, proposalId: string, today = localDate(), now = Date.now(), reason = ''): Crm {
  const offer = crm.proposals.find(item => item.id === proposalId)
  if (!offer || !offer.bank) return crm
  const why = reason.trim().slice(0, 300)
  let next: Crm = {
    ...crm,
    proposals: crm.proposals.map(item => item.clientId !== offer.clientId || !item.bank ? item
      : item.id === proposalId ? { ...item, status: 'chosen', reason: why || undefined, updated: now }
        : item.status === 'chosen' ? { ...item, status: 'received', reason: undefined, updated: now } : item),
    clients: crm.clients.map(item => item.id === offer.clientId ? logged(item, `נבחרה הצעת ${offer.bank}${why ? `: ${why}` : ''}`, now) : item),
  }
  const client = next.clients.find(item => item.id === offer.clientId)
  if (client && stages.indexOf(client.stage) < stages.indexOf('negotiation')) next = moveStage(next, offer.clientId, 'negotiation', today, now)
  return next
}

// Ends the negotiation: offers still waiting are declined, the other banks' follow-ups are closed,
// and the case moves on to final approval.
export function finishNegotiation(crm: Crm, clientId: string, today = localDate(), now = Date.now(),
  templates: Partial<Record<Stage, { title: string; days: number }[]>> = stageTasks): Crm {
  const chosen = crm.proposals.find(item => item.clientId === clientId && item.bank && item.status === 'chosen')
  if (!chosen) return crm
  const others = crm.proposals.filter(item => item.clientId === clientId && item.bank && item.id !== chosen.id).map(item => item.bank)
  const closing = new Set(others.flatMap(bank => [`מעקב הצעה · ${bank}`, `תוקף הצעת ${bank} מסתיים`]))
  let next: Crm = {
    ...crm,
    proposals: crm.proposals.map(item => item.clientId === clientId && item.bank && item.status === 'waiting'
      ? { ...item, status: 'declined', updated: now } : item),
    tasks: crm.tasks.map(task => task.clientId === clientId && !task.done && closing.has(task.title) ? { ...task, done: true } : task),
    clients: crm.clients.map(item => item.id === clientId ? logged(item, `הסתיים משא ומתן. נבחר ${chosen.bank}`, now) : item),
  }
  const client = next.clients.find(item => item.id === clientId)
  if (client && stages.indexOf(client.stage) < stages.indexOf('approval')) next = moveStage(next, clientId, 'approval', today, now, templates)
  return next
}

// Records the approval in principle and reminds a week before it expires, replacing an earlier reminder.
export function saveApproval(crm: Crm, clientId: string, approval: PrincipleApproval, today = localDate(), now = Date.now()): Crm {
  const client = crm.clients.find(item => item.id === clientId)
  if (!client) return crm
  const kept = Object.fromEntries(Object.entries(approval).filter(([, value]) => value !== undefined && value !== '' && value !== false)) as PrincipleApproval
  const tasks = crm.tasks.filter(task => !(task.clientId === clientId && !task.done && task.title === approvalReminder))
  if (kept.validUntil) {
    const remind = addDays(kept.validUntil, -7)
    tasks.unshift({ id: newId(), clientId, title: approvalReminder, due: remind < today ? today : remind, done: false, created: now, stage: 'approval' })
  }
  const closing = { ...client.closing, approval: Object.keys(kept).length ? kept : undefined }
  return {
    ...crm, tasks,
    clients: crm.clients.map(item => item.id === clientId ? logged({ ...item, closing },
      client.closing?.approval ? 'האישור העקרוני עודכן' : `התקבל אישור עקרוני${kept.bank ? ` מ${kept.bank}` : ''}`, now) : item),
  }
}

/** What the borrowers bring to the signing, by the case's insurance. */
export function signingChecklist(client: Client) {
  return [
    'תעודות זהות מקוריות של כל הלווים',
    'פרטי החשבון לחיוב ההחזר החודשי',
    'אישור שעבוד ביטוח חיים',
    ...client.closing?.insurance?.property?.viaBank ? [] : ['אישור שעבוד ביטוח מבנה'],
    'חוזה הרכישה',
    ...client.guarantors?.length
      ? [client.guarantors.length > 1 ? 'הערבים מגיעים לחתימה עם תעודות זהות מקוריות' : 'הערב מגיע לחתימה עם תעודת זהות מקורית']
      : [],
  ]
}

// Records the signing: the appointment goes to the calendar and the stage task to arrange it is closed.
export function saveSigning(crm: Crm, clientId: string, signing: Signing, now = Date.now()): Crm {
  const client = crm.clients.find(item => item.id === clientId)
  if (!client) return crm
  const kept: Signing = {
    ...signing.date && { date: signing.date }, ...signing.time && { time: signing.time },
    ...signing.place?.trim() && { place: signing.place.trim() },
    ...signing.bring?.some(item => item.trim()) && { bring: signing.bring.map(item => item.trim()).filter(Boolean).slice(0, maxBringItems) },
  }
  const previous = client.closing?.signing
  let meetings = crm.meetings
  if (kept.date && kept.time) {
    const existing = previous?.meetingId ? meetings.find(item => item.id === previous.meetingId) : undefined
    const meeting: Meeting = {
      notes: '', minutes: 90, ...existing, id: existing?.id ?? newId(), clientId, type: 'signing', date: kept.date, time: kept.time,
      location: (kept.place ?? '').slice(0, 160),
    }
    meetings = existing ? meetings.map(item => item.id === meeting.id ? meeting : item) : [...meetings, meeting]
    kept.meetingId = meeting.id
  } else if (previous?.meetingId) meetings = meetings.filter(item => item.id !== previous.meetingId)
  const tasks = kept.meetingId ? crm.tasks.map(task => task.clientId === clientId && !task.done && task.title === signingTask ? { ...task, done: true } : task) : crm.tasks
  const note = kept.meetingId && (kept.date !== previous?.date || kept.time !== previous?.time) ? `נקבעו חתימות ל־${kept.date} ${kept.time}` : 'פרטי החתימות עודכנו'
  return {
    ...crm, meetings, tasks,
    clients: crm.clients.map(item => item.id !== clientId ? item : logged({
      ...item, closing: { ...item.closing, signing: Object.keys(kept).length ? kept : undefined },
    }, note, now)),
  }
}

/** Loan tranches by the payments to the seller: the equity pays the first payments and the loan the last ones. */
export function payoutFromSchedule(payments: SellerPayment[], loan: number): Tranche[] {
  let left = loan
  const tranches: Tranche[] = []
  for (const payment of [...payments].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '')).reverse()) {
    if (left <= 0) break
    const part = Math.min(Number(payment.amount) || 0, left)
    if (part > 0) tranches.unshift({ date: payment.date, amount: String(part) })
    left -= part
  }
  return tranches
}

// Records the payout and keeps one reminder per tranche still to pay, two days ahead.
export function savePayout(crm: Crm, clientId: string, tranches: Tranche[], today = localDate(), now = Date.now()): Crm {
  const client = crm.clients.find(item => item.id === clientId)
  if (!client) return crm
  const kept = tranches.filter(item => item.amount || item.date).slice(0, maxPayments)
    .map(item => ({ amount: item.amount, ...item.date && { date: item.date }, ...item.done && { done: true } }))
  const several = kept.length > 1
  const reminders: Task[] = kept.flatMap((item, index) => item.done || !item.date ? [] : [{
    id: newId(), clientId, title: `${trancheTask}${several ? ` ${index + 1}` : ''} · ${Number(item.amount || 0).toLocaleString('en-US')} ₪`,
    due: addDays(item.date, -2) < today ? today : addDays(item.date, -2), done: false, created: now, stage: 'approval' as const,
  }])
  const tasks = [...reminders, ...crm.tasks.filter(task => !(task.clientId === clientId && !task.done && task.title.startsWith(trancheTask)))]
  const paid = kept.length > 0 && kept.every(item => item.done)
  const wasPaid = Boolean(client.closing?.payout?.length && client.closing.payout.every(item => item.done))
  return {
    ...crm, tasks,
    clients: crm.clients.map(item => item.id !== clientId ? item : logged({
      ...item, closing: { ...item.closing, payout: kept.length ? kept : undefined },
    }, paid && !wasPaid ? 'ההלוואה הועברה במלואה' : 'פרטי העברת הכסף עודכנו', now)),
  }
}

/** The message to the client before the signing: when, where and what to bring. */
export function signingMessage(client: Client, signing: Signing, bank?: string) {
  const day = signing.date ? new Date(signing.date + 'T12:00:00').toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric' }) : ''
  return [
    `שלום ${client.name},`,
    `החתימות על המשכנתא${bank ? ` ב${bank}` : ''} נקבעו ל${day}${signing.time ? ` בשעה ${signing.time}` : ''}.`,
    ...signing.place ? [`מקום: ${signing.place}`] : [],
    ...signing.bring?.length ? ['', 'יש להביא:', ...signing.bring.map(item => `• ${item}`)] : [],
    '', 'בהצלחה!',
  ].join('\n')
}

// Records the appraisal: the visit goes to the calendar, the value set becomes the case's recognized value,
// and the stage task to arrange the appraisal is closed once a visit is booked.
export function saveAppraisal(crm: Crm, clientId: string, appraisal: Appraisal, now = Date.now()): Crm {
  const client = crm.clients.find(item => item.id === clientId)
  if (!client) return crm
  const kept = Object.fromEntries(Object.entries(appraisal).filter(([, value]) => value !== undefined && value !== '')) as Appraisal
  const previous = client.closing?.appraisal
  let meetings = crm.meetings
  if (kept.date && kept.time) {
    const meetingId = previous?.meetingId && meetings.some(item => item.id === previous.meetingId) ? previous.meetingId : newId()
    const meeting: Meeting = {
      ...meetings.find(item => item.id === meetingId), id: meetingId, clientId, type: 'appraisal', date: kept.date, time: kept.time,
      minutes: meetings.find(item => item.id === meetingId)?.minutes ?? 60,
      location: (client.application?.propertyLocation ?? '').slice(0, 160),
      notes: [kept.name && `שמאי: ${kept.name}`, kept.phone].filter(Boolean).join(' · '),
    }
    meetings = meetings.some(item => item.id === meetingId) ? meetings.map(item => item.id === meetingId ? meeting : item) : [...meetings, meeting]
    kept.meetingId = meetingId
  } else {
    if (previous?.meetingId) meetings = meetings.filter(item => item.id !== previous.meetingId)
    delete kept.meetingId
  }
  const tasks = kept.meetingId ? crm.tasks.map(task => task.clientId === clientId && !task.done && task.title === 'לתאם שמאות' ? { ...task, done: true } : task) : crm.tasks
  const valueChanged = kept.value !== undefined && kept.value !== client.recognizedValue
  const note = valueChanged ? `נקבע שווי שמאי: ${Number(kept.value).toLocaleString('en-US')} ₪`
    : kept.meetingId && kept.meetingId !== previous?.meetingId ? `נקבע ביקור שמאי ל־${kept.date}` : 'פרטי השמאות עודכנו'
  return {
    ...crm, meetings, tasks,
    clients: crm.clients.map(item => item.id !== clientId ? item : logged({
      ...item, ...valueChanged && { recognizedValue: kept.value },
      closing: { ...item.closing, appraisal: Object.keys(kept).length ? kept : undefined },
    }, note, now)),
  }
}

// Records the life and property policies; once both are pledged to the bank, the insurance stage task is closed.
export function saveInsurance(crm: Crm, clientId: string, insurance: Insurance, now = Date.now()): Crm {
  const client = crm.clients.find(item => item.id === clientId)
  if (!client) return crm
  const clean = (policy?: Policy) => {
    if (!policy) return
    const kept = Object.fromEntries(Object.entries(policy).filter(([, value]) => value !== undefined && value !== '' && value !== false)) as Policy
    if (kept.viaBank) { delete kept.company; delete kept.pledged }
    if (!kept.pledged) delete kept.pledgeDate
    return Object.keys(kept).length ? kept : undefined
  }
  const kept: Insurance = { life: clean(insurance.life), property: clean(insurance.property) }
  const done = Boolean(kept.life?.pledged && (kept.property?.pledged || kept.property?.viaBank))
  return {
    ...crm,
    tasks: done ? crm.tasks.map(task => task.clientId === clientId && !task.done && task.title === insuranceTask ? { ...task, done: true } : task) : crm.tasks,
    clients: crm.clients.map(item => item.id !== clientId ? item : logged({
      ...item, closing: { ...item.closing, insurance: kept.life || kept.property ? kept : undefined },
    }, done ? 'הביטוחים שועבדו לבנק' : 'פרטי הביטוחים עודכנו', now)),
  }
}

// Closes the case once final approval is done: the stage's open tasks are closed with it.
export function closeCase(crm: Crm, clientId: string, today = localDate(), now = Date.now()): Crm {
  const client = crm.clients.find(item => item.id === clientId)
  if (!client || client.stage === 'closed') return crm
  const next = moveStage(crm, clientId, 'closed', today, now)
  return { ...next, tasks: next.tasks.map(task => task.clientId === clientId && !task.done && task.stage === 'approval' ? { ...task, done: true } : task) }
}

/**
 * Saves a case's fee. A fee that was received or will not be paid closes the collection task;
 * one received keeps its amount and day, defaulting to the agreed amount and today.
 */
export function saveFee(crm: Crm, clientId: string, fee: Fee | undefined, today = localDate(), now = Date.now()): Crm {
  const client = crm.clients.find(item => item.id === clientId)
  if (!client) return crm
  const settled = fee?.status === 'received' || fee?.status === 'lost'
  const kept: Fee | undefined = fee && {
    kind: fee.kind, status: fee.status,
    ...(fee.kind === 'shared' && fee.partner?.trim() && { partner: fee.partner.trim() }),
    ...(fee.amount && { amount: fee.amount }),
    ...(fee.condition?.trim() && { condition: fee.condition.trim() }),
    ...(settled && { settledAt: fee.settledAt || today }),
    ...(fee.status === 'received' && (fee.receivedAmount || fee.amount) && { receivedAmount: fee.receivedAmount || fee.amount }),
  }
  const text = !kept ? 'שכר הטרחה נמחק' : kept.status === client.fee?.status ? 'שכר הטרחה עודכן' :
    kept.status === 'received' ? 'שכר הטרחה התקבל' : kept.status === 'lost' ? 'שכר הטרחה לא יתקבל' : `שכר טרחה · ${feeStatusLabels[kept.status]}`
  return {
    ...crm,
    tasks: !kept || settled ? crm.tasks.map(task => task.clientId === clientId && !task.done && task.title === feeTask ? { ...task, done: true } : task) : crm.tasks,
    clients: crm.clients.map(item => {
      if (item.id !== clientId) return item
      const next = { ...item }
      if (kept) next.fee = kept
      else delete next.fee
      return logged(next, text, now)
    }),
  }
}

/** The answer to "did the fee arrive?" once a case closes; a fee still to come opens a task to collect it in two weeks. */
export function settleFee(crm: Crm, clientId: string, answer: 'received' | 'pending' | 'lost', today = localDate(), now = Date.now()): Crm {
  const fee = crm.clients.find(item => item.id === clientId)?.fee
  if (!fee) return crm
  const next = saveFee(crm, clientId, { ...fee, status: answer }, today, now)
  if (answer !== 'pending' || next.tasks.some(task => task.clientId === clientId && !task.done && task.title === feeTask)) return next
  return { ...next, tasks: [{ id: newId(), clientId, title: feeTask, due: addDays(today, 14), stage: 'closed', done: false, created: now }, ...next.tasks] }
}

/** Adds a call or an offer version to an offer's history, keeping the latest entries. */
export function withOfferEvent(offer: Proposal, event: OfferEvent): Proposal {
  return { ...offer, history: [...offer.history ?? [], event].slice(-maxOfferEvents), updated: event.at }
}

export function daysLeft(validUntil: string, today = localDate()) {
  return Math.round((Date.parse(validUntil + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 864e5)
}

// The stage a task belongs to. Tasks saved before stages were recorded are matched by their title.
export function taskStage(task: Task, templates: Partial<Record<Stage, { title: string; days: number }[]>> = stageTasks): Stage | undefined {
  if (task.stage) return task.stage
  if (task.title.startsWith('מעקב הצעה · ')) return 'submitted'
  if (task.title.startsWith('תוקף הצעת ')) return 'offers'
  return stages.find(stage => (templates[stage] ?? stageTasks[stage] ?? []).some(item => item.title === task.title))
}

export type TaskGroup = 'overdue' | 'today' | 'week' | 'later' | 'none'
export const taskGroupLabels: Record<TaskGroup, string> = {
  overdue: 'באיחור', today: 'היום', week: 'השבוע', later: 'בהמשך', none: 'ללא תאריך',
}

export function taskActionDate(task: Pick<Task, 'due' | 'followUp'>): string | undefined {
  const { due, followUp } = task
  return followUp && (!due || followUp < due) ? followUp : due
}

export function taskGroup(task: Pick<Task, 'due' | 'followUp'>, today = localDate()): TaskGroup {
  const date = taskActionDate(task)
  if (!date) return 'none'
  if (date < today) return 'overdue'
  if (date === today) return 'today'
  return date <= addDays(today, 7) ? 'week' : 'later'
}

const staleDays = 14

// Why an open case needs the advisor's attention, or undefined when it does not.
export function attention(client: Client, tasks: Task[], today = localDate(), now = Date.now()): string | undefined {
  if (client.stage === 'closed') return
  if (tasks.some(task => task.clientId === client.id && !task.done && taskGroup(task, today) === 'overdue')) return 'משימה באיחור'
  if (client.nextDate && client.nextDate < today) return 'הצעד הבא עבר'
  if (client.nextDate === today) return 'צעד להיום'
  if (!client.nextStep.trim() && !(client.handoff && tasks.some(task => task.clientId === client.id && !task.done))) return 'אין צעד הבא'
  if (now - client.updated > staleDays * 864e5) return `ללא עדכון ${staleDays} יום`
}

export function pipeline(clients: Client[]) {
  return stages.filter(stage => stage !== 'closed')
    .map(stage => ({ stage, count: clients.filter(client => client.stage === stage).length }))
}

export function sortClients(clients: Client[], tasks: Task[], today = localDate(), now = Date.now()) {
  return [...clients].sort((a, b) => {
    const urgent = Number(Boolean(attention(b, tasks, today, now))) - Number(Boolean(attention(a, tasks, today, now)))
    // Then by the date of the next step (undated last), then the most recently updated.
    const next = (a.nextDate ?? '9999').localeCompare(b.nextDate ?? '9999')
    return urgent || (a.stage === 'closed' ? 1 : 0) - (b.stage === 'closed' ? 1 : 0) || next || b.updated - a.updated
  })
}

export function whatsappLink(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 9) return
  return `https://wa.me/${digits.startsWith('0') ? '972' + digits.slice(1) : digits}`
}

// Validation of stored data, used when the vault is read or a backup is restored.
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
const text = (value: unknown, size: number): value is string => typeof value === 'string' && value.length <= size
const id = (value: unknown) => text(value, 80) && value.length > 0
const time = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const date = (value: unknown) => typeof value === 'string' && validDate(value)
const optional = (value: unknown, check: (value: unknown) => boolean) => value === undefined || check(value)

const caseAmount = (value: unknown) => typeof value === 'string' && /^\d{0,12}$/.test(value)

function isBorrower(value: unknown) {
  return record(value) && text(value.name, 80) && text(value.income, 30) && text(value.commitments, 30) &&
    Object.hasOwn(employmentLabels, String(value.employment)) &&
    optional(value.identityNumber, entry => typeof entry === 'string' && /^\d{9}$/.test(entry)) &&
    optional(value.siblings, entry => typeof entry === 'string' && /^\d{1,2}$/.test(entry)) &&
    optional(value.serviceType, entry => typeof entry === 'string' && Object.hasOwn(serviceTypeLabels, entry)) &&
    optional(value.serviceMonths, entry => typeof entry === 'string' && /^\d{1,3}$/.test(entry)) &&
    optional(value.phone, entry => text(entry, 30)) && optional(value.email, entry => text(entry, 120)) &&
    optional(value.address, entry => text(entry, 160)) && optional(value.employer, entry => text(entry, 100)) &&
    optional(value.jobTitle, entry => text(entry, 100)) && optional(value.employmentStart, date) &&
    optional(value.payslips, items => Array.isArray(items) && items.length === 3 && items.every(caseAmount)) &&
    optional(value.usePayslipAverage, entry => typeof entry === 'boolean') &&
    optional(value.additionalIncome, items => Array.isArray(items) && items.length <= 10 &&
      items.every(item => record(item) && text(item.source, 100) && caseAmount(item.amount))) &&
    optional(value.birthDate, date) &&
    optional(value.loans, items => Array.isArray(items) && items.length <= maxLoans &&
      items.every(item => record(item) && text(item.kind, 60) && caseAmount(item.monthly) && optional(item.ends, date))) &&
    optional(value.assessments, items => Array.isArray(items) && items.length === 2 && items.every(caseAmount)) &&
    optional(value.useAssessmentAverage, entry => typeof entry === 'boolean')
}

function isGuarantor(value: unknown) {
  return isBorrower(value) && record(value) && Object.hasOwn(guarantorKindLabels, String(value.kind)) &&
    optional(value.relation, entry => typeof entry === 'string' && Object.hasOwn(guarantorRelationLabels, entry)) &&
    optional(value.maritalStatus, entry => typeof entry === 'string' && Object.hasOwn(maritalStatusLabels, entry)) &&
    optional(value.ownsProperty, entry => typeof entry === 'boolean')
}

function isApplication(value: unknown) {
  return record(value) && optional(value.purpose, entry => text(entry, 100)) &&
    optional(value.dealType, entry => text(entry, 100)) && optional(value.propertyLocation, entry => text(entry, 160)) &&
    optional(value.equity, caseAmount) &&
    optional(value.maritalStatus, entry => typeof entry === 'string' && Object.hasOwn(maritalStatusLabels, entry)) &&
    optional(value.marriageDate, date) &&
    optional(value.childrenUnder21, entry => typeof entry === 'string' && /^\d{0,2}$/.test(entry)) &&
    optional(value.eligibilityNotes, entry => text(entry, 500)) &&
    optional(value.propertyType, entry => typeof entry === 'string' && Object.hasOwn(dealTypes, entry)) &&
    optional(value.creditHistory, entry => typeof entry === 'string' && Object.hasOwn(creditHistoryLabels, entry)) &&
    optional(value.creditNotes, entry => text(entry, 500)) &&
    optional(value.mixPreferences, isMixPreferences) &&
    optional(value.submission, isSubmission)
}

const contact = (value: unknown) => record(value) && text(value.name, 80) && text(value.phone, 30)
const shortCode = (value: unknown) => typeof value === 'string' && /^[\d/-]{0,12}$/.test(value)

function isSubmission(value: unknown) {
  return record(value) && optional(value.block, shortCode) && optional(value.parcel, shortCode) && optional(value.subParcel, shortCode) &&
    optional(value.rooms, entry => typeof entry === 'string' && /^(?:\d{1,2}(?:\.5)?)?$/.test(entry)) &&
    optional(value.area, entry => typeof entry === 'string' && /^\d{0,4}$/.test(entry)) &&
    optional(value.purchaseType, entry => typeof entry === 'string' && Object.hasOwn(purchaseTypeLabels, entry)) &&
    optional(value.contractDate, date) &&
    optional(value.payments, items => Array.isArray(items) && items.length <= maxPayments &&
      items.every(item => record(item) && optional(item.date, date) && caseAmount(item.amount))) &&
    optional(value.lawyer, contact) && optional(value.appraiser, contact) && optional(value.seller, contact) &&
    optional(value.homeBank, entry => text(entry, 60)) &&
    optional(value.targetBanks, items => Array.isArray(items) && items.length <= 20 &&
      items.every(item => text(item, 60) && Boolean(item.trim())) && new Set(items).size === items.length)
}

const percentText = (value: unknown) => typeof value === 'string' && /^(?:\d{1,2}(?:\.\d{0,3})?)?$/.test(value)

function isMixPreferences(value: unknown) {
  return record(value) && optional(value.desiredPayment, caseAmount) && optional(value.maxPayment, caseAmount) &&
    optional(value.termYears, entry => typeof entry === 'string' && /^(?:[1-9]|[12]\d|30)?$/.test(entry)) &&
    optional(value.risk, entry => typeof entry === 'string' && Object.hasOwn(riskLabels, entry)) &&
    optional(value.avoidIndexed, entry => typeof entry === 'boolean') && optional(value.limitPrime, entry => typeof entry === 'boolean') &&
    optional(value.changes, items => Array.isArray(items) && items.length <= 5 &&
      items.every(item => typeof item === 'string' && Object.hasOwn(expectedChangeLabels, item)) && new Set(items).size === items.length) &&
    optional(value.changeNotes, entry => text(entry, 500)) &&
    optional(value.bridge, item => record(item) && caseAmount(item.amount) && typeof item.months === 'string' && /^\d{0,3}$/.test(item.months)) &&
    optional(value.refinance, item => record(item) && Array.isArray(item.tracks) && item.tracks.length <= 10 &&
      item.tracks.every(track => record(track) && text(track.kind, 60) && caseAmount(track.balance) && percentText(track.rate) &&
        typeof track.monthsLeft === 'string' && /^\d{0,3}$/.test(track.monthsLeft)))
}

function isClosing(value: unknown) {
  return record(value) && optional(value.approval, item => record(item) && optional(item.bank, bank => text(bank, 60)) &&
    optional(item.date, date) && optional(item.validUntil, date) && optional(item.amount, caseAmount) &&
    optional(item.changed, flag => typeof flag === 'boolean') && optional(item.changes, notes => text(notes, 500))) &&
    optional(value.appraisal, item => record(item) && optional(item.name, name => text(name, 80)) &&
      optional(item.phone, phone => text(phone, 30)) && optional(item.date, date) &&
      optional(item.time, clock => typeof clock === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(clock)) &&
      optional(item.fee, caseAmount) && optional(item.value, item => caseAmount(item) && item !== '') && optional(item.meetingId, id)) &&
    optional(value.insurance, item => record(item) && optional(item.life, isPolicy) && optional(item.property, isPolicy)) &&
    optional(value.signing, item => record(item) && optional(item.date, date) &&
      optional(item.time, clock => typeof clock === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(clock)) &&
      optional(item.place, place => text(place, 160)) && optional(item.meetingId, id) &&
      optional(item.bring, list => Array.isArray(list) && list.length <= maxBringItems && list.every(entry => text(entry, 120) && Boolean(entry.trim())))) &&
    optional(value.payout, items => Array.isArray(items) && items.length >= 1 && items.length <= maxPayments &&
      items.every(item => record(item) && caseAmount(item.amount) && optional(item.date, date) && optional(item.done, flag => typeof flag === 'boolean')))
}

function isPolicy(value: unknown) {
  const flag = (item: unknown) => typeof item === 'boolean'
  return record(value) && optional(value.company, item => text(item, 80)) && optional(value.premium, caseAmount) &&
    optional(value.pledged, flag) && optional(value.pledgeDate, date) && optional(value.viaBank, flag)
}

function isClient(value: unknown) {
  return record(value) && id(value.id) && text(value.name, 80) && Boolean(value.name.trim()) && text(value.phone, 30) &&
    stages.includes(value.stage as Stage) && optional(value.closedAt, time) && text(value.loan, 30) && text(value.price, 30) && text(value.nextStep, 160) &&
    optional(value.application, isApplication) && optional(value.recognizedValue, item => text(item, 12) && /^(?:[1-9]\d{0,11})?$/.test(item)) && optional(value.nextDate, date) && text(value.notes, 4000) && time(value.created) && time(value.updated) &&
    Array.isArray(value.borrowers) && value.borrowers.length >= 1 && value.borrowers.length <= maxBorrowers &&
    value.borrowers.every(isBorrower) &&
    optional(value.guarantors, items => Array.isArray(items) && items.length <= maxGuarantors && items.every(isGuarantor)) &&
    Array.isArray(value.log) && value.log.length <= maxLog &&
    value.log.every(item => record(item) && time(item.at) && text(item.text, 500)) &&
    optional(value.handoff, item => record(item) && stages.includes(item.receivedStage as Stage) &&
      text(item.context, 1000) && optional(item.feeAgreement, note => text(note, 160))) &&
    optional(value.fee, isFee) &&
    optional(value.closing, isClosing) &&
    optional(value.documents, items => Array.isArray(items) && items.length <= 60 && items.every(item => record(item) && id(item.id) &&
      text(item.title, 120) && Boolean(item.title.trim()) && typeof item.received === 'boolean' && optional(item.at, time) && optional(item.file, isAttachment) &&
      optional(item.stage, stage => stage === 'closing' || stage === 'guarantor')) && unique(items))
}

function isFee(value: unknown) {
  return record(value) && Object.hasOwn(feeKindLabels, String(value.kind)) && Object.hasOwn(feeStatusLabels, String(value.status)) &&
    optional(value.partner, item => text(item, 80)) && optional(value.amount, caseAmount) && optional(value.condition, item => text(item, 300)) &&
    optional(value.settledAt, date) && optional(value.receivedAmount, caseAmount) &&
    (value.status === 'received' || value.status === 'lost' || value.settledAt === undefined)
}

function isMeeting(value: unknown) {
  return record(value) && id(value.id) && optional(value.clientId, id) && Object.hasOwn(meetingTypes, String(value.type)) &&
    date(value.date) && typeof value.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.time) &&
    typeof value.minutes === 'number' && Number.isInteger(value.minutes) && value.minutes >= 5 && value.minutes <= 600 &&
    text(value.location, 160) && text(value.notes, 2000) && optional(value.summary, item => text(item, 2000))
}

function isTask(value: unknown) {
  return record(value) && id(value.id) && optional(value.clientId, id) && text(value.title, 160) &&
    Boolean(value.title.trim()) && optional(value.due, date) && typeof value.done === 'boolean' && time(value.created) &&
    optional(value.stage, item => stages.includes(item as Stage)) && optional(value.progress, item => item === true) &&
    optional(value.outcome, item => text(item, 1000)) &&
    optional(value.priority, item => item === 'urgent') && optional(value.note, item => text(item, 300)) &&
    optional(value.waitingFor, item => typeof item === 'string' && Object.hasOwn(taskWaitingLabels, item)) &&
    optional(value.followUp, item => value.waitingFor !== undefined && date(item)) &&
    optional(value.checklist, items => Array.isArray(items) && items.length <= 20 &&
      items.every(item => record(item) && id(item.id) && text(item.title, 160) && Boolean(item.title.trim()) && typeof item.done === 'boolean') &&
      unique(items))
}

function unique(items: { id: string }[]) {
  return new Set(items.map(item => item.id)).size === items.length
}

function isAttachment(file: unknown) {
  return record(file) && typeof file.id === 'string' && /^[a-f0-9]{16,64}$/.test(file.id) && text(file.name, 120) &&
    typeof file.size === 'number' && Number.isInteger(file.size) && file.size > 0 && time(file.added)
}

function isProposal(value: unknown, validMix: (mix: unknown) => boolean) {
  return record(value) && id(value.id) && id(value.clientId) && text(value.bank, 60) &&
    Object.hasOwn(proposalStatuses, String(value.status)) && optional(value.sent, date) && optional(value.received, date) &&
    optional(value.validUntil, date) && text(value.notes, 2000) && time(value.updated) && optional(value.mix, validMix) &&
    optional(value.file, isAttachment) && optional(value.conditions, item => text(item, 500)) &&
    optional(value.costs, item => record(item) && optional(item.opening, caseAmount) && optional(item.appraisal, caseAmount) &&
      optional(item.insurance, caseAmount)) &&
    optional(value.contact, contact) && optional(value.reason, item => text(item, 300)) &&
    optional(value.title, item => text(item, 60)) && optional(value.selected, item => item === true && value.bank === '') &&
    optional(value.history, items => Array.isArray(items) && items.length <= maxOfferEvents && items.every(isOfferEvent))
}

function isOfferEvent(value: unknown) {
  const amount = (item: unknown) => typeof item === 'number' && Number.isFinite(item) && item >= 0
  return record(value) && time(value.at) && (value.kind === 'call' || value.kind === 'update') && text(value.text, 500) &&
    optional(value.first, amount) && optional(value.total, amount)
}

export function validCrm(value: Record<string, unknown>, validMix: (mix: unknown) => boolean = () => false) {
  const { clients = [], meetings = [], tasks = [], proposals = [] } = value
  if (![clients, meetings, tasks, proposals].every(Array.isArray)) return false
  const [c, m, t, p] = [clients, meetings, tasks, proposals] as unknown[][]
  if (c.length > 1000 || m.length > 5000 || t.length > 5000 || p.length > 3000) return false
  if (!c.every(isClient) || !m.every(isMeeting) || !t.every(isTask) || !p.every(item => isProposal(item, validMix))) return false
  // At most one mix per case is selected for submission.
  const selected = (p as Proposal[]).filter(item => item.selected).map(item => item.clientId)
  return [c, m, t, p].every(items => unique(items as { id: string }[])) && new Set(selected).size === selected.length
}
