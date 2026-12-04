import type { Calculator } from '../../catalog.ts'
import { advancedForms } from './advanced.ts'
import { incomeForms } from './income.ts'
import { ratesForms } from './rates.ts'
import type { Form } from './shared.ts'
import { transactionForms } from './transaction.ts'

export type { Field, Form, Result } from './shared.ts'

export const forms: Record<Calculator['id'], Form> = {
  ...transactionForms, ...incomeForms, ...ratesForms, ...advancedForms,
}

export function validate(form: Form, input: Record<string, string>) {
  const values: Record<string, number> = {}
  const errors: Record<string, string> = {}
  for (const field of form.fields) {
    const raw = (input[field.key] ?? '').trim()
    if (!raw) {
      if (!field.optional) errors[field.key] = 'יש להזין ערך.'
      continue
    }

    // Accept plain decimals or correctly grouped thousands (including pasted amounts).
    const valid = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw)
    const value = Number(raw.replace(/,/g, ''))
    if (!valid || !Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
      errors[field.key] = 'יש להזין מספר בטווח תקין.'
    } else if (!field.signed && value < 0) {
      errors[field.key] = 'יש להזין מספר שאינו שלילי.'
    } else if (field.whole && (!Number.isInteger(value) || value < (field.min ?? 1) || value > (field.max ?? 360))) {
      errors[field.key] = `יש להזין ${field.min ?? 1} עד ${field.max ?? 360} ${field.unit} שלמים.`
    } else if ((field.key === 'limit' || field.key === 'target') && value > 100) {
      errors[field.key] = 'יש להזין אחוז בין 0 ל־100.'
    } else if (field.max !== undefined && value > field.max) {
      errors[field.key] = 'יש להזין ריבית בין 0 ל־100.'
    } else if (field.key === 'recognized' && value === 0) {
      errors[field.key] = 'יש להזין שווי גדול מאפס.'
    } else {
      values[field.key] = value
    }
  }
  return { values, errors }
}
