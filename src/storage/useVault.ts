import { useCallback, useEffect, useRef, useState } from 'react'
import { blankVault, readVault, type Entry, type EntryData, type VaultData } from './cases'
import type { Preferences } from './preferences'
import { deviceVault, native } from './device'
import { attachments, attachmentsInUse, logged, newId, type Crm } from './crm.ts'
import type { Workspace } from './workspace.ts'
import {
  createKey, eraseVault, maxAttachment, minNewPasscode, openVault, persistStorage, readAttachment, replaceWebVault, vaultExists,
  writeVaultFiles, writeVault, type WebKey,
} from './webVault.ts'
import type { BackupFiles } from './backup.ts'

const autoLockMinutes = 5

export function useVault() {
  const [data, setData] = useState<VaultData>()
  const [lockedVersion, setLockedVersion] = useState(0)
  const [documentAccess, setDocumentAccess] = useState(false)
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
    setDocumentAccess(false)
    webKey.current = undefined
    lockVersion.current++
    update(undefined)
    setLockedVersion(lockVersion.current)
  }, [update])

  useEffect(() => {
    if (native) return
    void vaultExists().then(setExists, () => setExists(false))
  }, [])

  const unlocked = data !== undefined
  useEffect(() => {
    if (native || !unlocked) return
    const idleTime = autoLockMinutes * 60_000
    let timer: number
    let lastActivity = Date.now()
    function onActivity() {
      if (document.hidden) return
      if (Date.now() - lastActivity >= idleTime) return close()
      lastActivity = Date.now()
      window.clearTimeout(timer)
      timer = window.setTimeout(close, idleTime)
    }
    function onVisible() {
      if (!document.hidden && Date.now() - lastActivity >= idleTime) close()
    }
    timer = window.setTimeout(close, idleTime)
    document.addEventListener('visibilitychange', onVisible)
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    for (const event of events) document.addEventListener(event, onActivity, { passive: true })
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      for (const event of events) document.removeEventListener(event, onActivity)
    }
  }, [unlocked, close])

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

  async function commit(next: VaultData, version: number, attachment?: { id: string; bytes: Uint8Array<ArrayBuffer> }) {
    checkVersion(version)
    readVault(next)
    if (native) await deviceVault.write({ data: JSON.stringify(next) })
    else if (webKey.current) await writeVaultFiles(webKey.current, next, attachmentsInUse(next), () => checkVersion(version), attachment)
    else throw new Error('יש להזין את קוד הנעילה.')
    checkVersion(version)
    update(next)
  }

  function pdfMetadata(name: string, bytes: Uint8Array<ArrayBuffer>) {
    if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw new Error('יש לבחור קובץ PDF.')
    return { id: newId(), name: name.slice(0, 120) || 'document.pdf', size: bytes.length, added: Date.now() }
  }

  function checkBackupCapacity(next: VaultData) {
    const files = attachments(next)
    if (files.length > 500 || files.reduce((total, file) => total + file.size, 0) > 80 * 1024 * 1024) {
      throw new Error('אין מקום לקובץ נוסף במסגרת מגבלת הגיבוי.')
    }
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
    data, documentAccess, busy, error, lockedVersion, save, rename, remove,
    // Applies a change to clients, meetings and tasks as one encrypted write.
    crm: (change: (crm: Crm) => Crm) => run(async version => {
      const current = await open(version)
      const next = change({ clients: current.clients ?? [], meetings: current.meetings ?? [], tasks: current.tasks ?? [], proposals: current.proposals ?? [] })
      await commit({ ...current, ...next }, version)
      return true
    }),
    // Web app: attaches the bank's PDF to an offer, encrypted under the vault key.
    attachOffer: (proposalId: string, name: string, bytes: Uint8Array<ArrayBuffer>) => run(async version => {
      const current = await open(version)
      if (native || !webKey.current) throw new Error('יש לפתוח את הנתונים.')
      const proposal = current.proposals?.find(item => item.id === proposalId)
      if (!proposal) throw new Error('ההצעה לא נמצאה.')
      const file = pdfMetadata(name, bytes)
      const proposals = (current.proposals ?? []).map(item => item.id === proposalId ? { ...item, file, updated: Date.now() } : item)
      const clients = (current.clients ?? []).map(item => item.id === proposal.clientId ? logged(item, `צורף קובץ הצעה · ${proposal.bank}`) : item)
      const next = { ...current, proposals, clients }
      checkBackupCapacity(next)
      await commit(next, version, { id: file.id, bytes })
      return true
    }),
    attachDocument: (clientId: string, documentId: string, selected: File) => run(async version => {
      const current = await open(version)
      if (!webKey.current || !documentAccess) throw new Error('יש לעדכן את סיסמת הכספת לפני שמירת מסמכים.')
      const client = current.clients?.find(item => item.id === clientId)
      const doc = client?.documents?.find(item => item.id === documentId)
      if (!client || !doc) throw new Error('המסמך לא נמצא.')
      if (selected.size > maxAttachment) throw new Error('הקובץ גדול מ־10MB.')
      const bytes = new Uint8Array(await selected.arrayBuffer())
      checkVersion(version)
      const file = pdfMetadata('document.pdf', bytes)
      const documents = client.documents?.map(item => item.id === doc.id ? { ...item, file, received: true, at: item.at ?? Date.now() } : item)
      const clients = current.clients?.map(item => item.id === clientId ? logged({ ...item, documents }, 'צורף PDF למסמך בתיק') : item)
      const next = { ...current, clients }
      checkBackupCapacity(next)
      await commit(next, version, { id: file.id, bytes })
      return true
    }),
    readFile: (id: string) => run(async version => {
      const current = active.current
      if (!webKey.current || !current || !attachmentsInUse(current).has(id)) throw new Error('הקובץ אינו זמין.')
      if (!documentAccess && current.clients?.some(client => client.documents?.some(doc => doc.file?.id === id))) {
        throw new Error('יש לעדכן את סיסמת הכספת לפני צפייה במסמכים.')
      }
      const bytes = await readAttachment(webKey.current, id)
      checkVersion(version)
      return bytes
    }),
    // Every attached file, decrypted, for an encrypted backup.
    files: () => run(async () => {
      if (native || !webKey.current) return {} as BackupFiles
      const files: BackupFiles = {}
      for (const id of attachmentsInUse(active.current ?? {})) files[id] = await readAttachment(webKey.current, id)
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
      setDocumentAccess(passcode.length >= minNewPasscode)
      update(next)
      return true
    }),
    create: (passcode: string) => run(async version => {
      const key = await createKey(passcode)
      await writeVault(key, blankVault)
      checkVersion(version)
      webKey.current = key
      setDocumentAccess(true)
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
      for (const id of attachmentsInUse(current)) {
        files.set(id, await readAttachment(old, id))
      }
      await replaceWebVault(key, current, files, () => checkVersion(version), old)
      checkVersion(version)
      webKey.current = key
      setDocumentAccess(true)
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
      if (native && attachmentsInUse(restored).size) throw new Error('יש לשחזר גיבוי עם קבצים מצורפים בגרסת האתר.')
      if (native) await commit(restored, version)
      else {
        const key = webKey.current
        if (!key) throw new Error('יש להזין את קוד הנעילה.')
        readVault(restored)
        const listedFiles = attachments(restored)
        const restoredFiles = new Map<string, Uint8Array<ArrayBuffer>>()
        for (const file of listedFiles) {
          if (!Object.hasOwn(files, file.id) || files[file.id].byteLength !== file.size) {
            throw new Error('קובץ מצורף חסר או אינו תואם לנתוני הגיבוי.')
          }
          restoredFiles.set(file.id, files[file.id])
        }
        await replaceWebVault(key, restored, restoredFiles, () => checkVersion(version))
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
