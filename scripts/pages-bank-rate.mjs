// Writes dist/api/bank-rate for GitHub Pages, which has no server of its own.
// The rate comes from the Cloudflare worker, which reads it from the Bank of Israel site.
// If it cannot be read, nothing is written and the app keeps the rate it already has.
import { mkdirSync, writeFileSync } from 'node:fs'
import { isBankRate } from '../src/storage/bankParse.ts'

const source = process.env.BANK_RATE_SOURCE ?? 'https://maskanta.benny-ambaw1955.workers.dev/api/bank-rate'
try {
  const response = await fetch(source, { signal: AbortSignal.timeout(15000) })
  const rate = await response.json()
  if (!response.ok || !isBankRate(rate)) throw new Error(`unexpected answer (${response.status})`)
  mkdirSync('dist/api', { recursive: true })
  writeFileSync('dist/api/bank-rate', JSON.stringify({ value: rate.value, checkedAt: rate.checkedAt }))
  console.log(`Bank of Israel rate ${rate.value}% checked at ${rate.checkedAt}`)
} catch (error) {
  console.warn(`::warning::Bank rate not refreshed: ${error instanceof Error ? error.message : error}`)
}
