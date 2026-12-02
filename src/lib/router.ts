import { useEffect, useState } from 'react'
const get = () => location.hash.slice(1) || '/'
export function useRoute() {
  const [h, setH] = useState(get)
  useEffect(() => {
    const f = () => setH(get())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return h
}
export const go = (p: string) => { location.hash = p }
