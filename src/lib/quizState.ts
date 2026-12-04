import type { OptionLabel } from './questions'

export type QuizPhase = 'idle' | 'reading' | 'buzzing' | 'answering' | 'resolved'

export const OPTION_SELECT_SECONDS = 10

export interface BuzzEntry {
  rank: number
  pid: string
  name: string
  tappedAt: number
  reactionMs: number
  status: 'waiting' | 'answering' | 'correct' | 'wrong' | 'timeout'
  selectedOption?: OptionLabel
  pointsDelta?: number
}

export interface QuizSyncState {
  round: number
  question: number
  phase: QuizPhase
  phaseStartedAt: number
  phaseDurationSec: number
  taps: BuzzEntry[]
  activeIndex: number
  resolvedReason?: 'correct' | 'exhausted' | 'timeout'
  lastNotice?: string
}

export interface SubmitAnswerPayload {
  pid: string
  round: number
  question: number
  option: OptionLabel
}

export type QuizChannelMessage =
  | { type: 'quiz_state'; state: QuizSyncState }
  | { type: 'quiz_req' }
  | { type: 'submit_answer'; payload: SubmitAnswerPayload }

export function fmtTimeMs(ts: number): string {
  const d = new Date(ts)
  const base = d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
  const ms = String(d.getMilliseconds()).padStart(3, '0')
  return `${base}.${ms}`
}

export function fmtReaction(ms: number): string {
  return `${(Math.max(0, ms) / 1000).toFixed(2)}s`
}

export function rankLabel(rank: number): string {
  if (rank === 1) return '1st'
  if (rank === 2) return '2nd'
  if (rank === 3) return '3rd'
  return `${rank}th`
}
