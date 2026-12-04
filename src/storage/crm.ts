import { validDate } from './preferences.ts'

// Client cases, meetings and tasks. Personal identifiers (ID numbers, card and bank
// account numbers) are deliberately not part of the model.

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

export const employmentLabels = { salaried: 'שכיר', self: 'עצמאי', other: 'אחר' } as const
export type Employment = keyof typeof employmentLabels

export const meetingTypes = {
  intro: 'היכרות', mix: 'בניית תמהיל', bank: 'פגישה בבנק', signing: 'חתימות', phone: 'שיחת טלפון', other: 'אחר',
} as const
export type MeetingType = keyof typeof meetingTypes

export type Borrower = { name: string; income: string; employment: Employment; commitments: string }
export type LogItem = { at: number; text: string }
export type Client = {
  id: string
  name: string
  phone: string
  stage: Stage
  loan: string
  price: string
  nextStep: string
  nextDate?: string
  notes: string
  borrowers: Borrower[]
  log: LogItem[]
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
export type Task = { id: string; clientId?: string; title: string; due?: string; done: boolean; created: number }
export type Crm = { clients: Client[]; meetings: Meeting[]; tasks: Task[] }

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

// Tasks opened automatically when a case enters a stage.
export const stageTasks: Partial<Record<Stage, { title: string; days: number }[]>> = {
  feasibility: [{ title: 'לבדוק הכנסות, התחייבויות ויחס החזר', days: 2 }],
  mix: [{ title: 'להכין תמהיל מבוקש', days: 3 }],
  submitted: [{ title: 'לעקוב אחרי הצעות הבנקים', days: 5 }],
  offers: [{ title: 'להשוות הצעות ולבדוק תוקף', days: 2 }],
  approval: [
    { title: 'לתאם שמאות', days: 3 },
    { title: 'ביטוח חיים וביטוח מבנה', days: 7 },
    { title: 'להשלים מסמכים לבנק', days: 7 },
    { title: 'לתאם חתימות', days: 10 },
  ],
}

export function moveStage(crm: Crm, clientId: string, stage: Stage, today = localDate(), now = Date.now()): Crm {
  const client = crm.clients.find(item => item.id === clientId)
  if (!client || client.stage === stage) return crm
  const tasks = (stageTasks[stage] ?? []).map(item => ({
    id: newId(), clientId, title: item.title, due: addDays(today, item.days), done: false, created: now,
  }))
  return {
    ...crm,
    clients: crm.clients.map(item => item.id === clientId ? logged({ ...item, stage }, `מעבר לשלב: ${stageLabels[stage]}`, now) : item),
    tasks: [...tasks, ...crm.tasks],
  }
}

export type TaskGroup = 'overdue' | 'today' | 'week' | 'later' | 'none'
export const taskGroupLabels: Record<TaskGroup, string> = {
  overdue: 'באיחור', today: 'היום', week: 'השבוע', later: 'בהמשך', none: 'ללא תאריך',
}

export function taskGroup(task: Pick<Task, 'due'>, today = localDate()): TaskGroup {
  if (!task.due) return 'none'
  if (task.due < today) return 'overdue'
  if (task.due === today) return 'today'
  return task.due <= addDays(today, 7) ? 'week' : 'later'
}

const staleDays = 14

// Why an open case needs the advisor's attention, or undefined when it does not.
export function attention(client: Client, tasks: Task[], today = localDate(), now = Date.now()): string | undefined {
  if (client.stage === 'closed') return
  if (tasks.some(task => task.clientId === client.id && !task.done && task.due && task.due < today)) return 'משימה באיחור'
  if (client.nextDate && client.nextDate < today) return 'הצעד הבא עבר'
  if (client.nextDate === today) return 'צעד להיום'
  if (!client.nextStep.trim()) return 'אין צעד הבא'
  if (now - client.updated > staleDays * 864e5) return `ללא עדכון ${staleDays} יום`
}

export function pipeline(clients: Client[]) {
  return stages.filter(stage => stage !== 'closed')
    .map(stage => ({ stage, count: clients.filter(client => client.stage === stage).length }))
}

export function sortClients(clients: Client[], tasks: Task[], today = localDate(), now = Date.now()) {
  return [...clients].sort((a, b) => {
    const urgent = Number(Boolean(attention(b, tasks, today, now))) - Number(Boolean(attention(a, tasks, today, now)))
    return urgent || (a.stage === 'closed' ? 1 : 0) - (b.stage === 'closed' ? 1 : 0) || b.updated - a.updated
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

function isBorrower(value: unknown) {
  return record(value) && text(value.name, 80) && text(value.income, 30) && text(value.commitments, 30) &&
    Object.hasOwn(employmentLabels, String(value.employment))
}

function isClient(value: unknown) {
  return record(value) && id(value.id) && text(value.name, 80) && Boolean(value.name.trim()) && text(value.phone, 30) &&
    stages.includes(value.stage as Stage) && text(value.loan, 30) && text(value.price, 30) && text(value.nextStep, 160) &&
    optional(value.nextDate, date) && text(value.notes, 4000) && time(value.created) && time(value.updated) &&
    Array.isArray(value.borrowers) && value.borrowers.length >= 1 && value.borrowers.length <= maxBorrowers &&
    value.borrowers.every(isBorrower) && Array.isArray(value.log) && value.log.length <= maxLog &&
    value.log.every(item => record(item) && time(item.at) && text(item.text, 500))
}

function isMeeting(value: unknown) {
  return record(value) && id(value.id) && optional(value.clientId, id) && Object.hasOwn(meetingTypes, String(value.type)) &&
    date(value.date) && typeof value.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.time) &&
    typeof value.minutes === 'number' && Number.isInteger(value.minutes) && value.minutes >= 5 && value.minutes <= 600 &&
    text(value.location, 160) && text(value.notes, 2000) && optional(value.summary, item => text(item, 2000))
}

function isTask(value: unknown) {
  return record(value) && id(value.id) && optional(value.clientId, id) && text(value.title, 160) &&
    Boolean(value.title.trim()) && optional(value.due, date) && typeof value.done === 'boolean' && time(value.created)
}

function unique(items: { id: string }[]) {
  return new Set(items.map(item => item.id)).size === items.length
}

export function validCrm(value: Record<string, unknown>) {
  const { clients = [], meetings = [], tasks = [] } = value
  if (!Array.isArray(clients) || !Array.isArray(meetings) || !Array.isArray(tasks)) return false
  if (clients.length > 1000 || meetings.length > 5000 || tasks.length > 5000) return false
  if (!clients.every(isClient) || !meetings.every(isMeeting) || !tasks.every(isTask)) return false
  return unique(clients) && unique(meetings) && unique(tasks)
}
