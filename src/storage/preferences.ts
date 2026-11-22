export type Preferences = {
  bankRate?: { rate: number; source: string; date: string }
  target?: number
  digits: 0 | 2
}

export function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function validPercent(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
}

export function validPreferences(value: unknown): value is Preferences {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const { target, digits, bankRate } = value as Record<string, unknown>
  if ((digits !== 0 && digits !== 2) || (target !== undefined && !validPercent(target))) return false
  if (bankRate === undefined) return true
  if (typeof bankRate !== 'object' || bankRate === null || Array.isArray(bankRate)) return false
  const { rate, source, date } = bankRate as Record<string, unknown>
  return validPercent(rate) && typeof source === 'string' && source.trim().length > 0 && source.length <= 120 &&
    typeof date === 'string' && validDate(date)
}
