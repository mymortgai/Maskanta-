// Encrypted vault for the installed web app. The data stays in this browser's IndexedDB,
// encrypted with AES-256-GCM under a key derived from the user's passcode (PBKDF2-SHA-256).
// The key lives only in memory while the vault is open; nothing is sent anywhere.

const database = 'mashkanta-pro'
const store = 'vault'
const fileStore = 'files'
const recordKey = 'main'
export const passcodeIterations = 600_000
export const minPasscode = 6

type Stored = { format: 'mashkanta-web-vault-v1'; salt: string; iv: string; data: string; iterations: number }

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const encode = (bytes: Uint8Array) => {
  let text = ''
  for (let offset = 0; offset < bytes.length; offset += 8192) text += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
  return btoa(text)
}
const decode = (text: string) => Uint8Array.from(atob(text), character => character.charCodeAt(0))

function request<T>(operation: (store: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode, name = store) {
  return new Promise<T>((resolve, reject) => {
    const opening = indexedDB.open(database, 2)
    opening.onupgradeneeded = () => {
      const db = opening.result
      if (!db.objectStoreNames.contains(store)) db.createObjectStore(store)
      if (!db.objectStoreNames.contains(fileStore)) db.createObjectStore(fileStore)
    }
    opening.onerror = () => reject(new Error('אחסון הדפדפן אינו זמין. ייתכן שמצב גלישה פרטית פעיל.'))
    opening.onsuccess = () => {
      const db = opening.result
      const transaction = db.transaction(name, mode)
      const pending = operation(transaction.objectStore(name))
      transaction.oncomplete = () => { db.close(); resolve(pending.result) }
      transaction.onerror = transaction.onabort = () => { db.close(); reject(new Error('שמירת הנתונים בדפדפן נכשלה.')) }
    }
  })
}

const readStored = () => request<Stored | undefined>(items => items.get(recordKey), 'readonly')
const writeStored = (value: Stored) => request(items => items.put(value, recordKey), 'readwrite')

export async function vaultExists() {
  return Boolean(await readStored())
}

async function derive(passcode: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(passcode), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, material,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export type WebKey = { key: CryptoKey; salt: string; iterations: number }

export async function createKey(passcode: string): Promise<WebKey> {
  if (passcode.length < minPasscode) throw new RangeError(`קוד הנעילה צריך לכלול לפחות ${minPasscode} תווים.`)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return { key: await derive(passcode, salt, passcodeIterations), salt: encode(salt), iterations: passcodeIterations }
}

export async function writeVault(key: WebKey, value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key.key, encoder.encode(JSON.stringify(value)))
  await writeStored({ format: 'mashkanta-web-vault-v1', salt: key.salt, iv: encode(iv), data: encode(new Uint8Array(data)), iterations: key.iterations })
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
  return { key: { key, salt: stored.salt, iterations: stored.iterations }, value: JSON.parse(decoder.decode(plain)) }
}

export async function eraseVault() {
  await request(items => items.delete(recordKey), 'readwrite')
  await eraseFiles()
}

// Attached files (bank offer PDFs), each encrypted on its own under the vault key.
type StoredFile = { iv: ArrayBuffer; data: ArrayBuffer }
export const maxAttachment = 10 * 1024 * 1024

export async function writeAttachment(key: WebKey, id: string, bytes: Uint8Array<ArrayBuffer>) {
  if (bytes.length > maxAttachment) throw new RangeError('הקובץ גדול מ־10MB.')
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(id) }, key.key, bytes)
  await request(items => items.put({ iv: iv.buffer, data } satisfies StoredFile, id), 'readwrite', fileStore)
}

export async function readAttachment(key: WebKey, id: string) {
  const stored = await request<StoredFile | undefined>(items => items.get(id), 'readonly', fileStore)
  if (!stored) throw new Error('הקובץ לא נמצא בדפדפן הזה.')
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(stored.iv), additionalData: encoder.encode(id) }, key.key, stored.data))
}

export async function deleteAttachment(id: string) {
  await request(items => items.delete(id), 'readwrite', fileStore)
}

export async function attachmentIds() {
  return (await request(items => items.getAllKeys(), 'readonly', fileStore)).map(String)
}

export async function eraseFiles() {
  await request(items => items.clear(), 'readwrite', fileStore)
}

// Asks the browser not to evict the data under storage pressure (granted automatically for installed apps on most browsers).
export async function persistStorage() {
  try {
    return await navigator.storage?.persist?.() ?? false
  } catch {
    return false
  }
}
