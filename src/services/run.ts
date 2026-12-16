/**
 * Corrida e caminhada com GPS (estilo app de corrida): cálculo de distância, ritmo,
 * parciais por km, ganho de elevação, passos e gravação do trajeto.
 */
import { db, getSettings } from '../db/db'
import type { CardioEntry, LiveRun, RunKind, RunPoint } from '../db/models'
import { estimateKcal } from '../data/cardio'
import { isoDate } from '../lib/dates'
import { uid } from '../lib/id'
import { checkAchievements } from './gamification'

export const RUN_LABEL: Record<RunKind, string> = { run: 'Corrida', walk: 'Caminhada' }

/** Precisão mínima aceita (m): pontos piores que isso são descartados. */
export const MAX_ACCURACY_M = 35
/** Distância mínima entre pontos (m) para filtrar o "tremor" do GPS parado. */
const MIN_STEP_M = 3
/** Velocidade máxima plausível (m/s) — acima disso é salto de GPS. */
const MAX_SPEED_MS = 11

const R = 6371000
const rad = (d: number) => (d * Math.PI) / 180

/** Distância em metros entre dois pontos (haversine). */
export function haversine(a: [number, number], b: [number, number]): number {
  const dLat = rad(b[0] - a[0])
  const dLng = rad(b[1] - a[1])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Decide se um ponto novo entra no trajeto (descarta imprecisos, parados e saltos). */
export function acceptPoint(last: RunPoint | undefined, p: RunPoint): boolean {
  if (p[4] > MAX_ACCURACY_M) return false
  if (!last) return true
  const d = haversine([last[0], last[1]], [p[0], p[1]])
  if (d < MIN_STEP_M) return false
  const dt = (p[2] - last[2]) / 1000
  if (dt > 0 && d / dt > MAX_SPEED_MS) return false
  return true
}

export function segmentMeters(seg: RunPoint[]): number {
  let m = 0
  for (let i = 1; i < seg.length; i++) m += haversine([seg[i - 1][0], seg[i - 1][1]], [seg[i][0], seg[i][1]])
  return m
}

export function totalMeters(segments: RunPoint[][]): number {
  return segments.reduce((a, s) => a + segmentMeters(s), 0)
}

/** Tempo decorrido sem pausas (ms). */
export function liveElapsedMs(r: Pick<LiveRun, 'startedAt' | 'paused' | 'pausedAt' | 'pausedMs'>, now = Date.now()): number {
  const end = r.paused && r.pausedAt ? r.pausedAt : now
  return Math.max(0, end - r.startedAt - r.pausedMs)
}

/** Ganho de elevação (m) com histerese para ignorar o ruído da altitude do GPS. */
export function elevationGain(segments: RunPoint[][], threshold = 3): number {
  let gain = 0
  for (const seg of segments) {
    let base: number | null = null
    for (const p of seg) {
      const alt = p[3]
      if (alt == null) continue
      if (base == null) base = alt
      else if (alt - base >= threshold) {
        gain += alt - base
        base = alt
      } else if (base - alt >= threshold) base = alt
    }
  }
  return Math.round(gain)
}

/**
 * Tempo de cada km completo (s), a partir do tempo em movimento (pausas não contam).
 * Interpola o instante exato em que cada km foi cruzado.
 */
export function kmSplits(segments: RunPoint[][]): number[] {
  const splits: number[] = []
  let dist = 0
  let moving = 0
  let lastMark = 0
  for (const seg of segments) {
    for (let i = 1; i < seg.length; i++) {
      const d = haversine([seg[i - 1][0], seg[i - 1][1]], [seg[i][0], seg[i][1]])
      const dt = (seg[i][2] - seg[i - 1][2]) / 1000
      while (d > 0 && dist + d >= (splits.length + 1) * 1000) {
        const frac = ((splits.length + 1) * 1000 - dist) / d
        const at = moving + dt * frac
        splits.push(at - lastMark)
        lastMark = at
        if (splits.length > 500) return splits
      }
      dist += d
      moving += dt
    }
  }
  return splits
}

/** Ritmo atual (s/km) pelos últimos `windowSec` segundos do trecho atual. */
export function currentPace(segments: RunPoint[][], windowSec = 30): number | null {
  const seg = segments[segments.length - 1]
  if (!seg || seg.length < 2) return null
  const last = seg[seg.length - 1]
  let i = seg.length - 1
  while (i > 0 && (last[2] - seg[i - 1][2]) / 1000 <= windowSec) i--
  const part = seg.slice(i)
  const m = segmentMeters(part)
  const s = (last[2] - part[0][2]) / 1000
  if (m < 15 || s < 5) return null
  return s / (m / 1000)
}

/** "5:32" (min:s por km) */
export function fmtPace(secPerKm: number | null | undefined): string {
  if (!secPerKm || !Number.isFinite(secPerKm) || secPerKm > 3600) return '--:--'
  const s = Math.round(secPerKm)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function fmtKm(m: number, digits = 2): string {
  return (m / 1000).toFixed(digits).replace('.', ',')
}

/** MET pela velocidade (equações metabólicas do ACSM para terreno plano). */
export function runMet(kind: RunKind, kmh: number): number {
  if (kmh <= 0) return kind === 'run' ? 7 : 3
  // Acima de ~8 km/h quase todo mundo está correndo, mesmo que tenha escolhido "caminhada"
  if (kind === 'run' || kmh > 8) return Math.max(6, 1 + 0.9526 * kmh)
  return Math.max(2.5, 1 + 0.4763 * kmh)
}

/** Passos estimados pela distância e altura (passada ≈ 41% da altura caminhando, 65% correndo). */
export function estimateSteps(kind: RunKind, meters: number, heightCm: number): number {
  const stride = (heightCm || 170) / 100 * (kind === 'run' ? 0.65 : 0.415)
  return Math.round(meters / stride)
}

/**
 * Soma os passos do contador de hardware desde a última leitura (`base`).
 * O contador zera quando o celular reinicia: nesse caso o valor atual inteiro é novo.
 */
export function nativeStepDelta(base: number | undefined, count: number | null): { add: number; base: number | undefined } {
  if (count == null) return { add: 0, base }
  if (base == null) return { add: 0, base: count }
  return { add: count >= base ? count - base : count, base: count }
}

// ---------------------------------------------------------------- Corrida em andamento
export async function getLiveRun(): Promise<LiveRun | undefined> {
  return db.liveRun.get('live')
}

export async function startRun(kind: RunKind, stepSensor: boolean, stepNative = false): Promise<LiveRun> {
  const existing = await getLiveRun()
  if (existing) return existing
  const run: LiveRun = { id: 'live', kind, startedAt: Date.now(), paused: false, pausedMs: 0, segments: [[]], steps: 0, stepSensor, stepNative: stepNative || undefined }
  await db.liveRun.put(run)
  return run
}

export async function pauseRun(paused: boolean): Promise<void> {
  await db.transaction('rw', db.liveRun, async () => {
    const r = await db.liveRun.get('live')
    if (!r || r.paused === paused) return
    const now = Date.now()
    // stepBase zera nas duas direções: passos dados durante a pausa não contam
    if (paused) await db.liveRun.put({ ...r, paused: true, pausedAt: now, stepBase: undefined })
    else {
      const segs = r.segments[r.segments.length - 1]?.length ? [...r.segments, []] : r.segments
      await db.liveRun.put({ ...r, paused: false, pausedAt: undefined, pausedMs: r.pausedMs + (now - (r.pausedAt ?? now)), segments: segs, stepBase: undefined })
    }
  })
}

export async function discardRun(): Promise<void> {
  await db.liveRun.delete('live')
}

/** Salva a atividade como registro de cardio (com trajeto) e encerra a corrida em andamento. */
export async function finishRun(opts: { weightKg: number; heightCm: number; title?: string; notes?: string }): Promise<CardioEntry | null> {
  const r = await getLiveRun()
  if (!r) return null
  const end = r.paused && r.pausedAt ? r.pausedAt : Date.now()
  const elapsedSec = Math.max(1, (end - r.startedAt - r.pausedMs) / 1000)
  const segments = r.segments.filter((s) => s.length > 0)
  const meters = totalMeters(segments)
  const movingSec = segments.reduce((a, s) => a + (s.length > 1 ? (s[s.length - 1][2] - s[0][2]) / 1000 : 0), 0)
  const timeSec = Math.max(movingSec, 1)
  const kmh = meters > 0 ? meters / 1000 / (timeSec / 3600) : 0
  // Minutos = tempo em movimento (como nos apps de corrida); sem GPS suficiente, usa o tempo decorrido
  const minutes = (movingSec > 30 ? Math.min(movingSec, elapsedSec + 5) : elapsedSec) / 60
  const met = runMet(r.kind, kmh)
  const steps = r.stepSensor && r.steps > 0 ? r.steps : estimateSteps(r.kind, meters, opts.heightCm)
  const settings = await getSettings()
  const intensity = met >= 9 ? 'vigorosa' : met >= 4.5 ? 'moderada' : 'leve'
  const entry: CardioEntry = {
    id: uid('car'),
    date: isoDate(new Date(r.startedAt)),
    startedAt: r.startedAt,
    kind: r.kind,
    minutes: Math.round(minutes * 10) / 10,
    intensity,
    distanceKm: Math.round(meters) / 1000,
    speedKmh: Math.round(kmh * 10) / 10,
    kcalEstimate: estimateKcal(met, opts.weightKg, minutes),
    gps: true,
    title: opts.title,
    notes: opts.notes,
    route: segments,
    movingSec: Math.round(movingSec),
    steps,
    elevGainM: elevationGain(segments),
    splits: kmSplits(segments).map((s) => Math.round(s)),
    demo: settings.demo || undefined,
  }
  await db.transaction('rw', db.cardio, db.liveRun, async () => {
    await db.cardio.put(entry)
    await db.liveRun.delete('live')
  })
  await checkAchievements(settings.weeklyGoalSessions ?? 3, settings.demo)
  return entry
}

/** Título automático no estilo "Corrida da manhã". */
export function autoTitle(kind: RunKind, startedAt: number): string {
  const h = new Date(startedAt).getHours()
  const part = h < 5 ? 'da madrugada' : h < 12 ? 'da manhã' : h < 18 ? 'da tarde' : 'da noite'
  return `${RUN_LABEL[kind]} ${part}`
}
