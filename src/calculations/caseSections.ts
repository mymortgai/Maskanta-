// The case data split into categories: what each holds, whether it is complete and what is missing.
// Drives the data summary, where each category opens its own editor.
import { guarantorKindLabels, guarantorLabel, maritalStatusLabels, stageLabels, stages, type Client, type Stage } from '../storage/crm.ts'
import { applicationSummary, borrowerIncome, guarantorSupport } from './clientInput.ts'
import { groupDigits } from './display.ts'

// In the order of the case's stages: first meeting, feasibility, mix, submission; the handoff last.
export const caseSections = ['borrowers', 'deal', 'income', 'commitments', 'guarantors', 'eligibility', 'mix', 'submission', 'handoff'] as const
export type CaseSection = (typeof caseSections)[number]

export const caseSectionLabels: Record<CaseSection, string> = {
  borrowers: 'לווים', guarantors: 'ערבים', deal: 'עסקה ונכס', income: 'הכנסות', commitments: 'התחייבויות',
  mix: 'העדפות תמהיל', submission: 'הגשה לבנקים', eligibility: 'זכאות', handoff: 'העברת התיק',
}

// The first stage that needs each category; the others are optional.
const neededFrom: Partial<Record<CaseSection, Stage>> = {
  borrowers: 'first-meeting', deal: 'first-meeting', income: 'feasibility', commitments: 'feasibility',
  mix: 'mix', submission: 'submitted',
}

export type SectionState = {
  key: CaseSection
  label: string
  value: string
  missing: string[]
  optional: boolean
  needed: boolean
  done: boolean
}

const shekels = (value?: number | string) => {
  const number = typeof value === 'string' ? Number(value) : value
  return number === undefined || !Number.isFinite(number) || (typeof value === 'string' && !value.trim()) ? '' : `${groupDigits(String(Math.round(number)))} ₪`
}
const name = (client: Client, index: number) => client.borrowers[index].name.trim() || `לווה ${index + 1}`

function describe(client: Client, key: CaseSection): { value: string; missing: string[] } {
  const application = client.application ?? {}
  const borrowers = client.borrowers
  switch (key) {
    case 'borrowers': return {
      value: borrowers.length === 1 ? 'לווה אחד' : `${borrowers.length} לווים`,
      missing: [
        !client.phone.trim() && 'טלפון',
        ...borrowers.flatMap((borrower, index) => [
          !borrower.name.trim() && `שם לווה ${index + 1}`,
          !borrower.birthDate && `תאריך לידה של ${name(client, index)}`,
        ]),
      ].filter((item): item is string => Boolean(item)),
    }
    case 'guarantors': {
      const guarantors = client.guarantors ?? []
      const support = guarantorSupport(client)
      return {
        value: !guarantors.length ? 'אין ערב'
          : guarantors.length === 1 ? guarantorKindLabels[guarantors[0].kind]
            : `${guarantors.length} ערבים${support.count ? ` · ${support.count === 1 ? 'תומך אחד' : `${support.count} תומכים`}` : ''}`,
        missing: guarantors.flatMap((guarantor, index) => {
          const label = guarantorLabel(guarantor, index)
          return [
            !guarantor.name.trim() && `שם ${label}`,
            !guarantor.phone?.trim() && `טלפון של ${label}`,
            guarantor.kind === 'supporting' && borrowerIncome(guarantor) === undefined && `הכנסה של ${label}`,
            guarantor.kind === 'supporting' && !guarantor.commitments.trim() && `התחייבויות של ${label}`,
          ]
        }).filter((item): item is string => Boolean(item)),
      }
    }
    case 'deal': return {
      value: shekels(client.price) || shekels(client.loan) || '',
      missing: [
        !client.price.trim() && 'מחיר הרכישה',
        !client.loan.trim() && 'סכום ההלוואה',
        !application.propertyType && 'סוג הנכס',
        !application.equity && 'הון עצמי',
      ].filter((item): item is string => Boolean(item)),
    }
    case 'income': {
      const total = applicationSummary(client).income
      return {
        value: total === undefined ? '' : `${shekels(total)} לחודש`,
        missing: borrowers.flatMap((borrower, index) => [
          borrowerIncome(borrower) === undefined && `הכנסה של ${name(client, index)}`,
          borrower.employment === 'self' && !(borrower.assessments ?? []).some(Boolean) && `שומת מס של ${name(client, index)}`,
        ]).filter((item): item is string => Boolean(item)),
      }
    }
    case 'commitments': {
      const total = applicationSummary(client).commitments
      const loans = borrowers.reduce((sum, borrower) => sum + (borrower.loans?.length ?? 0), 0)
      return {
        value: total === undefined ? '' : loans ? `${loans === 1 ? 'הלוואה אחת' : `${loans} הלוואות`} · ${shekels(total)}` : shekels(total),
        missing: [
          ...borrowers.map((borrower, index) => !borrower.commitments.trim() && `התחייבויות של ${name(client, index)}`),
          !application.creditHistory && 'היסטוריית אשראי',
        ].filter((item): item is string => Boolean(item)),
      }
    }
    case 'mix': {
      const preferences = application.mixPreferences ?? {}
      return {
        value: preferences.desiredPayment ? `${shekels(preferences.desiredPayment)} לחודש` : preferences.termYears ? `${preferences.termYears} שנים` : '',
        missing: [
          !preferences.desiredPayment && !preferences.maxPayment && 'החזר חודשי רצוי',
          !preferences.termYears && 'תקופה רצויה',
          !preferences.risk && 'העדפת סיכון',
        ].filter((item): item is string => Boolean(item)),
      }
    }
    case 'submission': {
      const submission = application.submission ?? {}
      const banks = submission.targetBanks?.length ?? 0
      return {
        value: banks ? banks === 1 ? 'בנק אחד' : `${banks} בנקים` : '',
        missing: [
          (!submission.block || !submission.parcel) && 'גוש וחלקה',
          !submission.purchaseType && 'סוג הרכישה',
          !submission.contractDate && 'תאריך החוזה',
          !submission.payments?.length && 'לוח תשלומים',
          !submission.lawyer?.name && 'עורך דין',
          !banks && 'בנקים להגשה',
        ].filter((item): item is string => Boolean(item)),
      }
    }
    case 'eligibility': return {
      value: [application.maritalStatus && maritalStatusLabels[application.maritalStatus],
        application.childrenUnder21 && `${application.childrenUnder21} ילדים`].filter(Boolean).join(' · '),
      missing: application.maritalStatus ? [] : ['מצב משפחתי'],
    }
    case 'handoff': return {
      value: client.handoff ? `התקבל בשלב ${stageLabels[client.handoff.receivedStage]}` : '',
      missing: client.handoff?.context.trim() ? [] : ['מה כבר נעשה'],
    }
  }
}

/** The categories this case shows, in order; the handoff only for a case received from a partner. */
export function sectionsOf(client: Client): CaseSection[] {
  return caseSections.filter(key => key !== 'handoff' || client.handoff)
}

export function sectionStates(client: Client): SectionState[] {
  const position = stages.indexOf(client.stage)
  return sectionsOf(client).map(key => {
    const { value, missing } = describe(client, key)
    const from = neededFrom[key]
    const optional = from === undefined
    return {
      key, label: caseSectionLabels[key], value, missing, optional,
      needed: !optional && stages.indexOf(from) <= position,
      done: missing.length === 0,
    }
  })
}

/** Share of the required categories that are complete, 0 to 100. */
export function completion(states: SectionState[]) {
  const required = states.filter(state => !state.optional)
  return { done: required.filter(state => state.done).length, total: required.length,
    percent: required.length ? Math.round(required.filter(state => state.done).length / required.length * 100) : 100 }
}

export const isCaseSection = (value: unknown): value is CaseSection => caseSections.includes(value as CaseSection)
