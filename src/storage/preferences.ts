export const dealTypes = {
  sole: 'דירה יחידה',
  replacement: 'דירה חליפית',
  investment: 'דירה להשקעה',
} as const
export type DealType = keyof typeof dealTypes

export const limitFields = {
  sole: 'מימון מרבי לדירה יחידה (%)',
  replacement: 'מימון מרבי לדירה חליפית (%)',
  investment: 'מימון מרבי לדירה להשקעה (%)',
  pti: 'יחס החזר מרבי (%)',
  months: 'תקופה מרבית בחודשים',
  variable: 'שיעור מרבי במסלולים בריבית משתנה (%)',
} as const
export type LimitKey = keyof typeof limitFields
export type Limits = Partial<Record<LimitKey, number>> & { source: string; date: string }

export function validLimit(key: LimitKey, value: unknown) {
  return key === 'months' ? typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 360 : validPercent(value)
}

export type Preferences = {
  bankRate?: { rate: number; source: string; date: string }
  target?: number
  limits?: Limits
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
  const { target, digits, bankRate, limits } = value as Record<string, unknown>
  if ((digits !== 0 && digits !== 2) || (target !== undefined && !validPercent(target))) return false
  if (limits !== undefined) {
    if (typeof limits !== 'object' || limits === null || Array.isArray(limits)) return false
    const config = limits as Record<string, unknown>
    const keys = Object.keys(limitFields) as LimitKey[]
    if (typeof config.source !== 'string' || !config.source.trim() || config.source.length > 120 ||
        typeof config.date !== 'string' || !validDate(config.date) ||
        !keys.some(key => config[key] !== undefined) ||
        !keys.every(key => config[key] === undefined || validLimit(key, config[key]))) return false
  }
  if (bankRate === undefined) return true
  if (typeof bankRate !== 'object' || bankRate === null || Array.isArray(bankRate)) return false
  const { rate, source, date } = bankRate as Record<string, unknown>
  return validPercent(rate) && typeof source === 'string' && source.trim().length > 0 && source.length <= 120 &&
    typeof date === 'string' && validDate(date)
}
