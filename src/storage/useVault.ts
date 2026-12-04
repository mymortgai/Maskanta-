import { useCallback, useEffect, useRef, useState } from 'react'
import { blankVault, readVault, type Entry, type EntryData, type VaultData } from './cases'
import type { Preferences } from './preferences'
import { deviceVault, native } from './device'
import { attachmentsInUse, logged, newId, type Crm } from './crm.ts'
import type { Workspace } from './workspace.ts'
import {
  attachmentIds, createKey, deleteAttachment, eraseVault, openVault, persistStorage, readAttachment, replaceWebVault, vaultExists,
  writeAttachment, writeVault, type WebKey,
} from './webVault.ts'
import type { BackupFiles } from './backup.ts'

const autoLockMinutes = 5

export function useVault() {
  const [data, setData] = useState<VaultData>()
  const [lockedVersion, setLockedVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const webKey = useRef<WebKey | undefined>(undefined)
  // Web app: whether this browser already holds an encrypted vault (undefined while checking).
  const [exists, setExists] = useState<boolean>()
  const active = useRef<VaultData | undefined>(undefined)
  const lockVersion = useRef(0)
  const inFlight = useRef(false)

  const update = useCallback((next?: VaultData) => {
    active.current = next
    setData(next)
  }, [])

  const close = useCallback(() => {
    webKey.current = undefined
    lockVersion.current++
    update(undefined)
    setLockedVersion(lockVersion.current)
  }, [update])

  useEffect(() => {
    if (native) return
    void vaultExists().then(setExists, () => setExists(false))
    // Locks the web vault when the app has been in the background for a few minutes.
    let hiddenAt = 0
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now()
      else if (hiddenAt && Date.now() - hiddenAt > autoLockMinutes * 60_000 && active.current) close()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [close])

  useEffect(() => {
    if (!native) return
    const listener = deviceVault.addListener('locked', () => {
      if (active.current || inFlight.current) close()
    })
    return () => { void listener.then(handle => handle.remove()) }
  }, [close])

  async function run<T>(operation: (version: number) => Promise<T>): Promise<T | undefined> {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      return await operation(lockVersion.current)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'הפעולה לא הושלמה.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  function checkVersion(version: number) {
    if (version !== lockVersion.current) throw new Error('הנתונים ננעלו. יש לפתוח אותם מחדש.')
  }

  async function open(version: number) {
    if (active.current) return active.current
    if (!native) throw new Error('יש להזין את קוד הנעילה.')
    await deviceVault.unlock()
    const result = await deviceVault.read()
    const next = result.data ? readVault(JSON.parse(result.data)) : blankVault
    checkVersion(version)
    update(next)
    return next
  }

  async function commit(next: VaultData, version: number) {
    checkVersion(version)
    readVault(next)
    if (native) await deviceVault.write({ data: JSON.stringify(next) })
    else if (webKey.current) await writeVault(webKey.current, next)
    else throw new Error('יש להזין את קוד הנעילה.')
    checkVersion(version)
    update(next)
  }

  // Removes stored files that no offer refers to any more (after an offer or a case is deleted).
  async function pruneFiles(crm: Pick<Crm, 'proposals'>) {
    const used = attachmentsInUse(crm)
    for (const id of await attachmentIds()) if (!used.has(id)) await deleteAttachment(id)
  }

  function save(title: string, entryData: EntryData, clientId?: string) {
    return run(async version => {
      const current = await open(version)
      const entry: Entry = { id: newId(), title: title.trim(), data: entryData, updated: Date.now(), ...clientId && { clientId } }
      await commit({ ...current, entries: [entry, ...current.entries] }, version)
      return entry
    })
  }

  function rename(entry: Entry, title: string) {
    return run(async version => {
      const current = await open(version)
      await commit({ ...current, entries: current.entries.map(item => item.id === entry.id
        ? { ...item, title: title.trim(), updated: Date.now() } : item) }, version)
      return true
    })
  }

  function remove(entry: Entry) {
    return run(async version => {
      const current = await open(version)
      await commit({ ...current, entries: current.entries.filter(item => item.id !== entry.id) }, version)
      return true
    })
  }

  return {
    data, busy, error, lockedVersion, save, rename, remove,
    // Applies a change to clients, meetings and tasks as one encrypted write.
    crm: (change: (crm: Crm) => Crm) => run(async version => {
      const current = await open(version)
      const next = change({ clients: current.clients ?? [], meetings: current.meetings ?? [], tasks: current.tasks ?? [], proposals: current.proposals ?? [] })
      await commit({ ...current, ...next }, version)
      if (!native) await pruneFiles(next)
      return true
    }),
    // Web app: attaches the bank's PDF to an offer, encrypted under the vault key.
    attachOffer: (proposalId: string, name: string, bytes: Uint8Array<ArrayBuffer>) => run(async version => {
      const current = await open(version)
      if (native || !webKey.current) throw new Error('יש לפתוח את הנתונים.')
      if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw new Error('יש לבחור קובץ PDF.')
      const proposal = current.proposals?.find(item => item.id === proposalId)
      if (!proposal) throw new Error('ההצעה לא נמצאה.')
      const file = { id: newId(), name: name.slice(0, 120) || 'offer.pdf', size: bytes.length, added: Date.now() }
      await writeAttachment(webKey.current, file.id, bytes)
      const proposals = (current.proposals ?? []).map(item => item.id === proposalId ? { ...item, file, updated: Date.now() } : item)
      const clients = (current.clients ?? []).map(item => item.id === proposal.clientId ? logged(item, `צורף קובץ הצעה · ${proposal.bank}`) : item)
      await commit({ ...current, proposals, clients }, version)
      await pruneFiles({ proposals })
      return true
    }),
    readFile: (id: string) => run(async () => {
      if (!webKey.current) throw new Error('יש לפתוח את הנתונים.')
      return readAttachment(webKey.current, id)
    }),
    // Every attached file, decrypted, for an encrypted backup.
    files: () => run(async () => {
      if (native || !webKey.current) return {} as BackupFiles
      const files: BackupFiles = {}
      for (const id of attachmentsInUse({ proposals: active.current?.proposals ?? [] })) files[id] = await readAttachment(webKey.current, id)
      return files
    }),
    // Advisor settings: banks, stage tasks, profile and the last backup time.
    workspace: (change: (workspace: Workspace) => Workspace) => run(async version => {
      const current = await open(version)
      await commit({ ...current, workspace: change(current.workspace ?? {}) }, version)
      return true
    }),
    savePreferences: (preferences: Preferences) => run(async version => {
      const current = await open(version)
      await commit({ ...current, preferences }, version)
      return true
    }),
    unlock: () => run(open),
    // Web app only: whether a vault exists here, and opening or creating it with the passcode.
    exists,
    unlockWith: (passcode: string) => run(async version => {
      const { key, value } = await openVault(passcode)
      const next = readVault(value)
      checkVersion(version)
      webKey.current = key
      update(next)
      return true
    }),
    create: (passcode: string) => run(async version => {
      const key = await createKey(passcode)
      await writeVault(key, blankVault)
      checkVersion(version)
      webKey.current = key
      setExists(true)
      update(blankVault)
      void persistStorage()
      return true
    }),
    changePasscode: (passcode: string) => run(async version => {
      const current = active.current
      const old = webKey.current
      if (!current || !old) throw new Error('יש לפתוח את הנתונים לפני החלפת הקוד.')
      const key = await createKey(passcode)
      const files = new Map<string, Uint8Array<ArrayBuffer>>()
      for (const id of attachmentsInUse({ proposals: current.proposals ?? [] })) {
        files.set(id, await readAttachment(old, id))
      }
      await replaceWebVault(key, current, files, () => checkVersion(version))
      checkVersion(version)
      webKey.current = key
      return true
    }),
    // Forgotten passcode: removes the encrypted data from this browser so a new vault can be created.
    reset: () => run(async () => {
      await eraseVault()
      close()
      setExists(false)
      return true
    }),
    lock: () => {
      close()
      if (native) void deviceVault.lock().catch(() => setError('לא ניתן לנעול את מסד הנתונים.'))
    },
    replace: (next: VaultData, files: BackupFiles = {}) => run(async version => {
      const current = active.current
      if (!current) throw new Error('יש לפתוח את הנתונים לפני הייבוא.')
      // A restore replaces clients, meetings and tasks too, even when the backup predates them.
      const restored = { ...current, clients: [], meetings: [], tasks: [], proposals: [], workspace: undefined, ...next }
      if (native) await commit(restored, version)
      else {
        const key = webKey.current
        if (!key) throw new Error('יש להזין את קוד הנעילה.')
        readVault(restored)
        const ids = attachmentsInUse({ proposals: restored.proposals ?? [] })
        const attachments = new Map<string, Uint8Array<ArrayBuffer>>()
        for (const id of ids) {
          if (!Object.hasOwn(files, id)) throw new Error('חסר קובץ מצורף בגיבוי.')
          attachments.set(id, files[id])
        }
        await replaceWebVault(key, restored, attachments, () => checkVersion(version))
        checkVersion(version)
        update(restored)
      }
      return true
    }),
    erase: () => run(async version => {
      if (!active.current) throw new Error('יש לפתוח את הנתונים לפני המחיקה.')
      if (native) await deviceVault.clear()
      else if (webKey.current) {
        await replaceWebVault(webKey.current, blankVault, [], () => checkVersion(version))
      }
      checkVersion(version)
      update(blankVault)
      return true
    }),
  }
}

export type Vault = ReturnType<typeof useVault>
