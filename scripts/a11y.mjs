// Accessibility audit: builds nothing itself. Run `npm run build` first, then `npm run a11y`.
// It serves dist/, opens every screen and calculator (also after an empty submit, to cover
// error states) and fails on any axe-core WCAG 2.1 A/AA violation.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { preview } from 'vite'
import { chromium } from 'playwright'

const require = createRequire(import.meta.url)
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
const { calculators } = await import('../src/catalog.ts')
const routes = ['home', 'calculators', 'mixes', 'saved', 'settings', 'example/financing',
  ...calculators.map(item => `calculator/${item.id}`)]

const server = await preview({ preview: { port: 4174, strictPort: true }, logLevel: 'error' })
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
let failures = 0
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  for (const route of routes) {
    await page.goto(`http://localhost:4174/#${route}`)
    await page.waitForSelector('h1', { state: 'attached' })
    await page.waitForTimeout(200)
    await page.evaluate(() => document.querySelectorAll('details').forEach(item => { item.open = true }))
    if (route.startsWith('calculator/')) await page.click('button[type=submit]')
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
