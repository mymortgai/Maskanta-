// Pure parsing helpers for the Bank of Israel pages, kept free of DOM and plugin access so they can be tested.

/** Thrown when the page was downloaded but its structure no longer matches what the app expects. */
export class PageStructureError extends Error {}

export const rateSelector = '.interestAndInflation .interest .interestAndInflationValue'
export const pdfPath = /^\/media\/[a-zA-Z0-9_-]{1,40}\/[a-zA-Z0-9_-]{1,100}\.pdf$/
export const staleRateDays = 45

export function readRateText(texts: readonly string[]) {
  const match = texts.length === 1 && /^([0-9]{1,2}(?:\.[0-9]{1,3})?)\s*%$/.exec(texts[0].trim())
  if (!match) throw new PageStructureError('Unexpected official interest rate')
  return Number(match[1])
}

export function readDirectiveDetails(path: string, details: string) {
  const date = /תאריך פרסום:\s*(\d{2})\/(\d{2})\/(\d{4})/.exec(details)
  const published = date ? `${date[3]}-${date[2]}-${date[1]}` : ''
  const day = new Date(published + 'T00:00:00Z')
  if (!pdfPath.test(path) || !date || !Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== published ||
    !/מספר הוראה:\s*329\b/.test(details)) {
    throw new PageStructureError('Unexpected official directive metadata')
  }
  return { path, published }
}

/** Whole days since the rate was last confirmed, or undefined if it is recent enough. */
export function staleDays(checkedAt: string, now = Date.now()) {
  const days = Math.floor((now - Date.parse(checkedAt)) / 86_400_000)
  return days >= staleRateDays ? days : undefined
}

export function isBankRate(input: unknown): input is { value: number; checkedAt: string } {
  if (!input || typeof input !== 'object') return false
  const { value, checkedAt } = input as Record<string, unknown>
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < 100 &&
    typeof checkedAt === 'string' && Number.isFinite(Date.parse(checkedAt))
}
