import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

export function DocumentPreview({ bytes, onClose }: { bytes: Uint8Array<ArrayBuffer>; onClose: () => void }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy>()
  const [page, setPage] = useState(1)
  const [error, setError] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let cancelled = false
    let loading: PDFDocumentLoadingTask | undefined
    void import('pdfjs-dist/legacy/build/pdf.mjs').then(async library => {
      if (cancelled) return
      library.GlobalWorkerOptions.workerSrc = workerUrl
      loading = library.getDocument({
        data: bytes.slice(),
        enableXfa: false,
        useWasm: false,
        useWorkerFetch: false,
        maxImageSize: 24_000_000,
      })
      const result = await loading.promise
      if (!cancelled) setPdf(result)
    }).catch(() => { if (!cancelled) setError(true) })
    return () => {
      cancelled = true
      void loading?.destroy().catch(() => {})
    }
  }, [bytes])

  useEffect(() => {
    const target = canvas.current
    if (!pdf || !target) return
    let cancelled = false
    let render: RenderTask | undefined
    void pdf.getPage(page).then(current => {
      if (cancelled) return
      const base = current.getViewport({ scale: 1 })
      const viewport = current.getViewport({ scale: Math.min(2, 1400 / Math.max(base.width, base.height)) })
      target.width = Math.ceil(viewport.width)
      target.height = Math.ceil(viewport.height)
      render = current.render({ canvas: target, viewport, annotationMode: 0 })
      return render.promise
    }).catch(() => { if (!cancelled) setError(true) })
    return () => {
      cancelled = true
      render?.cancel()
      target.width = 0
      target.height = 0
    }
  }, [pdf, page])

  return (
    <section className="panel document-preview" aria-label="תצוגת מסמך">
      <div className="section-heading">
        <h2>תצוגת מסמך</h2>
        <button type="button" className="pill secondary-action" onClick={onClose}>סגירת תצוגה</button>
      </div>
      {error ? <p role="alert">לא ניתן להציג את ה־PDF. ייתכן שהקובץ מוגן בסיסמה או פגום.</p>
        : <canvas ref={canvas} hidden={!pdf} role="img" aria-label={`תמונת עמוד ${page} של המסמך`} />}
      {!pdf && !error && <p role="status">טוען מסמך…</p>}
      {pdf && !error && pdf.numPages > 1 && <div className="entry-actions">
        <button type="button" className="pill secondary-action" disabled={page === 1} onClick={() => setPage(page - 1)}>עמוד קודם</button>
        <span>{page} מתוך {pdf.numPages}</span>
        <button type="button" className="pill secondary-action" disabled={page === pdf.numPages} onClick={() => setPage(page + 1)}>עמוד הבא</button>
      </div>}
    </section>
  )
}
