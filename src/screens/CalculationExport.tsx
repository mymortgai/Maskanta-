import { useState } from 'react'
import { native } from '../storage/device'
import { writeFile } from '../storage/exportFile'
import type { Vault } from '../storage/useVault'

export function CalculationExport({ filename, report, vault }: {
  filename: string
  report: unknown
  vault: Vault
}) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function exportReport() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (native && !vault.data && !await vault.unlock()) {
        setError('פתיחת הנתונים נדרשת לפני בחירת יעד לקובץ.')
        return
      }
      if (await writeFile(filename, JSON.stringify(report, null, 2))) {
        setConfirm(false)
        setMessage('קובץ החישוב נוצר.')
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'ייצוא החישוב לא הושלם.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel save-entry">
      {!confirm ? <button className="pill secondary-action" onClick={() => {
        setMessage('')
        setConfirm(true)
      }}>ייצוא חישוב לקובץ</button> : <>
        <p>הקובץ כולל את הנתונים והתוצאה והוא גלוי למי שיכול לפתוח אותו.</p>
        <div className="entry-actions">
          <button className="pill secondary-action" disabled={busy || vault.busy} onClick={() => void exportReport()}>אישור ייצוא חישוב גלוי</button>
          <button className="pill secondary-action" disabled={busy} onClick={() => {
            setConfirm(false)
            setError('')
          }}>ביטול ייצוא</button>
        </div>
      </>}
      {message && <p role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  )
}
