import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import ocrWorkerUrl from 'tesseract.js/dist/worker.min.js?url'
import coreUrl from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'
import hebrewUrl from '@tesseract.js-data/heb/4.0.0_best_int/heb.traineddata.gz?url'
import { suggestApplicationFields, type ImportLine } from './applicationImport'
import { maxAttachment } from '../storage/webVault'

const maxPages = 3

export async function readApplicationPdf(file: File, signal: AbortSignal, progress: (page: number, total: number) => void) {
  const checkAborted = () => { if (signal.aborted) throw new DOMException('Import cancelled', 'AbortError') }
  if (file.size > maxAttachment) throw new Error('יש לבחור PDF עד 10MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  checkAborted()
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw new Error('יש לבחור קובץ PDF.')
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  checkAborted()
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const loading = pdfjs.getDocument({ data: bytes, enableXfa: false, useWasm: false, useWorkerFetch: false, maxImageSize: 24_000_000 })
  let worker: import('tesseract.js').Worker | undefined
  const canvas = document.createElement('canvas')
  const cancel = () => {
    void loading.destroy().catch(() => {})
    void worker?.terminate().catch(() => {})
  }
  signal.addEventListener('abort', cancel, { once: true })

  try {
    const pdf = await loading.promise
    const total = Math.min(pdf.numPages, maxPages)
    const lines: ImportLine[] = []
    for (let number = 1; number <= total; number++) {
      checkAborted()
      progress(number, total)
      const page = await pdf.getPage(number)
      const view = page.getViewport({ scale: 1 })
      const content = await page.getTextContent()
      const items = content.items.flatMap(item => 'str' in item && item.str.trim() ? [item] : [])
      if (items.reduce((sum, item) => sum + item.str.trim().length, 0) >= 45) {
        for (const item of items) {
          const [x, y] = view.convertToViewportPoint(item.transform[4], item.transform[5])
          lines.push({ page: number, x: x / view.width, y: (y - item.height / 2) / view.height,
            width: item.width / view.width, text: item.str })
        }
      } else {
        if (!worker) {
          const { createWorker, OEM, PSM } = await import('tesseract.js')
          const langPath = new URL('.', new URL(hebrewUrl, location.href)).href.replace(/\/$/, '')
          let failInitialization: (error: Error) => void = () => {}
          const failure = new Promise<never>((_, reject) => { failInitialization = reject })
          const initialization = createWorker('heb', OEM.LSTM_ONLY, {
            workerPath: new URL(ocrWorkerUrl, location.href).href,
            corePath: new URL(coreUrl, location.href).href,
            langPath,
            workerBlobURL: false,
            cacheMethod: 'none',
            errorHandler: () => failInitialization(new Error('OCR initialization or recognition failed')),
          }).then(async ready => {
            if (signal.aborted) await ready.terminate()
            return ready
          })
          worker = await Promise.race([initialization, failure])
          checkAborted()
          await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
        }
        const viewport = page.getViewport({ scale: Math.min(4, 2150 / Math.max(view.width, view.height)) })
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        await page.render({ canvas, viewport, annotationMode: 0 }).promise
        checkAborted()
        const result = await worker.recognize(canvas, {}, { blocks: true })
        for (const block of result.data.blocks ?? []) {
          for (const paragraph of block.paragraphs) {
            for (const line of paragraph.lines) {
              if (line.confidence < 55) continue
              lines.push({ page: number, text: line.text, x: line.bbox.x0 / canvas.width,
                y: (line.bbox.y0 + line.bbox.y1) / 2 / canvas.height, width: (line.bbox.x1 - line.bbox.x0) / canvas.width })
            }
          }
        }
        canvas.width = canvas.height = 0
      }
      page.cleanup()
    }
    checkAborted()
    return { proposals: suggestApplicationFields(lines), limited: pdf.numPages > maxPages }
  } finally {
    signal.removeEventListener('abort', cancel)
    canvas.width = canvas.height = 0
    await worker?.terminate().catch(() => {})
    if (!loading.destroyed) await loading.destroy()
  }
}
