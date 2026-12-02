import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { StatusKey } from '../lib/store'

const variants = {
  primary: 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300 disabled:bg-zinc-800 disabled:text-zinc-500',
  outline: 'border border-line text-zinc-200 hover:border-zinc-500 disabled:text-zinc-600 disabled:border-line/60',
  danger: 'border border-red-500/40 text-red-300 hover:bg-red-500/10 disabled:text-zinc-600 disabled:border-line/60',
  warn: 'border border-amber-400/40 text-amber-300 hover:bg-amber-400/10 disabled:text-zinc-600 disabled:border-line/60',
  blue: 'bg-sky-400 text-zinc-950 hover:bg-sky-300 disabled:bg-zinc-800 disabled:text-zinc-500',
}
export function Btn({ variant = 'outline', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return <button {...p} className={`rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${variants[variant]} ${className}`} />
}
export const Logo = () => (
  <span className="font-mono text-lg font-bold tracking-tight">
    <span className="text-emerald-400">&gt;</span> buzz<span className="text-sky-400">_</span>
  </span>
)
const dots: Record<StatusKey, string> = {
  active: 'bg-emerald-400', suspicious: 'bg-amber-400', disconnected: 'bg-red-500', removed: 'bg-zinc-500',
}
export const Dot = ({ s }: { s: StatusKey }) => <span className={`inline-block size-2.5 shrink-0 rounded-full ${dots[s]}`} />
export const Label = ({ children }: { children: ReactNode }) => (
  <div className="font-mono text-xs uppercase tracking-widest text-zinc-500">{children}</div>
)
export const inputCls = 'w-full rounded-lg border border-line bg-panel px-4 py-3 text-base outline-none focus:border-emerald-400'
