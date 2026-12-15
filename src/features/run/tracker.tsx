/**
 * Rastreador de GPS que vive no nível do app: continua gravando enquanto você navega
 * por outras telas. Os pontos são acumulados em memória e salvos no banco a cada poucos segundos.
 */
import { useEffect, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { RunKind, RunPoint } from '../../db/models'
import { acceptPoint } from '../../services/run'
import { keepScreenOn } from '../../lib/device'

// ---------------------------------------------------------------- Estado do GPS (posição ao vivo)
export interface GpsState {
  pos?: { lat: number; lng: number; acc: number; t: number }
  error?: string
}
let gps: GpsState = {}
const subs = new Set<() => void>()
function setGps(p: Partial<GpsState>) {
  gps = { ...gps, ...p }
  subs.forEach((f) => f())
}
export function useGps(): GpsState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => gps,
  )
}

export const geoSupported = () => typeof navigator !== 'undefined' && 'geolocation' in navigator

function geoError(e: GeolocationPositionError): string {
  if (e.code === e.PERMISSION_DENIED) return 'Permissão de localização negada. Libere o GPS nas configurações do navegador.'
  if (e.code === e.POSITION_UNAVAILABLE) return 'Sinal de GPS indisponível. Vá para um local aberto.'
  return 'Procurando sinal de GPS…'
}

const GEO_OPTS: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }

/** Liga o GPS só para mostrar a posição e a qualidade do sinal (antes de iniciar). */
export function useGpsPreview(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !geoSupported()) return
    const id = navigator.geolocation.watchPosition(
      (p) => setGps({ pos: { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: p.timestamp }, error: undefined }),
      (e) => setGps({ error: geoError(e) }),
      GEO_OPTS,
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [enabled])
}

// ---------------------------------------------------------------- Contador de passos (acelerômetro)
type MotionPermission = { requestPermission?: () => Promise<'granted' | 'denied'> }

/** Pede acesso ao acelerômetro (exigido no iOS, precisa ser chamado num toque). */
export async function requestMotion(): Promise<boolean> {
  if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return false
  const DME = window.DeviceMotionEvent as unknown as MotionPermission
  if (typeof DME.requestPermission === 'function') {
    try {
      return (await DME.requestPermission()) === 'granted'
    } catch {
      return false
    }
  }
  // Android/Chrome: só sabemos se funciona quando chegar um evento; assumimos que sim
  return /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)
}

function stepDetector(kind: RunKind, onStep: () => void) {
  let fast = 9.8
  let slow = 9.8
  let above = false
  let lastStep = 0
  const minGap = kind === 'run' ? 240 : 300
  const threshold = kind === 'run' ? 1.6 : 1.1
  return (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity
    if (!a || a.x == null || a.y == null || a.z == null) return
    const m = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z)
    fast += (m - fast) * 0.25
    slow += (m - slow) * 0.02
    const now = performance.now()
    if (!above && fast > slow + threshold) {
      above = true
      if (now - lastStep > minGap) {
        lastStep = now
        onStep()
      }
    } else if (above && fast < slow) above = false
  }
}

// ---------------------------------------------------------------- Componente rastreador
let flushRef: (() => Promise<void>) | null = null
/** Salva imediatamente os pontos ainda em memória (antes de pausar/finalizar). */
export async function flushTracker(): Promise<void> {
  await flushRef?.()
}

export function RunTracker() {
  const run = useLiveQuery(() => db.liveRun.get('live'), [])
  const active = !!run && !run.paused
  const kind = run?.kind ?? 'run'
  const sensor = !!run?.stepSensor

  useEffect(() => {
    if (!active || !geoSupported()) return
    let pending: RunPoint[] = []
    let steps = 0
    let last: RunPoint | undefined
    let stopped = false

    // Último ponto já salvo, para filtrar o primeiro ponto novo
    void db.liveRun.get('live').then((r) => {
      const seg = r?.segments[r.segments.length - 1]
      if (seg?.length && !last) last = seg[seg.length - 1]
    })

    const flush = async () => {
      if (!pending.length && !steps) return
      const pts = pending
      const st = steps
      pending = []
      steps = 0
      await db.transaction('rw', db.liveRun, async () => {
        const r = await db.liveRun.get('live')
        if (!r) return
        const segments = r.segments.length ? [...r.segments] : [[]]
        segments[segments.length - 1] = [...segments[segments.length - 1], ...pts]
        await db.liveRun.put({ ...r, segments, steps: r.steps + st })
      })
    }

    const watch = navigator.geolocation.watchPosition(
      (p) => {
        if (stopped) return
        const pt: RunPoint = [p.coords.latitude, p.coords.longitude, p.timestamp || Date.now(), p.coords.altitude ?? null, Math.round(p.coords.accuracy)]
        setGps({ pos: { lat: pt[0], lng: pt[1], acc: p.coords.accuracy, t: pt[2] }, error: undefined })
        if (acceptPoint(last, pt)) {
          pending.push(pt)
          last = pt
        }
      },
      (e) => setGps({ error: geoError(e) }),
      GEO_OPTS,
    )
    flushRef = flush
    const timer = window.setInterval(() => void flush(), 3000)
    const onVis = () => {
      if (document.visibilityState === 'hidden') void flush()
      else void keepScreenOn(true)
    }
    document.addEventListener('visibilitychange', onVis)
    void keepScreenOn(true)

    const onMotion = sensor ? stepDetector(kind, () => steps++) : null
    if (onMotion) window.addEventListener('devicemotion', onMotion)

    return () => {
      stopped = true
      if (flushRef === flush) flushRef = null
      navigator.geolocation.clearWatch(watch)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVis)
      if (onMotion) window.removeEventListener('devicemotion', onMotion)
      void flush()
      void keepScreenOn(false)
    }
  }, [active, kind, sensor])

  return null
}
