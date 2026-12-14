import { db, getSettings } from '../db/db'
import type { Plan, PlanDay, PlannedExercise, Profile, SplitId, Weekday } from '../db/models'
import { generatePlan, regenerateDay, revalidate } from '../engine/generator'
import { getExercise } from '../data/exercises'
import { recentExerciseIds } from './history'
import { uid } from '../lib/id'

async function baseOptions(profile: Profile) {
  const s = await getSettings()
  return {
    profile,
    favorites: s.favorites,
    hidden: s.hiddenExercises,
    abFocus: s.abFocus,
    recentExerciseIds: await recentExerciseIds(),
  }
}

export async function activePlan(): Promise<Plan | undefined> {
  return db.plans.where('active').equals(1).first()
}

/** Gera e ativa um novo plano. `newCycle` preserva os principais e varia os acessórios. */
export async function createPlan(profile: Profile, opts: { split?: Exclude<SplitId, 'auto'>; newCycle?: boolean; demo?: boolean } = {}): Promise<Plan> {
  const previous = await activePlan()
  const plan = generatePlan({
    ...(await baseOptions(profile)),
    split: opts.split,
    previousPlan: previous,
    rotateAccessories: opts.newCycle,
  })
  if (opts.demo) plan.demo = true
  await db.transaction('rw', db.plans, async () => {
    await db.plans.where('active').equals(1).modify({ active: 0 })
    await db.plans.put(plan)
  })
  return plan
}

/** Plano personalizado em branco (divisão criada do zero pelo usuário). */
export async function createEmptyPlan(profile: Profile): Promise<Plan> {
  const now = Date.now()
  const days: PlanDay[] = Array.from({ length: 7 }, (_, i) => ({
    weekday: i as Weekday,
    kind: 'rest',
    title: 'Descanso',
    muscles: [],
    exercises: [],
    cardio: [],
    intensity: 'leve',
    estimatedMin: 0,
  }))
  const plan: Plan = {
    id: uid('plan'),
    createdAt: now,
    updatedAt: now,
    split: 'custom',
    splitLabel: 'Personalizada',
    cycleStart: new Date().toISOString().slice(0, 10),
    cycleWeeks: profile.experience === 'avancado' ? 4 : profile.experience === 'intermediario' ? 5 : 6,
    deloadWeek: profile.experience === 'iniciante' ? 0 : profile.experience === 'intermediario' ? 5 : 4,
    days,
    rationale: ['Divisão personalizada criada por você. O El Muscle continua validando volume, recuperação e equilíbrio.'],
    issues: [],
    seed: 0,
    active: 1,
  }
  await db.transaction('rw', db.plans, async () => {
    await db.plans.where('active').equals(1).modify({ active: 0 })
    await db.plans.put(plan)
  })
  return plan
}

export async function savePlan(plan: Plan, profile: Profile): Promise<Plan> {
  const next = revalidate(structuredClone(plan), profile)
  await db.plans.put(next)
  return next
}

export async function regenerateDayAndSave(plan: Plan, weekday: Weekday, profile: Profile): Promise<Plan> {
  const next = regenerateDay(plan, weekday, await baseOptions(profile))
  await db.plans.put(next)
  return next
}

export function updateDay(plan: Plan, weekday: Weekday, fn: (d: PlanDay) => PlanDay): Plan {
  const next = structuredClone(plan)
  next.days[weekday] = fn(next.days[weekday])
  return next
}

/** Move (troca) o conteúdo de dois dias. */
export function swapDays(plan: Plan, a: Weekday, b: Weekday): Plan {
  const next = structuredClone(plan)
  const da = next.days[a]
  const dbb = next.days[b]
  next.days[a] = { ...dbb, weekday: a }
  next.days[b] = { ...da, weekday: b }
  return next
}

export function duplicateDay(plan: Plan, from: Weekday, to: Weekday): Plan {
  const next = structuredClone(plan)
  const src = next.days[from]
  next.days[to] = {
    ...structuredClone(src),
    weekday: to,
    exercises: src.exercises.map((e) => ({ ...e, uid: uid('pe') })),
    cardio: src.cardio.map((c) => ({ ...c, uid: uid('pc') })),
  }
  return next
}

export function clearDay(plan: Plan, weekday: Weekday): Plan {
  return updateDay(plan, weekday, (d) => ({ ...d, kind: 'rest', title: 'Descanso', exercises: [], cardio: [], code: undefined, templateId: undefined }))
}

export function plannedFromExercise(exerciseId: string, role: PlannedExercise['role'] = 'accessory'): PlannedExercise {
  const ex = getExercise(exerciseId)!
  return {
    uid: uid('pe'),
    exerciseId,
    sets: ex.defaultSets,
    repMin: ex.repRange[0],
    repMax: ex.repRange[1],
    rir: 2,
    restSec: ex.restSec,
    role: ex.type === 'core' ? 'core' : role,
  }
}
