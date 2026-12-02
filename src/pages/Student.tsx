import { useEffect, useRef, useState } from 'react'
import { Btn, Dot, Label, Logo, inputCls } from '../components/ui'
import { useMonitor } from '../lib/monitor'
import { go } from '../lib/router'
import { VIOLATION_LABEL, buzz, heartbeat, joinRoom, leave, ranked, report, useRoom } from '../lib/store'
import type { Signal } from '../lib/store'

export default function Student({ code }: { code: string }) {
  const { room, loading, error } = useRoom(code)
  const [myId, setMyId] = useState(() => sessionStorage.getItem('me:' + code))
  const me = room && myId ? room.participants[myId] : undefined
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [warn, setWarn] = useState('')
  const [flash, setFlash] = useState('')
  const [fs, setFs] = useState(!!document.fullscreenElement)
  const buzzingRef = useRef(false)
  const active = !!me && !me.removed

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

  const winner = room.winnerId ? room.participants[room.winnerId] : undefined
  const open = room.status === 'live' && room.roundActive && room.buzzer === 'open' && !me.disqualified
  const iWon = room.buzzer === 'won' && room.winnerId === me.id
  const lost = room.buzzer === 'won' && !iWon
  let label = 'LOCKED'
  let sub = 'Waiting for the host to enable the buzzer'
  if (room.status === 'lobby') sub = 'Waiting for the host to start'
  else if (room.status === 'ended') sub = 'Competition ended'
  else if (!room.roundActive) sub = 'Waiting for the next round'
  if (me.disqualified) sub = 'You have been disqualified'
  if (open) { label = 'BUZZ'; sub = 'Tap now' }
  if (iWon) { label = 'YOU WON'; sub = 'You buzzed first' }
  if (lost) sub = `${winner?.name ?? 'Someone'} buzzed first`

  const press = async () => {
    if (buzzingRef.current) return
    buzzingRef.current = true
    if (navigator.vibrate) navigator.vibrate(40)
    try {
      const r = await buzz(code, me.id)
      if (r === 'late') {
        setFlash('Too late')
        setTimeout(() => setFlash(''), 1500)
      }
    } finally {
      buzzingRef.current = false
    }
  }
  const btn = iWon ? 'bg-emerald-400 text-zinc-950' : open ? 'bg-emerald-400 text-zinc-950 buzzer-ready active:scale-95'
    : lost ? 'bg-red-500/15 text-red-300 border-2 border-red-500/40' : 'bg-panel text-zinc-600 border-2 border-line'
  const status = room.status === 'live' ? (room.roundActive ? `Round ${room.round} · Question ${room.question}` : room.round ? `Round ${room.round} finished` : 'Competition live') : room.status === 'lobby' ? 'Not started' : 'Ended'
  const list = ranked(room)

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-5 py-6">
      {header}
      <div className="flex items-end justify-between">
        <div><Label>{room.mode === 'team' ? 'Team' : 'Player'}</Label><div className="text-xl font-semibold">{me.name}</div></div>
        <div className="text-right"><Label>Points</Label><div className="font-mono text-xl font-bold text-sky-400">{me.score}</div></div>
      </div>
      <div className="flex items-center gap-2 rounded-lg border border-line bg-panel px-4 py-2.5 font-mono text-sm">
        <span className={`size-2 rounded-full ${room.status === 'live' ? 'bg-emerald-400' : 'bg-zinc-500'}`} />{status}
      </div>

      {warn && (
        <div className="slide-in flex items-start justify-between gap-3 rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">
          <span>Activity recorded: {warn}. The host has been notified.</span>
          <button onClick={() => setWarn('')} className="text-amber-300">OK</button>
        </div>
      )}

      <div className="flex flex-1 flex-col items-center justify-center gap-4 py-2">
        <button disabled={!open} onPointerDown={() => void press()}
          className={`grid size-[min(78vw,340px)] select-none touch-manipulation place-items-center rounded-full font-mono text-4xl font-bold transition-all ${btn}`}>
          {label}
        </button>
        <div className="h-12 text-center">
          <p className={iWon ? 'font-semibold text-emerald-400' : 'text-zinc-400'}>{flash || sub}</p>
          {lost && winner && <p className="font-mono text-lg font-bold text-red-300">{winner.name}</p>}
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
