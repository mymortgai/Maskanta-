import { validDate, validPreferences, type Preferences } from './preferences.ts'
import { calculatorIds } from '../catalog.ts'
import type { DraftTrack } from '../types.ts'
import { validCrm, type Client, type Meeting, type Proposal, type Task } from './crm.ts'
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
  return value as VaultData
}
