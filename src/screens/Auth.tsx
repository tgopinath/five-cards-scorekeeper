import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { repo, isLocal } from '../lib/backend'
import { useApp } from '../state/app'
import { LogoMark, AppBar } from '../components/ui'

export function Welcome() {
  return (
    <div className="welcome">
      <div className="logo"><LogoMark /><span className="word">5 Cards</span></div>
      <p className="tagline">Your scorebook for the card table.<br />{isLocal ? 'Write each round’s scores and the totals add themselves.' : 'Write scores, totals add themselves, everyone sees them live.'}</p>
      <div className="stack">
        <Link className="btn primary block" to="/login?next=/new-game">Create new game</Link>
        <Link className="btn block" to="/login?next=/join">Join a group</Link>
        <Link className="btn ghost block" to="/login">I already have an account</Link>
      </div>
    </div>
  )
}

export function Login() {
  const { setUser, toast } = useApp()
  const nav = useNavigate()
  const loc = useLocation()
  const next = new URLSearchParams(loc.search).get('next') || '/home'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [err, setErr] = useState('')

  const guest = async () => {
    if (!name.trim()) { setErr('Type the name your friends know you by'); return }
    setBusy('guest')
    try { setUser(await repo.signInGuest(name)); nav(next, { replace: true }) } catch (e) { toast((e as Error).message, { tone: 'error' }) } finally { setBusy(null) }
  }
  const mail = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) { setErr('Enter a valid email address'); return }
    setBusy('email')
    try {
      sessionStorage.setItem('5c-next', next)
      const r = await repo.signInEmail(email, name || undefined)
      if (r === 'link-sent') setSent(true)
      else { setUser(r); nav(next, { replace: true }) }
    } catch (e) { toast((e as Error).message, { tone: 'error' }) } finally { setBusy(null) }
  }
  const oauth = async (p: 'google' | 'apple') => {
    setBusy(p)
    try { sessionStorage.setItem('5c-next', next); await repo.signInOAuth(p) } catch (e) { toast((e as Error).message, { tone: 'error' }); setBusy(null) }
  }

  if (sent) return (
    <div className="shell"><AppBar title="Check your email" back />
      <main className="page notab">
        <p className="hand" style={{ fontSize: 28 }}>A sign-in link is on its way to {email}.</p>
        <p className="muted">Open it on this device to continue. You can close this screen.</p>
        <button className="btn ghost" onClick={() => setSent(false)}>Use a different email</button>
      </main>
    </div>
  )

  return (
    <div className="shell"><AppBar title="Sign in" back="/" />
      <main className="page notab" style={{ maxWidth: 440 }}>
        {isLocal && <div className="banner" style={{ marginBottom: 20 }}>Running in <strong>local mode</strong> — data stays on this device and syncs live across tabs. Add Firebase keys to share across phones.</div>}
        <label className="field"><span>Your name</span>
          <input className="input" autoComplete="nickname" placeholder="e.g. Arun" value={name} maxLength={40} onChange={(e) => { setName(e.target.value); setErr('') }} onKeyDown={(e) => e.key === 'Enter' && guest()} />
        </label>
        <button className="btn primary block" disabled={!!busy} onClick={guest}>{busy === 'guest' ? 'Starting…' : 'Continue as guest'}</button>
        <p className="hint">No account needed. You can add an email later to keep your history on every device.</p>

        <div className="divider">or sign in</div>
        <div className="stack">
          {!isLocal && <>
            <button className="btn block" disabled={!!busy} onClick={() => oauth('google')}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.5-2.7c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.7H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.7 14c-.2-.7-.4-1.4-.4-2s.1-1.4.4-2V7.1H2.1a11 11 0 0 0 0 9.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.6l3.1-3.1A11 11 0 0 0 2.1 7.1L5.7 10c.9-2.7 3.4-4.6 6.3-4.6z"/></svg>
              Continue with Google
            </button>
            {import.meta.env.VITE_ENABLE_APPLE === '1' && <button className="btn block" disabled={!!busy} onClick={() => oauth('apple')}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4.1zM13.9 4.9c.7-.9 1.2-2 1.1-3.2-1 0-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.1 1.1.1 2.3-.6 3-1.5z"/></svg>
              Continue with Apple
            </button>}
          </>}
          <label className="field" style={{ margin: 0 }}><span>Email</span>
            <input className="input" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => { setEmail(e.target.value); setErr('') }} onKeyDown={(e) => e.key === 'Enter' && mail()} />
          </label>
          <button className="btn block" disabled={!!busy} onClick={mail}>{busy === 'email' ? 'Sending…' : isLocal ? 'Continue with email' : 'Email me a sign-in link'}</button>
        </div>
        {err && <div className="err">{err}</div>}
      </main>
    </div>
  )
}
