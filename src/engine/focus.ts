/**
 * Treino do dia por foco: o usuário escolhe os grupos (ex.: peito + bíceps) e o app monta
 * uma sessão com exercícios compatíveis com seus equipamentos, limitações e nível.
 */
import type { PlannedExercise, Profile } from '../db/models'
import type { Exercise, RegionId } from '../data/types'
import { allExercises, hasEquipment, isContraindicated } from '../data/exercises'
import { REGIONS } from '../data/muscles'
import { EXPERIENCE, goalParams } from './goals'
import { rng, uid } from '../lib/id'

/** Grupos que aparecem no seletor (corpo inteiro fica de fora). */
export const FOCUS_REGIONS: RegionId[] = ['peitoral', 'costas', 'ombros', 'biceps', 'triceps', 'pernas', 'gluteos', 'abdomen', 'panturrilhas', 'antebracos']

export const FOCUS_PRESETS: { label: string; regions: RegionId[] }[] = [
  { label: 'Peito + Bíceps', regions: ['peitoral', 'biceps'] },
  { label: 'Costas + Tríceps', regions: ['costas', 'triceps'] },
  { label: 'Peito + Tríceps', regions: ['peitoral', 'triceps'] },
  { label: 'Costas + Bíceps', regions: ['costas', 'biceps'] },
  { label: 'Pernas completo', regions: ['pernas', 'gluteos', 'panturrilhas'] },
  { label: 'Ombros + Abdômen', regions: ['ombros', 'abdomen'] },
  { label: 'Braços', regions: ['biceps', 'triceps', 'antebracos'] },
  { label: 'Superiores', regions: ['peitoral', 'costas', 'ombros'] },
]

/** Quantos exercícios cada grupo recebe quando é o único foco. */
const BASE_COUNT: Record<RegionId, number> = {
  peitoral: 4,
  costas: 4,
  pernas: 4,
  ombros: 3,
  gluteos: 3,
  biceps: 3,
  triceps: 3,
  abdomen: 3,
  panturrilhas: 2,
  antebracos: 2,
  corpo_inteiro: 0,
}

const BIG: RegionId[] = ['peitoral', 'costas', 'pernas', 'gluteos', 'ombros']

export interface FocusOptions {
  profile: Profile
  regions: RegionId[]
  hidden?: string[]
  favorites?: string[]
  seed?: number
  /** Duração alvo; por padrão a do perfil */
  minutes?: number
}

function regionOf(ex: Exercise, regions: RegionId[]): RegionId | undefined {
  return regions.find((r) => REGIONS[r].muscles.includes(ex.primary[0]))
}

export function focusTitle(regions: RegionId[]): string {
  return regions.map((r) => REGIONS[r].label).join(' + ') || 'Treino livre'
}

export function prescribe(profile: Profile, ex: Exercise, first: boolean): Omit<PlannedExercise, 'uid' | 'exerciseId'> {
  const gp = goalParams(profile.goals.primary, profile.goals.secondary)
  const rir = EXPERIENCE[profile.experience].rir
  if (ex.loadType === 'time' || ex.type === 'core') return { sets: 3, repMin: ex.repRange[0], repMax: ex.repRange[1], rir: Math.max(2, rir), restSec: 60, role: 'core' }
  if (ex.type === 'compound') {
    const [repMin, repMax] = ex.loadType === 'bodyweight' || ex.loadType === 'assisted' ? [Math.max(gp.compoundReps[0], ex.repRange[0]), Math.max(gp.compoundReps[1], ex.repRange[1])] : gp.compoundReps
    return { sets: first ? 4 : 3, repMin, repMax, rir, restSec: first ? gp.restCompound : Math.max(90, gp.restCompound - 30), role: first ? 'main' : 'accessory' }
  }
  return { sets: 3, repMin: gp.isolationReps[0], repMax: gp.isolationReps[1], rir: Math.max(1, rir - 1), restSec: gp.restIsolation, role: 'accessory' }
}

/** Monta a lista de exercícios do treino por foco. */
export function buildFocusWorkout(opts: FocusOptions): PlannedExercise[] {
  const { profile, regions } = opts
  if (!regions.length) return []
  const random = rng(opts.seed ?? Date.now())
  const hidden = new Set(opts.hidden ?? [])
  const fav = new Set(opts.favorites ?? [])
  const maxCx = EXPERIENCE[profile.experience].maxComplexity
  const pool = allExercises().filter(
    (e) => !hidden.has(e.id) && e.type !== 'cardio' && e.type !== 'mobility' && e.complexity <= maxCx && hasEquipment(e, profile.equipment) && !isContraindicated(e, profile.limitations),
  )

  // Orçamento de exercícios pelo tempo disponível (~8 min por exercício)
  const minutes = opts.minutes ?? profile.sessionMinutes ?? 60
  const budget = Math.max(3, Math.min(9, Math.round(minutes / 8)))
  const want = regions.map((r) => ({ r, n: BASE_COUNT[r] }))
  let total = want.reduce((a, w) => a + w.n, 0)
  // Reduz primeiro os grupos pequenos, mantendo pelo menos 1 (2 para os grandes)
  while (total > budget) {
    const cut = [...want].sort((a, b) => Number(BIG.includes(a.r)) - Number(BIG.includes(b.r)) || b.n - a.n).find((w) => w.n > (BIG.includes(w.r) ? 2 : 1))
    if (!cut) break
    cut.n--
    total--
  }

  const picked: Exercise[] = []
  for (const { r, n } of want) {
    const cands = pool.filter((e) => regionOf(e, [r]) === r && !picked.some((p) => p.id === e.id))
    const usedPatterns = new Set<string>()
    for (let i = 0; i < n; i++) {
      let best: Exercise | undefined
      let bestScore = -Infinity
      for (const e of cands) {
        if (picked.some((p) => p.id === e.id)) continue
        let s = random() * 1.2
        if (i === 0 && e.type === 'compound') s += 3
        // Grupos grandes: dois compostos antes dos isoladores
        if (i === 1 && e.type === 'compound' && BIG.includes(r)) s += 2.6
        if (i > 0 && e.type === 'isolation') s += 0.8
        // Prefere halteres, barras, máquinas e polia aos elásticos
        if (e.equipment.some((q) => q === 'barbell' || q === 'dumbbell' || q === 'machine' || q === 'cable' || q === 'smith')) s += 0.6
        if (e.equipment.length === 1 && e.equipment[0] === 'band') s -= 1
        if (usedPatterns.has(e.pattern)) s -= 1.4
        if (fav.has(e.id)) s += 1.5
        s -= (e.complexity - 1) * 0.4
        if (s > bestScore) {
          bestScore = s
          best = e
        }
      }
      if (!best) break
      picked.push(best)
      usedPatterns.add(best.pattern)
    }
  }

  // Compostos primeiro, core por último
  const rank = (e: Exercise) => (e.type === 'core' ? 2 : e.type === 'compound' ? 0 : 1)
  picked.sort((a, b) => rank(a) - rank(b))
  const firstOf = new Set<RegionId>()
  return picked.map((e) => {
    const r = regionOf(e, regions)
    const first = e.type === 'compound' && !!r && BIG.includes(r) && !firstOf.has(r)
    if (first && r) firstOf.add(r)
    return { uid: uid('pe'), exerciseId: e.id, ...prescribe(profile, e, first) }
  })
}

/** Alternativas para trocar um exercício mantendo o mesmo músculo principal. */
export function focusAlternatives(profile: Profile, exercise: Exercise, exclude: string[], hidden: string[] = []): Exercise[] {
  const maxCx = EXPERIENCE[profile.experience].maxComplexity
  return allExercises()
    .filter(
      (e) =>
        e.id !== exercise.id &&
        !exclude.includes(e.id) &&
        !hidden.includes(e.id) &&
        e.primary[0] === exercise.primary[0] &&
        e.type !== 'cardio' &&
        e.complexity <= maxCx &&
        hasEquipment(e, profile.equipment) &&
        !isContraindicated(e, profile.limitations),
    )
    .sort((a, b) => Number(b.pattern === exercise.pattern) - Number(a.pattern === exercise.pattern))
    .slice(0, 8)
}
