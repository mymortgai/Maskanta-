// Advisor workspace settings kept inside the encrypted vault: the bank list, the tasks each stage opens,
// the advisor's profile for branded reports, and when the last encrypted backup was made.
import { banks as defaultBanks, stages, stageTasks as defaultStageTasks, type Client, type Stage } from './crm.ts'

export type StageTask = { title: string; days: number }
export type Profile = { name: string; phone: string; email: string; logo?: string }
export type Workspace = {
  banks?: string[]
  stageTasks?: Partial<Record<Stage, StageTask[]>>
  profile?: Profile
  lastBackup?: number
  documentReviewDays?: number
}

export const maxLogo = 150_000
export const backupReminderDays = 7

export function bankList(workspace?: Workspace): readonly string[] {
  return workspace?.banks ?? defaultBanks
}

export function stageTemplates(workspace?: Workspace): Partial<Record<Stage, StageTask[]>> {
  return workspace?.stageTasks ?? defaultStageTasks
}

// Days since the last encrypted backup, or undefined when there has never been one.
export function backupAge(workspace: Workspace | undefined, now = Date.now()) {
  return workspace?.lastBackup === undefined ? undefined : Math.floor((now - workspace.lastBackup) / 864e5)
}

export function backupDue(workspace: Workspace | undefined, hasData: boolean, now = Date.now()) {
  if (!hasData) return false
  const age = backupAge(workspace, now)
  return age === undefined || age >= backupReminderDays
}

export const maxDocumentReviewDays = 36500

export function validDocumentReviewDays(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= maxDocumentReviewDays
}

export function documentsDueForReview(client: Client, workspace?: Workspace, now = Date.now()) {
  const days = workspace?.documentReviewDays
  if (!days || client.stage !== 'closed' || !client.documents?.some(item => item.file)) return false
  const closure = client.closedAt ?? client.log.find(entry => entry.text === 'מעבר לשלב: סגירה' || entry.text.startsWith('תיקון שלב: סגירה ← '))?.at ?? client.updated
  return now - closure >= days * 864e5
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
const text = (value: unknown, size: number): value is string => typeof value === 'string' && value.length <= size
const filled = (value: unknown, size: number) => text(value, size) && value.trim().length > 0

function isStageTask(value: unknown) {
  return record(value) && filled(value.title, 160) && typeof value.days === 'number' &&
    Number.isInteger(value.days) && value.days >= 0 && value.days <= 90
}

export function validWorkspace(value: unknown): value is Workspace {
  if (!record(value)) return false
  const { banks, stageTasks, profile, lastBackup, documentReviewDays } = value
  if (banks !== undefined && !(Array.isArray(banks) && banks.length <= 30 && banks.every(bank => filled(bank, 60)) &&
    new Set(banks).size === banks.length)) return false
  if (stageTasks !== undefined && !(record(stageTasks) && Object.entries(stageTasks).every(([stage, tasks]) =>
    stages.includes(stage as Stage) && Array.isArray(tasks) && tasks.length <= 12 && tasks.every(isStageTask)))) return false
  if (profile !== undefined && !(record(profile) && text(profile.name, 80) && text(profile.phone, 30) && text(profile.email, 120) &&
    (profile.logo === undefined || (text(profile.logo, maxLogo) && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(profile.logo))))) return false
  if (documentReviewDays !== undefined && !validDocumentReviewDays(documentReviewDays)) return false
  return lastBackup === undefined || (typeof lastBackup === 'number' && Number.isSafeInteger(lastBackup) && lastBackup >= 0)
}
