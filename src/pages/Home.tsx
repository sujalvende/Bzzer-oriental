import { Logo } from '../components/ui'
import { go } from '../lib/router'

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-8">
      <Logo />
      <div className="flex flex-1 flex-col justify-center gap-10">
        <div>
          <h1 className="font-mono text-4xl font-bold leading-tight">
            First to buzz<span className="text-emerald-400">.</span>
            <br />
            <span className="text-zinc-500">No setup needed.</span>
          </h1>
          <p className="mt-4 text-zinc-400">A live buzzer for quizzes. Create a room, share the code, start asking.</p>
        </div>
        <div className="flex flex-col gap-3">
          <button onClick={() => go('/admin')} className="group rounded-xl bg-emerald-400 p-5 text-left text-zinc-950 transition-colors hover:bg-emerald-300">
            <div className="font-mono text-xs opacity-70">01 / host</div>
            <div className="mt-1 text-xl font-semibold">Create a Room</div>
          </button>
          <button onClick={() => go('/join')} className="rounded-xl border border-line bg-panel p-5 text-left transition-colors hover:border-sky-400">
            <div className="font-mono text-xs text-sky-400">02 / player</div>
            <div className="mt-1 text-xl font-semibold">Join a Room</div>
          </button>
        </div>
      </div>
    </main>
  )
}
