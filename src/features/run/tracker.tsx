/**
 * Rastreador de GPS que vive no nível do app: continua gravando enquanto você navega
 * por outras telas. Os pontos são acumulados em memória e salvos no banco a cada poucos segundos.
 *
 * No app Android (Capacitor) o GPS roda num serviço em primeiro plano e os passos vêm do
 * contador de hardware do celular, então tudo continua contando com a tela bloqueada.
 * No navegador, o GPS e o acelerômetro param quando o app sai da tela.
 */
import { useEffect, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { RunKind, RunPoint } from '../../db/models'
import { acceptPoint, nativeStepDelta } from '../../services/run'
import { keepScreenOn } from '../../lib/device'
import { isNative, readNativeSteps, startNativeSteps, stopNativeSteps, watchNativeLocation } from '../../lib/native'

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

export const geoSupported = () => isNative() || (typeof navigator !== 'undefined' && 'geolocation' in navigator)

function geoError(e: GeolocationPositionError): string {
  if (e.code === e.PERMISSION_DENIED) return 'Permissão de localização negada. Libere o GPS nas configurações do navegador.'
  if (e.code === e.POSITION_UNAVAILABLE) return 'Sinal de GPS indisponível. Vá para um local aberto.'
  return 'Procurando sinal de GPS…'
}

function nativeGeoError(code: string | undefined): string {
  if (code === 'NOT_AUTHORIZED') return 'Permissão de localização negada. Libere a localização do El Rise nas configurações do Android.'
  return 'Procurando sinal de GPS…'
}

const GEO_OPTS: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }

/**
 * Liga o GPS (nativo ou do navegador) e entrega cada leitura como ponto do trajeto.
 * `background` mantém o GPS ativo com a tela bloqueada no app nativo.
 */
function watchLocation(background: boolean, onPoint: (pt: RunPoint) => void): () => void {
  const emit = (pt: RunPoint) => {
    setGps({ pos: { lat: pt[0], lng: pt[1], acc: pt[4], t: pt[2] }, error: undefined })
    onPoint(pt)
  }
  if (isNative()) {
    return watchNativeLocation({
      background,
      onLocation: (l) => emit([l.latitude, l.longitude, l.time ?? Date.now(), l.altitude ?? null, Math.round(l.accuracy)]),
      onError: (code) => setGps({ error: nativeGeoError(code) }),
    })
  }
  const id = navigator.geolocation.watchPosition(
    (p) => emit([p.coords.latitude, p.coords.longitude, p.timestamp || Date.now(), p.coords.altitude ?? null, Math.round(p.coords.accuracy)]),
    (e) => setGps({ error: geoError(e) }),
    GEO_OPTS,
  )
  return () => navigator.geolocation.clearWatch(id)
}

/** Liga o GPS só para mostrar a posição e a qualidade do sinal (antes de iniciar). */
export function useGpsPreview(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !geoSupported()) return
    return watchLocation(false, () => {})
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
  const nativeSteps = sensor && !!run?.stepNative

  useEffect(() => {
    if (!active || !geoSupported()) return
    let pending: RunPoint[] = []
    let steps = 0
    let last: RunPoint | undefined
    let stopped = false
    let flushing: Promise<void> | null = null

    // Último ponto já salvo, para filtrar o primeiro ponto novo
    void db.liveRun.get('live').then((r) => {
      const seg = r?.segments[r.segments.length - 1]
      if (seg?.length && !last) last = seg[seg.length - 1]
    })

    const write = async () => {
      const count = nativeSteps ? await readNativeSteps() : null
      if (!pending.length && !steps && count == null) return
      const pts = pending
      const st = steps
      pending = []
      steps = 0
      await db.transaction('rw', db.liveRun, async () => {
        const r = await db.liveRun.get('live')
        if (!r) return
        const segments = r.segments.length ? [...r.segments] : [[]]
        segments[segments.length - 1] = [...segments[segments.length - 1], ...pts]
        const hw = nativeSteps ? nativeStepDelta(r.stepBase, count) : { add: 0, base: r.stepBase }
        await db.liveRun.put({ ...r, segments, steps: r.steps + st + hw.add, stepBase: hw.base })
      })
    }
    // Uma gravação por vez, para a leitura do contador de passos não ser somada duas vezes
    const flush = async () => {
      while (flushing) await flushing
      flushing = write().finally(() => (flushing = null))
      await flushing
    }

    const stopWatch = watchLocation(true, (pt) => {
      if (stopped) return
      if (acceptPoint(last, pt)) {
        pending.push(pt)
        last = pt
        // Em segundo plano o timer pode atrasar: grava também quando acumula pontos
        if (pending.length >= 10) void flush()
      }
    })
    flushRef = flush
    const timer = window.setInterval(() => void flush(), 3000)
    // No app nativo a tela pode apagar: o GPS e os passos seguem no serviço em segundo plano
    const holdScreen = !isNative()
    const onVis = () => {
      if (document.visibilityState === 'hidden') void flush()
      else if (holdScreen) void keepScreenOn(true)
      else void flush()
    }
    document.addEventListener('visibilitychange', onVis)
    if (holdScreen) void keepScreenOn(true)

    if (nativeSteps) void startNativeSteps().then(() => flush())
    const onMotion = sensor && !nativeSteps ? stepDetector(kind, () => steps++) : null
    if (onMotion) window.addEventListener('devicemotion', onMotion)

    return () => {
      stopped = true
      if (flushRef === flush) flushRef = null
      stopWatch()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVis)
      if (onMotion) window.removeEventListener('devicemotion', onMotion)
      void flush().then(() => (nativeSteps ? stopNativeSteps() : undefined))
      if (holdScreen) void keepScreenOn(false)
    }
  }, [active, kind, sensor, nativeSteps])

  return null
}
