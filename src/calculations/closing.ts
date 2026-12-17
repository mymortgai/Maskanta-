// Final approval: checks the bank's approval in principle against the chosen offer and its validity.
import { daysLeft, type Appraisal, type Client, type Insurance, type PrincipleApproval, type Tranche } from '../storage/crm.ts'
import { feasibility } from './clientInput.ts'
import type { Limits } from '../storage/preferences.ts'
import { groupDigits } from './display.ts'

const shekels = (value: number) => `${groupDigits(String(Math.round(value)))} ₪`

export type ApprovalCheck = { warnings: string[]; missing: string[]; daysLeft?: number }

/** `offerAmount` is the chosen offer's loan amount, when there is one. */
export function approvalCheck(client: Client, approval: PrincipleApproval | undefined, offerAmount: number | undefined, today: string): ApprovalCheck {
  if (!approval) return { warnings: [], missing: ['אישור עקרוני'] }
  const warnings: string[] = []
  const amount = Number(approval.amount) || undefined
  const loan = Number(client.loan) || undefined
  if (amount !== undefined && offerAmount !== undefined && Math.round(offerAmount) !== amount)
    warnings.push(`הסכום המאושר ${shekels(amount)} שונה מסכום ההצעה שנבחרה ${shekels(offerAmount)}.`)
  else if (amount !== undefined && loan !== undefined && loan !== amount)
    warnings.push(`הסכום המאושר ${shekels(amount)} שונה מסכום ההלוואה בתיק ${shekels(loan)}.`)
  if (approval.changed)
    warnings.push(`הבנק שינה את התמהיל${approval.changes?.trim() ? `: ${approval.changes.trim()}` : ''}. כדאי לעדכן את המסלולים בהצעה שנבחרה.`)
  const left = approval.validUntil ? daysLeft(approval.validUntil, today) : undefined
  if (left !== undefined) {
    if (left < 0) warnings.push('תוקף האישור העקרוני פג. יש לבקש מהבנק חידוש.')
    else if (left <= 14) warnings.push(left === 0 ? 'האישור העקרוני בתוקף עד היום.' : `נותרו ${left} ימים לתוקף האישור העקרוני.`)
  }
  const missing = [
    !approval.date && 'תאריך האישור',
    !approval.validUntil && 'תוקף האישור',
    !approval.amount && 'סכום מאושר',
  ].filter((item): item is string => Boolean(item))
  return { warnings, missing, daysLeft: left }
}

export type AppraisalCheck = { ltv?: number; ltvLimit?: number; maxLoan?: number; warnings: string[]; missing: string[] }

/** What the appraised value means for the case: financing against the limit, and the approved amount against the new maximum. */
export function appraisalCheck(client: Client, appraisal: Appraisal | undefined, limits: Limits | undefined, today: string): AppraisalCheck {
  if (!appraisal) return { warnings: [], missing: ['שמאות'] }
  const value = Number(appraisal.value) || undefined
  const result = feasibility(value ? { ...client, recognizedValue: String(value) } : client, limits, undefined, today)
  const warnings: string[] = []
  const price = Number(client.price) || undefined
  if (value !== undefined) {
    if (price !== undefined && value < price) warnings.push(`השווי שנקבע נמוך ממחיר הרכישה ב־${shekels(price - value)}.`)
    if (result.ltvOver && result.maxLoan !== undefined)
      warnings.push(`שיעור המימון לפי השמאות גבוה מהמותר. ההלוואה המרבית היא ${shekels(result.maxLoan)}, ויש להקטין את ההלוואה או להוסיף הון עצמי.`)
    const approved = Number(client.closing?.approval?.amount) || undefined
    if (approved !== undefined && result.maxLoan !== undefined && approved > result.maxLoan + 0.5)
      warnings.push(`הסכום באישור העקרוני ${shekels(approved)} גבוה מההלוואה המרבית לפי השמאות.`)
  }
  const missing = [
    !appraisal.name && 'שם השמאי',
    !(appraisal.date && appraisal.time) && 'מועד הביקור',
    !appraisal.value && 'השווי שנקבע',
  ].filter((item): item is string => Boolean(item))
  return { ltv: value ? result.ltv : undefined, ltvLimit: result.ltvLimit, maxLoan: value ? result.maxLoan : undefined, warnings, missing }
}

export type InsuranceCheck = { monthly?: number; quoted?: number; warnings: string[]; missing: string[] }

/** Whether both policies are in place and pledged, and how the premiums compare with the insurance the bank quoted. */
export function insuranceCheck(insurance: Insurance | undefined, quoted: string | undefined): InsuranceCheck {
  const life = insurance?.life
  const property = insurance?.property
  const premiums = [life?.premium, property?.premium].filter(Boolean).map(Number)
  const monthly = premiums.length ? premiums.reduce((sum, value) => sum + value, 0) : undefined
  const offered = Number(quoted) || undefined
  const warnings: string[] = []
  if (monthly !== undefined && offered !== undefined && monthly > offered + 0.5)
    warnings.push(`הפרמיות (${shekels(monthly)} לחודש) גבוהות מהביטוח שהבנק הציע (${shekels(offered)} לחודש). כדאי לבדוק הצעה נוספת.`)
  const missing = [
    !life?.company && 'חברת ביטוח החיים',
    !life?.pledged && 'שעבוד ביטוח החיים',
    !property?.company && !property?.viaBank && 'חברת ביטוח המבנה',
    !property?.pledged && !property?.viaBank && 'שעבוד ביטוח המבנה',
  ].filter((item): item is string => Boolean(item))
  return { monthly, quoted: offered, warnings, missing }
}

export type PayoutCheck = { total: number; target?: number; paid: number; warnings: string[]; missing: string[] }

/** The tranches against the approved amount (or the loan), and against the signing date. */
export function payoutCheck(client: Client, tranches: Tranche[] | undefined): PayoutCheck {
  const items = tranches ?? []
  const total = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
  const target = Number(client.closing?.approval?.amount) || Number(client.loan) || undefined
  const warnings: string[] = []
  if (items.length && target !== undefined && total !== target)
    warnings.push(`סך הפעימות ${shekels(total)} ${total > target ? 'גבוה' : 'נמוך'} מסכום ההלוואה ${shekels(target)}.`)
  const signed = client.closing?.signing?.date
  if (signed && items.some(item => item.date && item.date < signed && !item.done)) warnings.push('יש פעימה שמועדה לפני מועד החתימות.')
  const missing = !items.length ? ['פעימות ההלוואה'] : items.some(item => !item.date) ? ['מועד לכל פעימה'] : []
  return { total, target, paid: items.filter(item => item.done).length, warnings, missing }
}
