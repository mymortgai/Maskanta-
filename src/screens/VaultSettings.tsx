import { useRef, useState } from 'react'
import { decryptBackup, encryptBackup } from '../storage/backup'
import { maxFileSize, type VaultData } from '../storage/cases'
import { deviceVault, native } from '../storage/device'
import type { Vault } from '../storage/useVault'

async function writeFile(name: string, content: string) {
  if (native) return (await deviceVault.saveFile({ name, content, mime: 'application/json' })).saved
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}

export function VaultSettings({ vault }: { vault: Vault }) {
  return vault.data
    ? <BackupActions vault={vault} data={vault.data} />
    : <section className="panel calc-form">
        <h2>פרטיות וגיבוי</h2>
        <p>{native ? 'פתח את התיקים באמצעות אימות המכשיר לניהול גיבוי.' : 'פתח את תיקי התרגול לניהול גיבוי.'}</p>
        <button className="pill mix-action" disabled={vault.busy}
          onClick={() => void vault.unlock()}>{native ? 'פתיחה באמצעות אימות המכשיר' : 'פתיחת תיקי תרגול'}</button>
        {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
      </section>
}

function BackupActions({ vault, data }: { vault: Vault; data: VaultData }) {
  const picker = useRef<HTMLInputElement>(null)
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState<VaultData>()
  const [confirmation, setConfirmation] = useState<'export' | 'erase' | 'erase-final'>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const cryptoAvailable = Boolean(globalThis.crypto?.subtle)
  const disabled = busy || vault.busy

  async function perform(operation: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await operation()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'הפעולה לא הושלמה.')
    } finally {
      setBusy(false)
    }
  }

  function makeBackup() {
    void perform(async () => {
      const encrypted = await encryptBackup(data, password)
      if (await writeFile('Mashkanta-PRO-backup.json', encrypted)) {
        setMessage('הגיבוי המוצפן נוצר.')
        setPassword('')
      }
    })
  }

  async function stageImport(content: string) {
    const backup = await decryptBackup(content, password)
    setPending(backup)
    setPassword('')
  }

  function readBackup() {
    if (!native) {
      picker.current?.click()
      return
    }
    void perform(async () => {
      const { content } = await deviceVault.chooseFile()
      if (content !== undefined) await stageImport(content)
    })
  }

  return (
    <section className="panel calc-form">
      <h2>פרטיות וגיבוי</h2>
      <p>ללא גיבוי חיצוני, התיקים עלולים ללכת לאיבוד אם הטלפון מתקלקל. שמור את סיסמת הגיבוי בנפרד.</p>
      {!cryptoAvailable && <p>גיבוי מוצפן זמין באפליקציית Android או בדפדפן שתומך בהצפנה בתצוגה זו.</p>}
      {cryptoAvailable && <>
        <label className="calc-field">סיסמת גיבוי
          <input type="password" autoComplete="off" maxLength={256} value={password} dir="ltr"
            onChange={event => setPassword(event.target.value)} disabled={disabled || Boolean(pending)} />
        </label>
        <div className="entry-actions">
          <button className="pill mix-action" disabled={disabled || password.length < 12 || Boolean(pending)}
            onClick={makeBackup}>יצירת גיבוי מוצפן</button>
          <button className="pill mix-action" disabled={disabled || !password || Boolean(pending)}
            onClick={readBackup}>בחירת גיבוי לייבוא</button>
        </div>
        {!native && <input type="file" hidden ref={picker} accept=".json,application/json" onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void perform(async () => {
            if (file.size > maxFileSize) throw new Error('קובץ הגיבוי גדול מדי.')
            await stageImport(await file.text())
          })
        }} />}
      </>}
      {pending && <div className="saved-confirm">
        <p>בגיבוי נמצאו {pending.entries.length} תיקים. ייבוא יחליף את {data.entries.length} התיקים הנוכחיים ואת ההגדרות אם הן כלולות בגיבוי.</p>
        <div className="entry-actions">
          <button className="pill mix-action" disabled={disabled} onClick={() => void perform(async () => {
            if (await vault.replace(pending)) {
              setPending(undefined)
              setMessage('הגיבוי שוחזר.')
            }
          })}>אישור החלפת תיקים</button>
          <button className="pill mix-action" disabled={disabled} onClick={() => setPending(undefined)}>ביטול ייבוא</button>
        </div>
      </div>}
      <div className="entry-actions">
        <button className="pill mix-action" disabled={disabled || (!data.entries.length && !data.preferences) || Boolean(pending)}
          onClick={() => setConfirmation('export')}>ייצוא תיקים לקובץ נתונים</button>
        <button className="pill mix-action mix-remove" disabled={disabled || (!data.entries.length && !data.preferences) || Boolean(pending)}
          onClick={() => setConfirmation('erase')}>מחיקת כל התיקים</button>
        <button className="pill mix-action" disabled={disabled} onClick={vault.lock}>נעילת תיקים</button>
      </div>
      {confirmation && <div className="saved-confirm">
        <p>{confirmation === 'export' ? 'קובץ הנתונים יהיה גלוי לכל מי שיכול לפתוח אותו. אפשר לבחור גיבוי מוצפן לצורך שמירה פרטית.'
          : confirmation === 'erase' ? 'למחוק את כל התיקים והגדרות החישוב? אפשר ליצור גיבוי לפני המחיקה.'
            : 'אישור אחרון למחיקה מלאה של התיקים והגדרות החישוב מהמכשיר.'}</p>
        <div className="entry-actions">
          <button className="pill mix-action" disabled={disabled} onClick={() => {
            if (confirmation === 'erase') {
              setConfirmation('erase-final')
              return
            }
            void perform(async () => {
              if (confirmation === 'export') {
                if (await writeFile('Mashkanta-PRO-data.json', JSON.stringify(data, null, 2))) setMessage('קובץ הנתונים יוצא.')
              } else if (await vault.erase()) {
                vault.lock()
              }
              setConfirmation(undefined)
            })
          }}>{confirmation === 'export' ? 'אישור ייצוא גלוי' : confirmation === 'erase' ? 'להמשיך למחיקה' : 'מחיקה מלאה'}</button>
          <button className="pill mix-action" disabled={disabled} onClick={() => setConfirmation(undefined)}>ביטול</button>
        </div>
      </div>}
      {message && <p role="status">{message}</p>}
      {(error || vault.error) && <p className="form-error" role="alert">{error || vault.error}</p>}
    </section>
  )
}
