import { buildMix, isVariable, type Track } from './schedule.ts'
import type { DraftTrack } from '../types.ts'

export function readNumber(text: string) {
  const value = text.trim()
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)) return NaN
  const number = Number(value.replace(/,/g, ''))
  return Number.isFinite(number) && Math.abs(number) <= Number.MAX_SAFE_INTEGER ? number : NaN
}

export function readTrack(draft: DraftTrack, total: number): Track {
  const share = readNumber(draft.share)
  if (!(share > 0) || (draft.allocation === 'percent' && share > 100)) throw new RangeError('יש להזין סכום חיובי או אחוז בין 0 ל־100.')
  const annualRate = isVariable(draft.type) && draft.useAnchor
    ? readNumber(draft.anchor) + readNumber(draft.margin) + (draft.type === 'prime' ? 1.5 : 0)
    : readNumber(draft.rate)
  return {
    type: draft.type,
    amount: draft.allocation === 'percent' ? total * (share / 100) : share,
    months: readNumber(draft.months), annualRate, repayment: draft.repayment,
    resetMonths: readNumber(draft.reset), grace: draft.grace,
    graceMonths: draft.grace === 'none' ? 0 : readNumber(draft.graceMonths),
  }
}

// Base-scenario summary of a stored mix, or undefined when its inputs are incomplete.
export function summarizeMix(mix: { total: string; index: string; tracks: DraftTrack[] }) {
  try {
    const amount = readNumber(mix.total)
    if (!(amount > 0)) return
    const tracks = mix.tracks.map(draft => readTrack(draft, amount))
    if (tracks.some(track => !Number.isFinite(track.annualRate) || !(track.months > 0))) return
    if (Math.abs(tracks.reduce((sum, track) => sum + track.amount, 0) - amount) > 0.005) return
    const index = readNumber(mix.index)
    const result = buildMix(tracks, { annualIndex: Number.isFinite(index) ? index : 0, rateChange: 0, changeMonth: 1 })
    return { amount, first: result.first, peak: result.peak, total: result.total, interest: result.interest,
      months: result.rows.length, perShekel: result.total / amount }
  } catch (problem) {
    if (problem instanceof RangeError) return
    throw problem
  }
}
