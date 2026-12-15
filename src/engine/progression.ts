import type { Plan, PlanDay, SetLog } from '../db/models'
import type { Exercise } from '../data/types'
import { e1rm, round } from '../lib/format'
import { daysBetween, parseIso } from '../lib/dates'

export interface ExerciseHistoryEntry {
  date: string
  sessionId: string
  repMin: number
  repMax: number
  sets: SetLog[]
}

export type SuggestionKind = 'first_time' | 'increase_load' | 'increase_reps' | 'maintain' | 'reduce_load' | 'increase_time' | 'harder_variation'

export interface ProgressionSuggestion {
  kind: SuggestionKind
  weightKg: number
  reps: number
  title: string
  reason: string
  stagnation?: boolean
  fatigue?: boolean
}

const working = (sets: SetLog[]) => sets.filter((s) => s.done && !s.warmup && s.reps > 0)

export function bestE1rm(sets: SetLog[]): number {
  return working(sets).reduce((m, s) => Math.max(m, e1rm(s.weightKg, s.reps)), 0)
}

export function sessionVolume(sets: SetLog[]): number {
  return working(sets).reduce((v, s) => v + s.weightKg * s.reps, 0)
}

/**
 * Sugestão de progressão (progressão dupla + RIR). Nunca altera cargas sozinha:
 * o app exibe a sugestão e o usuário decide aplicá-la.
 */
export function suggestNext(
  ex: Exercise,
  history: ExerciseHistoryEntry[],
  target: { repMin: number; repMax: number; rir: number },
): ProgressionSuggestion {
  const recent = history.filter((h) => working(h.sets).length > 0)
  const last = recent[0]
  if (!last) {
    return {
      kind: 'first_time',
      weightKg: 0,
      reps: target.repMax,
      title: 'Primeira vez',
      reason:
        ex.loadType === 'time'
          ? `Sustente por ${target.repMin}–${target.repMax} s com boa técnica.`
          : `Escolha uma carga que permita ${target.repMin}–${target.repMax} repetições terminando com cerca de ${target.rir} repetições em reserva.`,
    }
  }
  const sets = working(last.sets)
  const topWeight = Math.max(...sets.map((s) => s.weightKg))
  const topSets = sets.filter((s) => s.weightKg >= topWeight)
  const rirs = topSets.map((s) => s.rir).filter((r): r is number => typeof r === 'number')
  const avgRir = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : undefined
  const allTop = topSets.every((s) => s.reps >= target.repMax)
  const allInRange = topSets.every((s) => s.reps >= target.repMin)
  const failures = topSets.filter((s) => s.rir === 0).length
  const minReps = Math.min(...topSets.map((s) => s.reps))

  // Fadiga: queda de desempenho em 3 sessões seguidas
  const e1 = recent.slice(0, 3).map((h) => bestE1rm(h.sets))
  const fatigue = e1.length === 3 && e1[0] < e1[1] * 0.97 && e1[1] < e1[2] * 0.97
  // Estagnação: nenhum recorde de 1RM estimado nas últimas 4 sessões ao longo de 3+ semanas
  let stagnation = false
  if (recent.length >= 6) {
    const lastFour = Math.max(...recent.slice(0, 4).map((h) => bestE1rm(h.sets)))
    const before = Math.max(...recent.slice(4).map((h) => bestE1rm(h.sets)))
    const span = daysBetween(parseIso(recent[3].date), parseIso(recent[0].date))
    stagnation = lastFour <= before * 1.005 && span >= 21
  }

  const extra = { stagnation, fatigue }

  if (ex.loadType === 'time') {
    if (allTop) return { kind: 'increase_time', weightKg: topWeight, reps: target.repMax + 5, title: ex.type === 'cardio' ? '+5 minutos' : '+5 segundos', reason: 'Você sustentou o tempo máximo em todas as séries.', ...extra }
    return { kind: 'maintain', weightKg: topWeight, reps: Math.min(target.repMax, minReps + 5), title: 'Mantenha', reason: 'Busque completar o tempo-alvo em todas as séries.', ...extra }
  }

  if (fatigue) {
    const w = ex.loadIncrementKg ? Math.max(0, round(topWeight * 0.9, ex.loadIncrementKg / 2 || 0.5)) : topWeight
    return { kind: 'reduce_load', weightKg: w, reps: target.repMin, title: 'Reduza e recupere', reason: 'Seu desempenho caiu em 3 sessões seguidas. Uma redução de ~10% (ou uma semana mais leve) costuma ajudar a recuperar.', ...extra }
  }

  if (allTop && (avgRir === undefined || avgRir >= Math.max(1, target.rir - 1)) && failures === 0) {
    if (ex.loadType === 'bodyweight' || ex.loadIncrementKg === 0) {
      return {
        kind: 'harder_variation',
        weightKg: topWeight,
        reps: target.repMax,
        title: 'Hora de dificultar',
        reason: `Você completou ${target.repMax} repetições em todas as séries. Adicione carga externa ou use uma variação mais difícil.`,
        ...extra,
      }
    }
    const inc = ex.loadIncrementKg
    return {
      kind: 'increase_load',
      weightKg: round(topWeight + inc, 0.25),
      reps: target.repMin,
      title: `+${inc.toLocaleString('pt-BR')} kg`,
      reason: `Todas as séries chegaram a ${target.repMax} repetições com esforço adequado. Aumente a carga e recomece em ${target.repMin} repetições.`,
      ...extra,
    }
  }

  if (allInRange) {
    return {
      kind: 'increase_reps',
      weightKg: topWeight,
      reps: Math.min(target.repMax, minReps + 1),
      title: '+1 repetição',
      reason: 'Mesma carga, tente uma repetição a mais nas séries que ainda não chegaram ao topo da faixa (progressão dupla).',
      ...extra,
    }
  }

  // Abaixo da faixa: verifica se é recorrente
  const prev = recent[1]
  const prevBelow = prev ? working(prev.sets).some((s) => s.reps < target.repMin) : false
  if (prevBelow && ex.loadIncrementKg > 0) {
    const w = Math.max(0, round(topWeight - ex.loadIncrementKg, 0.25))
    return { kind: 'reduce_load', weightKg: w, reps: target.repMin, title: `−${ex.loadIncrementKg.toLocaleString('pt-BR')} kg`, reason: 'Repetições abaixo da faixa em duas sessões seguidas. Reduzir um pouco a carga ajuda a manter a técnica e a progressão.', ...extra }
  }
  return { kind: 'maintain', weightKg: topWeight, reps: target.repMin, title: 'Mantenha a carga', reason: 'Algumas séries ficaram abaixo da faixa. Repita a carga e busque completar as repetições.', ...extra }
}

// ---------------------------------------------------------------------------
// Periodização
// ---------------------------------------------------------------------------

export function cycleInfo(plan: Pick<Plan, 'cycleStart' | 'cycleWeeks' | 'deloadWeek'>, today = new Date()) {
  const days = Math.max(0, daysBetween(parseIso(plan.cycleStart), today))
  const weekIndex = Math.floor(days / 7)
  const week = (weekIndex % plan.cycleWeeks) + 1
  const cycle = Math.floor(weekIndex / plan.cycleWeeks) + 1
  const isDeload = plan.deloadWeek > 0 && week === plan.deloadWeek
  return { week, cycle, isDeload, totalWeeks: plan.cycleWeeks }
}

/**
 * RIR alvo da semana: começa um pouco mais leve e aproxima-se do alvo ao fim do ciclo.
 * Na semana de deload, o volume cai ~40% e o esforço fica mais distante da falha.
 */
export function weekRir(baseRir: number, week: number, plan: Pick<Plan, 'cycleWeeks' | 'deloadWeek'>): number {
  if (plan.deloadWeek && week === plan.deloadWeek) return baseRir + 2
  const lastHard = plan.deloadWeek ? plan.deloadWeek - 1 : plan.cycleWeeks
  if (week === 1) return baseRir + 1
  if (week >= lastHard) return Math.max(1, baseRir - (baseRir >= 2 ? 1 : 0))
  return baseRir
}

export function applyWeekModifiers(day: PlanDay, plan: Pick<Plan, 'cycleStart' | 'cycleWeeks' | 'deloadWeek'>, today = new Date()): PlanDay {
  const info = cycleInfo(plan, today)
  return {
    ...day,
    exercises: day.exercises.map((pe) => ({
      ...pe,
      sets: info.isDeload ? Math.max(1, Math.round(pe.sets * 0.6)) : pe.sets,
      rir: pe.role === 'main' || pe.role === 'accessory' ? weekRir(pe.rir, info.week, plan) : pe.rir,
    })),
  }
}

export const PROGRESSION_GLOSSARY = [
  {
    term: 'Progressão dupla',
    text: 'Trabalhe dentro de uma faixa de repetições (ex.: 8–12). Primeiro aumente as repetições com a mesma carga; quando todas as séries chegarem ao topo da faixa, aumente a carga e volte ao início da faixa.',
  },
  {
    term: 'RIR — repetições em reserva',
    text: 'Quantas repetições você ainda conseguiria fazer ao terminar a série. RIR 2 = pararia com 2 repetições "sobrando". Treinar com 1–3 RIR estimula bem o músculo com menos fadiga do que ir à falha.',
  },
  {
    term: 'RPE — percepção de esforço',
    text: 'Escala de 1 a 10 do esforço da série. RPE 10 = falha (RIR 0), RPE 8 = RIR 2, RPE 7 = RIR 3.',
  },
  {
    term: 'Progressão de carga',
    text: 'Aumentar gradualmente o peso mantendo a técnica. Pequenos incrementos (1–2,5 kg) são mais sustentáveis.',
  },
  {
    term: 'Progressão de repetições',
    text: 'Com a mesma carga, fazer mais repetições ao longo das semanas. Ideal para halteres com saltos de peso grandes e exercícios com peso corporal.',
  },
  {
    term: 'Deload',
    text: 'Semana com cerca de 40% menos séries e esforço mais leve para dissipar a fadiga acumulada. Não é tempo perdido: ajuda a manter a progressão.',
  },
  {
    term: 'Sobrecarga progressiva',
    text: 'Princípio de aumentar gradualmente a demanda (carga, repetições ou séries) para continuar se adaptando.',
  },
]

export const RIR_OPTIONS: { value: number; label: string; hint: string }[] = [
  { value: 4, label: 'Fácil', hint: '4+ em reserva' },
  { value: 2, label: 'Boa', hint: '2–3 em reserva' },
  { value: 1, label: 'Difícil', hint: '1 em reserva' },
  { value: 0, label: 'Falha', hint: '0 em reserva' },
]
