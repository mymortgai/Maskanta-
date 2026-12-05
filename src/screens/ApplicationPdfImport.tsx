import { useEffect, useRef, useState } from 'react'
import { FileUp, FolderOpen } from 'lucide-react'
import type { ImportProposal } from '../calculations/applicationImport'

const amountFields = new Set(['price', 'loan', 'equity', 'income', 'commitments'])
const shekels = new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 0 })

function displayValue(item: ImportProposal, showIdentity: boolean) {
  if (item.field === 'identityNumber' && !showIdentity) return '•••••••••'
  return amountFields.has(item.field) ? shekels.format(Number(item.value)) : item.value
}

export function ApplicationPdfImport({ canEditIdentity, onApply }: {
  canEditIdentity: boolean
  onApply: (proposals: ImportProposal[], recognized: ImportProposal[]) => void
}) {
  const active = useRef<AbortController | null>(null)
  const [progress, setProgress] = useState('')
  const [problem, setProblem] = useState('')
  const [result, setResult] = useState<{ proposals: ImportProposal[]; limited: boolean }>()
  const [excluded, setExcluded] = useState<Set<number>>(new Set())
  const [showIdentity, setShowIdentity] = useState(false)
  useEffect(() => () => active.current?.abort(), [])

  function reset() {
    active.current?.abort()
    active.current = null
    setProgress('')
    setProblem('')
    setResult(undefined)
    setExcluded(new Set())
    setShowIdentity(false)
  }

  async function read(file: File) {
    reset()
    const controller = new AbortController()
    active.current = controller
    setProgress('פותח את המסמך…')
    const timer = window.setTimeout(() => {
      if (active.current !== controller) return
      reset()
      setProblem('זיהוי המסמך ארך זמן רב מדי. אפשר לנסות קובץ קטן או חד יותר.')
    }, 90_000)
    try {
      const { readApplicationPdf } = await import('../calculations/readApplicationPdf')
      const data = await readApplicationPdf(file, controller.signal, (page, total) => {
        if (!controller.signal.aborted) setProgress(`קורא עמוד ${page} מתוך ${total}…`)
      })
      if (controller.signal.aborted) return
      setResult(data)
    } catch (error) {
      if (controller.signal.aborted) return
      setProblem(error instanceof Error && /^יש לבחור/.test(error.message) ? error.message :
        'קריאת ה־PDF נכשלה. ודא שהקובץ נפתח ללא סיסמה ונסה שוב.')
    } finally {
      window.clearTimeout(timer)
      if (active.current === controller) { active.current = null; setProgress('') }
    }
  }

  const proposals = (result?.proposals ?? []).filter(item => canEditIdentity || item.field !== 'identityNumber')
  const selected = proposals.filter((_, index) => !excluded.has(index))
  return <section className="panel calc-form application-import" aria-labelledby="application-import-title">
    <h2 id="application-import-title"><span className="icon-tile mint"><FileUp size={19} aria-hidden="true" /></span>ייבוא נתונים מ־PDF</h2>
    <p className="quiet">המסמך נקרא במכשיר. לאחר הקריאה אפשר לבחור אילו שדות למלא בטיוטה.</p>
    <label className="application-import-picker">
      <FolderOpen size={19} aria-hidden="true" />
      <span>בחירת מסמך (עד 10MB)</span>
      <input type="file" accept=".pdf,application/pdf" onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void read(file)
      }} />
    </label>
    {progress && <><p role="status">{progress}</p><button className="pill" type="button" onClick={reset}>ביטול קריאה</button></>}
    {problem && <p className="form-error" role="alert">{problem}</p>}
    {result && <>
      {result.limited && <p className="quiet">נבדקו שלושת העמודים הראשונים.</p>}
      {proposals.length ? <>
        <strong role="status">{proposals.length === 1 ? 'נמצא שדה אחד לבדיקה' : `נמצאו ${proposals.length} שדות לבדיקה`}</strong>
        <p className="quiet">המילוי חל על שדות ריקים. פרטי לווה עם שם שונה מהשם בטיוטה ידולגו.</p>
        {proposals.some(item => item.field === 'identityNumber') &&
          <button type="button" className="pill" aria-pressed={showIdentity} onClick={() => setShowIdentity(!showIdentity)}>
            {showIdentity ? 'הסתרת מספרי זהות' : 'הצגת מספרי זהות'}
          </button>}
        <div className="application-import-fields">{proposals.map((item, index) => <label key={`${item.borrower ?? 'case'}-${item.field}`}>
          <input type="checkbox" checked={!excluded.has(index)} onChange={event => {
            const next = new Set(excluded)
            if (event.target.checked) next.delete(index)
            else next.add(index)
            setExcluded(next)
          }} />
          <span>{item.label}{item.borrower !== undefined && <small>לווה {item.borrower + 1}</small>}</span>
          <bdi>{displayValue(item, showIdentity)}</bdi>
        </label>)}</div>
        <div className="application-import-actions">
          <button type="button" className="calculate-button" disabled={!selected.length} onClick={() => {
            onApply(selected, proposals)
            reset()
          }}>מילוי טיוטה</button>
          <button type="button" className="pill" onClick={reset}>ניקוי תוצאות</button>
        </div>
      </> : <p role="status">לא זוהו שדות למילוי. אפשר לנסות PDF חד יותר או להזין את הפרטים ידנית.</p>}
    </>}
  </section>
}
