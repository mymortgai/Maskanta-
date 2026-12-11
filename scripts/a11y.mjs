// Accessibility audit: builds nothing itself. Run `npm run build` first, then `npm run a11y`.
// It serves dist/, opens every screen and calculator (with an invalid value and the formula
// panel open, or with a live result) and fails on any axe-core WCAG 2.1 A/AA violation.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { preview } from 'vite'
import { chromium } from 'playwright'

const require = createRequire(import.meta.url)
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
const { calculators } = await import('../src/catalog.ts')
const routes = ['home', 'clients', 'clients/new', 'calendar', 'calendar/new', 'tasks', 'calculators', 'mixes', 'saved', 'settings', 'example/financing',
  ...calculators.map(item => `calculator/${item.id}`)]

const server = await preview({ preview: { port: 4174, strictPort: true }, logLevel: 'error' })
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
let failures = 0
try {
  // The page's own CSP blocks inline scripts; axe is injected as one, so the audit bypasses it.
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, bypassCSP: true })
  // Unlocked screens: open the in-memory vault and add a client with a meeting and a task.
  // A fresh browser: the lock screen asks to create a passcode, which opens the encrypted vault.
  await page.goto('http://localhost:4174/#home')
  await page.addScriptTag({ content: axeSource })
  const lockScreen = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map(item => item.id))
  failures += lockScreen.length
  console.log(lockScreen.length ? `✗ lock screen ${lockScreen.join(', ')}` : '✓ lock screen')
  await page.fill('.lock-form input[autocomplete="new-password"] >> nth=0', 'test-passphrase')
  await page.fill('.lock-form input[autocomplete="new-password"] >> nth=1', 'test-passphrase')
  await page.click('.lock-form button[type=submit]')
  await page.waitForSelector('.today-metrics')
  await page.evaluate(() => { window.location.hash = 'clients/new' })
  await page.waitForSelector('.new-client')
  await page.fill('input[maxlength="80"]', 'לקוח בדיקה')
  await page.click('button[type=submit]')
  await page.waitForURL(/#client\//)
  const client = page.url().split('#')[1]
  const go = next => page.evaluate(hash => { window.location.hash = hash }, next)
  await go(`calendar/new/${client.split('/')[1]}`)
  await page.waitForSelector('form select')
  await page.click('form button[type=submit]')
  await page.waitForURL(/#client\//)
  await go('tasks')
  await page.getByRole('button', { name: 'משימה חדשה', exact: true }).click()
  await page.fill('form input[maxlength="160"]', 'משימת בדיקה')
  await page.click('form button[type=submit]')
  await page.waitForSelector('.task-row')
  const unlocked = [client, `${client}/data`, `${client}/mixes`, `${client}/proposal/requested`, `${client}/calculator/annuity`, `${client}/report`, `${client}/application-report`, `${client}/application-report-preview`, 'settings', 'home', 'clients', 'calendar', 'tasks']
  for (const route of [...unlocked, ...routes]) {
    await go(route)
    await page.waitForSelector('h1', { state: 'attached' })
    await page.waitForTimeout(200)
    await page.evaluate(() => document.querySelectorAll('details').forEach(item => { item.open = true }))
    if (route.endsWith('calculator/annuity')) {
      await page.fill('#principal', '800000')
      await page.fill('#annualRate', '5')
      await page.fill('#months', '360')
      await page.waitForSelector('.calc-result')
    } else if (route.startsWith('calculator/')) {
      await page.fill('.calc-input input:not([readonly]) >> nth=0', 'x')
      await page.click('[aria-controls="calculator-info"]')
    }
    await page.addScriptTag({ content: axeSource })
    const violations = await page.evaluate(async () => (await window.axe.run(document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
    })).violations.map(item => `${item.id}: ${item.help} (${item.nodes.map(node => node.target.join(' ')).join(', ')})`))
    failures += violations.length
    console.log(violations.length ? `✗ ${route}\n  ${violations.join('\n  ')}` : `✓ ${route}`)
  }
} finally {
  await browser.close()
  await new Promise(resolve => server.httpServer.close(resolve))
}
if (failures) process.exit(1)
