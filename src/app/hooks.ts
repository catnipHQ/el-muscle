import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db, DEFAULT_SETTINGS } from '../db/db'
import type { Plan, Settings } from '../db/models'

export function useSettings(): Settings {
  const s = useLiveQuery(() => db.settings.get('app'), [])
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) }
}

/** undefined = carregando; null = sem perfil */
export function useProfile() {
  return useLiveQuery(async () => (await db.profile.get('me')) ?? null, [])
}

export function useActivePlan(): Plan | undefined | null {
  const p = useLiveQuery(async () => (await db.plans.where('active').equals(1).first()) ?? null, [])
  return p
}

export function useActiveSession() {
  return useLiveQuery(async () => (await db.sessions.where('status').equals('active').first()) ?? null, [])
}

/** Atualiza a cada `ms` — usado em cronômetros (o tempo é sempre calculado pelo relógio real). */
export function useNow(ms = 1000, enabled = true): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!enabled) return
    const id = window.setInterval(() => setNow(Date.now()), ms)
    const onVis = () => setNow(Date.now())
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [ms, enabled])
  return now
}

export function useMediaQuery(q: string): boolean {
  const [m, setM] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches)
  useEffect(() => {
    const mq = matchMedia(q)
    const on = () => setM(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [q])
  return m
}
