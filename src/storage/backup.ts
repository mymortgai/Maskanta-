import { maxFileSize, readVault, type VaultData } from './cases.ts'

const format = 'mashkanta-pro-backup-v1'
// Attached files (bank offer PDFs) travel in the same backup, each encrypted under the same key.
export const maxBackupSize = 120 * 1024 * 1024
export type BackupFiles = Record<string, Uint8Array<ArrayBuffer>>
const iterations = 600_000
const encoder = new TextEncoder()

function encode(bytes: Uint8Array) {
  const chunks: string[] = []
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)))
  }
  return btoa(chunks.join(''))
}

function decode(value: string) {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0))
}

function getCrypto() {
  if (!globalThis.crypto?.subtle) throw new Error('הצפנה זמינה רק בדפדפן מעודכן ובחיבור מאובטח (https).')
  return globalThis.crypto
}

async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const { subtle } = getCrypto()
  const material = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey'])
  return subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, material,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function encryptBackup(vault: VaultData, password: string, files: BackupFiles = {}) {
  if (password.length < 12) throw new Error('בחר סיסמת גיבוי עם לפחות 12 תווים.')
  const crypto = getCrypto()
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await derive(password, salt)
  const plaintext = encoder.encode(JSON.stringify(vault))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(format) }, key, plaintext)
  const attached = await Promise.all(Object.entries(files).map(async ([id, bytes]) => {
    const fileIv = crypto.getRandomValues(new Uint8Array(12))
    const content = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: fileIv, additionalData: encoder.encode(`${format}:${id}`) }, key, bytes)
    return { id, iv: encode(fileIv), content: encode(new Uint8Array(content)) }
  }))
  const file = JSON.stringify({ format, salt: encode(salt), iv: encode(iv), content: encode(new Uint8Array(encrypted)),
    ...attached.length && { files: attached } })
  if (file.length > maxBackupSize) throw new Error('קובץ הגיבוי גדול מדי.')
  return file
}

export async function decryptBackup(file: string, password: string): Promise<VaultData> {
  return (await openBackup(file, password)).data
}

export async function openBackup(file: string, password: string): Promise<{ data: VaultData; files: BackupFiles }> {
  if (file.length > maxBackupSize) throw new Error('קובץ הגיבוי גדול מדי.')
  const crypto = getCrypto()
  let data: unknown
  const files: BackupFiles = {}
  try {
    const backup = JSON.parse(file)
    if (backup?.format !== format || typeof backup.salt !== 'string' || typeof backup.iv !== 'string' ||
      typeof backup.content !== 'string' || backup.salt.length !== 24 || backup.iv.length !== 16) throw new Error()
    const salt = decode(backup.salt)
    const iv = decode(backup.iv)
    if (salt.length !== 16 || iv.length !== 12) throw new Error()
    const key = await derive(password, salt)
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(format) },
      key, decode(backup.content))
    if (backup.content.length > maxFileSize) throw new Error()
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plaintext))
    if (backup.files !== undefined) {
      if (!Array.isArray(backup.files) || backup.files.length > 500) throw new Error()
      for (const item of backup.files) {
        if (typeof item?.id !== 'string' || !/^[a-f0-9]{16,64}$/.test(item.id) || typeof item.iv !== 'string' || typeof item.content !== 'string') throw new Error()
        files[item.id] = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(item.iv), additionalData: encoder.encode(`${format}:${item.id}`) },
          key, decode(item.content)))
      }
    }
  } catch {
    throw new Error('לא ניתן לפתוח את הגיבוי. בדוק את הקובץ ואת הסיסמה.')
  }
  return { data: readVault(data), files }
}
