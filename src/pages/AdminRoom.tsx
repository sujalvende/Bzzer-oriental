import { useEffect, useRef, useState } from 'react'
import { Btn, Dot, Label, Logo } from '../components/ui'
import { getQuestionFor } from '../lib/questions'
import { go } from '../lib/router'
import { playHostAlertSound, playScoreTwinkle, playTimeUpSound, unlockAudio } from '../lib/sound'
import { admin, fmtTime, ranked, statusOf, sweep, useAdminAuth, useRoom } from '../lib/store'
import type { Room, RoomEvent } from '../lib/store'
import { useRoundTimers } from '../lib/timer'

type Tab = 'players' | 'board' | 'history'
const kindColor = (e: RoomEvent) =>
  e.kind === 'violation' ? 'text-amber-300' : e.kind === 'leave' ? 'text-red-400' : e.kind === 'win' ? 'text-emerald-400'
    : e.kind === 'reconnect' ? 'text-sky-400' : e.kind === 'remove' || e.kind === 'dq' ? 'text-red-300' : 'text-zinc-400'

export default function AdminRoom({ code }: { code: string }) {
  const auth = useAdminAuth()
  const { room, loading, error } = useRoom(code)
  const timers = useRoundTimers(room)
  const [tab, setTab] = useState<Tab>('players')
  const [open, setOpen] = useState<string | null>(null)
  const [onlyV, setOnlyV] = useState(false)
  const [copied, setCopied] = useState(false)
  const [actionErr, setActionErr] = useState('')
  const [questionPopup, setQuestionPopup] = useState(false)
  const [showAnswer, setShowAnswer] = useState(true)
  const [soundOn, setSoundOn] = useState(true)
  const [scoreFlash, setScoreFlash] = useState<{ pid: string; delta: number; seq: number } | null>(null)
  const prevBuzzerRef = useRef<string | undefined>(undefined)
  const buzzTimeoutFiredRef = useRef(false)
  const answerTimeoutFiredRef = useRef(false)
  const scoreFlashTimerRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    const prev = prevBuzzerRef.current
    prevBuzzerRef.current = room?.buzzer
    if (soundOn && prev && prev !== 'won' && room?.buzzer === 'won') {
      playHostAlertSound()
    }
    if (room?.buzzer !== 'open') buzzTimeoutFiredRef.current = false
    if (room?.buzzer !== 'won') answerTimeoutFiredRef.current = false
  }, [room?.buzzer, soundOn])

  useEffect(() => {
    if (!auth.ready || !auth.isAdmin) return
    if (timers.buzzExpired && !buzzTimeoutFiredRef.current) {
      buzzTimeoutFiredRef.current = true
      if (soundOn) playTimeUpSound()
      void admin.disableBuzzer(code).catch((ex) => {
        setActionErr(ex instanceof Error ? ex.message : 'Failed to lock buzzer')
      })
    }
  }, [auth.isAdmin, auth.ready, code, soundOn, timers.buzzExpired])

  useEffect(() => {
    if (timers.answerExpired && !answerTimeoutFiredRef.current) {
      answerTimeoutFiredRef.current = true
      if (soundOn) playTimeUpSound()
    }
  }, [soundOn, timers.answerExpired])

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
  const winner = room.winnerId ? room.participants[room.winnerId] : undefined
  const live = room.status === 'live'
  const vcount = (id: string) => room.events.filter((e) => e.pid === id && e.kind === 'violation').length
  const board = ranked(room)
  const currentQuiz = getQuestionFor(room.round, room.question)

  const handleEnableBuzzer = async () => {
    unlockAudio()
    const ok = await run(() => admin.enableBuzzer(code))
    if (ok) setQuestionPopup(true)
  }

  const handleScore = async (pid: string, delta: number) => {
    unlockAudio()
    const ok = await run(() => admin.score(code, pid, delta))
    if (!ok) return
    if (soundOn) playScoreTwinkle(delta > 0)
    window.clearTimeout(scoreFlashTimerRef.current)
    setScoreFlash((prev) => ({ pid, delta, seq: (prev?.seq ?? 0) + 1 }))
    scoreFlashTimerRef.current = window.setTimeout(() => setScoreFlash(null), 1800)
  }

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
          <span className="flex items-center gap-2"><span className={`size-2 rounded-full ${live ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
            {room.status === 'lobby' ? 'Not started' : room.status === 'ended' ? 'Ended' : room.roundActive ? `Round ${room.round} · Q${room.question}` : room.round ? `Round ${room.round} finished` : 'Live · no round'}</span>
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
            <span className={room.buzzer === 'open' ? 'text-emerald-400' : 'text-zinc-500'}>buzzer: {room.buzzer === 'won' ? 'locked' : room.buzzer}</span>
          </div>
        </div>

        {room.roundActive && (
          <div className="mt-3 rounded-lg border border-line bg-black/25 px-3 py-2 font-mono text-xs">
            {room.buzzer === 'open' && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-emerald-400">Read &amp; Buzz timer</span>
                  <span className={timers.buzzLeftSec <= 3 ? 'font-bold text-amber-300' : 'text-emerald-300'}>
                    {timers.buzzLeftSec}s / {timers.buzzSeconds}s
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full transition-all duration-100 ${timers.buzzLeftSec <= 3 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                    style={{ width: `${Math.round((timers.buzzRemainingMs / (timers.buzzSeconds * 1000)) * 100)}%` }}
                  />
                </div>
              </>
            )}
            {room.buzzer === 'won' && (
              <>
                <div className="flex items-center justify-between">
                  <span className={timers.answerExpired ? 'font-bold text-red-400' : 'text-sky-400'}>
                    {timers.answerExpired ? 'Answer time up!' : 'Time to answer'}
                  </span>
                  <span className={timers.answerExpired ? 'font-bold text-red-400' : timers.answerLeftSec <= 2 ? 'font-bold text-amber-300' : 'text-sky-300'}>
                    {timers.answerLeftSec}s / {timers.answerSeconds}s
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full transition-all duration-100 ${timers.answerExpired ? 'bg-red-500' : timers.answerLeftSec <= 2 ? 'bg-amber-400' : 'bg-sky-400'}`}
                    style={{ width: `${Math.round((timers.answerRemainingMs / (timers.answerSeconds * 1000)) * 100)}%` }}
                  />
                </div>
              </>
            )}
            {room.buzzer === 'locked' && (
              <div className="flex items-center justify-between text-zinc-500">
                <span>Round {room.round} timers</span>
                <span>{timers.buzzSeconds}s buzz · {timers.answerSeconds}s answer</span>
              </div>
            )}
          </div>
        )}

        {room.buzzer === 'won' && winner && (
          <div
            key={scoreFlash?.pid === winner.id ? `win-${scoreFlash.seq}` : 'win'}
            className={`slide-in mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-400/40 bg-emerald-400/10 p-3 ${
              scoreFlash?.pid === winner.id ? 'twinkle-flash' : ''
            }`}
          >
            <div>
              <Label>First to buzz</Label>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-2xl font-bold text-emerald-300">{winner.name}</span>
                <span className="font-mono text-xs text-sky-300">({winner.score} pts)</span>
                {scoreFlash?.pid === winner.id && (
                  <span className={`twinkle-badge rounded-full px-2 py-0.5 font-mono text-xs font-bold ${scoreFlash.delta > 0 ? 'bg-emerald-400/20 text-emerald-200' : 'bg-red-500/20 text-red-200'}`}>
                    ✨ {scoreFlash.delta > 0 ? `+${scoreFlash.delta}` : scoreFlash.delta} saved
                  </span>
                )}
              </div>
              <div className={`mt-0.5 font-mono text-xs ${timers.answerExpired ? 'text-red-400' : 'text-sky-300'}`}>
                {timers.answerExpired ? 'Answer time expired' : `${timers.answerLeftSec}s left to answer`}
              </div>
            </div>
            <div className="flex gap-2">
              <Btn variant="primary" onClick={() => void handleScore(winner.id, 10)}>+10</Btn>
              <Btn variant="danger" onClick={() => void handleScore(winner.id, -5)}>-5</Btn>
            </div>
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {room.status === 'lobby' ? (
            <Btn variant="primary" className="col-span-full" onClick={() => void run(() => admin.startCompetition(code))}>Start Competition</Btn>
          ) : (
            <>
              <Btn variant="primary" disabled={!live || room.roundActive} onClick={() => void run(() => admin.startRound(code))}>Start Round</Btn>
              <Btn variant="blue" disabled={!live || !room.roundActive || room.buzzer !== 'locked'} onClick={() => void handleEnableBuzzer()}>Enable Buzzer</Btn>
              <Btn disabled={room.buzzer !== 'open'} onClick={() => void run(() => admin.disableBuzzer(code))}>Disable Buzzer</Btn>
              <Btn disabled={!live || (room.buzzer === 'locked' && !room.winnerId)} onClick={() => void run(() => admin.resetBuzzer(code))}>Reset Buzzer</Btn>
              <Btn disabled={!live || !room.roundActive || room.question <= 1} onClick={() => void run(() => admin.prevQuestion(code, room.question))}>Prev Question</Btn>
              <Btn disabled={!live || !room.roundActive} onClick={() => void run(() => admin.nextQuestion(code))}>Next Question</Btn>
              <Btn variant="warn" className="col-span-full sm:col-span-1" disabled={!live || !room.roundActive} onClick={() => void run(() => admin.endRound(code))}>End Round</Btn>
              <Btn variant="danger" className="col-span-full" disabled={!live} onClick={() => confirm('End the competition?') && void run(() => admin.endCompetition(code))}>End Competition</Btn>
            </>
          )}
        </div>
      </section>

      {/* live alerts */}
      {alerts.length > 0 && (
        <section className="mt-4 flex flex-col gap-2">
          <Label>Live alerts · {alerts.length}</Label>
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
            return (
              <li key={p.id} className={`slide-in py-3 ${p.flagged ? 'bg-amber-400/5' : ''} ${p.removed ? 'opacity-50' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                  <button className="flex min-w-0 basis-full items-center gap-3 text-left sm:basis-auto sm:flex-1" onClick={() => setOpen(open === p.id ? null : p.id)}>
                    <Dot s={st.key} />
                    <span className="min-w-0 truncate font-medium">{p.name}</span>
                    <span className="shrink-0 text-xs text-zinc-500">{st.label}{n > 0 && ` · ${n} flag${n > 1 ? 's' : ''}`}</span>
                  </button>
                  <div className="flex items-center gap-1">
                    <Btn className="!px-3 !py-1.5" disabled={p.removed} onClick={() => void handleScore(p.id, -5)}>-5</Btn>
                    <span
                      key={scoreFlash?.pid === p.id ? `score-${p.id}-${scoreFlash.seq}` : p.id}
                      className={`w-10 rounded py-0.5 text-center font-mono font-bold ${
                        scoreFlash?.pid === p.id ? 'twinkle-flash bg-emerald-400/20 text-emerald-200' : ''
                      }`}
                    >
                      {p.score}
                    </span>
                    <Btn className="!px-3 !py-1.5" disabled={p.removed} onClick={() => void handleScore(p.id, 10)}>+10</Btn>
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
                <h2 id="quiz-question-title" className="mt-5 text-xl font-semibold leading-snug text-zinc-100 sm:text-2xl">
                  {currentQuiz.question.question}
                </h2>
                {currentQuiz.question.details?.map((line) => (
                  <p key={line} className="mt-2 font-mono text-xs text-zinc-400">{line}</p>
                ))}
                {currentQuiz.question.code && (
                  <pre className="mt-4 overflow-x-auto rounded-lg border border-line bg-black/40 p-3.5 font-mono text-xs leading-relaxed text-emerald-200">
                    <code>{currentQuiz.question.code}</code>
                  </pre>
                )}

                <div className="mt-5 rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-4">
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
              <p className="mt-5 rounded-xl border border-line bg-black/20 p-4 text-sm text-zinc-400">
                No preset question configured for Round {room.round}, Question {room.question}.
              </p>
            )}

            <div className="mt-5 rounded-xl border border-line bg-black/20 p-3.5">
              {room.buzzer === 'open' && (
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 font-mono text-sm text-emerald-400">
                      <span className="size-2.5 animate-pulse rounded-full bg-emerald-400" />
                      Buzzer live — {timers.buzzLeftSec}s / {timers.buzzSeconds}s
                    </span>
                    <Btn className="!py-1.5" onClick={() => void run(() => admin.disableBuzzer(code))}>
                      Disable
                    </Btn>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full transition-all duration-100 ${timers.buzzLeftSec <= 3 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                      style={{ width: `${Math.round((timers.buzzRemainingMs / (timers.buzzSeconds * 1000)) * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {room.buzzer === 'won' && winner && (
                <div
                  key={scoreFlash?.pid === winner.id ? `modal-win-${scoreFlash.seq}` : 'modal-win'}
                  className={scoreFlash?.pid === winner.id ? 'twinkle-flash rounded-lg p-1' : ''}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <Label>First to buzz</Label>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xl font-bold text-emerald-300">{winner.name}</span>
                        <span className="font-mono text-xs text-sky-300">({winner.score} pts)</span>
                        {scoreFlash?.pid === winner.id && (
                          <span className={`twinkle-badge rounded-full px-2 py-0.5 font-mono text-xs font-bold ${scoreFlash.delta > 0 ? 'bg-emerald-400/20 text-emerald-200' : 'bg-red-500/20 text-red-200'}`}>
                            ✨ {scoreFlash.delta > 0 ? `+${scoreFlash.delta}` : scoreFlash.delta} saved
                          </span>
                        )}
                      </div>
                      <div className={`mt-0.5 font-mono text-xs ${timers.answerExpired ? 'font-bold text-red-400' : 'text-sky-300'}`}>
                        {timers.answerExpired ? "Time's up!" : `Answer time: ${timers.answerLeftSec}s / ${timers.answerSeconds}s`}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Btn variant="primary" className="!py-1.5" onClick={() => void handleScore(winner.id, 10)}>
                        +10
                      </Btn>
                      <Btn variant="danger" className="!py-1.5" onClick={() => void handleScore(winner.id, -5)}>
                        -5
                      </Btn>
                    </div>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full transition-all duration-100 ${timers.answerExpired ? 'bg-red-500' : timers.answerLeftSec <= 2 ? 'bg-amber-400' : 'bg-sky-400'}`}
                      style={{ width: `${Math.round((timers.answerRemainingMs / (timers.answerSeconds * 1000)) * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {room.buzzer === 'locked' && (
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-sm text-zinc-400">
                    Buzzer is locked ({timers.buzzSeconds}s buzz · {timers.answerSeconds}s answer)
                  </span>
                  <Btn variant="blue" className="!py-1.5" onClick={() => void handleEnableBuzzer()}>
                    Enable Buzzer
                  </Btn>
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Btn
                disabled={!live || (room.buzzer === 'locked' && !room.winnerId)}
                onClick={() => void run(() => admin.resetBuzzer(code))}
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
