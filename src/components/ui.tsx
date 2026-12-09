import { useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useApp } from '../state/app'

const paths: Record<string, string> = {
  back: 'M15 18l-6-6 6-6',
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  groups: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM22 19v-1a4 4 0 0 0-3-3.87M16 4.13a3 3 0 0 1 0 5.75',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  plus: 'M12 5v14M5 12h14',
  more: 'M12 6h.01M12 12h.01M12 18h.01',
  chev: 'M9 6l6 6-6 6',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  share: 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v14',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  check: 'M20 6L9 17l-5-5',
  x: 'M18 6L6 18M6 6l12 12',
  up: 'M18 15l-6-6-6 6',
  down: 'M6 9l6 6 6-6',
  flag: 'M4 22V4M4 4h13l-2 4 2 4H4',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3',
  image: 'M3 3h18v18H3zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
  qr: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM18 18h3v3h-3z',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  pencil: 'M17 3l4 4L8 20H4v-4z',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  copygame: 'M8 8h12v12H8zM4 16V4h12',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  stats: 'M3 3v18h18M7 15l4-4 3 3 5-6',
}

export function Icon({ name, size = 22, stroke = 2 }: { name: keyof typeof paths | string; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name] ?? ''} />
    </svg>
  )
}

export function LogoMark({ size = 56 }: { size?: number }) {
  // five fanned index cards, notebook-sketch style
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {[-28, -14, 0, 14, 28].map((a, i) => (
        <g key={a} transform={`rotate(${a} 32 52)`}>
          {/* inner group lets the welcome screen fan the cards open (CSS only, see .fan) */}
          <g className="fan" style={{ ['--fan' as string]: `${-a}deg`, ['--i' as string]: i }}>
            <rect x="22" y="10" width="20" height="30" rx="3" fill={i === 4 ? 'var(--accent)' : 'var(--paper)'} stroke="var(--ink)" strokeWidth="2" />
            {i === 4 && <text x="32" y="31" textAnchor="middle" fontFamily="Caveat, cursive" fontWeight="700" fontSize="16" fill="var(--accent-ink)">5</text>}
          </g>
        </g>
      ))}
    </svg>
  )
}

export function AppBar({ title, sub, back, actions }: { title: ReactNode; sub?: ReactNode; back?: boolean | string; actions?: ReactNode }) {
  const nav = useNavigate()
  return (
    <header className="appbar">
      {back && (
        <button className="icon-btn" aria-label="Back" onClick={() => (typeof back === 'string' ? nav(back) : window.history.length > 1 ? nav(-1) : nav('/home'))}>
          <Icon name="back" />
        </button>
      )}
      <h1 style={back ? undefined : { marginLeft: 8 }}>
        {title}
        {sub && <span className="sub">{sub}</span>}
      </h1>
      {actions}
    </header>
  )
}

export function TabBar() {
  const { unread } = useApp()
  const tabs = [
    { to: '/home', icon: 'home', label: 'Home' },
    { to: '/groups', icon: 'groups', label: 'Groups' },
    { to: '/history', icon: 'history', label: 'History' },
    { to: '/notifications', icon: 'bell', label: 'Alerts', badge: unread },
    { to: '/profile', icon: 'user', label: 'Me' },
  ]
  return (
    <nav className="tabbar" aria-label="Main">
      {tabs.map((t) => (
        <NavLink key={t.to} to={t.to} className={({ isActive }) => (isActive ? 'active' : '')}>
          <Icon name={t.icon} />
          {t.label}
          {!!t.badge && <span className="dot">{t.badge > 9 ? '9+' : t.badge}</span>}
        </NavLink>
      ))}
    </nav>
  )
}

export function Shell({ children, tabs = true }: { children: ReactNode; tabs?: boolean }) {
  return (
    <div className={`shell ${tabs ? 'has-tabs' : ''}`}>
      {children}
      {tabs && <TabBar />}
    </div>
  )
}

export function BottomSheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    // Android back button / browser back closes the sheet
    history.pushState({ sheet: true }, '')
    const pop = () => onClose()
    window.addEventListener('popstate', pop)
    return () => {
      window.removeEventListener('keydown', k)
      window.removeEventListener('popstate', pop)
      if (history.state?.sheet) history.back()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  if (!open) return null
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="bsheet" role="dialog" aria-modal="true" aria-label={label}>{children}</div>
    </>
  )
}

export interface MenuItem { label: string; icon?: string; onClick: () => void; danger?: boolean; hidden?: boolean; divider?: boolean }
export function MenuButton({ items, label = 'More' }: { items: MenuItem[]; label?: string }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const ref = useRef<HTMLButtonElement>(null)
  const visible = items.filter((i) => !i.hidden)
  return (
    <>
      <button ref={ref} className="icon-btn" aria-label={label} aria-haspopup="menu" onClick={() => {
        const r = ref.current!.getBoundingClientRect()
        setPos({ x: Math.max(8, r.right - 240), y: r.bottom + 4 })
      }}>
        <Icon name="more" />
      </button>
      {pos && (
        <>
          <div className="scrim" style={{ background: 'transparent' }} onClick={() => setPos(null)} />
          <div className="menu" role="menu" style={{ left: pos.x, top: pos.y, width: 240 }}>
            {visible.map((i, n) => (
              <div key={n}>
                {i.divider && <hr />}
                <button role="menuitem" className={i.danger ? 'danger' : ''} onClick={() => { setPos(null); i.onClick() }}>
                  {i.icon && <Icon name={i.icon} size={18} />} {i.label}
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        <rect x="14" y="8" width="36" height="48" rx="3" fill="var(--sheet)" stroke="var(--ink-3)" strokeWidth="2" />
        {[20, 28, 36, 44].map((y) => <line key={y} x1="20" x2="44" y1={y} y2={y} stroke="var(--rule)" strokeWidth="2" />)}
        <line x1="22" x2="22" y1="8" y2="56" stroke="var(--margin)" strokeWidth="1.5" />
        <path d="M44 40l10-10 4 4-10 10h-4z" fill="var(--pencil)" stroke="var(--ink)" strokeWidth="1.5" />
      </svg>
      <span className="hand">{title}</span>
      {children && <div className="small">{children}</div>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  )
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return <div aria-busy="true">{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" />)}</div>
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span />
    </label>
  )
}

export function Avatar({ name }: { name: string }) {
  const i = name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?'
  return <span className="avatar" aria-hidden="true">{i}</span>
}

export const roleLabel: Record<string, string> = { owner: 'Owner', admin: 'Admin', scorekeeper: 'Scorekeeper', viewer: 'Viewer', pending: 'Pending approval' }

export function Confirm({ open, title, body, confirm = 'Confirm', danger, onConfirm, onClose }: { open: boolean; title: string; body?: ReactNode; confirm?: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <BottomSheet open={open} onClose={onClose} label={title}>
      <h3>{title}</h3>
      {body && <p className="muted" style={{ marginTop: 0 }}>{body}</p>}
      <div className="stack">
        <button className={`btn block ${danger ? 'danger' : 'primary'}`} onClick={() => { onConfirm(); onClose() }}>{confirm}</button>
        <button className="btn block ghost" onClick={onClose}>Cancel</button>
      </div>
    </BottomSheet>
  )
}
