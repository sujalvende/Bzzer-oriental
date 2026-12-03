import { useEffect, useState } from 'react'
import { getRoundTiming } from './questions'
import type { Room } from './store'

function useCountdownMs(active: boolean, durationSeconds: number, resetKey: string): number {
  const totalMs = durationSeconds * 1000
  const [remainingMs, setRemainingMs] = useState(totalMs)

  useEffect(() => {
    if (!active) {
      setRemainingMs(totalMs)
      return
    }

    const startedAt = performance.now()
    setRemainingMs(totalMs)

    const id = window.setInterval(() => {
      const left = Math.max(0, totalMs - (performance.now() - startedAt))
      setRemainingMs(left)
      if (left <= 0) window.clearInterval(id)
    }, 100)

    return () => window.clearInterval(id)
  }, [active, totalMs, resetKey])

  return remainingMs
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
