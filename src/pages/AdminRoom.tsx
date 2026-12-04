import { useEffect, useMemo, useRef, useState } from 'react'
import { Btn, Dot, Label, Logo } from '../components/ui'
import { getQuestionFor, getRoundTiming } from '../lib/questions'
import { fmtReaction, fmtTimeMs, OPTION_SELECT_SECONDS, rankLabel } from '../lib/quizState'
import type { BuzzEntry, QuizChannelMessage, QuizSyncState, SubmitAnswerPayload } from '../lib/quizState'
import { go } from '../lib/router'
import { playHostAlertSound, playScoreTwinkle, playTimeUpSound, unlockAudio } from '../lib/sound'
import { admin, fmtTime, ranked, statusOf, sweep, useAdminAuth, useRoom } from '../lib/store'
import type { Room, RoomEvent } from '../lib/store'
import { useCountdownMs } from '../lib/timer'

type Tab = 'players' | 'board' | 'history'

interface AdminNotice {
  id: string
  at: number
  tone: 'info' | 'win' | 'wrong' | 'dq'
  text: string
}

const READ_LOCK_SECONDS = 5
const MAX_CHANCES = 3

const kindColor = (e: RoomEvent) =>
  e.kind === 'violation' ? 'text-amber-300' : e.kind === 'leave' ? 'text-red-400' : e.kind === 'win' ? 'text-emerald-400'
    : e.kind === 'reconnect' ? 'text-sky-400' : e.kind === 'remove' || e.kind === 'dq' ? 'text-red-300' : 'text-zinc-400'

function makeIdleState(round = 0, question = 0): QuizSyncState {
  return {
    round,
    question,
    phase: 'idle',
    phaseStartedAt: 0,
    phaseDurationSec: 0,
    taps: [],
    activeIndex: 0,
  }
}

export default function AdminRoom({ code }: { code: string }) {
  const auth = useAdminAuth()
  const onQuizMsgRef = useRef<(msg: QuizChannelMessage) => void>(() => {})
  const { room, loading, error, sendQuizMessage } = useRoom(code, (msg) => onQuizMsgRef.current(msg))

  const [tab, setTab] = useState<Tab>('players')
  const [open, setOpen] = useState<string | null>(null)
  const [onlyV, setOnlyV] = useState(false)
  const [copied, setCopied] = useState(false)
  const [actionErr, setActionErr] = useState('')
  const [questionPopup, setQuestionPopup] = useState(false)
  const [showAnswer, setShowAnswer] = useState(true)
  const [soundOn, setSoundOn] = useState(true)
  const [scoreFlash, setScoreFlash] = useState<{ pid: string; delta: number; seq: number } | null>(null)
  const [quizState, setQuizState] = useState<QuizSyncState>(() => makeIdleState())
  const [notices, setNotices] = useState<AdminNotice[]>([])

  const quizRef = useRef<QuizSyncState>(quizState)
  const roomRef = useRef<Room | undefined>(room)
  roomRef.current = room

  const seenEventIdsRef = useRef<Set<string>>(new Set())
  const unlockServerAtRef = useRef<number | null>(null)
  const fallbackUnlockAtRef = useRef<number>(Date.now())
  const handledTurnRef = useRef<string>('')
  const readFinishFiredRef = useRef<string>('')
  const buzzFinishFiredRef = useRef<string>('')
  const scoreFlashTimerRef = useRef<number | undefined>(undefined)

  const timing = getRoundTiming(room?.round ?? 1)

  const pushNotice = (tone: AdminNotice['tone'], text: string) => {
    setNotices((prev) => [{ id: `${Date.now()}-${Math.random()}`, at: Date.now(), tone, text }, ...prev].slice(0, 15))
  }

  const commitQuiz = (next: QuizSyncState) => {
    quizRef.current = next
    setQuizState(next)
    sendQuizMessage({ type: 'quiz_state', state: next })
  }

  const triggerScoreFlash = (pid: string, delta: number) => {
    if (soundOn) playScoreTwinkle(delta > 0)
    window.clearTimeout(scoreFlashTimerRef.current)
    setScoreFlash((prev) => ({ pid, delta, seq: (prev?.seq ?? 0) + 1 }))
    scoreFlashTimerRef.current = window.setTimeout(() => setScoreFlash(null), 1800)
  }

  const wrongCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    if (!room) return counts
    const chronological = [...room.events].reverse()
    for (const ev of chronological) {
      if (!ev.pid) continue
      if (ev.kind === 'dq' && ev.detail === 'Reinstated by admin') {
        counts[ev.pid] = 0
      } else if (ev.kind === 'system' && ev.detail.startsWith('Wrong answer (')) {
        counts[ev.pid] = (counts[ev.pid] ?? 0) + 1
      }
    }
    return counts
  }, [room?.events])

  const wrongCountsRef = useRef(wrongCounts)
  wrongCountsRef.current = wrongCounts

  // Reset quiz state whenever round, question, or roundActive ends
  useEffect(() => {
    if (!room) return
    if (!room.roundActive || quizRef.current.round !== room.round || quizRef.current.question !== room.question) {
      handledTurnRef.current = ''
      readFinishFiredRef.current = ''
      buzzFinishFiredRef.current = ''
      unlockServerAtRef.current = null
      seenEventIdsRef.current = new Set(room.events.map((e) => e.id))
      commitQuiz(makeIdleState(room.round, room.question))
    }
  }, [room?.round, room?.question, room?.roundActive])

  const readKey = `${quizState.round}:${quizState.question}:${quizState.phaseStartedAt}`
  const readRemainingMs = useCountdownMs(quizState.phase === 'reading', READ_LOCK_SECONDS, readKey)

  const buzzKey = `${quizState.round}:${quizState.question}:${quizState.phaseStartedAt}`
  const buzzRemainingMs = useCountdownMs(quizState.phase === 'buzzing', timing.buzzSeconds, buzzKey)

  const answerKey = `${quizState.round}:${quizState.question}:${quizState.activeIndex}:${quizState.phaseStartedAt}`
  const answerRemainingMs = useCountdownMs(quizState.phase === 'answering', OPTION_SELECT_SECONDS, answerKey)

  const finishBuzzCollection = async () => {
    const cur = quizRef.current
    if (cur.phase !== 'buzzing') return
    const key = `${cur.round}:${cur.question}:${cur.phaseStartedAt}`
    if (buzzFinishFiredRef.current === key) return
    buzzFinishFiredRef.current = key

    if (roomRef.current?.buzzer === 'open') {
      void admin.disableBuzzer(code).catch((ex) => {
        setActionErr(ex instanceof Error ? ex.message : 'Failed to lock buzzer')
      })
    }

    if (cur.taps.length === 0) {
      if (soundOn) playTimeUpSound()
      const notice = "Time's up — no one buzzed. Ready for Next Question."
      pushNotice('info', notice)
      void admin.logEvent(code, 'system', notice)
      commitQuiz({
        ...cur,
        phase: 'resolved',
        phaseStartedAt: Date.now(),
        phaseDurationSec: 0,
        resolvedReason: 'timeout',
        lastNotice: notice,
      })
      return
    }

    if (soundOn) playHostAlertSound()
    const nextTaps = cur.taps.map((t, idx) => (idx === 0 ? { ...t, status: 'answering' as const } : t))
    const first = nextTaps[0]
    const notice = `Fastest: 1st ${first.name} (${fmtReaction(first.reactionMs)}) — ${OPTION_SELECT_SECONDS}s to select answer!`
    pushNotice('win', notice)
    void admin.logEvent(code, 'system', notice, first.pid, first.name)

    commitQuiz({
      ...cur,
      phase: 'answering',
      phaseStartedAt: Date.now(),
      phaseDurationSec: OPTION_SELECT_SECONDS,
      taps: nextTaps,
      activeIndex: 0,
      lastNotice: notice,
    })
  }

  const advanceTurnOrResolve = (cur: QuizSyncState, nextTaps: BuzzEntry[], prefixNotice: string) => {
    const maxIndex = Math.min(MAX_CHANCES, nextTaps.length) - 1
    const nextIdx = cur.activeIndex + 1

    if (nextIdx <= maxIndex) {
      const updatedTaps = nextTaps.map((e, idx) => (idx === nextIdx ? { ...e, status: 'answering' as const } : e))
      const nextPlayer = updatedTaps[nextIdx]
      const passNotice = `${prefixNotice} Chance passes to ${rankLabel(nextPlayer.rank)}: ${nextPlayer.name} (${fmtReaction(nextPlayer.reactionMs)}) — ${OPTION_SELECT_SECONDS}s!`
      pushNotice('info', passNotice)
      void admin.logEvent(code, 'system', passNotice, nextPlayer.pid, nextPlayer.name)
      commitQuiz({
        ...cur,
        phase: 'answering',
        phaseStartedAt: Date.now(),
        phaseDurationSec: OPTION_SELECT_SECONDS,
        taps: updatedTaps,
        activeIndex: nextIdx,
        lastNotice: passNotice,
      })
      return
    }

    const doneNotice = `All ${Math.min(MAX_CHANCES, nextTaps.length)} attempts finished — please start Next Question.`
    pushNotice('dq', doneNotice)
    void admin.logEvent(code, 'system', doneNotice)
    commitQuiz({
      ...cur,
      phase: 'resolved',
      phaseStartedAt: Date.now(),
      phaseDurationSec: 0,
      taps: nextTaps,
      resolvedReason: 'exhausted',
      lastNotice: doneNotice,
    })
  }

  const deductPenaltyPoints = async (pid: string, name: string, logDetail: string, nextWrong?: number) => {
    try {
      await admin.score(code, pid, -5)
      triggerScoreFlash(pid, -5)
      await admin.logEvent(code, 'system', logDetail, pid, name)
      if (nextWrong !== undefined && nextWrong >= 3) {
        await admin.disqualify(code, pid, true)
        const dqNotice = `${name} reached 3 wrong answers and is disqualified!`
        pushNotice('dq', dqNotice)
        await admin.logEvent(code, 'dq', 'Disqualified automatically (3 wrong answers)', pid, name)
      }
    } catch (ex) {
      setActionErr(ex instanceof Error ? ex.message : 'Failed to deduct points')
    }
  }

  const handleAnswerSubmission = async (payload: SubmitAnswerPayload) => {
    const cur = quizRef.current
    const currentRoom = roomRef.current
    if (!currentRoom || cur.phase !== 'answering') return
    if (cur.round !== payload.round || cur.question !== payload.question) return
    const activeEntry = cur.taps[cur.activeIndex]
    if (!activeEntry || activeEntry.pid !== payload.pid) return

    const turnKey = `${cur.round}:${cur.question}:${cur.activeIndex}:${activeEntry.pid}`
    if (handledTurnRef.current === turnKey) return
    handledTurnRef.current = turnKey

    const q = getQuestionFor(cur.round, cur.question).question
    if (!q) return
    const isCorrect = payload.option === q.correctOption

    if (isCorrect) {
      const nextTaps = cur.taps.map((e, idx) =>
        idx === cur.activeIndex ? { ...e, status: 'correct' as const, selectedOption: payload.option, pointsDelta: 10 } : e,
      )
      const notice = `${activeEntry.name} (${rankLabel(activeEntry.rank)}) answered Option ${payload.option} — CORRECT (+10 pts)! Question over.`
      pushNotice('win', notice)
      commitQuiz({
        ...cur,
        phase: 'resolved',
        phaseStartedAt: Date.now(),
        phaseDurationSec: 0,
        taps: nextTaps,
        resolvedReason: 'correct',
        lastNotice: notice,
      })
      try {
        await admin.score(code, activeEntry.pid, 10)
        triggerScoreFlash(activeEntry.pid, 10)
        await admin.logEvent(code, 'system', `Correct answer (Option ${payload.option}): +10 points`, activeEntry.pid, activeEntry.name)
      } catch (ex) {
        setActionErr(ex instanceof Error ? ex.message : 'Failed to award points')
      }
      return
    }

    // Wrong answer: -5 pts, 3-wrong DQ check, pass chance to next fastest (up to 3rd)
    const nextTaps = cur.taps.map((e, idx) =>
      idx === cur.activeIndex ? { ...e, status: 'wrong' as const, selectedOption: payload.option, pointsDelta: -5 } : e,
    )
    const nextWrong = (wrongCountsRef.current[activeEntry.pid] ?? 0) + 1
    const wrongNotice = `${activeEntry.name} (${rankLabel(activeEntry.rank)}) chose Option ${payload.option} — WRONG (-5 pts, ${nextWrong}/3 wrong).`
    pushNotice('wrong', wrongNotice)

    await deductPenaltyPoints(
      activeEntry.pid,
      activeEntry.name,
      `Wrong answer (Option ${payload.option}): -5 points (${nextWrong}/3 wrong)`,
      nextWrong,
    )

    advanceTurnOrResolve(cur, nextTaps, wrongNotice)
  }

  onQuizMsgRef.current = (msg) => {
    if (msg.type === 'quiz_req') {
      sendQuizMessage({ type: 'quiz_state', state: quizRef.current })
    } else if (msg.type === 'submit_answer') {
      void handleAnswerSubmission(msg.payload)
    }
  }

  // 1) 5-second initial reading lock -> open buzzer in Postgres
  useEffect(() => {
    if (!auth.ready || !auth.isAdmin) return
    if (quizState.phase !== 'reading' || readRemainingMs > 0) return
    const key = `${quizState.round}:${quizState.question}:${quizState.phaseStartedAt}`
    if (readFinishFiredRef.current === key) return
    readFinishFiredRef.current = key

    void (async () => {
      try {
        fallbackUnlockAtRef.current = Date.now()
        await admin.enableBuzzer(code)
        const notice = `Buzzer unlocked! Players have ${timing.buzzSeconds}s to tap.`
        pushNotice('info', notice)
        commitQuiz({
          ...quizRef.current,
          phase: 'buzzing',
          phaseStartedAt: Date.now(),
          phaseDurationSec: timing.buzzSeconds,
          lastNotice: notice,
        })
      } catch (ex) {
        setActionErr(ex instanceof Error ? ex.message : 'Failed to unlock buzzer')
      }
    })()
  }, [auth.isAdmin, auth.ready, code, quizState.phase, quizState.phaseStartedAt, quizState.question, quizState.round, readRemainingMs, timing.buzzSeconds])

  // 2) Buzz collection timer expired -> lock buzzer & start 1st fastest player's turn
  useEffect(() => {
    if (!auth.ready || !auth.isAdmin) return
    if (quizState.phase !== 'buzzing' || buzzRemainingMs > 0) return
    void finishBuzzCollection()
  }, [auth.isAdmin, auth.ready, buzzRemainingMs, quizState.phase])

  // 2b) Option selection timer expired -> -5 pts & pass chance to next fastest
  useEffect(() => {
    if (!auth.ready || !auth.isAdmin) return
    if (quizState.phase !== 'answering' || answerRemainingMs > 0) return
    const cur = quizRef.current
    if (cur.phase !== 'answering') return
    const activeEntry = cur.taps[cur.activeIndex]
    if (!activeEntry) return

    const turnKey = `${cur.round}:${cur.question}:${cur.activeIndex}:${activeEntry.pid}`
    if (handledTurnRef.current === turnKey) return
    handledTurnRef.current = turnKey

    if (soundOn) playTimeUpSound()
    const nextTaps = cur.taps.map((e, idx) =>
      idx === cur.activeIndex ? { ...e, status: 'timeout' as const, pointsDelta: -5 } : e,
    )
    const timeoutNotice = `${activeEntry.name} (${rankLabel(activeEntry.rank)}) ran out of time (-5 pts).`
    pushNotice('wrong', timeoutNotice)
    void deductPenaltyPoints(activeEntry.pid, activeEntry.name, 'Option selection timed out: -5 points')
    advanceTurnOrResolve(cur, nextTaps, timeoutNotice)
  }, [answerRemainingMs, auth.isAdmin, auth.ready, code, quizState.activeIndex, quizState.phase, soundOn])

  // 3) Auto-advance early if all eligible online players have tapped
  useEffect(() => {
    if (!auth.ready || !auth.isAdmin || !room) return
    if (quizState.phase !== 'buzzing' || quizState.taps.length === 0) return
    const eligibleCount = Object.values(room.participants).filter(
      (p) => !p.removed && !p.disqualified && p.online,
    ).length
    if (eligibleCount === 0 || quizState.taps.length < eligibleCount) return
    const t = window.setTimeout(() => void finishBuzzCollection(), 350)
    return () => window.clearTimeout(t)
  }, [auth.isAdmin, auth.ready, quizState.phase, quizState.taps.length, room?.participants])

  // 4) Collect every player's single tap from Postgres room_events & rank by reaction time
  useEffect(() => {
    if (!room) return
    const cur = quizRef.current
    if (cur.phase !== 'buzzing') return

    const fresh = room.events
      .filter((e) => !seenEventIdsRef.current.has(e.id))
      .sort((a, b) => a.at - b.at)

    if (fresh.length === 0) return

    let unlockedUpdated = false
    let tapsChanged = false
    let nextTaps = [...cur.taps]

    for (const ev of fresh) {
      seenEventIdsRef.current.add(ev.id)
      if (ev.kind === 'system' && ev.detail === 'Buzzer enabled') {
        unlockServerAtRef.current = ev.at
        unlockedUpdated = true
        continue
      }
      if ((ev.kind === 'win' || ev.kind === 'late') && ev.pid) {
        const p = room.participants[ev.pid]
        if (!p || p.removed || p.disqualified) continue
        if (nextTaps.some((t) => t.pid === ev.pid)) continue

        const baseAt = unlockServerAtRef.current ?? fallbackUnlockAtRef.current
        const reactionMs = Math.max(0, ev.at - baseAt)
        nextTaps.push({
          rank: nextTaps.length + 1,
          pid: ev.pid,
          name: p.name,
          tappedAt: ev.at,
          reactionMs,
          status: 'waiting',
        })
        tapsChanged = true
      }
    }

    if (!unlockedUpdated && !tapsChanged) return

    const baseAt = unlockServerAtRef.current ?? fallbackUnlockAtRef.current
    nextTaps = nextTaps
      .map((t) => ({ ...t, reactionMs: Math.max(0, t.tappedAt - baseAt) }))
      .sort((a, b) => a.reactionMs - b.reactionMs || a.tappedAt - b.tappedAt)
      .map((t, idx) => ({ ...t, rank: idx + 1 }))

    if (tapsChanged) {
      const latest = nextTaps[nextTaps.length - 1]
      if (latest) {
        pushNotice('info', `Tap recorded: ${latest.name} (${fmtReaction(latest.reactionMs)})`)
      }
    }

    commitQuiz({
      ...cur,
      taps: nextTaps,
    })
  }, [room?.events, room?.participants])

  useEffect(() => {
    if (auth.ready && !auth.isAdmin) go('/admin')
  }, [auth.ready, auth.isAdmin])

  useEffect(() => {
    if (!auth.ready || !auth.isAdmin) return
    const i = setInterval(() => {
      void sweep(code)
    }, 3000)
    return () => clearInterval(i)
  }, [auth.ready, auth.isAdmin, code])

  useEffect(() => {
    if (!room?.roundActive) setQuestionPopup(false)
  }, [room?.roundActive])

  useEffect(() => () => window.clearTimeout(scoreFlashTimerRef.current), [])

  useEffect(() => {
    if (!questionPopup) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuestionPopup(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [questionPopup])

  const run = async (fn: () => Promise<void>) => {
    setActionErr('')
    try {
      await fn()
      return true
    } catch (ex) {
      setActionErr(ex instanceof Error ? ex.message : 'Action failed')
      return false
    }
  }

  if (!auth.ready || (auth.isAdmin && loading)) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-10 text-sm text-zinc-400">
        Loading room...
      </main>
    )
  }

  if (!auth.isAdmin) return null

  if (error) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-10">
        <p className="text-red-400">{error}</p>
        <Btn className="mt-4" onClick={() => go('/admin')}>Back</Btn>
      </main>
    )
  }

  if (!room) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-10">
        <p className="text-zinc-400">Room not found.</p>
        <Btn className="mt-4" onClick={() => go('/admin')}>Back</Btn>
      </main>
    )
  }

  const link = `${location.origin}${location.pathname}#/r/${code}`
  const players = Object.values(room.participants).sort((a, b) => Number(a.removed) - Number(b.removed) || b.joinedAt - a.joinedAt)
  const alerts = room.events.filter((e) => e.kind === 'violation' && !e.ack && e.pid && room.participants[e.pid] && !room.participants[e.pid].removed)
  const live = room.status === 'live'
  const vcount = (id: string) => room.events.filter((e) => e.pid === id && e.kind === 'violation').length
  const board = ranked(room)
  const currentQuiz = getQuestionFor(room.round, room.question)

  const handleEnableBuzzer = async () => {
    unlockAudio()
    setActionErr('')
    handledTurnRef.current = ''
    readFinishFiredRef.current = ''
    buzzFinishFiredRef.current = ''
    unlockServerAtRef.current = null
    seenEventIdsRef.current = new Set(room.events.map((e) => e.id))
    setQuestionPopup(true)

    const notice = `Question ${room.question} opened — 5s reading lock before buzzer unlocks.`
    pushNotice('info', notice)
    void admin.logEvent(code, 'system', `Buzzer starting (5s reading lock) for Round ${room.round} Q${room.question}`)

    commitQuiz({
      round: room.round,
      question: room.question,
      phase: 'reading',
      phaseStartedAt: Date.now(),
      phaseDurationSec: READ_LOCK_SECONDS,
      taps: [],
      activeIndex: 0,
      lastNotice: notice,
    })
  }

  const handleDisableOrCancel = async () => {
    if (quizState.phase === 'reading') {
      commitQuiz(makeIdleState(room.round, room.question))
      pushNotice('info', 'Reading lock cancelled.')
      return
    }
    const ok = await run(() => admin.disableBuzzer(code))
    if (ok) {
      commitQuiz(makeIdleState(room.round, room.question))
    }
  }

  const handleResetBuzzer = async () => {
    handledTurnRef.current = ''
    readFinishFiredRef.current = ''
    buzzFinishFiredRef.current = ''
    unlockServerAtRef.current = null
    seenEventIdsRef.current = new Set(room.events.map((e) => e.id))
    const ok = await run(() => admin.resetBuzzer(code))
    if (ok) {
      commitQuiz(makeIdleState(room.round, room.question))
    }
  }

  const handleScore = async (pid: string, delta: number) => {
    unlockAudio()
    const ok = await run(() => admin.score(code, pid, delta))
    if (!ok) return
    triggerScoreFlash(pid, delta)
  }

  const readLeftSec = Math.ceil(readRemainingMs / 1000)
  const buzzLeftSec = Math.ceil(buzzRemainingMs / 1000)
  const answerLeftSec = Math.ceil(answerRemainingMs / 1000)
  const canEnable = live && room.roundActive && room.buzzer === 'locked' && quizState.phase !== 'reading'

  return (
    <main className="mx-auto max-w-3xl px-5 py-6">
      <header className="flex items-center justify-between">
        <button onClick={() => go('/admin')} className="text-sm text-zinc-400 hover:text-zinc-200">&larr; Rooms</button>
        <Logo />
      </header>

      <section className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Label>{room.name} · {room.mode} mode</Label>
          <div className="font-mono text-5xl font-bold tracking-widest text-emerald-400">{code}</div>
        </div>
        <div className="flex gap-2">
          <Btn onClick={() => { navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>{copied ? 'Copied' : 'Copy join link'}</Btn>
          <Btn onClick={() => window.open(link, '_blank')}>Open student view</Btn>
        </div>
      </section>

      {actionErr && (
        <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
          {actionErr}
        </div>
      )}

      {/* controls */}
      <section className="mt-6 rounded-xl border border-line bg-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-sm">
          <span className="flex items-center gap-2">
            <span className={`size-2 rounded-full ${live ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
            {room.status === 'lobby' ? 'Not started' : room.status === 'ended' ? 'Ended' : room.roundActive ? `Round ${room.round} · Q${room.question}` : room.round ? `Round ${room.round} finished` : 'Live · no round'}
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (!soundOn) unlockAudio()
                setSoundOn((v) => !v)
              }}
              className="text-xs text-zinc-400 hover:text-zinc-200"
            >
              {soundOn ? 'Sound: On' : 'Sound: Off'}
            </button>
            {room.roundActive && (
              <button
                type="button"
                onClick={() => setQuestionPopup(true)}
                className="text-xs text-sky-400 underline-offset-2 hover:underline"
              >
                View question
              </button>
            )}
          </div>
        </div>

        {room.roundActive && (
          <StageBanner
            quizState={quizState}
            timing={timing}
            readLeftSec={readLeftSec}
            readRemainingMs={readRemainingMs}
            buzzLeftSec={buzzLeftSec}
            buzzRemainingMs={buzzRemainingMs}
            answerLeftSec={answerLeftSec}
            answerRemainingMs={answerRemainingMs}
            round={room.round}
            onPickFastestNow={() => void finishBuzzCollection()}
          />
        )}

        {quizState.taps.length > 0 && (
          <TapOrderPanel
            taps={quizState.taps}
            participants={room.participants}
            scoreFlash={scoreFlash}
            onScore={handleScore}
          />
        )}

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {room.status === 'lobby' ? (
            <Btn variant="primary" className="col-span-full" onClick={() => void run(() => admin.startCompetition(code))}>Start Competition</Btn>
          ) : (
            <>
              <Btn variant="primary" disabled={!live || room.roundActive} onClick={() => void run(() => admin.startRound(code))}>Start Round</Btn>
              <Btn variant="blue" disabled={!canEnable} onClick={() => void handleEnableBuzzer()}>
                {quizState.phase === 'reading' ? `Unlocking (${readLeftSec}s)` : 'Enable Buzzer'}
              </Btn>
              <Btn disabled={room.buzzer !== 'open' && quizState.phase !== 'reading'} onClick={() => void handleDisableOrCancel()}>
                {quizState.phase === 'reading' ? 'Cancel Lock' : 'Disable Buzzer'}
              </Btn>
              <Btn disabled={!live || (room.buzzer === 'locked' && !room.winnerId && quizState.phase === 'idle')} onClick={() => void handleResetBuzzer()}>Reset Buzzer</Btn>
              <Btn disabled={!live || !room.roundActive || room.question <= 1} onClick={() => void run(() => admin.prevQuestion(code, room.question))}>Prev Question</Btn>
              <Btn
                variant={quizState.phase === 'resolved' ? 'primary' : 'outline'}
                disabled={!live || !room.roundActive}
                onClick={() => void run(() => admin.nextQuestion(code))}
              >
                Next Question
              </Btn>
              <Btn variant="warn" className="col-span-full sm:col-span-1" disabled={!live || !room.roundActive} onClick={() => void run(() => admin.endRound(code))}>End Round</Btn>
              <Btn variant="danger" className="col-span-full" disabled={!live} onClick={() => confirm('End the competition?') && void run(() => admin.endCompetition(code))}>End Competition</Btn>
            </>
          )}
        </div>
      </section>

      {/* live quiz notifications */}
      {notices.length > 0 && (
        <section className="mt-4 rounded-xl border border-line bg-panel p-3.5">
          <div className="flex items-center justify-between">
            <Label>Live notifications · {notices.length}</Label>
            <button type="button" onClick={() => setNotices([])} className="font-mono text-xs text-zinc-500 hover:text-zinc-300">
              Clear
            </button>
          </div>
          <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto font-mono text-xs">
            {notices.map((n) => (
              <li
                key={n.id}
                className={`flex gap-2 ${
                  n.tone === 'win' ? 'text-emerald-300' : n.tone === 'dq' ? 'font-bold text-red-400' : n.tone === 'wrong' ? 'text-amber-300' : 'text-zinc-300'
                }`}
              >
                <span className="shrink-0 text-zinc-500">{fmtTime(n.at)}</span>
                <span>{n.text}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* live violation alerts */}
      {alerts.length > 0 && (
        <section className="mt-4 flex flex-col gap-2">
          <Label>Integrity alerts · {alerts.length}</Label>
          {alerts.slice(0, 6).map((e) => (
            <div key={e.id} className="slide-in flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/50 bg-amber-400/10 p-3">
              <div className="min-w-0">
                <div className="font-semibold text-amber-200">{e.name}</div>
                <div className="text-sm text-amber-100/80">{e.detail} · <span className="font-mono">{fmtTime(e.at)}</span></div>
              </div>
              <div className="flex gap-2">
                <Btn variant="danger" className="!py-1.5" onClick={() => void run(() => admin.disqualify(code, e.pid!))}>Disqualify</Btn>
                <Btn variant="danger" className="!py-1.5" onClick={() => void run(() => admin.remove(code, e.pid!))}>Remove</Btn>
                <Btn className="!py-1.5" onClick={() => void run(() => admin.ack(code, e.id))}>Dismiss</Btn>
              </div>
            </div>
          ))}
          {alerts.length > 6 && <div className="text-sm text-zinc-500">+{alerts.length - 6} more in Players</div>}
        </section>
      )}

      {/* tabs */}
      <nav className="mt-6 flex gap-1 border-b border-line font-mono text-sm">
        {([['players', `Players (${players.filter((p) => !p.removed).length})`], ['board', 'Leaderboard'], ['history', 'History']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 py-2 ${tab === k ? 'border-emerald-400 text-emerald-300' : 'border-transparent text-zinc-500'}`}>{l}</button>
        ))}
      </nav>

      {tab === 'players' && (
        <ul className="divide-y divide-line">
          {players.length === 0 && <li className="py-8 text-center text-sm text-zinc-500">Waiting for players. Share code <span className="font-mono text-zinc-300">{code}</span>.</li>}
          {players.map((p) => {
            const st = statusOf(p)
            const n = vcount(p.id)
            const wrongs = wrongCounts[p.id] ?? 0
            return (
              <li key={p.id} className={`slide-in py-3 ${p.flagged ? 'bg-amber-400/5' : ''} ${p.removed ? 'opacity-50' : ''}`}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setOpen(open === p.id ? null : p.id)}>
                    <Dot s={st.key} />
                    <span className="truncate font-medium">{p.name}</span>
                    <span className="text-xs text-zinc-500">
                      {st.label}
                      {wrongs > 0 && ` · ${wrongs}/3 wrong`}
                      {n > 0 && ` · ${n} flag${n > 1 ? 's' : ''}`}
                    </span>
                  </button>
                  <div className="flex items-center gap-1">
                    <Btn className="!px-3 !py-1.5" disabled={p.removed} onClick={() => void handleScore(p.id, -1)}>-1</Btn>
                    <span
                      key={scoreFlash?.pid === p.id ? `score-${p.id}-${scoreFlash.seq}` : p.id}
                      className={`w-10 rounded py-0.5 text-center font-mono font-bold ${
                        scoreFlash?.pid === p.id ? 'twinkle-flash bg-emerald-400/20 text-emerald-200' : ''
                      }`}
                    >
                      {p.score}
                    </span>
                    <Btn className="!px-3 !py-1.5" disabled={p.removed} onClick={() => void handleScore(p.id, 1)}>+1</Btn>
                    {scoreFlash?.pid === p.id && (
                      <span className={`twinkle-badge ml-1 font-mono text-xs font-bold ${scoreFlash.delta > 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                        ✨{scoreFlash.delta > 0 ? `+${scoreFlash.delta}` : scoreFlash.delta}
                      </span>
                    )}
                  </div>
                  {!p.removed && (
                    <div className="flex gap-1">
                      <Btn variant="warn" className="!px-3 !py-1.5" onClick={() => void run(() => admin.disqualify(code, p.id, !p.disqualified))}>{p.disqualified ? 'Reinstate' : 'Disqualify'}</Btn>
                      <Btn variant="danger" className="!px-3 !py-1.5" onClick={() => confirm(`Remove ${p.name}?`) && void run(() => admin.remove(code, p.id))}>Remove</Btn>
                    </div>
                  )}
                </div>
                {open === p.id && <EventList room={room} pid={p.id} />}
              </li>
            )
          })}
        </ul>
      )}

      {tab === 'board' && (
        <ol className="divide-y divide-line">
          {board.length === 0 && <li className="py-8 text-center text-sm text-zinc-500">No participants yet.</li>}
          {board.map(({ p, rank }) => (
            <li key={p.id} className={`flex items-center gap-4 py-3 ${p.disqualified ? 'opacity-40' : ''}`}>
              <span className={`w-8 font-mono text-xl font-bold ${rank === 1 && !p.disqualified ? 'text-emerald-400' : 'text-zinc-500'}`}>{rank}</span>
              <span className={`flex-1 truncate text-lg ${p.disqualified ? 'line-through' : ''}`}>{p.name}</span>
              <span className="font-mono text-2xl font-bold text-sky-400">{p.score}</span>
            </li>
          ))}
        </ol>
      )}

      {tab === 'history' && (
        <div className="mt-3">
          <button onClick={() => setOnlyV(!onlyV)} className={`rounded-full border px-3 py-1 font-mono text-xs ${onlyV ? 'border-amber-400 text-amber-300' : 'border-line text-zinc-400'}`}>
            {onlyV ? 'Showing violations & connection' : 'Showing everything'}
          </button>
          <EventList room={room} filter={onlyV ? (e) => ['violation', 'leave', 'reconnect', 'dq', 'remove'].includes(e.kind) : undefined} />
        </div>
      )}

      {questionPopup && room.roundActive && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setQuestionPopup(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="quiz-question-title"
        >
          <div
            className="slide-in max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-line bg-panel p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <Label>
                  {currentQuiz.round
                    ? `${currentQuiz.round.title} · ${currentQuiz.round.level}`
                    : `Round ${room.round}`}
                </Label>
                <div className="mt-1 font-mono text-sm text-sky-400">
                  Question {room.question}
                  {currentQuiz.round ? ` of ${currentQuiz.round.questions.length}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuestionPopup(false)}
                className="rounded-lg border border-line px-2.5 py-1 font-mono text-sm text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
                aria-label="Close question popup"
              >
                ×
              </button>
            </div>

            {currentQuiz.question ? (
              <>
                <h2 id="quiz-question-title" className="mt-4 text-xl font-semibold leading-snug text-zinc-100 sm:text-2xl">
                  {currentQuiz.question.question}
                </h2>
                {currentQuiz.question.details?.map((line) => (
                  <p key={line} className="mt-2 font-mono text-xs text-zinc-400">{line}</p>
                ))}
                {currentQuiz.question.code && (
                  <pre className="mt-3 overflow-x-auto rounded-lg border border-line bg-black/40 p-3.5 font-mono text-xs leading-relaxed text-emerald-200">
                    <code>{currentQuiz.question.code}</code>
                  </pre>
                )}

                <div className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Label>Answer key (host only)</Label>
                    <button
                      type="button"
                      onClick={() => setShowAnswer((v) => !v)}
                      className="font-mono text-xs text-emerald-300 hover:underline"
                    >
                      {showAnswer ? 'Hide answer' : 'Show answer'}
                    </button>
                  </div>
                  <div className="mt-1.5 font-mono text-lg font-bold text-emerald-300">
                    {showAnswer
                      ? `Option ${currentQuiz.question.correctOption} — ${currentQuiz.question.answer}`
                      : '••••••••••'}
                  </div>
                </div>
              </>
            ) : (
              <p className="mt-4 rounded-xl border border-line bg-black/20 p-4 text-sm text-zinc-400">
                No preset question configured for Round {room.round}, Question {room.question}.
              </p>
            )}

            <StageBanner
              quizState={quizState}
              timing={timing}
              readLeftSec={readLeftSec}
              readRemainingMs={readRemainingMs}
              buzzLeftSec={buzzLeftSec}
              buzzRemainingMs={buzzRemainingMs}
              answerLeftSec={answerLeftSec}
              answerRemainingMs={answerRemainingMs}
              round={room.round}
              onPickFastestNow={() => void finishBuzzCollection()}
            />

            {quizState.taps.length > 0 && (
              <TapOrderPanel
                taps={quizState.taps}
                participants={room.participants}
                scoreFlash={scoreFlash}
                onScore={handleScore}
              />
            )}

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Btn
                variant="blue"
                disabled={!canEnable}
                onClick={() => void handleEnableBuzzer()}
              >
                {quizState.phase === 'reading' ? `Unlocking (${readLeftSec}s)` : 'Enable Buzzer'}
              </Btn>
              <Btn
                disabled={!live || (room.buzzer === 'locked' && !room.winnerId && quizState.phase === 'idle')}
                onClick={() => void handleResetBuzzer()}
              >
                Reset Buzzer
              </Btn>
              <Btn
                disabled={!live || !room.roundActive || room.question <= 1}
                onClick={() => void run(() => admin.prevQuestion(code, room.question))}
              >
                Prev Question
              </Btn>
              <Btn
                variant="primary"
                disabled={!live || !room.roundActive}
                onClick={() => void run(() => admin.nextQuestion(code))}
              >
                Next Question
              </Btn>
              <Btn onClick={() => setQuestionPopup(false)}>Close</Btn>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

function StageBanner({
  quizState,
  timing,
  readLeftSec,
  readRemainingMs,
  buzzLeftSec,
  buzzRemainingMs,
  answerLeftSec,
  answerRemainingMs,
  round,
  onPickFastestNow,
}: {
  quizState: QuizSyncState
  timing: { buzzSeconds: number }
  readLeftSec: number
  readRemainingMs: number
  buzzLeftSec: number
  buzzRemainingMs: number
  answerLeftSec: number
  answerRemainingMs: number
  round: number
  onPickFastestNow: () => void
}) {
  const activeEntry = quizState.taps[quizState.activeIndex]
  return (
    <div className="mt-3 rounded-lg border border-line bg-black/25 px-3.5 py-2.5 font-mono text-xs">
      {quizState.phase === 'reading' && (
        <>
          <div className="flex items-center justify-between text-amber-300">
            <span>Reading lock — players cannot buzz yet</span>
            <span className="font-bold">{readLeftSec}s / {READ_LOCK_SECONDS}s</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full bg-amber-400 transition-all duration-100"
              style={{ width: `${Math.round((readRemainingMs / (READ_LOCK_SECONDS * 1000)) * 100)}%` }}
            />
          </div>
        </>
      )}

      {quizState.phase === 'buzzing' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-emerald-400">
              Buzzer live — collecting taps ({quizState.taps.length} tapped)
            </span>
            <div className="flex items-center gap-2.5">
              {quizState.taps.length > 0 && (
                <button
                  type="button"
                  onClick={onPickFastestNow}
                  className="rounded border border-sky-400/50 bg-sky-400/15 px-2 py-0.5 text-sky-300 hover:bg-sky-400/25"
                >
                  Start Answering Now
                </button>
              )}
              <span className={buzzLeftSec <= 3 ? 'font-bold text-amber-300' : 'text-emerald-300'}>
                {buzzLeftSec}s / {timing.buzzSeconds}s
              </span>
            </div>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className={`h-full transition-all duration-100 ${buzzLeftSec <= 3 ? 'bg-amber-400' : 'bg-emerald-400'}`}
              style={{ width: `${Math.round((buzzRemainingMs / (timing.buzzSeconds * 1000)) * 100)}%` }}
            />
          </div>
        </>
      )}

      {quizState.phase === 'answering' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sky-300">
              {activeEntry
                ? `${rankLabel(activeEntry.rank)} fastest (${activeEntry.name} · ${fmtReaction(activeEntry.reactionMs)}) is selecting an option`
                : 'Waiting for answer'}
            </span>
            <span className={answerLeftSec <= 3 ? 'font-bold text-amber-300' : 'text-sky-300'}>
              {answerLeftSec}s / {OPTION_SELECT_SECONDS}s
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className={`h-full transition-all duration-100 ${answerLeftSec <= 3 ? 'bg-amber-400' : 'bg-sky-400'}`}
              style={{ width: `${Math.round((answerRemainingMs / (OPTION_SELECT_SECONDS * 1000)) * 100)}%` }}
            />
          </div>
        </>
      )}

      {quizState.phase === 'resolved' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={quizState.resolvedReason === 'correct' ? 'font-bold text-emerald-400' : 'font-bold text-amber-300'}>
            {quizState.resolvedReason === 'correct'
              ? 'Question solved! Click Next Question.'
              : quizState.resolvedReason === 'timeout'
                ? 'No one buzzed. Click Next Question.'
                : 'All 3 chances failed — start Next Question.'}
          </span>
          <span className="text-zinc-500">{quizState.taps.length} total tapped</span>
        </div>
      )}

      {quizState.phase === 'idle' && (
        <div className="flex items-center justify-between text-zinc-500">
          <span>Round {round} automated buzzer</span>
          <span>5s read lock · {timing.buzzSeconds}s buzz · {OPTION_SELECT_SECONDS}s answer</span>
        </div>
      )}
    </div>
  )
}

function TapOrderPanel({
  taps,
  participants,
  scoreFlash,
  onScore,
}: {
  taps: BuzzEntry[]
  participants: Room['participants']
  scoreFlash: { pid: string; delta: number; seq: number } | null
  onScore: (pid: string, delta: number) => Promise<void>
}) {
  const contenders = taps.slice(0, MAX_CHANCES)
  const others = taps.slice(MAX_CHANCES)

  return (
    <div className="mt-3 space-y-2">
      <Label>Fastest tappers &amp; timing ({taps.length} total)</Label>
      {contenders.map((entry) => {
        const p = participants[entry.pid]
        const isFlashing = scoreFlash?.pid === entry.pid
        const borderCls =
          entry.status === 'answering'
            ? 'border-sky-400/60 bg-sky-400/10'
            : entry.status === 'correct'
              ? 'border-emerald-400/60 bg-emerald-400/10'
              : entry.status === 'wrong'
                ? 'border-red-500/40 bg-red-500/10'
                : 'border-line bg-black/25'

        return (
          <div
            key={`${entry.pid}-${isFlashing ? scoreFlash?.seq : 0}`}
            className={`slide-in flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 ${borderCls} ${
              isFlashing ? 'twinkle-flash' : ''
            }`}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
                  {rankLabel(entry.rank)}
                </span>
                <span className="font-semibold text-zinc-100">{entry.name}</span>
                <span className="rounded bg-sky-400/15 px-1.5 py-0.5 font-mono text-xs font-bold text-sky-300">
                  {fmtReaction(entry.reactionMs)}
                </span>
                <span className="font-mono text-xs text-zinc-400">({p?.score ?? 0} pts)</span>
                {isFlashing && scoreFlash && (
                  <span className={`twinkle-badge rounded-full px-2 py-0.5 font-mono text-xs font-bold ${scoreFlash.delta > 0 ? 'bg-emerald-400/20 text-emerald-200' : 'bg-red-500/20 text-red-200'}`}>
                    ✨ {scoreFlash.delta > 0 ? `+${scoreFlash.delta}` : scoreFlash.delta}
                  </span>
                )}
              </div>
              <div className="mt-0.5 font-mono text-xs text-zinc-400">
                At {fmtTimeMs(entry.tappedAt)} ·{' '}
                {entry.status === 'answering' && <span className="text-sky-300">Selecting answer...</span>}
                {entry.status === 'waiting' && <span className="text-zinc-400">In queue</span>}
                {entry.status === 'timeout' && <span className="text-red-300">Timed out (-5)</span>}
                {entry.status === 'correct' && (
                  <span className="font-bold text-emerald-300">Option {entry.selectedOption} ✓ (+10)</span>
                )}
                {entry.status === 'wrong' && (
                  <span className="text-red-300">Option {entry.selectedOption} ✕ (-5)</span>
                )}
              </div>
            </div>
            <div className="flex gap-1.5">
              <Btn variant="primary" className="!px-2.5 !py-1 text-xs" onClick={() => void onScore(entry.pid, 10)}>+10</Btn>
              <Btn variant="danger" className="!px-2.5 !py-1 text-xs" onClick={() => void onScore(entry.pid, -5)}>-5</Btn>
            </div>
          </div>
        )
      })}
      {others.length > 0 && (
        <div className="rounded-lg border border-line/60 bg-black/15 px-3 py-2 font-mono text-xs text-zinc-500">
          Other taps:{' '}
          {others.map((t) => `${rankLabel(t.rank)} ${t.name} (${fmtReaction(t.reactionMs)})`).join(' · ')}
        </div>
      )}
    </div>
  )
}

function EventList({ room, pid, filter }: { room: Room; pid?: string; filter?: (e: RoomEvent) => boolean }) {
  const list = room.events.filter((e) => (!pid || e.pid === pid) && (!filter || filter(e)))
  if (!list.length) return <p className="py-4 text-sm text-zinc-500">Nothing recorded yet.</p>
  return (
    <ul className="mt-2 max-h-96 overflow-y-auto font-mono text-xs">
      {list.map((e) => (
        <li key={e.id} className="flex gap-3 border-b border-line/60 py-1.5">
          <span className="shrink-0 text-zinc-500">{fmtTime(e.at)}</span>
          <span className={kindColor(e)}>{!pid && e.name ? `${e.name}: ` : ''}{e.detail}</span>
        </li>
      ))}
    </ul>
  )
}
