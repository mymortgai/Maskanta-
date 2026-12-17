import type { Client } from '../storage/crm.ts'

const known = (value?: string) => Boolean(value?.trim())

// What is still missing before the case goes to the banks, and how the payment schedule adds up.
export function submissionReadiness(client: Client, hasRequestedMix: boolean, today: string, mixToChoose = false) {
  const submission = client.application?.submission ?? {}
  const payments = submission.payments ?? []
  const scheduled = payments.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
  const price = Number(client.price) || undefined
  // Documents for final approval come later and do not hold up the submission.
  const documents = (client.documents ?? []).filter(item => item.stage !== 'closing')
  const received = documents.filter(item => item.received).length
  const missing = [
    !hasRequestedMix && (mixToChoose ? 'בחירת תמהיל להגשה' : 'תמהיל להגשה'),
    !known(submission.block) || !known(submission.parcel) ? 'גוש וחלקה' : false,
    !submission.purchaseType && 'סוג הרכישה',
    !submission.contractDate && 'תאריך חתימת החוזה',
    payments.length === 0 && 'לוח תשלומים למוכר',
    !known(submission.lawyer?.name) && 'עורך דין',
    !submission.targetBanks?.length && 'בנקים להגשה',
    documents.length > 0 && received < documents.length && `מסמכים (${received} מתוך ${documents.length} התקבלו)`,
  ].filter((item): item is string => Boolean(item))
  const nextPayment = payments.flatMap(item => item.date && item.date >= today ? [item.date] : []).sort()[0]
  return {
    submission, scheduled, price, nextPayment,
    scheduleMismatch: price !== undefined && payments.length > 0 && Math.abs(scheduled - price) >= 1,
    documents: { received, total: documents.length },
    missing,
  }
}
