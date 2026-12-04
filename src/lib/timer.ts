import { useEffect, useState } from 'react'
import { getRoundTiming } from './questions'
import type { Room } from './store'

export function useCountdownMs(active: boolean, durationSeconds: number, resetKey: string): number {
  const totalMs = Math.max(0, durationSeconds * 1000)
  const fullKey = `${active ? 1 : 0}:${totalMs}:${resetKey}`
  const [state, setState] = useState({ key: fullKey, ms: totalMs })

  useEffect(() => {
    if (!active || totalMs <= 0) {
      setState({ key: fullKey, ms: totalMs })
      return
    }

    const startedAt = performance.now()
    setState({ key: fullKey, ms: totalMs })

    const id = window.setInterval(() => {
      const left = Math.max(0, totalMs - (performance.now() - startedAt))
      setState({ key: fullKey, ms: left })
      if (left <= 0) window.clearInterval(id)
    }, 100)

    return () => window.clearInterval(id)
  }, [active, fullKey, totalMs])

  return state.key === fullKey ? state.ms : totalMs
}

export function useRoundTimers(room: Room | undefined) {
  const roundNum = room?.round ?? 1
  const { buzzSeconds, answerSeconds } = getRoundTiming(roundNum)
  const isLiveRound = room?.status === 'live' && Boolean(room.roundActive)

  const buzzActive = isLiveRound && room?.buzzer === 'open'
  const answerActive = isLiveRound && room?.buzzer === 'won'

  const buzzKey = `${roundNum}:${room?.question ?? 0}:${room?.buzzer ?? ''}`
  const answerKey = `${roundNum}:${room?.question ?? 0}:${room?.winnerId ?? ''}`

  const buzzRemainingMs = useCountdownMs(buzzActive, buzzSeconds, buzzKey)
  const answerRemainingMs = useCountdownMs(answerActive, answerSeconds, answerKey)

  return {
    buzzSeconds,
    answerSeconds,
    buzzRemainingMs,
    answerRemainingMs,
    buzzLeftSec: Math.ceil(buzzRemainingMs / 1000),
    answerLeftSec: Math.ceil(answerRemainingMs / 1000),
    buzzExpired: buzzActive && buzzRemainingMs <= 0,
    answerExpired: answerActive && answerRemainingMs <= 0,
  }
}
