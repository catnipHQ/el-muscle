import type { PlanDay, PlannedExercise, Plan } from '../db/models'
import type { MuscleId } from '../data/types'
import { getExercise } from '../data/exercises'
import { MUSCLE_IDS } from '../data/muscles'

/** Contagem fracionada: músculo primário = 1 série, secundário = 0,5 série. */
export const SECONDARY_FACTOR = 0.5

export function emptyVolume(): Record<MuscleId, number> {
  return Object.fromEntries(MUSCLE_IDS.map((m) => [m, 0])) as Record<MuscleId, number>
}

export function addExerciseVolume(vol: Record<MuscleId, number>, exerciseId: string, sets: number): void {
  const ex = getExercise(exerciseId)
  if (!ex || ex.type === 'cardio' || ex.type === 'mobility') return
  for (const m of ex.primary) vol[m] += sets
  for (const m of ex.secondary) if (!ex.primary.includes(m)) vol[m] += sets * SECONDARY_FACTOR
}

export function dayVolume(day: PlanDay): Record<MuscleId, number> {
  const vol = emptyVolume()
  for (const pe of day.exercises) addExerciseVolume(vol, pe.exerciseId, pe.sets)
  return vol
}

export function weeklyVolume(days: PlanDay[]): Record<MuscleId, number> {
  const vol = emptyVolume()
  for (const d of days) for (const pe of d.exercises) addExerciseVolume(vol, pe.exerciseId, pe.sets)
  return vol
}

export const WARMUP_MIN = 6

export function exerciseMinutes(pe: PlannedExercise): number {
  const ex = getExercise(pe.exerciseId)
  const setSec = ex?.loadType === 'time' && ex.type !== 'cardio' ? Math.max(pe.repMax, 20) : ex?.setDurationSec ?? 40
  const unilateral = ex?.unilateral ? 1.7 : 1
  const work = pe.sets * setSec * unilateral
  const rest = Math.max(0, pe.sets - 1) * pe.restSec
  return (work + rest + 75) / 60 // +75 s de preparação/transição
}

export function strengthMinutes(day: Pick<PlanDay, 'exercises'>): number {
  if (!day.exercises.length) return 0
  return WARMUP_MIN + day.exercises.reduce((s, pe) => s + exerciseMinutes(pe), 0)
}

export function dayMinutes(day: Pick<PlanDay, 'exercises' | 'cardio'>): number {
  return Math.round(strengthMinutes(day) + day.cardio.reduce((s, c) => s + c.minutes, 0))
}

export function totalSets(day: Pick<PlanDay, 'exercises'>): number {
  return day.exercises.reduce((s, pe) => s + pe.sets, 0)
}

/** Minutos de cardio em equivalente moderado (vigoroso conta em dobro, como nas diretrizes da OMS). */
export function cardioModerateEquivalent(plan: Pick<Plan, 'days'>): number {
  let total = 0
  for (const d of plan.days)
    for (const c of d.cardio) total += c.intensity === 'vigorosa' || c.kind === 'hiit' ? c.minutes * 2 : c.intensity === 'leve' ? c.minutes * 0.5 : c.minutes
  return Math.round(total)
}
