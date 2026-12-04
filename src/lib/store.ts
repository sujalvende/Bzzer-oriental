/**
 * Data layer backed by Supabase (Postgres + Realtime + RPC + Auth) when
 * VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured, with an automatic
 * localStorage fallback for local single-browser demos.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { RealtimeChannel, Session } from '@supabase/supabase-js'
import type { QuizChannelMessage } from './quizState'
import { isSupabaseConfigured, sendKeepaliveRpc, supabase } from './supabase'

export type Mode = 'individual' | 'team'
export type Signal = 'tab_hidden' | 'window_blur' | 'fullscreen_exit' | 'offline' | 'back' | 'online'
export type ViolationType = Exclude<Signal, 'back' | 'online'>
export type EventKind =
  | 'join' | 'leave' | 'reconnect' | 'violation' | 'buzz' | 'win' | 'late'
  | 'score' | 'remove' | 'dq' | 'round' | 'system'

export interface Participant {
  id: string
  name: string
  score: number
  joinedAt: number
  lastSeen: number
  online: boolean
  flagged: boolean
  removed: boolean
  disqualified: boolean
}

export interface RoomEvent {
  id: string
  at: number
  kind: EventKind
  pid?: string
  name?: string
  detail: string
  vtype?: ViolationType
  ack?: boolean
}

export interface Room {
  code: string
  name: string
  mode: Mode
  status: 'lobby' | 'live' | 'ended'
  round: number
  question: number
  roundActive: boolean
  buzzer: 'locked' | 'open' | 'won'
  winnerId?: string
  winnerAt?: number
  participants: Record<string, Participant>
  events: RoomEvent[]
  createdAt: number
}

interface DB {
  rooms: Record<string, Room>
}

export const usingSupabase = isSupabaseConfigured

export const VIOLATION_LABEL: Record<ViolationType, string> = {
  tab_hidden: 'Switched tab / left the page',
  window_blur: 'Window lost focus',
  fullscreen_exit: 'Exited fullscreen',
  offline: 'Internet disconnected',
}

/* ---------- Supabase row mappers ---------- */
interface RoomRow {
  code: string
  owner_id?: string
  name: string
  mode: Mode
  status: 'lobby' | 'live' | 'ended'
  round: number
  question: number
  round_active: boolean
  buzzer: 'locked' | 'open' | 'won'
  winner_id: string | null
  winner_at: string | null
  created_at: string
}

interface ParticipantRow {
  id: string
  room_code: string
  name: string
  score: number
  joined_at: string
  last_seen: string
  online: boolean
  flagged: boolean
  removed: boolean
  disqualified: boolean
}

interface EventRow {
  id: string
  room_code: string
  at: string
  kind: EventKind
  pid: string | null
  name: string | null
  detail: string
  vtype: ViolationType | null
  ack: boolean | null
}

const toMs = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : Date.now())

function mapParticipant(row: ParticipantRow): Participant {
  return {
    id: row.id,
    name: row.name,
    score: row.score,
    joinedAt: toMs(row.joined_at),
    lastSeen: toMs(row.last_seen),
    online: row.online,
    flagged: row.flagged,
    removed: row.removed,
    disqualified: row.disqualified,
  }
}

function mapEvent(row: EventRow): RoomEvent {
  return {
    id: row.id,
    at: toMs(row.at),
    kind: row.kind,
    pid: row.pid ?? undefined,
    name: row.name ?? undefined,
    detail: row.detail,
    vtype: row.vtype ?? undefined,
    ack: row.ack ?? undefined,
  }
}

function mapRoom(
  row: RoomRow,
  participants: Record<string, Participant> = {},
  events: RoomEvent[] = [],
): Room {
  return {
    code: row.code,
    name: row.name,
    mode: row.mode,
    status: row.status,
    round: row.round,
    question: row.question,
    roundActive: row.round_active,
    buzzer: row.buzzer,
    winnerId: row.winner_id ?? undefined,
    winnerAt: row.winner_at ? toMs(row.winner_at) : undefined,
    participants,
    events,
    createdAt: toMs(row.created_at),
  }
}

function indexParticipants(rows: ParticipantRow[] | null | undefined): Record<string, Participant> {
  const map: Record<string, Participant> = {}
  for (const row of rows ?? []) map[row.id] = mapParticipant(row)
  return map
}

/* ---------- localStorage fallback plumbing ---------- */
const KEY = 'buzzer:db'
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) emit()
  })
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
const raw = () => localStorage.getItem(KEY) ?? '{"rooms":{}}'
const read = (): DB => {
  try {
    return JSON.parse(raw()) as DB
  } catch {
    return { rooms: {} }
  }
}
const write = (db: DB) => {
  localStorage.setItem(KEY, JSON.stringify(db))
  emit()
}
const uid = () => Math.random().toString(36).slice(2, 10)

function useLocalDB() {
  const s = useSyncExternalStore(subscribe, raw)
  return useMemo(() => JSON.parse(s) as DB, [s])
}

function mutateLocal<T>(code: string, fn: (r: Room) => T): T | undefined {
  const db = read()
  const r = db.rooms[code.toUpperCase()]
  if (!r) return undefined
  const out = fn(r)
  write(db)
  return out
}

function logLocal(r: Room, kind: EventKind, detail: string, p?: Participant, extra: Partial<RoomEvent> = {}) {
  r.events.unshift({ id: uid(), at: Date.now(), kind, pid: p?.id, name: p?.name, detail, ...extra })
  if (r.events.length > 400) r.events.length = 400
}

/* ---------- React hooks (Supabase Realtime + local fallback) ---------- */
export function useRooms(ownerId: string | null) {
  const localDb = useLocalDB()
  const [rooms, setRooms] = useState<Room[]>([])
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState<string | null>(null)

  const fetchRooms = useCallback(async () => {
    if (!supabase || !ownerId) {
      setRooms([])
      setLoading(false)
      return
    }
    const { data, error: err } = await supabase
      .from('rooms')
      .select('*, participants(*)')
      .eq('owner_id', ownerId)
      .order('created_at', { ascending: false })

    if (err) {
      setError(err.message)
      setLoading(false)
      return
    }

    const mapped = (data ?? []).map((row) => {
      const r = row as RoomRow & { participants?: ParticipantRow[] }
      return mapRoom(r, indexParticipants(r.participants))
    })
    setRooms(mapped)
    setError(null)
    setLoading(false)
  }, [ownerId])

  useEffect(() => {
    const client = supabase
    if (!client) return
    if (!ownerId) {
      setRooms([])
      setLoading(false)
      return
    }

    setLoading(true)
    void fetchRooms()

    const channel = client
      .channel(`admin-rooms:${ownerId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rooms', filter: `owner_id=eq.${ownerId}` },
        () => {
          void fetchRooms()
        },
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'participants' }, () => {
        void fetchRooms()
      })
      .subscribe()

    return () => {
      void client.removeChannel(channel)
    }
  }, [fetchRooms, ownerId])

  if (!isSupabaseConfigured) {
    const localRooms = Object.values(localDb.rooms).sort((a, b) => b.createdAt - a.createdAt)
    return { rooms: localRooms, loading: false, error: null }
  }

  return { rooms, loading, error }
}

export function useRoom(
  code?: string,
  onQuizMessage?: (msg: QuizChannelMessage) => void,
) {
  const upper = (code ?? '').trim().toUpperCase()
  const localDb = useLocalDB()
  const [room, setRoom] = useState<Room | undefined>(undefined)
  const [loading, setLoading] = useState(isSupabaseConfigured && Boolean(upper))
  const [error, setError] = useState<string | null>(null)
  const channelRef = useRef<RealtimeChannel | null>(null)
  const subscribedRef = useRef(false)
  const localBcRef = useRef<BroadcastChannel | null>(null)
  const onQuizMsgRef = useRef(onQuizMessage)
  onQuizMsgRef.current = onQuizMessage

  useEffect(() => {
    if (isSupabaseConfigured || !upper || typeof BroadcastChannel === 'undefined') return
    const bc = new BroadcastChannel(`buzz_quiz:${upper}`)
    bc.onmessage = (ev) => {
      if (ev.data) onQuizMsgRef.current?.(ev.data as QuizChannelMessage)
    }
    localBcRef.current = bc
    return () => {
      localBcRef.current = null
      bc.close()
    }
  }, [upper])

  useEffect(() => {
    const client = supabase
    if (!client || !upper) {
      setRoom(undefined)
      setLoading(false)
      return
    }

    let alive = true
    subscribedRef.current = false
    setLoading(true)

    const loadSnapshot = async () => {
      const [roomRes, partRes, evRes] = await Promise.all([
        client.from('rooms').select('*').eq('code', upper).maybeSingle(),
        client.from('participants').select('*').eq('room_code', upper),
        client
          .from('room_events')
          .select('*')
          .eq('room_code', upper)
          .order('at', { ascending: false })
          .limit(400),
      ])

      if (!alive) return
      if (roomRes.error) {
        setError(roomRes.error.message)
        setLoading(false)
        return
      }
      if (!roomRes.data) {
        setRoom(undefined)
        setError(null)
        setLoading(false)
        return
      }

      const participants = indexParticipants(partRes.data as ParticipantRow[] | null)
      const events = ((evRes.data as EventRow[] | null) ?? []).map(mapEvent)
      setRoom(mapRoom(roomRes.data as RoomRow, participants, events))
      setError(null)
      setLoading(false)
    }

    void loadSnapshot()

    const channel = client
      .channel(`room:${upper}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rooms', filter: `code=eq.${upper}` },
        (payload) => {
          if (!alive) return
          if (payload.eventType === 'DELETE') {
            setRoom(undefined)
            return
          }
          const next = payload.new as RoomRow
          setRoom((prev) =>
            prev ? mapRoom(next, prev.participants, prev.events) : mapRoom(next),
          )
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'participants', filter: `room_code=eq.${upper}` },
        (payload) => {
          if (!alive) return
          setRoom((prev) => {
            if (!prev) return prev
            const participants = { ...prev.participants }
            if (payload.eventType === 'DELETE') {
              const oldRow = payload.old as { id?: string }
              if (oldRow.id) delete participants[oldRow.id]
            } else {
              const p = mapParticipant(payload.new as ParticipantRow)
              participants[p.id] = p
            }
            return { ...prev, participants }
          })
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_events', filter: `room_code=eq.${upper}` },
        (payload) => {
          if (!alive) return
          setRoom((prev) => {
            if (!prev) return prev
            if (payload.eventType === 'DELETE') {
              const oldId = (payload.old as { id?: string }).id
              return oldId ? { ...prev, events: prev.events.filter((e) => e.id !== oldId) } : prev
            }
            const ev = mapEvent(payload.new as EventRow)
            const idx = prev.events.findIndex((e) => e.id === ev.id)
            const events =
              idx >= 0
                ? prev.events.map((e, i) => (i === idx ? ev : e))
                : [ev, ...prev.events].slice(0, 400)
            return { ...prev, events }
          })
        },
      )
      .on('broadcast', { event: 'quiz_msg' }, ({ payload }) => {
        if (!alive || !payload) return
        onQuizMsgRef.current?.(payload as QuizChannelMessage)
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          subscribedRef.current = true
          void loadSnapshot()
          onQuizMsgRef.current?.({ type: 'quiz_req' })
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          subscribedRef.current = false
        }
      })

    channelRef.current = channel

    return () => {
      alive = false
      subscribedRef.current = false
      channelRef.current = null
      void client.removeChannel(channel)
    }
  }, [upper])

  const sendQuizMessage = useCallback((msg: QuizChannelMessage) => {
    if (!isSupabaseConfigured) {
      localBcRef.current?.postMessage(msg)
      return
    }
    if (!channelRef.current || !subscribedRef.current) return
    void channelRef.current.send({ type: 'broadcast', event: 'quiz_msg', payload: msg })
  }, [])

  if (!isSupabaseConfigured) {
    return {
      room: upper ? (localDb.rooms[upper] as Room | undefined) : undefined,
      loading: false,
      error: null,
      sendQuizMessage,
    }
  }

  return { room, loading, error, sendQuizMessage }
}

/* ---------- rooms ---------- */
export async function roomExists(code: string): Promise<boolean> {
  const upper = code.trim().toUpperCase()
  if (!upper) return false
  if (!supabase) return Boolean(read().rooms[upper])
  const { data, error } = await supabase.from('rooms').select('code').eq('code', upper).maybeSingle()
  if (error) throw new Error(error.message)
  return Boolean(data)
}

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export async function createRoom(name: string, mode: Mode): Promise<string> {
  if (supabase) {
    const { data, error } = await supabase.rpc('create_room', { p_name: name, p_mode: mode })
    if (error) throw new Error(error.message)
    return String(data)
  }

  const db = read()
  let code = ''
  do {
    code = Array.from({ length: 4 }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join('')
  } while (db.rooms[code])
  db.rooms[code] = {
    code,
    name: name.trim() || 'Untitled room',
    mode,
    status: 'lobby',
    round: 0,
    question: 0,
    roundActive: false,
    buzzer: 'locked',
    participants: {},
    events: [],
    createdAt: Date.now(),
  }
  write(db)
  return code
}

export async function deleteRoom(code: string): Promise<void> {
  const upper = code.toUpperCase()
  if (supabase) {
    const { error } = await supabase.from('rooms').delete().eq('code', upper)
    if (error) throw new Error(error.message)
    return
  }

  const db = read()
  delete db.rooms[upper]
  write(db)
}

/* ---------- participants ---------- */
export async function joinRoom(code: string, name: string): Promise<{ id: string } | { error: string }> {
  const upper = code.toUpperCase()
  if (supabase) {
    const { data, error } = await supabase.rpc('join_room', { p_room_code: upper, p_name: name })
    if (error) return { error: error.message }
    return data as { id: string } | { error: string }
  }

  const clean = name.trim().slice(0, 24)
  if (!clean) return { error: 'Enter a name' }
  const res = mutateLocal(upper, (r) => {
    if (r.status === 'ended') return { error: 'This competition has ended' }
    const dupe = Object.values(r.participants).some(
      (p) => !p.removed && p.name.toLowerCase() === clean.toLowerCase(),
    )
    if (dupe) return { error: 'That name is already taken' }
    const p: Participant = {
      id: uid(),
      name: clean,
      score: 0,
      joinedAt: Date.now(),
      lastSeen: Date.now(),
      online: true,
      flagged: false,
      removed: false,
      disqualified: false,
    }
    r.participants[p.id] = p
    logLocal(r, 'join', `${clean} joined`, p)
    return { id: p.id }
  })
  return res ?? { error: 'Room not found' }
}

export async function heartbeat(code: string, id: string): Promise<void> {
  const upper = code.toUpperCase()
  if (supabase) {
    await supabase.rpc('heartbeat_participant', { p_room_code: upper, p_participant_id: id })
    return
  }

  mutateLocal(upper, (r) => {
    const p = r.participants[id]
    if (!p || p.removed) return
    p.lastSeen = Date.now()
    if (!p.online) {
      p.online = true
      logLocal(r, 'reconnect', 'Reconnected', p)
    }
  })
}

export function leave(code: string, id: string): void {
  const upper = code.toUpperCase()
  if (supabase) {
    sendKeepaliveRpc('leave_participant', { p_room_code: upper, p_participant_id: id })
    return
  }

  mutateLocal(upper, (r) => {
    const p = r.participants[id]
    if (!p || p.removed || !p.online) return
    p.online = false
    logLocal(r, 'leave', 'Left the page / closed', p)
  })
}

/** Admin-side sweep: marks participants whose heartbeat stopped as disconnected. */
export async function sweep(code: string): Promise<void> {
  const upper = code.toUpperCase()
  if (supabase) {
    await supabase.rpc('sweep_room', { p_room_code: upper })
    return
  }

  const r = read().rooms[upper]
  if (!r) return
  const stale = Object.values(r.participants).some(
    (p) => p.online && !p.removed && Date.now() - p.lastSeen > 15000,
  )
  if (!stale) return
  mutateLocal(upper, (room) => {
    for (const p of Object.values(room.participants)) {
      if (p.online && !p.removed && Date.now() - p.lastSeen > 15000) {
        p.online = false
        logLocal(room, 'leave', 'Connection lost (no heartbeat)', p)
      }
    }
  })
}

export async function report(code: string, id: string, sig: Signal): Promise<void> {
  const upper = code.toUpperCase()
  if (supabase) {
    await supabase.rpc('report_signal', {
      p_room_code: upper,
      p_participant_id: id,
      p_signal: sig,
    })
    return
  }

  mutateLocal(upper, (r) => {
    const p = r.participants[id]
    if (!p || p.removed) return
    if (sig === 'back') return logLocal(r, 'reconnect', 'Returned to the page', p)
    if (sig === 'online') return logLocal(r, 'reconnect', 'Internet reconnected', p)
    p.flagged = true
    logLocal(r, 'violation', VIOLATION_LABEL[sig], p, { vtype: sig, ack: false })
  })
}

/* ---------- the buzzer (server-decided) ---------- */
export async function buzz(code: string, id: string): Promise<'won' | 'late' | 'locked' | 'blocked'> {
  const upper = code.toUpperCase()
  if (supabase) {
    const { data, error } = await supabase.rpc('buzz_in', {
      p_room_code: upper,
      p_participant_id: id,
    })
    if (error) return 'locked'
    return (data as 'won' | 'late' | 'locked' | 'blocked') ?? 'locked'
  }

  return (
    mutateLocal(upper, (r) => {
      const p = r.participants[id]
      if (!p || p.removed || p.disqualified) return 'blocked' as const
      if (r.status !== 'live' || !r.roundActive || r.buzzer === 'locked') return 'locked' as const
      if (r.buzzer === 'won') {
        logLocal(r, 'late', 'Pressed too late', p)
        return 'late' as const
      }
      r.buzzer = 'won'
      r.winnerId = id
      r.winnerAt = Date.now()
      logLocal(r, 'win', 'Buzzed first', p)
      return 'won' as const
    }) ?? 'locked'
  )
}

/* ---------- admin actions ---------- */
const resetBuzz = (r: Room) => {
  r.buzzer = 'locked'
  r.winnerId = undefined
  r.winnerAt = undefined
}

async function runAdminAction(
  code: string,
  action: string,
  extra: { pid?: string; delta?: number; flag?: boolean; eventId?: string } = {},
  localFn?: (r: Room) => void,
) {
  const upper = code.toUpperCase()
  if (supabase) {
    const { error } = await supabase.rpc('admin_room_action', {
      p_room_code: upper,
      p_action: action,
      p_participant_id: extra.pid ?? null,
      p_delta: extra.delta ?? 0,
      p_flag: extra.flag ?? true,
      p_event_id: extra.eventId ?? null,
    })
    if (error) throw new Error(error.message)
    return
  }
  if (localFn) mutateLocal(upper, localFn)
}

export const admin = {
  startCompetition: (c: string) =>
    runAdminAction(c, 'start_competition', {}, (r) => {
      r.status = 'live'
      r.round = 0
      r.question = 0
      r.roundActive = false
      resetBuzz(r)
      logLocal(r, 'system', 'Competition started')
    }),
  endCompetition: (c: string) =>
    runAdminAction(c, 'end_competition', {}, (r) => {
      r.status = 'ended'
      r.roundActive = false
      resetBuzz(r)
      logLocal(r, 'system', 'Competition ended')
    }),
  startRound: (c: string) =>
    runAdminAction(c, 'start_round', {}, (r) => {
      r.round += 1
      r.question = 1
      r.roundActive = true
      resetBuzz(r)
      logLocal(r, 'round', `Round ${r.round} started`)
    }),
  endRound: (c: string) =>
    runAdminAction(c, 'end_round', {}, (r) => {
      r.roundActive = false
      resetBuzz(r)
      logLocal(r, 'round', `Round ${r.round} ended`)
    }),
  nextQuestion: (c: string) =>
    runAdminAction(c, 'next_question', {}, (r) => {
      r.question += 1
      resetBuzz(r)
      logLocal(r, 'round', `Question ${r.question}`)
    }),
  prevQuestion: async (c: string, currentQuestion: number) => {
    const upper = c.toUpperCase()
    const prevQ = Math.max(1, currentQuestion - 1)
    if (supabase) {
      const { error } = await supabase
        .from('rooms')
        .update({ question: prevQ, buzzer: 'locked', winner_id: null, winner_at: null })
        .eq('code', upper)
      if (error) throw new Error(error.message)
      await supabase.from('room_events').insert({
        room_code: upper,
        kind: 'round',
        detail: `Question ${prevQ}`,
      })
      return
    }
    mutateLocal(upper, (r) => {
      r.question = Math.max(1, r.question - 1)
      resetBuzz(r)
      logLocal(r, 'round', `Question ${r.question}`)
    })
  },
  enableBuzzer: (c: string) =>
    runAdminAction(c, 'enable_buzzer', {}, (r) => {
      if (r.roundActive && r.buzzer === 'locked') {
        r.buzzer = 'open'
        logLocal(r, 'system', 'Buzzer enabled')
      }
    }),
  disableBuzzer: (c: string) =>
    runAdminAction(c, 'disable_buzzer', {}, (r) => {
      if (r.buzzer === 'open') {
        r.buzzer = 'locked'
        logLocal(r, 'system', 'Buzzer disabled')
      }
    }),
  resetBuzzer: (c: string) =>
    runAdminAction(c, 'reset_buzzer', {}, (r) => {
      resetBuzz(r)
      logLocal(r, 'system', 'Buzzer reset')
    }),
  score: (c: string, id: string, d: number) =>
    runAdminAction(c, 'score', { pid: id, delta: d }, (r) => {
      const p = r.participants[id]
      if (p) {
        p.score += d
        logLocal(
          r,
          'score',
          `${d > 0 ? '+' : ''}${d} point${Math.abs(d) > 1 ? 's' : ''} (total ${p.score})`,
          p,
        )
      }
    }),
  remove: (c: string, id: string) =>
    runAdminAction(c, 'remove', { pid: id }, (r) => {
      const p = r.participants[id]
      if (p) {
        p.removed = true
        p.flagged = false
        if (r.winnerId === id) resetBuzz(r)
        logLocal(r, 'remove', 'Removed by admin', p)
      }
    }),
  disqualify: (c: string, id: string, on = true) =>
    runAdminAction(c, 'disqualify', { pid: id, flag: on }, (r) => {
      const p = r.participants[id]
      if (p) {
        p.disqualified = on
        p.flagged = false
        if (on && r.winnerId === id) resetBuzz(r)
        logLocal(r, 'dq', on ? 'Disqualified by admin' : 'Reinstated by admin', p)
      }
    }),
  ack: (c: string, eventId: string) =>
    runAdminAction(c, 'ack', { eventId }, (r) => {
      const ev = r.events.find((e) => e.id === eventId)
      if (!ev) return
      ev.ack = true
      const p = ev.pid ? r.participants[ev.pid] : undefined
      if (p && !r.events.some((e) => e.pid === p.id && e.kind === 'violation' && !e.ack)) {
        p.flagged = false
      }
    }),
  logEvent: async (c: string, kind: EventKind, detail: string, pid?: string, name?: string) => {
    const upper = c.toUpperCase()
    if (supabase) {
      await supabase.from('room_events').insert({
        room_code: upper,
        kind,
        detail,
        pid: pid ?? null,
        name: name ?? null,
      })
      return
    }
    mutateLocal(upper, (r) => {
      const p = pid ? r.participants[pid] : undefined
      logLocal(r, kind, detail, p ?? (name ? ({ id: pid ?? '', name } as Participant) : undefined))
    })
  },
}

/* ---------- derived ---------- */
export type StatusKey = 'active' | 'suspicious' | 'disconnected' | 'removed'
export function statusOf(p: Participant): { key: StatusKey; label: string } {
  if (p.removed) return { key: 'removed', label: 'Removed' }
  if (p.disqualified) return { key: 'removed', label: 'Disqualified' }
  if (!p.online) return { key: 'disconnected', label: 'Disconnected' }
  if (p.flagged) return { key: 'suspicious', label: 'Suspicious' }
  return { key: 'active', label: 'Active' }
}

export function ranked(r: Room) {
  const list = Object.values(r.participants)
    .filter((p) => !p.removed)
    .sort(
      (a, b) =>
        Number(a.disqualified) - Number(b.disqualified) ||
        b.score - a.score ||
        a.joinedAt - b.joinedAt,
    )
  let rank = 0
  return list.map((p, i) => {
    if (i === 0 || p.score !== list[i - 1].score || p.disqualified !== list[i - 1].disqualified) {
      rank = i + 1
    }
    return { p, rank }
  })
}

export const fmtTime = (t: number) =>
  new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })

/* ---------- admin auth (Supabase Auth + localStorage fallback) ---------- */
async function hash(s: string) {
  if (crypto.subtle) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('buzzer:' + s))
    return Array.from(new Uint8Array(b))
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  }
  return btoa('buzzer:' + s)
}

export const localAdminExists = () => Boolean(localStorage.getItem('buzzer:admin'))

const HOST_EMAIL = 'sujalvende@gmail.com'

export function useAdminAuth() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!isSupabaseConfigured)
  const [localAuthed, setLocalAuthed] = useState(() =>
    isSupabaseConfigured ? false : sessionStorage.getItem('buzzer:session') === '1',
  )

  useEffect(() => {
    if (!supabase) return
    let alive = true
    void supabase.auth.getSession().then(({ data }) => {
      if (!alive) return
      setSession(data.session)
      setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!alive) return
      setSession(nextSession)
      setReady(true)
    })
    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      if (!supabase) return { ok: false, error: 'Supabase not configured' }
      const cleanEmail = email.trim().toLowerCase()
      if (cleanEmail !== HOST_EMAIL) {
        return { ok: false, error: 'Invalid login credentials' }
      }
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      })
      if (error) return { ok: false, error: error.message }
      return { ok: true }
    },
    [],
  )

  const localAuth = useCallback(async (password: string, setup: boolean): Promise<boolean> => {
    const h = await hash(password)
    if (setup) localStorage.setItem('buzzer:admin', h)
    else if (localStorage.getItem('buzzer:admin') !== h) return false
    sessionStorage.setItem('buzzer:session', '1')
    setLocalAuthed(true)
    return true
  }, [])

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut()
      return
    }
    sessionStorage.removeItem('buzzer:session')
    setLocalAuthed(false)
  }, [])

  const isAuthorizedUser = session?.user?.email?.toLowerCase() === HOST_EMAIL

  return {
    ready,
    usingSupabase: isSupabaseConfigured,
    isAdmin: isSupabaseConfigured ? isAuthorizedUser : localAuthed,
    userId: isAuthorizedUser ? (session?.user?.id ?? null) : null,
    userEmail: isAuthorizedUser ? (session?.user?.email ?? null) : null,
    signIn,
    localAuth,
    signOut,
  }
}
