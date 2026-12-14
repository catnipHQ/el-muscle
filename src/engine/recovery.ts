import type { HabitEntry, Session } from '../db/models'
import type { MuscleId } from '../data/types'
import { getExercise } from '../data/exercises'
import { emptyVolume, SECONDARY_FACTOR } from './volume'

/** Volume realizado (séries concluídas) por músculo, a partir das sessões registradas. */
export function performedVolume(sessions: Session[]): Record<MuscleId, number> {
  const vol = emptyVolume()
  for (const s of sessions) {
    if (s.status !== 'completed') continue
    for (const se of s.exercises) {
      const ex = getExercise(se.exerciseId)
      if (!ex || ex.type === 'cardio' || ex.type === 'mobility') continue
      const n = se.sets.filter((x) => x.done && !x.warmup).length
      if (!n) continue
      for (const m of ex.primary) vol[m] += n
      for (const m of ex.secondary) if (!ex.primary.includes(m)) vol[m] += n * SECONDARY_FACTOR
    }
  }
  return vol
}

export interface MuscleRecovery {
  muscle: MuscleId
  lastTrained?: number
  recentSets: number
  /** 0–100: estimativa grosseira baseada no tempo desde o último treino e no volume. Não é medição fisiológica. */
  percent: number
}

/**
 * Estimativa de recuperação por músculo. Usa janelas típicas de 48–72 h para grupos treinados com volume moderado/alto.
 * É uma APROXIMAÇÃO baseada apenas no histórico do app.
 */
export function estimateRecovery(sessions: Session[], now = Date.now()): Record<MuscleId, MuscleRecovery> {
  const out = {} as Record<MuscleId, MuscleRecovery>
  const recent = sessions.filter((s) => s.status === 'completed' && now - (s.endedAt ?? s.startedAt) < 4 * 86400000)
  for (const m of Object.keys(emptyVolume()) as MuscleId[]) out[m] = { muscle: m, recentSets: 0, percent: 100 }
  for (const s of recent) {
    const t = s.endedAt ?? s.startedAt
    const vol = performedVolume([s])
    for (const m of Object.keys(vol) as MuscleId[]) {
      if (!vol[m]) continue
      const r = out[m]
      r.recentSets += vol[m]
      if (!r.lastTrained || t > r.lastTrained) r.lastTrained = t
    }
  }
  for (const r of Object.values(out)) {
    if (!r.lastTrained) continue
    const hours = (now - r.lastTrained) / 3600000
    const needed = r.recentSets >= 10 ? 72 : r.recentSets >= 5 ? 60 : 48
    r.percent = Math.max(0, Math.min(100, Math.round((hours / needed) * 100)))
  }
  return out
}

export interface Readiness {
  score: number | null
  level: 'alta' | 'normal' | 'baixa' | 'sem_dados'
  tips: string[]
  suggestLighter: boolean
}

/** Prontidão para treinar a partir dos hábitos do dia (opcional). Gera sugestões, nunca ajustes automáticos. */
export function readinessFrom(h?: HabitEntry): Readiness {
  if (!h) return { score: null, level: 'sem_dados', tips: [], suggestLighter: false }
  const fields = [h.sleepHours, h.sleepQuality, h.energy, h.soreness, h.readiness].filter((x) => x !== undefined)
  if (!fields.length) return { score: null, level: 'sem_dados', tips: [], suggestLighter: false }
  let score = 80
  const tips: string[] = []
  if (h.sleepHours !== undefined) {
    if (h.sleepHours < 5) {
      score -= 25
      tips.push('Noite curta: priorize técnica e reduza o volume hoje.')
    } else if (h.sleepHours < 6.5) {
      score -= 12
      tips.push('Sono abaixo de 7 h pode reduzir o desempenho.')
    } else if (h.sleepHours >= 7.5) score += 5
  }
  if (h.sleepQuality !== undefined && h.sleepQuality <= 2) score -= 8
  if (h.energy !== undefined) {
    if (h.energy <= 2) {
      score -= 15
      tips.push('Energia baixa: considere 1 série a menos nos acessórios.')
    } else if (h.energy >= 4) score += 5
  }
  if (h.soreness !== undefined && h.soreness >= 4) {
    score -= 15
    tips.push('Dor muscular alta: aqueça mais e evite cardio intenso hoje.')
  }
  if (h.readiness !== undefined) score += (h.readiness - 3) * 6
  score = Math.max(0, Math.min(100, Math.round(score)))
  const level = score >= 80 ? 'alta' : score >= 55 ? 'normal' : 'baixa'
  if (level === 'baixa') tips.push('Sugestão: mantenha as cargas, pare 1–2 repetições mais longe da falha e encurte a sessão.')
  return { score, level, tips, suggestLighter: level === 'baixa' }
}
