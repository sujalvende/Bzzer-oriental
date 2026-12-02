import { useState } from 'react'
import { Btn, Logo, inputCls } from '../components/ui'
import { go } from '../lib/router'
import { roomExists } from '../lib/store'

export default function JoinPage() {
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    setErr('')
    setBusy(true)
    try {
      const ok = await roomExists(c)
      if (!ok) return setErr('No room with that code')
      go('/r/' + c)
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Unable to check room')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-8">
      <button className="self-start" onClick={() => go('/')}><Logo /></button>
      <form onSubmit={submit} className="flex flex-1 flex-col justify-center gap-4">
        <h1 className="font-mono text-2xl font-bold">Enter room code</h1>
        <input
          autoFocus value={code} maxLength={4} autoCapitalize="characters" autoComplete="off" placeholder="ABCD"
          onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr('') }}
          className={`${inputCls} text-center font-mono text-4xl font-bold uppercase tracking-[0.4em]`}
        />
        {err && <p className="text-sm text-red-400">{err}</p>}
        <Btn variant="primary" type="submit" disabled={code.length < 4 || busy} className="py-3.5 text-base">
          {busy ? 'Checking...' : 'Continue'}
        </Btn>
      </form>
    </main>
  )
}
