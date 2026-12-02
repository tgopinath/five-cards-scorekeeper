import { useEffect } from 'react'

/** Keeps the screen awake while a live game is open (where the browser supports it). */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let dead = false
    const req = async () => {
      try { lock = await navigator.wakeLock.request('screen'); if (dead) lock.release() } catch { /* denied / unsupported */ }
    }
    const vis = () => { if (document.visibilityState === 'visible') req() }
    req()
    document.addEventListener('visibilitychange', vis)
    return () => { dead = true; document.removeEventListener('visibilitychange', vis); lock?.release().catch(() => {}) }
  }, [on])
}
