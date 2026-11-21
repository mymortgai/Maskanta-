import { maxFileSize, readVault, type VaultData } from './cases.ts'

const format = 'mashkanta-pro-backup-v1'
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
  if (!globalThis.crypto?.subtle) throw new Error('הצפנת גיבוי זמינה באפליקציית Android או בסביבת דפדפן מאובטחת.')
  return globalThis.crypto
}

async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const { subtle } = getCrypto()
  const material = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey'])
  return subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, material,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function encryptBackup(vault: VaultData, password: string) {
  if (password.length < 12) throw new Error('בחר סיסמת גיבוי עם לפחות 12 תווים.')
  const crypto = getCrypto()
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await derive(password, salt)
  const plaintext = encoder.encode(JSON.stringify(vault))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(format) }, key, plaintext)
  const file = JSON.stringify({ format, salt: encode(salt), iv: encode(iv), content: encode(new Uint8Array(encrypted)) })
  if (file.length > maxFileSize) throw new Error('קובץ הגיבוי גדול מדי.')
  return file
}

export async function decryptBackup(file: string, password: string): Promise<VaultData> {
  if (file.length > maxFileSize) throw new Error('קובץ הגיבוי גדול מדי.')
  const crypto = getCrypto()
  let data: unknown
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
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plaintext))
  } catch {
    throw new Error('לא ניתן לפתוח את הגיבוי. בדוק את הקובץ ואת הסיסמה.')
  }
  return readVault(data)
}
