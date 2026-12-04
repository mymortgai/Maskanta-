import { ShieldCheck } from 'lucide-react'
import { CalculatorCard } from './CalculatorSections'
import { useRef, useState } from 'react'
import { decryptBackup, encryptBackup } from '../storage/backup'
import { maxFileSize, type VaultData } from '../storage/cases'
import { deviceVault, native } from '../storage/device'
import { writeFile } from '../storage/exportFile'
import type { Vault } from '../storage/useVault'

export function VaultSettings({ vault }: { vault: Vault }) {
  return vault.data
    ? <BackupActions vault={vault} data={vault.data} />
    : <CalculatorCard title="פרטיות וגיבוי" icon={ShieldCheck} color="mint">
        <p className="financing-hint">{native ? 'פתח את הנתונים באמצעות אימות המכשיר לניהול גיבוי.' : 'פתח את הנתונים לניהול גיבוי.'}</p>
        <button className="pill mix-action" disabled={vault.busy}
          onClick={() => void vault.unlock()}>{native ? 'פתיחה באמצעות אימות המכשיר' : 'פתיחת תיקי תרגול'}</button>
        {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
      </CalculatorCard>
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
    <CalculatorCard title="פרטיות וגיבוי" icon={ShieldCheck} color="mint">
      <p className="financing-hint">ללא גיבוי חיצוני, הלקוחות והנתונים עלולים ללכת לאיבוד אם הטלפון מתקלקל. שמור את סיסמת הגיבוי בנפרד.</p>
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
        <p>בגיבוי נמצאו {pending.clients?.length ?? 0} לקוחות ו־{pending.entries.length} חישובים. ייבוא יחליף את כל הנתונים הנוכחיים ({data.clients?.length ?? 0} לקוחות, {data.entries.length} חישובים).</p>
        <div className="entry-actions">
          <button className="pill mix-action" disabled={disabled} onClick={() => void perform(async () => {
            if (await vault.replace(pending)) {
              setPending(undefined)
              setMessage('הגיבוי שוחזר.')
            }
          })}>אישור החלפת הנתונים</button>
          <button className="pill mix-action" disabled={disabled} onClick={() => setPending(undefined)}>ביטול ייבוא</button>
        </div>
      </div>}
      <div className="entry-actions">
        <button className="pill mix-action" disabled={disabled || (!data.entries.length && !data.preferences && !data.clients?.length && !data.tasks?.length && !data.meetings?.length) || Boolean(pending)}
          onClick={() => setConfirmation('export')}>ייצוא לקובץ נתונים</button>
        <button className="pill mix-action mix-remove" disabled={disabled || (!data.entries.length && !data.preferences && !data.clients?.length && !data.tasks?.length && !data.meetings?.length) || Boolean(pending)}
          onClick={() => setConfirmation('erase')}>מחיקת כל הנתונים</button>
        <button className="pill mix-action" disabled={disabled} onClick={vault.lock}>נעילת הנתונים</button>
      </div>
      {confirmation && <div className="saved-confirm">
        <p>{confirmation === 'export' ? 'קובץ הנתונים יהיה גלוי לכל מי שיכול לפתוח אותו. אפשר לבחור גיבוי מוצפן לצורך שמירה פרטית.'
          : confirmation === 'erase' ? 'למחוק את כל הלקוחות, היומן, המשימות, החישובים והגדרות החישוב? אפשר ליצור גיבוי לפני המחיקה.'
            : 'אישור אחרון למחיקה מלאה של כל הנתונים מהמכשיר.'}</p>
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
    </CalculatorCard>
  )
}
