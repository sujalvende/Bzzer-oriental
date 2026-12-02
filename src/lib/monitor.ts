import { useEffect, useRef } from 'react'
import type { Signal } from './store'

/** Browser-side activity signals. These are indicators only; the admin decides. */
export function useMonitor(enabled: boolean, send: (s: Signal) => void) {
  const ref = useRef(send)
  ref.current = send
  useEffect(() => {
    if (!enabled) return
    const emit = (s: Signal) => ref.current(s)
    let wasFs = !!document.fullscreenElement
    let t: number
    const vis = () => emit(document.hidden ? 'tab_hidden' : 'back')
    const blur = () => { t = window.setTimeout(() => { if (!document.hidden && !document.hasFocus()) emit('window_blur') }, 400) }
    const focus = () => window.clearTimeout(t)
    const fs = () => { if (wasFs && !document.fullscreenElement) emit('fullscreen_exit'); wasFs = !!document.fullscreenElement }
    const off = () => emit('offline')
    const on = () => emit('online')
    if (!navigator.onLine) emit('offline')
    document.addEventListener('visibilitychange', vis)
    window.addEventListener('blur', blur)
    window.addEventListener('focus', focus)
    document.addEventListener('fullscreenchange', fs)
    window.addEventListener('offline', off)
    window.addEventListener('online', on)
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('visibilitychange', vis)
      window.removeEventListener('blur', blur)
      window.removeEventListener('focus', focus)
      document.removeEventListener('fullscreenchange', fs)
      window.removeEventListener('offline', off)
      window.removeEventListener('online', on)
    }
  }, [enabled])
}
