import { useEffect, useRef, useState } from 'react'
import { Btn, Dot, Label, Logo, inputCls } from '../components/ui'
import { useMonitor } from '../lib/monitor'
import { getQuestionFor, getRoundTiming } from '../lib/questions'
import { fmtReaction, OPTION_SELECT_SECONDS, rankLabel } from '../lib/quizState'
import type { OptionLabel } from '../lib/questions'
import type { QuizChannelMessage, QuizSyncState } from '../lib/quizState'
import { go } from '../lib/router'
import { playBuzzerSound, unlockAudio } from '../lib/sound'
import { VIOLATION_LABEL, buzz, heartbeat, joinRoom, leave, ranked, report, useRoom } from '../lib/store'
import type { Signal } from '../lib/store'
import { useCountdownMs } from '../lib/timer'

export default function Student({ code }: { code: string }) {
  const [quizState, setQuizState] = useState<QuizSyncState | null>(null)
  const { room, loading, error, sendQuizMessage } = useRoom(code, (msg: QuizChannelMessage) => {
    if (msg.type === 'quiz_state') setQuizState(msg.state)
  })
  const [myId, setMyId] = useState(() => sessionStorage.getItem('me:' + code))
  const me = room && myId ? room.participants[myId] : undefined
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [warn, setWarn] = useState('')
  const [tappedPending, setTappedPending] = useState(false)
  const [submittedOption, setSubmittedOption] = useState<OptionLabel | null>(null)
  const [fs, setFs] = useState(!!document.fullscreenElement)
  const buzzingRef = useRef(false)
  const active = !!me && !me.removed

  // Reset per-question tap/option state when round, question, or phase resets
  useEffect(() => {
    setTappedPending(false)
    setSubmittedOption(null)
  }, [room?.round, room?.question, quizState?.phase === 'idle'])

  useEffect(() => {
    if (quizState?.phase === 'reading' || quizState?.phase === 'resolved') {
      setTappedPending(false)
      if (quizState.phase === 'reading') setSubmittedOption(null)
    }
  }, [quizState?.phase])

  // Request current quiz state when joining/reloading an active round
  useEffect(() => {
    if (!room || room.status !== 'live' || !room.roundActive) return
    sendQuizMessage({ type: 'quiz_req' })
  }, [room?.round, room?.question, room?.roundActive, room?.status, sendQuizMessage])

  useEffect(() => {
    if (!active || !myId) return
    const beat = () => {
      void heartbeat(code, myId)
    }
    beat()
    const i = setInterval(beat, 3000)
    const bye = () => leave(code, myId)
    window.addEventListener('pagehide', bye)
    return () => {
      clearInterval(i)
      window.removeEventListener('pagehide', bye)
    }
  }, [active, code, myId])

  const monitoring = active && room?.status === 'live'
  useMonitor(monitoring, (s: Signal) => {
    if (!myId) return
    void report(code, myId, s)
    if (s in VIOLATION_LABEL) setWarn(VIOLATION_LABEL[s as keyof typeof VIOLATION_LABEL])
  })

  // Keep the screen awake during a live competition (best effort).
  useEffect(() => {
    if (!monitoring || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    const get = () => navigator.wakeLock.request('screen').then((l) => { lock = l }).catch(() => {})
    get()
    const re = () => { if (!document.hidden) get() }
    document.addEventListener('visibilitychange', re)
    return () => { document.removeEventListener('visibilitychange', re); lock?.release().catch(() => {}) }
  }, [monitoring])

  useEffect(() => {
    const f = () => setFs(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])

  const matchedQuiz =
    quizState && room && quizState.round === room.round && quizState.question === room.question ? quizState : null
  const phase = matchedQuiz?.phase ?? (room?.buzzer === 'open' ? 'buzzing' : 'idle')
  const timing = getRoundTiming(room?.round ?? 1)
  const countdownSec = phase === 'reading' ? 5 : phase === 'answering' ? OPTION_SELECT_SECONDS : timing.buzzSeconds
  const countdownKey = `${room?.round ?? 0}:${room?.question ?? 0}:${phase}:${matchedQuiz?.activeIndex ?? 0}:${matchedQuiz?.phaseStartedAt ?? 0}`
  const remainingMs = useCountdownMs(
    Boolean(room?.status === 'live' && room.roundActive && (phase === 'reading' || phase === 'buzzing' || phase === 'answering')),
    countdownSec,
    countdownKey,
  )
  const leftSec = Math.ceil(remainingMs / 1000)
  const timerExpired = (phase === 'reading' || phase === 'buzzing' || phase === 'answering') && remainingMs <= 0

  const header = <header className="flex items-center justify-between"><button onClick={() => go('/')}><Logo /></button><span className="font-mono text-sm text-zinc-500">{code}</span></header>

  if (loading) return (
    <main className="mx-auto min-h-dvh max-w-md px-6 py-8">{header}
      <p className="mt-24 text-center text-sm text-zinc-400">Connecting to room <span className="font-mono">{code}</span>...</p>
    </main>
  )

  if (error) return (
    <main className="mx-auto min-h-dvh max-w-md px-6 py-8">{header}
      <p className="mt-24 text-center text-sm text-red-400">{error}</p>
      <Btn className="mx-auto mt-6 block" onClick={() => go('/join')}>Try another code</Btn>
    </main>
  )

  if (!room) return (
    <main className="mx-auto min-h-dvh max-w-md px-6 py-8">{header}
      <p className="mt-24 text-center text-zinc-400">Room <span className="font-mono">{code}</span> not found.</p>
      <Btn className="mx-auto mt-6 block" onClick={() => go('/join')}>Try another code</Btn>
    </main>
  )

  if (!me) return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-8">{header}
      <form
        className="flex flex-1 flex-col justify-center gap-4"
        onSubmit={async (e) => {
          e.preventDefault()
          unlockAudio()
          setErr('')
          setBusy(true)
          try {
            const r = await joinRoom(code, name)
            if ('error' in r) return setErr(r.error)
            sessionStorage.setItem('me:' + code, r.id)
            setMyId(r.id)
          } catch (ex) {
            setErr(ex instanceof Error ? ex.message : 'Unable to join room')
          } finally {
            setBusy(false)
          }
        }}
      >
        <Label>{room.name} · {room.mode} mode</Label>
        <h1 className="font-mono text-2xl font-bold">{room.mode === 'team' ? 'Team name' : 'Your name'}</h1>
        <input autoFocus value={name} maxLength={24} onChange={(e) => { setName(e.target.value); setErr('') }} className={inputCls} placeholder={room.mode === 'team' ? 'e.g. Null Pointers' : 'e.g. Ada'} />
        {err && <p className="text-sm text-red-400">{err}</p>}
        <Btn variant="primary" type="submit" disabled={!name.trim() || busy} className="py-3.5 text-base">
          {busy ? 'Joining...' : 'Join room'}
        </Btn>
      </form>
    </main>
  )

  if (me.removed) return (
    <main className="mx-auto min-h-dvh max-w-md px-6 py-8">{header}
      <div className="mt-24 text-center"><div className="font-mono text-xl font-bold text-red-400">Removed</div>
        <p className="mt-2 text-zinc-400">The host removed you from this room.</p></div>
    </main>
  )

  const taps = matchedQuiz?.taps ?? []
  const myTap = taps.find((t) => t.pid === me.id)
  const activeResponder = matchedQuiz ? taps[matchedQuiz.activeIndex] : undefined
  const isMyTurn = phase === 'answering' && activeResponder?.pid === me.id && !me.disqualified && !timerExpired
  const buzzerUnlockedInDb = room.buzzer === 'open' || room.buzzer === 'won'

  const canBuzz =
    room.status === 'live' &&
    room.roundActive &&
    !me.disqualified &&
    buzzerUnlockedInDb &&
    phase === 'buzzing' &&
    !timerExpired &&
    !myTap &&
    !tappedPending

  let label = 'LOCKED'
  let sub = 'Waiting for the host to enable the buzzer'
  if (room.status === 'lobby') sub = 'Waiting for the host to start'
  else if (room.status === 'ended') sub = 'Competition ended'
  else if (!room.roundActive) sub = 'Waiting for the next round'
  else if (phase === 'reading') {
    label = `WAIT ${leftSec}s`
    sub = `Read the question — buzzer opens in ${leftSec}s`
  } else if (canBuzz) {
    label = 'BUZZ'
    sub = `Tap once as fast as you can (${leftSec}s)`
  } else if (tappedPending && !myTap) {
    label = 'TAPPED'
    sub = 'Recording your tap time...'
  } else if (myTap) {
    const pos = rankLabel(myTap.rank).toUpperCase()
    const timeStr = fmtReaction(myTap.reactionMs)
    if (phase === 'buzzing') {
      label = `${pos} · ${timeStr}`
      sub = `You tapped in ${timeStr} — waiting for others (${leftSec}s)`
    } else if (myTap.status === 'answering') {
      label = leftSec > 0 ? `${pos} · ${leftSec}s` : `${pos} · 0s`
      sub = `You were ${rankLabel(myTap.rank)} fastest (${timeStr}) — ${leftSec}s left to choose above`
    } else if (myTap.status === 'waiting') {
      label = `${pos} · ${timeStr}`
      sub =
        myTap.rank <= 3
          ? `${rankLabel(myTap.rank)} fastest — waiting for ${activeResponder?.name ?? 'current player'}`
          : `You took ${timeStr} (${rankLabel(myTap.rank)} fastest)`
    } else if (myTap.status === 'timeout') {
      label = `${pos} · -5`
      sub = 'Time ran out (-5 pts)'
    } else if (myTap.status === 'correct') {
      label = `${pos} · +10`
      sub = `Option ${myTap.selectedOption} is correct! (+10 pts)`
    } else if (myTap.status === 'wrong') {
      label = `${pos} · -5`
      sub = `Option ${myTap.selectedOption} was wrong (-5 pts)`
    }
  } else if (phase === 'buzzing' && timerExpired) {
    sub = "Time's up"
  } else if (phase === 'answering') {
    label = 'ANSWERING'
    sub = activeResponder
      ? `${activeResponder.name} (${rankLabel(activeResponder.rank)} · ${fmtReaction(activeResponder.reactionMs)}) is choosing an answer`
      : 'Answering in progress'
  } else if (phase === 'resolved') {
    label = 'DONE'
    sub = matchedQuiz?.lastNotice ?? 'Question complete'
  }

  if (me.disqualified) {
    label = 'DQ'
    sub = 'You have been disqualified'
  }

  const press = async () => {
    if (!canBuzz || buzzingRef.current) return
    buzzingRef.current = true
    setTappedPending(true)
    playBuzzerSound()
    if (navigator.vibrate) navigator.vibrate(40)
    try {
      const r = await buzz(code, me.id)
      if (r === 'locked' || r === 'blocked') {
        setTappedPending(false)
      }
    } finally {
      buzzingRef.current = false
    }
  }

  const handleSelectOption = (option: OptionLabel) => {
    if (!isMyTurn || submittedOption || !room) return
    setSubmittedOption(option)
    sendQuizMessage({
      type: 'submit_answer',
      payload: {
        pid: me.id,
        round: room.round,
        question: room.question,
        option,
      },
    })
  }

  const btn =
    myTap?.status === 'correct'
      ? 'bg-emerald-400 text-zinc-950'
      : myTap?.status === 'answering'
        ? 'bg-sky-400 text-zinc-950 buzzer-ready'
        : myTap?.status === 'wrong'
          ? 'bg-red-500/15 text-red-300 border-2 border-red-500/40'
          : myTap
            ? 'bg-amber-400/15 text-amber-200 border-2 border-amber-400/50'
            : canBuzz
              ? 'bg-emerald-400 text-zinc-950 buzzer-ready active:scale-95'
              : 'bg-panel text-zinc-500 border-2 border-line'

  const status = room.status === 'live' ? (room.roundActive ? `Round ${room.round} · Question ${room.question}` : room.round ? `Round ${room.round} finished` : 'Competition live') : room.status === 'lobby' ? 'Not started' : 'Ended'
  const list = ranked(room)
  const showQuestion = room.status === 'live' && room.roundActive && phase !== 'idle'
  const currentQuiz = showQuestion ? getQuestionFor(room.round, room.question) : { round: undefined, question: undefined }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-5 py-6">
      {header}
      <div className="flex items-end justify-between">
        <div><Label>{room.mode === 'team' ? 'Team' : 'Player'}</Label><div className="text-xl font-semibold">{me.name}</div></div>
        <div className="text-right"><Label>Points</Label><div className="font-mono text-xl font-bold text-sky-400">{me.score}</div></div>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-panel px-4 py-2.5 font-mono text-sm">
        <span className="flex items-center gap-2">
          <span className={`size-2 rounded-full ${room.status === 'live' ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
          {status}
        </span>
        {room.status === 'live' && room.roundActive && phase === 'reading' && (
          <span className="text-xs font-bold text-amber-300">Lock: {leftSec}s</span>
        )}
        {room.status === 'live' && room.roundActive && phase === 'buzzing' && (
          <span className={`text-xs font-bold ${leftSec <= 3 ? 'text-amber-300' : 'text-emerald-400'}`}>
            {leftSec}s
          </span>
        )}
        {room.status === 'live' && room.roundActive && phase === 'answering' && (
          <span className={`text-xs font-bold ${leftSec <= 3 ? 'text-amber-300' : 'text-sky-400'}`}>
            {isMyTurn ? `Your turn (${leftSec}s)` : `${rankLabel(activeResponder?.rank ?? 1)} answering (${leftSec}s)`}
          </span>
        )}
      </div>

      {me.disqualified && (
        <div className="slide-in rounded-lg border border-red-500/50 bg-red-500/15 p-3 text-sm font-medium text-red-200">
          You have been disqualified (3 wrong answers or removed from play by host).
        </div>
      )}

      {myTap && (
        <div className="slide-in flex items-center justify-between gap-2 rounded-lg border border-sky-400/40 bg-sky-400/10 px-4 py-2.5 font-mono text-xs">
          <span className="font-bold text-sky-300">
            {rankLabel(myTap.rank)} fastest · {fmtReaction(myTap.reactionMs)}
          </span>
          <span className="text-zinc-300">
            {myTap.status === 'answering'
              ? 'Select an answer'
              : myTap.status === 'waiting'
                ? phase === 'buzzing'
                  ? 'Tap recorded'
                  : 'Waiting in queue'
                : myTap.status === 'timeout'
                  ? 'Timed out (-5)'
                  : myTap.status === 'correct'
                    ? 'Correct (+10)'
                    : 'Wrong (-5)'}
          </span>
        </div>
      )}

      {showQuestion && currentQuiz.question && (
        <section className="slide-in rounded-xl border border-emerald-400/35 bg-panel p-4">
          <div className="flex items-center justify-between gap-2">
            <Label>{currentQuiz.round ? `${currentQuiz.round.level} · Question ${room.question}` : `Question ${room.question}`}</Label>
            {phase === 'reading' && <span className="font-mono text-xs font-bold text-amber-300">Read: {leftSec}s</span>}
            {phase === 'buzzing' && (
              <span className={`font-mono text-xs font-bold ${leftSec <= 3 ? 'text-amber-300' : 'text-emerald-400'}`}>
                {leftSec}s
              </span>
            )}
            {phase === 'answering' && (
              <span className={`font-mono text-xs font-bold ${leftSec <= 3 ? 'text-amber-300' : 'text-sky-400'}`}>
                {activeResponder ? `${rankLabel(activeResponder.rank)}: ${activeResponder.name} · ${leftSec}s` : `Answering · ${leftSec}s`}
              </span>
            )}
          </div>

          {(phase === 'reading' || phase === 'buzzing' || phase === 'answering') && (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full transition-all duration-100 ${
                  phase === 'reading'
                    ? 'bg-amber-400'
                    : leftSec <= 3
                      ? 'bg-amber-400'
                      : phase === 'answering'
                        ? 'bg-sky-400'
                        : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.round((remainingMs / Math.max(1, countdownSec * 1000)) * 100)}%` }}
              />
            </div>
          )}

          <p className="mt-2.5 text-base font-medium leading-snug text-zinc-100">{currentQuiz.question.question}</p>
          {currentQuiz.question.details?.map((line) => (
            <p key={line} className="mt-2 font-mono text-xs text-zinc-400">{line}</p>
          ))}
          {currentQuiz.question.code && (
            <pre className="mt-3 overflow-x-auto rounded-lg border border-line bg-black/40 p-3 font-mono text-xs leading-relaxed text-emerald-200">
              <code>{currentQuiz.question.code}</code>
            </pre>
          )}

          {isMyTurn && (
            <p className="mt-3 font-mono text-xs font-semibold text-sky-300">
              Your turn — tap your answer below ({leftSec}s):
            </p>
          )}

          <div className="mt-2.5 grid gap-2">
            {currentQuiz.question.options.map((opt) => {
              const picked = myTap?.selectedOption === opt.label || submittedOption === opt.label
              const optionStyle =
                picked && myTap?.status === 'correct'
                  ? 'border-emerald-400 bg-emerald-400/15 text-emerald-200'
                  : picked && myTap?.status === 'wrong'
                    ? 'border-red-500/60 bg-red-500/15 text-red-200'
                    : isMyTurn
                      ? 'border-sky-400/60 bg-sky-400/10 text-zinc-100 hover:border-emerald-400 hover:bg-emerald-400/10'
                      : 'border-line bg-black/25 text-zinc-200'

              return isMyTurn ? (
                <button
                  key={opt.label}
                  type="button"
                  disabled={Boolean(submittedOption)}
                  onClick={() => handleSelectOption(opt.label)}
                  className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors ${optionStyle}`}
                >
                  <span className="font-mono font-bold text-sky-400">{opt.label}.</span>
                  <span>{opt.text}</span>
                </button>
              ) : (
                <div
                  key={opt.label}
                  className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-sm ${optionStyle}`}
                >
                  <span className="font-mono font-bold text-sky-400">{opt.label}.</span>
                  <span>{opt.text}</span>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {warn && (
        <div className="slide-in flex items-start justify-between gap-3 rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">
          <span>Activity recorded: {warn}. The host has been notified.</span>
          <button onClick={() => setWarn('')} className="text-amber-300">OK</button>
        </div>
      )}

      <div className="flex flex-1 flex-col items-center justify-center gap-4 py-2">
        <button disabled={!canBuzz} onPointerDown={() => void press()}
          className={`grid size-[min(64vw,240px)] select-none touch-manipulation place-items-center rounded-full px-4 text-center font-mono text-2xl font-bold transition-all sm:text-3xl ${btn}`}>
          {label}
        </button>
        <div className="min-h-12 text-center">
          <p className={myTap?.status === 'correct' ? 'font-semibold text-emerald-400' : 'text-zinc-400'}>{sub}</p>
          {matchedQuiz?.lastNotice && phase === 'resolved' && (
            <p className="mt-1 font-mono text-xs text-zinc-400">{matchedQuiz.lastNotice}</p>
          )}
        </div>
      </div>

      {document.fullscreenEnabled && !fs && room.status !== 'ended' && (
        <Btn onClick={() => document.documentElement.requestFullscreen().catch(() => {})}>Enter fullscreen (recommended)</Btn>
      )}

      <section>
        <Label>In the room · {list.length}</Label>
        <ul className="mt-2 divide-y divide-line">
          {list.map(({ p, rank }) => (
            <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="w-5 font-mono text-zinc-500">{rank}</span>
              <Dot s={p.online ? 'active' : 'removed'} />
              <span className={`flex-1 truncate ${p.id === me.id ? 'text-emerald-400' : ''} ${p.disqualified ? 'line-through opacity-50' : ''}`}>{p.name}{p.id === me.id && ' (you)'}</span>
              <span className="font-mono">{p.score}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
