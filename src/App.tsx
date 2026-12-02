import { useRoute } from './lib/router'
import Home from './pages/Home'
import JoinPage from './pages/JoinPage'
import Student from './pages/Student'
import Admin from './pages/Admin'
import AdminRoom from './pages/AdminRoom'

export default function App() {
  const route = useRoute()
  const [, a, b] = route.split('/')
  if (a === 'join') return <JoinPage />
  if (a === 'r' && b) return <Student code={b.toUpperCase()} />
  if (a === 'admin' && b) return <AdminRoom code={b.toUpperCase()} />
  if (a === 'admin') return <Admin />
  return <Home />
}
