import type { Grace, Repayment, TrackType } from './calculations/schedule.ts'

export type DraftTrack = {
  id: number
  type: TrackType
  allocation: 'amount' | 'percent'
  share: string
  months: string
  rate: string
  useAnchor: boolean
  anchor: string
  margin: string
  primeChecked?: string
  reset: string
  repayment: Repayment
  grace: Grace
  graceMonths: string
}
