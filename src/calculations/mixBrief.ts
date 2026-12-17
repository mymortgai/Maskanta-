import type { DraftTrack } from '../types.ts'
import type { Client, MixPreferences } from '../storage/crm.ts'
import type { Limits } from '../storage/preferences.ts'
import { feasibility } from './clientInput.ts'
import { readNumber, readTrack, summarizeMix } from './mixInput.ts'

const amountOf = (value?: string) => value && Number.isFinite(Number(value)) ? Number(value) : undefined

// Share of the mix in each kind of track, by amount, or undefined when the tracks are incomplete.
export function trackShares(mix: { total: string; tracks: DraftTrack[] }) {
  const total = readNumber(mix.total)
  if (!(total > 0)) return
  try {
    const tracks = mix.tracks.map(draft => readTrack(draft, total))
    if (!tracks.length || tracks.some(track => !(track.months > 0) || !(track.amount > 0))) return
    const share = (pick: (type: DraftTrack['type']) => boolean) =>
      tracks.filter(track => pick(track.type)).reduce((sum, track) => sum + track.amount, 0) / total * 100
    return {
      indexed: share(type => type === 'indexed' || type === 'variable-indexed'),
      prime: share(type => type === 'prime'),
      longestMonths: Math.max(...tracks.map(track => track.months)),
    }
  } catch (problem) {
    if (problem instanceof RangeError) return
    throw problem
  }
}

/** Months for a new mix's first track: the client's preferred term, or 30 years. */
export function preferredMonths(preferences?: MixPreferences) {
  const years = Number(preferences?.termYears)
  return String(years >= 1 && years <= 30 ? years * 12 : 360)
}

// The client's wishes for the mix, checked against what the case allows and against the requested mix.
export function mixBrief(client: Client, mix: { total: string; index: string; tracks: DraftTrack[] } | undefined,
  limits: Limits | undefined, target: number | undefined, today: string) {
  const preferences = client.application?.mixPreferences ?? {}
  const allowed = feasibility(client, limits, target, today).maxPayment
  const desired = amountOf(preferences.desiredPayment)
  const ceiling = amountOf(preferences.maxPayment)
  const summary = mix && summarizeMix(mix)
  const shares = mix && trackShares(mix)
  const asks: string[] = []
  if (desired !== undefined && ceiling !== undefined && desired > ceiling) asks.push('ההחזר הרצוי גבוה מההחזר המקסימלי שהלקוח הגדיר.')
  if (allowed !== undefined && Math.max(desired ?? 0, ceiling ?? 0) > allowed) asks.push('ההחזר שהלקוח ביקש גבוה מההחזר המרבי לפי ההכנסה הפנויה.')
  // Warnings about the mix itself, also used for each bank's offer.
  const warnings: string[] = []
  if (summary && ceiling !== undefined && summary.first > ceiling) warnings.push('ההחזר הראשון בתמהיל גבוה מההחזר המקסימלי שהלקוח הגדיר.')
  if (summary && allowed !== undefined && summary.first > allowed) warnings.push('ההחזר הראשון בתמהיל גבוה מההחזר המרבי לפי ההכנסה הפנויה.')
  if (shares && preferences.avoidIndexed && shares.indexed > 0) warnings.push('התמהיל כולל מסלולים צמודי מדד, והלקוח ביקש להימנע מהם.')
  if (shares && preferences.limitPrime && shares.prime > 100 / 3 + 1e-9) warnings.push('חלק הפריים בתמהיל גבוה משליש, והלקוח ביקש להגביל אותו.')
  const months = Number(preferredMonths(preferences))
  if (shares && preferences.termYears && shares.longestMonths !== months) {
    warnings.push(`התקופה הארוכה בתמהיל היא ${Math.round(shares.longestMonths / 12)} שנים, והלקוח ביקש ${preferences.termYears}.`)
  }
  const missing = [
    desired === undefined && ceiling === undefined && 'החזר חודשי רצוי',
    !preferences.termYears && 'תקופה רצויה',
    !preferences.risk && 'העדפת סיכון',
  ].filter((item): item is string => Boolean(item))
  return { preferences, allowed, desired, ceiling, first: summary?.first, shares, mixWarnings: warnings, warnings: [...asks, ...warnings], missing }
}
