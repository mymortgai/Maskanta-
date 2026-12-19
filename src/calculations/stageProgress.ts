// The case's eight stages as a path: what each stage needs, and whether it is done,
// judged from what the case already holds (data, mixes, bank offers, final approval).
import { localDate, stageLabels, stages, type Client, type Crm, type Proposal, type Stage } from '../storage/crm.ts'
import type { Limits } from '../storage/preferences.ts'
import { sectionStates, type CaseSection, type SectionState } from './caseSections.ts'
import { closingReadiness, type ReadinessItem } from './closing.ts'
import { summarizeMix } from './mixInput.ts'

export type StageWork = { label: string; done: boolean; detail?: string }
export type StageStep = {
  stage: Stage
  label: string
  /** The data categories this stage fills in, in order. */
  sections: SectionState[]
  /** Work beyond data: a mix saved, an offer received, a bank chosen. */
  work: StageWork[]
  done: boolean
  /** Before the case's current stage, current, or still ahead. */
  position: 'past' | 'current' | 'ahead'
}

const stageSections: Record<Stage, CaseSection[]> = {
  'first-meeting': ['borrowers', 'deal'],
  feasibility: ['income', 'commitments', 'guarantors', 'eligibility'],
  mix: ['mix'],
  submitted: ['submission'],
  offers: [], negotiation: [], approval: [], closed: [],
}
// Categories shown with a stage that do not hold it back.
const optional = new Set<CaseSection>(['eligibility'])

/**
 * The path of the case. `proposals` are this case's mixes and bank offers; `closing` is the
 * final-approval checklist (closingReadiness), whose last item is the payout.
 */
export function stageProgress(client: Client, states: SectionState[], proposals: Proposal[], closing: ReadinessItem[]): StageStep[] {
  const byKey = new Map(states.map(state => [state.key, state]))
  const mixes = proposals.filter(item => !item.bank)
  const offers = proposals.filter(item => item.bank)
  const payout = closing.find(item => item.label === 'העברת הכסף')
  const work: Record<Stage, StageWork[]> = {
    'first-meeting': [],
    feasibility: [],
    mix: [{ label: 'תמהיל שמור להגשה', done: mixes.some(item => item.selected) || mixes.length === 1,
      detail: mixes.length > 1 && !mixes.some(item => item.selected) ? 'לסמן איזה תמהיל מגישים' : mixes.length ? undefined : 'טרם נבנה תמהיל' }],
    submitted: [{ label: 'נשלח לבנקים', done: offers.length > 0,
      detail: offers.length ? `${offers.length === 1 ? 'בנק אחד' : `${offers.length} בנקים`}` : 'טרם נשלח' }],
    offers: [{ label: 'הצעות מהבנקים', done: offers.some(item => item.status === 'received' || item.status === 'chosen'),
      detail: (() => {
        const received = offers.filter(item => item.status === 'received' || item.status === 'chosen').length
        return received ? `התקבלו ${received} מתוך ${offers.length}` : 'טרם התקבלה הצעה'
      })() }],
    negotiation: [{ label: 'בנק נבחר', done: offers.some(item => item.status === 'chosen'),
      detail: offers.find(item => item.status === 'chosen')?.bank ?? 'טרם נבחר' }],
    approval: closing.filter(item => item !== payout),
    closed: [
      ...(payout ? [payout] : []),
      { label: 'התיק נסגר', done: client.stage === 'closed' },
    ],
  }
  const current = stages.indexOf(client.stage)
  return stages.map((stage, index) => {
    const sections = stageSections[stage].map(key => byKey.get(key)).filter((item): item is SectionState => Boolean(item))
    const done = sections.every(state => state.done || optional.has(state.key)) && work[stage].every(item => item.done)
      && (sections.length > 0 || work[stage].length > 0)
    return {
      stage, label: stageLabels[stage], sections, work: work[stage], done,
      position: index < current ? 'past' : index === current ? 'current' : 'ahead',
    }
  })
}

/** The path of a case as the app holds it. */
export function caseStages(crm: Crm, client: Client, limits: Limits | undefined): StageStep[] {
  const proposals = crm.proposals.filter(item => item.clientId === client.id)
  const chosen = proposals.find(item => item.bank && item.status === 'chosen')
  const offerAmount = chosen?.mix ? summarizeMix(chosen.mix)?.amount : undefined
  const closing = closingReadiness(client, offerAmount, chosen?.costs?.insurance, limits, localDate())
  return stageProgress(client, sectionStates(client), proposals, closing)
}
