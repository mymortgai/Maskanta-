import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'
import worker from '../cloudflare/worker.mjs'

const server = await preview({ preview: { port: 4186, strictPort: true }, logLevel: 'error' })
const origin = 'http://localhost:4186'
let browser
try {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
  const fixture = await browser.newPage({ viewport: { width: 760, height: 420 } })
  await fixture.setContent('<body dir="rtl" style="font: 32px Arial; padding: 35px"><p>שם הלקוח: לקוח בדיקה</p><p>מחיר חוזה: 2,200,000</p><p>משכנתא מבוקשת: 1,500,000</p></body>')
  const searchable = await fixture.pdf()
  const image = await fixture.screenshot()
  await fixture.setContent(`<img style="width:760px" src="data:image/png;base64,${image.toString('base64')}">`)
  const scanned = await fixture.pdf()
  await fixture.close()
  const csp = (await readFile(new URL('../public/_headers', import.meta.url), 'utf8')).match(/Content-Security-Policy: (.*)/)[1]
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true })
  page.setDefaultTimeout(60_000)
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    assert.equal(url.origin, origin, 'PDF import should not access a third-party origin')
    if (url.pathname === '/api/bank-rate') return route.fulfill({ status: 503 })
    const upstream = await route.fetch()
    const headers = { ...upstream.headers(), 'content-security-policy': csp }
    if (url.pathname.startsWith('/assets/worker.min-')) {
      const response = await worker.fetch(new Request(url), { ASSETS: { fetch: () => new Response(null, { headers }) } })
      headers['content-security-policy'] = response.headers.get('content-security-policy')
    }
    await route.fulfill({ response: upstream, headers })
  })
  await page.goto(origin + '/#home')
  for (const index of [0, 1]) await page.locator('.lock-form input[autocomplete="new-password"]').nth(index).fill('test-passphrase')
  await page.getByRole('button', { name: 'יצירה ופתיחה' }).click()
  await page.getByRole('button', { name: 'חדש', exact: true }).click()
  await page.getByRole('dialog', { name: 'מה להוסיף?' }).getByRole('link', { name: /^לקוח חדש/ }).click()
  await page.getByRole('button', { name: 'ייבוא PDF', exact: true }).click()
  const input = page.getByLabel(/בחירת מסמך/)
  const apply = page.getByRole('button', { name: 'מילוי טיוטה' })
  for (const [index, buffer] of [searchable, scanned].entries()) {
    await input.setInputFiles({ name: 'sample.pdf', mimeType: 'application/pdf', buffer })
    try {
      await apply.waitFor({ timeout: 25_000 })
    } catch (error) {
      throw new Error(await page.locator('.application-import').innerText(), { cause: error })
    }
    await page.getByText(/2,200,000/).waitFor()
    await page.getByText(/1,500,000/).waitFor()
    assert.ok(await page.locator('.application-import').evaluate(card => card.scrollWidth <= card.clientWidth),
      'Import review should fit a narrow mobile viewport')
    assert.equal(await page.getByLabel('שם הלקוח', { exact: true }).inputValue(), '')
    if (index === 0) await page.getByRole('button', { name: 'ניקוי תוצאות' }).click()
  }
  await page.getByRole('checkbox', { name: /משכנתא מבוקשת/ }).uncheck()
  await apply.click()
  await page.getByLabel('שם הלקוח', { exact: true }).fill('תיק מדומה')

  assert.equal(await page.getByLabel('שם הלקוח', { exact: true }).inputValue(), 'תיק מדומה')
  assert.equal(await page.getByLabel('מחיר הרכישה (₪)', { exact: true }).inputValue(), '2,200,000')
  assert.equal(await page.getByLabel('סכום הלוואה (₪)', { exact: true }).inputValue(), '')
  await page.getByRole('button', { name: 'פתיחת תיק', exact: true }).click()
  await page.waitForURL(/#client\/[^/]+\/data$/)
  await page.getByText('סיכום ובדיקת היתכנות', { exact: true }).waitFor()
  assert.match(await page.locator('.case-data-reader').innerText(), /2,200,000/)
  console.log('Searchable and scanned PDF imports passed, including review and saving.')
} finally {
  await browser?.close()
  await new Promise(resolve => server.httpServer.close(resolve))
}
