import type { Experience, GoalId, SplitId } from '../db/models'
import type { MuscleId } from '../data/types'

export const GOALS: Record<GoalId, { label: string; short: string; description: string }> = {
  perder_gordura: { label: 'Perder gordura corporal', short: 'Perder gordura', description: 'Musculação para preservar massa magra + cardio moderado regular.' },
  gordura_abdominal: { label: 'Reduzir gordura abdominal', short: 'Gordura abdominal', description: 'Perda de gordura sistêmica com foco em core e acompanhamento da cintura.' },
  ganhar_massa: { label: 'Ganhar massa muscular', short: 'Ganhar massa', description: 'Volume progressivo e cardio apenas para saúde.' },
  hipertrofia: { label: 'Hipertrofia', short: 'Hipertrofia', description: 'Maior volume semanal por grupo muscular, faixa de 6–15 repetições.' },
  definicao: { label: 'Definição muscular', short: 'Definição', description: 'Manter força e volume enquanto reduz gordura gradualmente.' },
  recomposicao: { label: 'Recomposição corporal', short: 'Recomposição', description: 'Ganhar músculo e perder gordura ao mesmo tempo, com cardio moderado.' },
  forca: { label: 'Aumentar força', short: 'Força', description: 'Exercícios compostos com cargas altas (3–6 repetições) e descansos maiores.' },
  resistencia: { label: 'Melhorar resistência', short: 'Resistência', description: 'Repetições mais altas, descansos curtos e mais cardio.' },
  condicionamento: { label: 'Melhorar condicionamento físico', short: 'Condicionamento', description: 'Combinação de musculação, cardio contínuo e intervalado.' },
  manter_peso: { label: 'Manter o peso', short: 'Manutenção', description: 'Volume moderado e cardio conforme recomendações da OMS.' },
  mobilidade: { label: 'Melhorar mobilidade', short: 'Mobilidade', description: 'Amplitude de movimento, controle e sessões de mobilidade.' },
}

export const GOAL_IDS = Object.keys(GOALS) as GoalId[]

export interface GoalParams {
  /** Multiplicador do volume semanal base */
  volumeFactor: number
  compoundReps: [number, number]
  isolationReps: [number, number]
  restCompound: number
  restIsolation: number
  /** Minutos semanais de cardio (equivalente moderado) */
  cardioWeeklyMin: number
  /** Sessões de HIIT por semana (máximo) */
  hiitPerWeek: number
  /** Sessões semanais com trabalho de core */
  coreSessions: number
  mobility: boolean
}

const P: Record<GoalId, GoalParams> = {
  perder_gordura: { volumeFactor: 0.9, compoundReps: [6, 10], isolationReps: [10, 15], restCompound: 120, restIsolation: 75, cardioWeeklyMin: 150, hiitPerWeek: 1, coreSessions: 2, mobility: false },
  gordura_abdominal: { volumeFactor: 0.9, compoundReps: [6, 10], isolationReps: [10, 15], restCompound: 120, restIsolation: 75, cardioWeeklyMin: 165, hiitPerWeek: 1, coreSessions: 3, mobility: false },
  ganhar_massa: { volumeFactor: 1.05, compoundReps: [6, 10], isolationReps: [8, 15], restCompound: 150, restIsolation: 90, cardioWeeklyMin: 60, hiitPerWeek: 0, coreSessions: 2, mobility: false },
  hipertrofia: { volumeFactor: 1.1, compoundReps: [6, 12], isolationReps: [10, 15], restCompound: 150, restIsolation: 90, cardioWeeklyMin: 60, hiitPerWeek: 0, coreSessions: 2, mobility: false },
  definicao: { volumeFactor: 1.0, compoundReps: [6, 12], isolationReps: [10, 15], restCompound: 120, restIsolation: 75, cardioWeeklyMin: 120, hiitPerWeek: 1, coreSessions: 2, mobility: false },
  recomposicao: { volumeFactor: 1.0, compoundReps: [6, 10], isolationReps: [10, 15], restCompound: 120, restIsolation: 75, cardioWeeklyMin: 120, hiitPerWeek: 1, coreSessions: 2, mobility: false },
  forca: { volumeFactor: 0.85, compoundReps: [3, 6], isolationReps: [8, 12], restCompound: 180, restIsolation: 90, cardioWeeklyMin: 60, hiitPerWeek: 0, coreSessions: 2, mobility: false },
  resistencia: { volumeFactor: 0.9, compoundReps: [12, 15], isolationReps: [15, 20], restCompound: 75, restIsolation: 45, cardioWeeklyMin: 150, hiitPerWeek: 1, coreSessions: 2, mobility: false },
  condicionamento: { volumeFactor: 0.85, compoundReps: [8, 12], isolationReps: [12, 15], restCompound: 90, restIsolation: 60, cardioWeeklyMin: 150, hiitPerWeek: 2, coreSessions: 2, mobility: false },
  manter_peso: { volumeFactor: 0.8, compoundReps: [6, 12], isolationReps: [10, 15], restCompound: 120, restIsolation: 75, cardioWeeklyMin: 150, hiitPerWeek: 0, coreSessions: 2, mobility: false },
  mobilidade: { volumeFactor: 0.75, compoundReps: [8, 12], isolationReps: [10, 15], restCompound: 90, restIsolation: 60, cardioWeeklyMin: 90, hiitPerWeek: 0, coreSessions: 2, mobility: true },
}

/** Combina objetivo principal (peso 1) e secundários (peso 0,35 cada). Faixas de repetição seguem o principal. */
export function goalParams(primary: GoalId, secondary: GoalId[] = []): GoalParams {
  const base = P[primary]
  const sec = secondary.filter((g) => g !== primary)
  if (!sec.length) return { ...base }
  const w = 0.35
  const total = 1 + w * sec.length
  const avg = (k: 'volumeFactor' | 'cardioWeeklyMin' | 'restCompound' | 'restIsolation') =>
    (base[k] + sec.reduce((s, g) => s + P[g][k] * w, 0)) / total
  return {
    ...base,
    volumeFactor: Math.round(avg('volumeFactor') * 100) / 100,
    cardioWeeklyMin: Math.round(avg('cardioWeeklyMin') / 5) * 5,
    restCompound: Math.round(avg('restCompound') / 15) * 15,
    restIsolation: Math.round(avg('restIsolation') / 15) * 15,
    hiitPerWeek: Math.max(base.hiitPerWeek, ...sec.map((g) => (P[g].hiitPerWeek >= 2 ? 1 : 0))),
    coreSessions: Math.max(base.coreSessions, ...sec.map((g) => P[g].coreSessions)),
    mobility: base.mobility || sec.includes('mobilidade'),
  }
}

export interface ExperienceParams {
  label: string
  /** Séries semanais (efetivas) por grupo muscular grande */
  baseWeeklySets: number
  /** RIR alvo nos exercícios principais */
  rir: number
  maxSetsPerSession: number
  maxSetsPerMusclePerSession: number
  maxLiftingDays: number
  maxComplexity: 1 | 2 | 3
  cycleWeeks: number
  deloadWeek: number
}

export const EXPERIENCE: Record<Experience, ExperienceParams> = {
  iniciante: { label: 'Iniciante', baseWeeklySets: 10, rir: 3, maxSetsPerSession: 18, maxSetsPerMusclePerSession: 6, maxLiftingDays: 4, maxComplexity: 2, cycleWeeks: 6, deloadWeek: 0 },
  intermediario: { label: 'Intermediário', baseWeeklySets: 13, rir: 2, maxSetsPerSession: 22, maxSetsPerMusclePerSession: 8, maxLiftingDays: 5, maxComplexity: 3, cycleWeeks: 5, deloadWeek: 5 },
  avancado: { label: 'Avançado', baseWeeklySets: 15, rir: 1, maxSetsPerSession: 26, maxSetsPerMusclePerSession: 10, maxLiftingDays: 6, maxComplexity: 3, cycleWeeks: 4, deloadWeek: 4 },
}

/**
 * Peso relativo do volume-alvo de cada músculo. Músculos menores recebem bastante estímulo indireto
 * dos exercícios compostos (contados como meia série), por isso precisam de menos séries diretas.
 */
export const MUSCLE_VOLUME_WEIGHT: Record<MuscleId, number> = {
  chest: 1,
  lats: 1,
  upper_back: 0.8,
  quads: 1,
  hamstrings: 0.8,
  glutes: 0.8,
  side_delts: 0.8,
  rear_delts: 0.6,
  front_delts: 0.4,
  biceps: 0.7,
  triceps: 0.7,
  calves: 0.6,
  abs: 0.6,
  obliques: 0.3,
  traps: 0.4,
  lower_back: 0.3,
  forearms: 0.3,
  adductors: 0.3,
  abductors: 0.3,
}

/** Músculos que nunca devem ficar sem estímulo em uma rotina geral. */
export const MAJOR_MUSCLES: MuscleId[] = ['chest', 'lats', 'upper_back', 'quads', 'hamstrings', 'glutes', 'side_delts']

export const SPLITS: Record<Exclude<SplitId, 'auto'>, { label: string; description: string }> = {
  full_body: { label: 'Full Body', description: 'Corpo inteiro em cada sessão — ótima frequência (2–3x por grupo) com poucos dias.' },
  upper_lower: { label: 'Upper / Lower', description: 'Superiores e inferiores alternados — cada grupo 2x por semana.' },
  ppl: { label: 'Push / Pull / Legs', description: 'Empurrar, puxar e pernas. Com 6 dias, cada grupo é treinado 2x.' },
  ul_ppl: { label: 'Upper / Lower + PPL', description: 'Híbrido de 5 dias: frequência 2x com sessões focadas.' },
  abc: { label: 'ABC', description: 'A: peito, ombros e tríceps · B: costas, bíceps e antebraços · C: pernas e abdômen.' },
  abcd: { label: 'ABCD', description: 'A: peito e tríceps · B: costas e bíceps · C: pernas · D: ombros e abdômen.' },
  abcde: { label: 'ABCDE', description: 'Um grupo principal por dia. Menor frequência por músculo — exige volume bem distribuído.' },
  cardio_combo: { label: 'Musculação + Cardio', description: 'Full Body ou Upper/Lower com sessões de cardio estruturadas nos outros dias.' },
  custom: { label: 'Personalizada', description: 'Divisão criada e editada por você.' },
}
