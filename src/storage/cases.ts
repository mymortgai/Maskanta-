import { validDate, validPreferences, type Preferences } from './preferences.ts'
import { calculatorIds } from '../catalog.ts'
import type { DraftTrack } from '../types.ts'
import { maxCaseMixes, validCrm, type Client, type Meeting, type Proposal, type Task } from './crm.ts'
import { validWorkspace, type Workspace } from './workspace.ts'

export type EntryData =
  | { kind: 'calculator'; calculator: string; input: Record<string, string> }
  | { kind: 'mix'; total: string; index: string; tracks: DraftTrack[]; scenarios: boolean;
    changeMonth: string; rateIncrease: string; indexIncrease: string; custom: boolean; customIndex: string; customRate: string }

export type Entry = { id: string; title: string; updated: number; data: EntryData; clientId?: string }
export type VaultData = {
  version: 1; entries: Entry[]; preferences?: Preferences
  clients?: Client[]; meetings?: Meeting[]; tasks?: Task[]; proposals?: Proposal[]; workspace?: Workspace
}

export const blankVault: VaultData = { version: 1, entries: [] }
export const maxFileSize = 4 * 1024 * 1024
const maxVaultSize = 1024 * 1024

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, size = 120): value is string {
  return typeof value === 'string' && value.length <= size
}

function isInput(value: unknown): value is Record<string, string> {
  return record(value) && Object.keys(value).length <= 20 &&
    Object.entries(value).every(([key, input]) => /^[a-zA-Z][a-zA-Z0-9]*$/.test(key) && text(input))
}

function isTrack(track: unknown): boolean {
  return record(track) && typeof track.id === 'number' && Number.isSafeInteger(track.id) &&
    track.id > 0 && track.id < Number.MAX_SAFE_INTEGER - 100 && typeof track.useAnchor === 'boolean' &&
    ['fixed', 'indexed', 'prime', 'variable', 'variable-indexed'].includes(String(track.type)) &&
    ['amount', 'percent'].includes(String(track.allocation)) &&
    ['annuity', 'equal', 'balloon'].includes(String(track.repayment)) &&
    ['none', 'interest', 'full'].includes(String(track.grace)) &&
    (track.primeChecked === undefined || (typeof track.primeChecked === 'string' && validDate(track.primeChecked))) &&
    ['share', 'months', 'rate', 'anchor', 'margin', 'reset', 'graceMonths'].every(key => text(track[key], 30))
}

function isEntryData(value: unknown): value is EntryData {
  if (!record(value)) return false
  if (value.kind === 'calculator') return calculatorIds.includes(String(value.calculator)) && isInput(value.input)
  return value.kind === 'mix' && Array.isArray(value.tracks) && value.tracks.length >= 1 &&
    value.tracks.length <= 12 && value.tracks.every(isTrack) &&
    new Set(value.tracks.map(track => track.id)).size === value.tracks.length &&
    typeof value.scenarios === 'boolean' && typeof value.custom === 'boolean' &&
    ['total', 'index', 'changeMonth', 'rateIncrease', 'indexIncrease', 'customIndex', 'customRate'].every(key => text(value[key], 30))
}

export function readVault(value: unknown): VaultData {
  if (!record(value) || value.version !== 1 || (value.preferences !== undefined && !validPreferences(value.preferences)) ||
    (value.workspace !== undefined && !validWorkspace(value.workspace)) || !Array.isArray(value.entries) || value.entries.length > 500 ||
    !value.entries.every(entry => record(entry) && text(entry.id, 80) && Boolean(entry.id) &&
      text(entry.title, 80) && Boolean(entry.title.trim()) && typeof entry.updated === 'number' &&
      Number.isSafeInteger(entry.updated) && entry.updated >= 0 && isEntryData(entry.data) &&
      (entry.clientId === undefined || text(entry.clientId, 80))) || !validCrm(value, mix => record(mix) && isEntryData({ ...mix, kind: 'mix' }) && !('kind' in mix)) ||
    new Set(value.entries.map(entry => entry.id)).size !== value.entries.length) {
    throw new Error('מבנה הנתונים או גרסת הגיבוי אינם נתמכים.')
  }
  if (new TextEncoder().encode(JSON.stringify(value)).length > maxVaultSize) {
    throw new Error('הנתונים גדולים מדי.')
  }
  return adoptFees(adoptCaseMixes(value as VaultData))
}

/**
 * Mixes saved as calculations to a client's case move to the case's own list of mixes, where they
 * can be compared and one chosen for submission. A case's single existing mix stays the selected one.
 */
export function adoptCaseMixes(data: VaultData): VaultData {
  const clients = new Set((data.clients ?? []).map(client => client.id))
  let proposals = [...data.proposals ?? []]
  const ids = new Set(proposals.map(item => item.id))
  const moved = new Set<string>()
  for (const entry of [...data.entries].reverse()) {
    if (entry.data.kind !== 'mix' || !entry.clientId || !clients.has(entry.clientId) || ids.has(entry.id)) continue
    const clientId = entry.clientId
    const mixes = proposals.filter(item => item.clientId === clientId && !item.bank)
    if (mixes.length >= maxCaseMixes) continue
    if (mixes.length === 1 && !mixes[0].selected && !moved.has(mixes[0].id)) proposals = proposals.map(item => item.id === mixes[0].id ? { ...item, selected: true } : item)
    const mix: Partial<typeof entry.data> = { ...entry.data }
    delete mix.kind
    proposals.push({ id: entry.id, clientId, bank: '', status: 'received', notes: '', mix: mix as NonNullable<Proposal['mix']>, title: entry.title.trim().slice(0, 60), updated: entry.updated })
    moved.add(entry.id)
  }
  return moved.size ? { ...data, proposals, entries: data.entries.filter(entry => !moved.has(entry.id)) } : data
}

/** The free-text fee agreement of a shared case becomes the payment condition of the case's fee. */
export function adoptFees(data: VaultData): VaultData {
  if (!data.clients?.some(client => client.handoff?.feeAgreement !== undefined)) return data
  return {
    ...data,
    clients: data.clients.map(client => {
      if (client.handoff?.feeAgreement === undefined) return client
      const handoff = { ...client.handoff }
      const agreement = handoff.feeAgreement?.trim().slice(0, 300)
      delete handoff.feeAgreement
      return { ...client, handoff, ...(agreement && !client.fee && { fee: { kind: 'shared' as const, status: 'expected' as const, condition: agreement } }) }
    }),
  }
}
