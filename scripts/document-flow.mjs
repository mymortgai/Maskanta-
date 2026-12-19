import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

function fixturePdf() {
  const contents = '0 0 1 rg 20 20 100 100 re f'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 160 160] /Contents 4 0 R >>',
    `<< /Length ${contents.length} >>\nstream\n${contents}\nendstream`,
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((object, index) => {
    const offset = pdf.length
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`
    return offset
  })
  const xref = pdf.length
  pdf += 'xref\n0 5\n0000000000 65535 f \n'
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
  return Buffer.from(pdf + `trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
}

const headers = await readFile(new URL('../public/_headers', import.meta.url), 'utf8')
const csp = headers.match(/^ {2}Content-Security-Policy: (.+)$/m)[1]
const server = await preview({
  preview: { port: 4193, strictPort: true, headers: { 'Content-Security-Policy': csp } },
  logLevel: 'error',
})
const origin = 'http://localhost:4193/'
const pass = 'sample-vault-password'
const updatedPass = 'sample-replacement-password'
const backupPass = 'sample-backup-password'
let browser
try {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
  async function createPage() {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
    page.setDefaultTimeout(12_000)
    await page.route('**/api/bank-rate', route => route.fulfill({ status: 503 }))
    await page.goto(origin)
    for (const i of [0, 1]) await page.locator('.lock-form input[autocomplete="new-password"]').nth(i).fill(pass)
    await page.getByRole('button', { name: 'יצירה ופתיחה' }).click()
    await page.locator('.today-hero').waitFor()
    return page
  }
  async function settings(page) {
    await page.goto(origin + '#settings')
    await page.getByText('גיבוי ואבטחה', { exact: true }).click()
  }
  async function checkPreview(page) {
    await page.getByRole('button', { name: 'צפייה ב־PDF' }).click()
    await page.waitForFunction(() => {
      const canvas = document.querySelector('.document-preview canvas')
      return canvas?.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[2] === 255 &&
        canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[0] === 0
    })
  }

  const page = await createPage()
  await page.getByRole('button', { name: 'חדש', exact: true }).click()
  await page.getByRole('dialog', { name: 'מה להוסיף?' }).getByRole('link', { name: /^לקוח חדש/ }).click()
  await page.getByLabel('שם הלקוח').fill('לקוח מדומה')
  await page.getByRole('button', { name: 'פתיחת תיק' }).click()
  await page.waitForURL(/#client\//)
  const clientUrl = page.url()
  await page.getByRole('button', { name: 'מסמכים', exact: true }).click()
  await page.getByLabel('מסמך נוסף').fill('תלוש בדיקה')
  await page.getByRole('button', { name: 'הוספה', exact: true }).click()
  const upload = page.locator('.doc-list input[type=file]')
  await upload.setInputFiles({ name: 'not-a-pdf.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a PDF') })
  await page.getByText('יש לבחור קובץ PDF.', { exact: true }).waitFor()
  await upload.setInputFiles({ name: 'sample.pdf', mimeType: 'application/pdf', buffer: fixturePdf() })
  await checkPreview(page)
  await page.getByRole('button', { name: 'נעילת הנתונים' }).click()
  await page.getByRole('heading', { name: 'כניסה למערכת' }).waitFor()
  assert.equal(await page.locator('canvas').count(), 0)
  await page.getByLabel('קוד נעילה', { exact: true }).fill(pass)
  await page.getByRole('button', { name: 'כניסה', exact: true }).click()
  await page.getByRole('button', { name: 'מסמכים', exact: true }).waitFor()

  await settings(page)
  await page.getByLabel('קוד חדש', { exact: true }).fill(updatedPass)
  await page.getByLabel('אימות הקוד', { exact: true }).fill(updatedPass)
  await page.getByRole('button', { name: 'החלפת קוד', exact: true }).click()
  await page.getByText('הקוד הוחלף.', { exact: true }).waitFor()
  await page.getByLabel('סיסמת גיבוי').fill(backupPass)
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'יצירת גיבוי מוצפן' }).click()
  const download = await downloading
  const backup = await readFile(await download.path())
  assert.equal(JSON.parse(backup).files.length, 1)
  assert(!backup.includes(Buffer.from('תלוש בדיקה')))

  const restored = await createPage()
  await settings(restored)
  await restored.getByLabel('סיסמת גיבוי').fill(backupPass)
  await restored.locator('#backup input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup })
  await restored.getByRole('button', { name: 'אישור החלפת הנתונים' }).click()
  await restored.getByText('הגיבוי שוחזר.', { exact: true }).waitFor()
  await restored.goto(clientUrl)
  await restored.getByRole('button', { name: 'מסמכים', exact: true }).click()
  await checkPreview(restored)
  await restored.clock.install()
  await restored.getByRole('button', { name: 'סגירת תצוגה' }).click()
  await checkPreview(restored)
  await restored.clock.fastForward(5 * 60_000 + 1000)
  await restored.getByRole('heading', { name: 'כניסה למערכת' }).waitFor()
  assert.equal(await restored.locator('canvas').count(), 0)
  await restored.getByLabel('קוד נעילה', { exact: true }).fill(pass)
  await restored.getByRole('button', { name: 'כניסה', exact: true }).click()
  await restored.getByRole('button', { name: 'מסמכים', exact: true }).waitFor()
  await settings(restored)
  await restored.getByLabel('תזכורת לבדיקת מסמכים לאחר סגירת תיק (ימים)').fill('1')
  await restored.getByRole('button', { name: 'שמירת תזכורת', exact: true }).click()
  await restored.getByText('הגדרת התזכורת נשמרה.').waitFor()
  await restored.goto(clientUrl)
  await restored.getByRole('button', { name: 'שינוי שלב', exact: true }).click()
  await restored.getByLabel('בחר שלב בתיק').selectOption('closed')
  await restored.getByRole('button', { name: 'שמירת שלב', exact: true }).click()
  await restored.locator('.case-stage-line').filter({ hasText: 'שלב 8 מתוך 8' }).waitFor()
  await restored.getByRole('button', { name: 'נעילת הנתונים' }).click()
  await restored.clock.fastForward(24 * 60 * 60 * 1000 + 1000)
  await restored.getByLabel('קוד נעילה', { exact: true }).fill(pass)
  await restored.getByRole('button', { name: 'כניסה', exact: true }).click()
  await restored.goto(origin + '#home')
  await restored.getByRole('region', { name: 'תזכורות' }).getByRole('link', { name: /מסמכים לבדיקה · לקוח מדומה/ }).click()
  await restored.waitForURL(/#client\/[^/]+\/documents$/)
  await restored.getByRole('button', { name: 'הסרת תלוש בדיקה' }).click()
  await restored.getByRole('button', { name: 'אישור הסרה' }).click()
  await restored.getByRole('button', { name: 'צפייה ב־PDF' }).waitFor({ state: 'detached' })
  const storedFileCount = await restored.evaluate(() => new Promise((resolve, reject) => {
    const db = indexedDB.open('mashkanta-pro', 3)
    db.onerror = () => reject(db.error)
    db.onsuccess = () => {
      const count = db.result.transaction('files').objectStore('files').count()
      count.onsuccess = () => { db.result.close(); resolve(count.result) }
      count.onerror = () => reject(count.error)
    }
  }))
  assert.equal(storedFileCount, 0)
  console.log('Verified local PDF validation, preview, lock, passcode change, encrypted restore, closed-case reminder and stored file removal.')
} finally {
  await browser?.close()
  await new Promise(resolve => server.httpServer.close(resolve))
}
