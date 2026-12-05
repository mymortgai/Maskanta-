// Encrypted vault for the installed web app. The data stays in this browser's IndexedDB,
// encrypted with AES-256-GCM under a key derived from the user's passcode (PBKDF2-SHA-256).
// The key lives only in memory while the vault is open; nothing is sent anywhere.

const database = 'mashkanta-pro'
const store = 'vault'
const fileStore = 'files'
const recordKey = 'main'
export const passcodeIterations = 600_000
export const minPasscode = 6
export const minNewPasscode = 12

type Stored = { format: 'mashkanta-web-vault-v1'; salt: string; iv: string; data: string; iterations: number }

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const encode = (bytes: Uint8Array) => {
  let text = ''
  for (let offset = 0; offset < bytes.length; offset += 8192) text += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
  return btoa(text)
}
const decode = (text: string) => Uint8Array.from(atob(text), character => character.charCodeAt(0))

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    // Older builds clean up files using offer references only. Block their writes after upgrade.
    const opening = indexedDB.open(database, 3)
    opening.onupgradeneeded = () => {
      const db = opening.result
      if (!db.objectStoreNames.contains(store)) db.createObjectStore(store)
      if (!db.objectStoreNames.contains(fileStore)) db.createObjectStore(fileStore)
    }
    opening.onerror = () => reject(new Error('אחסון הדפדפן אינו זמין. ייתכן שמצב גלישה פרטית פעיל.'))
    opening.onsuccess = () => resolve(opening.result)
  })
}

async function transact<T>(names: string | string[], mode: IDBTransactionMode, queue: (tx: IDBTransaction) => () => T) {
  const db = await openDatabase()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(names, mode)
      tx.onabort = () => reject(tx.error ?? new Error('שמירת הנתונים בדפדפן נכשלה.'))
      try {
        const result = queue(tx)
        tx.oncomplete = () => resolve(result())
      } catch (error) {
        tx.abort()
        reject(error)
      }
    })
  } finally {
    db.close()
  }
}

function request<T>(operation: (store: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode, name = store) {
  return transact(name, mode, tx => {
    const pending = operation(tx.objectStore(name))
    return () => pending.result
  })
}

const readStored = () => request<Stored | undefined>(items => items.get(recordKey), 'readonly')

export async function vaultExists() {
  return Boolean(await readStored())
}

async function derive(passcode: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(passcode), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, material,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export type WebKey = { key: CryptoKey; salt: string; iterations: number; revision?: string }

export async function createKey(passcode: string): Promise<WebKey> {
  if (passcode.length < minNewPasscode) throw new RangeError(`קוד הנעילה צריך לכלול לפחות ${minNewPasscode} תווים.`)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return { key: await derive(passcode, salt, passcodeIterations), salt: encode(salt), iterations: passcodeIterations }
}

async function encryptVault(key: WebKey, value: unknown): Promise<Stored> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key.key, encoder.encode(JSON.stringify(value)))
  return { format: 'mashkanta-web-vault-v1', salt: key.salt, iv: encode(iv), data: encode(new Uint8Array(data)), iterations: key.iterations }
}

export async function writeVault(key: WebKey, value: unknown) {
  await commitEncrypted(key, await encryptVault(key, value), () => {})
}

export async function openVault(passcode: string): Promise<{ key: WebKey; value: unknown }> {
  const stored = await readStored()
  if (!stored || stored.format !== 'mashkanta-web-vault-v1') throw new Error('לא נמצאו נתונים בדפדפן הזה.')
  const salt = decode(stored.salt)
  const key = await derive(passcode, salt, stored.iterations)
  let plain: ArrayBuffer
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(stored.iv) }, key, decode(stored.data))
  } catch {
    throw new Error('קוד הנעילה שגוי.')
  }
  return { key: { key, salt: stored.salt, iterations: stored.iterations, revision: stored.iv }, value: JSON.parse(decoder.decode(plain)) }
}

export async function eraseVault() {
  await transact([store, fileStore], 'readwrite', tx => {
    tx.objectStore(store).delete(recordKey)
    tx.objectStore(fileStore).clear()
    return () => undefined
  })
}

// Attached files (bank offer PDFs), each encrypted on its own under the vault key.
type StoredFile = { iv: ArrayBuffer; data: ArrayBuffer }
export const maxAttachment = 10 * 1024 * 1024

async function encryptAttachment(key: WebKey, id: string, bytes: Uint8Array<ArrayBuffer>): Promise<StoredFile> {
  if (bytes.length > maxAttachment) throw new RangeError('הקובץ גדול מ־10MB.')
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(id) }, key.key, bytes)
  return { iv: iv.buffer, data }
}

// A stale tab must reopen before it can overwrite a more recent encrypted revision.
async function commitEncrypted(
  key: WebKey, encrypted: Stored, checkSession: () => void,
  changeFiles?: (files: IDBObjectStore) => void, previousKey = key,
) {
  const expected = previousKey.revision
  let conflict: unknown
  try {
    await transact(changeFiles ? [store, fileStore] : store, 'readwrite', tx => {
      const vault = tx.objectStore(store)
      const current = vault.get(recordKey)
      current.onsuccess = () => {
        try {
          checkSession()
          if (current.result?.iv !== expected) throw new Error('הכספת השתנתה בחלון אחר. נעל ופתח אותה שוב לפני שמירה.')
          changeFiles?.(tx.objectStore(fileStore))
          vault.put(encrypted, recordKey)
        } catch (error) {
          conflict = error
          tx.abort()
        }
      }
      return () => undefined
    })
  } catch (error) {
    throw conflict ?? error
  }
  key.revision = encrypted.iv
}

// Commit file bytes, their references, and deletions together.
export async function writeVaultFiles(
  key: WebKey, value: unknown, used: ReadonlySet<string>, checkSession: () => void,
  attachment?: { id: string; bytes: Uint8Array<ArrayBuffer> },
) {
  const encryptedVault = await encryptVault(key, value)
  const encrypted = attachment && await encryptAttachment(key, attachment.id, attachment.bytes)
  await commitEncrypted(key, encryptedVault, checkSession, files => {
    const keys = files.getAllKeys()
    keys.onsuccess = () => {
      for (const id of keys.result) if (!used.has(String(id))) files.delete(id)
    }
    if (attachment && encrypted) files.put(encrypted, attachment.id)
  })
}

// Prepare ciphertext before starting the transaction, since IndexedDB may close it while awaiting crypto.
export async function replaceWebVault(
  key: WebKey, value: unknown, files: Iterable<readonly [string, Uint8Array<ArrayBuffer>]>, checkSession: () => void, previousKey = key,
) {
  const encryptedVault = await encryptVault(key, value)
  const encryptedFiles = new Map<string, StoredFile>()
  for (const [id, bytes] of files) encryptedFiles.set(id, await encryptAttachment(key, id, bytes))
  await commitEncrypted(key, encryptedVault, checkSession, attachments => {
    attachments.clear()
    for (const [id, encrypted] of encryptedFiles) attachments.put(encrypted, id)
  }, previousKey)
}

export async function readAttachment(key: WebKey, id: string) {
  const stored = await request<StoredFile | undefined>(items => items.get(id), 'readonly', fileStore)
  if (!stored) throw new Error('הקובץ לא נמצא בדפדפן הזה.')
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(stored.iv), additionalData: encoder.encode(id) }, key.key, stored.data))
}

// Asks the browser not to evict the data under storage pressure (granted automatically for installed apps on most browsers).
export async function persistStorage() {
  try {
    return await navigator.storage?.persist?.() ?? false
  } catch {
    return false
  }
}
