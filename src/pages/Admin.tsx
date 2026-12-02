import { useState } from 'react'
import { Btn, Label, Logo, inputCls } from '../components/ui'
import { go } from '../lib/router'
import { createRoom, deleteRoom, localAdminExists, useAdminAuth, useRooms } from '../lib/store'
import type { Mode } from '../lib/store'

function Login({ auth }: { auth: ReturnType<typeof useAdminAuth> }) {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  if (!auth.usingSupabase) {
    const setup = !localAdminExists()
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-8">
        <button className="self-start" onClick={() => go('/')}><Logo /></button>
        <form
          className="flex flex-1 flex-col justify-center gap-4"
          onSubmit={async (e) => {
            e.preventDefault()
            if (setup && pw.length < 4) return setErr('Use at least 4 characters')
            setBusy(true)
            const ok = await auth.localAuth(pw, setup)
            setBusy(false)
            if (!ok) setErr('Wrong password')
          }}
        >
          <Label>admin · local mode</Label>
          <h1 className="font-mono text-2xl font-bold">{setup ? 'Set an admin password' : 'Admin login'}</h1>
          <input
            type="password"
            autoFocus
            value={pw}
            onChange={(e) => { setPw(e.target.value); setErr('') }}
            className={inputCls}
            placeholder="Password"
          />
          {err && <p className="text-sm text-red-400">{err}</p>}
          <Btn variant="primary" type="submit" disabled={busy} className="py-3.5 text-base">
            {setup ? 'Save and continue' : 'Log in'}
          </Btn>
          <p className="text-xs text-zinc-500">
            Running with localStorage fallback. Add <code className="text-zinc-300">VITE_SUPABASE_URL</code> and{' '}
            <code className="text-zinc-300">VITE_SUPABASE_ANON_KEY</code> in <code className="text-zinc-300">.env</code> to connect Supabase.
          </p>
        </form>
      </main>
    )
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-8">
      <button className="self-start" onClick={() => go('/')}><Logo /></button>
      <form
        className="flex flex-1 flex-col justify-center gap-4"
        onSubmit={async (e) => {
          e.preventDefault()
          setErr('')
          if (!email.trim()) return setErr('Enter your email')
          if (!pw) return setErr('Enter your password')
          setBusy(true)
          const res = await auth.signIn(email, pw)
          setBusy(false)
          if (!res.ok) setErr(res.error ?? 'Authentication failed')
        }}
      >
        <Label>admin · host login</Label>
        <h1 className="font-mono text-2xl font-bold">Admin login</h1>
        <input
          type="email"
          autoFocus
          value={email}
          onChange={(e) => { setEmail(e.target.value); setErr('') }}
          className={inputCls}
          placeholder="Host email"
        />
        <input
          type="password"
          value={pw}
          onChange={(e) => { setPw(e.target.value); setErr('') }}
          className={inputCls}
          placeholder="Password"
        />
        {err && <p className="text-sm text-red-400">{err}</p>}
        <Btn variant="primary" type="submit" disabled={busy} className="py-3.5 text-base">
          {busy ? 'Signing in...' : 'Log in'}
        </Btn>
      </form>
    </main>
  )
}

export default function Admin() {
  const auth = useAdminAuth()
  const [name, setName] = useState('')
  const [mode, setMode] = useState<Mode>('individual')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const { rooms, loading, error } = useRooms(auth.isAdmin ? auth.userId : null)

  if (!auth.ready) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-6 text-sm text-zinc-400">
        Checking session...
      </main>
    )
  }

  if (!auth.isAdmin) return <Login auth={auth} />

  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-5 py-6">
      <header className="flex items-center justify-between gap-4">
        <button onClick={() => go('/')}><Logo /></button>
        <div className="flex items-center gap-3">
          {auth.userEmail && <span className="hidden font-mono text-xs text-zinc-500 sm:inline">{auth.userEmail}</span>}
          <button className="text-sm text-zinc-400 hover:text-zinc-200" onClick={() => void auth.signOut()}>
            Log out
          </button>
        </div>
      </header>

      <form
        className="mt-8 flex flex-col gap-3 rounded-xl border border-line bg-panel p-5"
        onSubmit={async (e) => {
          e.preventDefault()
          setErr('')
          setBusy(true)
          try {
            const code = await createRoom(name, mode)
            go('/admin/' + code)
          } catch (ex) {
            setErr(ex instanceof Error ? ex.message : 'Failed to create room')
          } finally {
            setBusy(false)
          }
        }}
      >
        <Label>New room</Label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputCls}
          placeholder="Room name (optional)"
        />
        <div className="grid grid-cols-2 gap-2">
          {(['individual', 'team'] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-lg border px-3 py-2.5 text-sm font-medium capitalize ${
                mode === m ? 'border-emerald-400 bg-emerald-400/10 text-emerald-300' : 'border-line text-zinc-400'
              }`}
            >
              {m} mode
            </button>
          ))}
        </div>
        {err && <p className="text-sm text-red-400">{err}</p>}
        <Btn variant="primary" type="submit" disabled={busy}>
          {busy ? 'Creating...' : 'Create room'}
        </Btn>
      </form>

      <section className="mt-8">
        <Label>Your rooms · {rooms.length}</Label>
        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
        <ul className="mt-2 divide-y divide-line">
          {loading && <li className="py-6 text-sm text-zinc-500">Loading rooms...</li>}
          {!loading && rooms.length === 0 && <li className="py-6 text-sm text-zinc-500">No rooms yet.</li>}
          {rooms.map((r) => (
            <li key={r.code} className="flex items-center gap-3 py-3">
              <button className="flex flex-1 items-center gap-4 text-left" onClick={() => go('/admin/' + r.code)}>
                <span className="font-mono text-2xl font-bold text-emerald-400">{r.code}</span>
                <span className="text-sm">
                  <span className="block">{r.name}</span>
                  <span className="text-zinc-500">
                    {r.mode} · {Object.values(r.participants).filter((p) => !p.removed).length} joined · {r.status}
                  </span>
                </span>
              </button>
              <Btn
                variant="danger"
                className="!py-1.5"
                onClick={async () => {
                  if (!confirm(`Delete room ${r.code}?`)) return
                  try {
                    await deleteRoom(r.code)
                  } catch (ex) {
                    setErr(ex instanceof Error ? ex.message : 'Failed to delete room')
                  }
                }}
              >
                Delete
              </Btn>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
