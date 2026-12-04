import { useCallback, useEffect, useRef, useState } from 'react'
import { blankVault, readVault, type Entry, type EntryData, type VaultData } from './cases'
import type { Preferences } from './preferences'
import { deviceVault, native } from './device'
import { newId, type Crm } from './crm.ts'

export function useVault() {
  const [data, setData] = useState<VaultData>()
  const [lockedVersion, setLockedVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const memory = useRef(blankVault)
  const active = useRef<VaultData | undefined>(undefined)
  const lockVersion = useRef(0)
  const inFlight = useRef(false)

  const update = useCallback((next?: VaultData) => {
    active.current = next
    setData(next)
  }, [])

  const close = useCallback(() => {
    lockVersion.current++
    update(undefined)
    setLockedVersion(lockVersion.current)
  }, [update])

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
    let next = memory.current
    if (native) {
      await deviceVault.unlock()
      const result = await deviceVault.read()
      next = result.data ? readVault(JSON.parse(result.data)) : blankVault
    }
    checkVersion(version)
    update(next)
    return next
  }

  async function commit(next: VaultData, version: number) {
    checkVersion(version)
    readVault(next)
    if (native) await deviceVault.write({ data: JSON.stringify(next) })
    else memory.current = next
    checkVersion(version)
    update(next)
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
      return true
    }),
    savePreferences: (preferences: Preferences) => run(async version => {
      const current = await open(version)
      await commit({ ...current, preferences }, version)
      return true
    }),
    unlock: () => run(open),
    lock: () => {
      close()
      if (native) void deviceVault.lock().catch(() => setError('לא ניתן לנעול את מסד הנתונים.'))
    },
    replace: (next: VaultData) => run(async version => {
      if (!active.current) throw new Error('יש לפתוח את הנתונים לפני הייבוא.')
      // A restore replaces clients, meetings and tasks too, even when the backup predates them.
      await commit({ ...active.current, clients: [], meetings: [], tasks: [], proposals: [], ...next }, version)
      return true
    }),
    erase: () => run(async version => {
      if (!active.current) throw new Error('יש לפתוח את הנתונים לפני המחיקה.')
      if (native) await deviceVault.clear()
      else memory.current = blankVault
      checkVersion(version)
      update(blankVault)
      return true
    }),
  }
}

export type Vault = ReturnType<typeof useVault>
