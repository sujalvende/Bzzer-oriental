import { useEffect, useState } from 'react'
import { Btn, Dot, Label, Logo } from '../components/ui'
import { go } from '../lib/router'
import { admin, fmtTime, ranked, statusOf, sweep, useAdminAuth, useRoom } from '../lib/store'
import type { Room, RoomEvent } from '../lib/store'

type Tab = 'players' | 'board' | 'history'
const kindColor = (e: RoomEvent) =>
  e.kind === 'violation' ? 'text-amber-300' : e.kind === 'leave' ? 'text-red-400' : e.kind === 'win' ? 'text-emerald-400'
    : e.kind === 'reconnect' ? 'text-sky-400' : e.kind === 'remove' || e.kind === 'dq' ? 'text-red-300' : 'text-zinc-400'

export default function AdminRoom({ code }: { code: string }) {
  const auth = useAdminAuth()
  const { room, loading, error } = useRoom(code)
  const [tab, setTab] = useState<Tab>('players')
  const [open, setOpen] = useState<string | null>(null)
  const [onlyV, setOnlyV] = useState(false)
  const [copied, setCopied] = useState(false)
  const [actionErr, setActionErr] = useState('')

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

  const run = async (fn: () => Promise<void>) => {
    setActionErr('')
    try {
      await fn()
    } catch (ex) {
      setActionErr(ex instanceof Error ? ex.message : 'Action failed')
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
        <div className="flex items-center justify-between font-mono text-sm">
          <span className="flex items-center gap-2"><span className={`size-2 rounded-full ${live ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
            {room.status === 'lobby' ? 'Not started' : room.status === 'ended' ? 'Ended' : room.roundActive ? `Round ${room.round} · Q${room.question}` : room.round ? `Round ${room.round} finished` : 'Live · no round'}</span>
          <span className={room.buzzer === 'open' ? 'text-emerald-400' : 'text-zinc-500'}>buzzer: {room.buzzer === 'won' ? 'locked' : room.buzzer}</span>
        </div>

        {room.buzzer === 'won' && winner && (
          <div className="slide-in mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-400/40 bg-emerald-400/10 p-3">
            <div><Label>First to buzz</Label><div className="text-2xl font-bold text-emerald-300">{winner.name}</div></div>
            <div className="flex gap-2">
              <Btn variant="primary" onClick={() => void run(() => admin.score(code, winner.id, 1))}>+1</Btn>
              <Btn onClick={() => void run(() => admin.score(code, winner.id, -1))}>-1</Btn>
            </div>
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {room.status === 'lobby' ? (
            <Btn variant="primary" className="col-span-full" onClick={() => void run(() => admin.startCompetition(code))}>Start Competition</Btn>
          ) : (
            <>
              <Btn variant="primary" disabled={!live || room.roundActive} onClick={() => void run(() => admin.startRound(code))}>Start Round</Btn>
              <Btn variant="blue" disabled={!live || !room.roundActive || room.buzzer !== 'locked'} onClick={() => void run(() => admin.enableBuzzer(code))}>Enable Buzzer</Btn>
              <Btn disabled={room.buzzer !== 'open'} onClick={() => void run(() => admin.disableBuzzer(code))}>Disable Buzzer</Btn>
              <Btn disabled={!live || (room.buzzer === 'locked' && !room.winnerId)} onClick={() => void run(() => admin.resetBuzzer(code))}>Reset Buzzer</Btn>
              <Btn disabled={!live || !room.roundActive} onClick={() => void run(() => admin.nextQuestion(code))}>Next Question</Btn>
              <Btn variant="warn" disabled={!live || !room.roundActive} onClick={() => void run(() => admin.endRound(code))}>End Round</Btn>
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
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setOpen(open === p.id ? null : p.id)}>
                    <Dot s={st.key} />
                    <span className="truncate font-medium">{p.name}</span>
                    <span className="text-xs text-zinc-500">{st.label}{n > 0 && ` · ${n} flag${n > 1 ? 's' : ''}`}</span>
                  </button>
                  <div className="flex items-center gap-1">
                    <Btn className="!px-3 !py-1.5" disabled={p.removed} onClick={() => void run(() => admin.score(code, p.id, -1))}>-1</Btn>
                    <span className="w-8 text-center font-mono font-bold">{p.score}</span>
                    <Btn className="!px-3 !py-1.5" disabled={p.removed} onClick={() => void run(() => admin.score(code, p.id, 1))}>+1</Btn>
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
