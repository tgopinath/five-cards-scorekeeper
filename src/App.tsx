import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AppProvider, useApp } from './state/app'
import { Login, Welcome } from './screens/Auth'
import { Groups, Home } from './screens/Home'
import { CreateGroup, GroupDashboard, GroupMembers, GroupSettings, JoinGroup } from './screens/Groups'
import { NewGame } from './screens/NewGame'
import { GameScreen } from './screens/Game'
import { Summary } from './screens/Summary'
import { History, Notifications, Profile, Settings } from './screens/Misc'
import { LogoMark } from './components/ui'

function Private({ children }: { children: ReactNode }) {
  const { user, ready } = useApp()
  const loc = useLocation()
  if (!ready) return <div className="welcome" style={{ alignItems: 'center' }}><LogoMark /></div>
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  return <>{children}</>
}

function Root() {
  const { user, ready } = useApp()
  if (!ready) return null
  return user ? <Navigate to="/home" replace /> : <Welcome />
}

/** After an OAuth / magic-link redirect, continue where the user was heading. */
function ResumeAfterAuth() {
  const { user } = useApp()
  const nav = useNavigate()
  useEffect(() => {
    const next = sessionStorage.getItem('5c-next')
    if (user && next) { sessionStorage.removeItem('5c-next'); nav(next, { replace: true }) }
  }, [user, nav])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <ResumeAfterAuth />
        <Routes>
          <Route path="/" element={<Root />} />
          <Route path="/login" element={<Login />} />
          <Route path="/home" element={<Private><Home /></Private>} />
          <Route path="/groups" element={<Private><Groups /></Private>} />
          <Route path="/groups/new" element={<Private><CreateGroup /></Private>} />
          <Route path="/join" element={<Private><JoinGroup /></Private>} />
          <Route path="/join/:code" element={<Private><JoinGroup /></Private>} />
          <Route path="/g/:id" element={<Private><GroupDashboard /></Private>} />
          <Route path="/g/:id/members" element={<Private><GroupMembers /></Private>} />
          <Route path="/g/:id/settings" element={<Private><GroupSettings /></Private>} />
          <Route path="/new-game" element={<Private><NewGame /></Private>} />
          <Route path="/game/:id" element={<Private><GameScreen /></Private>} />
          <Route path="/game/:id/summary" element={<Private><Summary /></Private>} />
          <Route path="/history" element={<Private><History /></Private>} />
          <Route path="/notifications" element={<Private><Notifications /></Private>} />
          <Route path="/profile" element={<Private><Profile /></Private>} />
          <Route path="/settings" element={<Private><Settings /></Private>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppProvider>
    </BrowserRouter>
  )
}
