// Final approval: checks the bank's approval in principle against the chosen offer and its validity.
import { daysLeft, type Client, type PrincipleApproval } from '../storage/crm.ts'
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
