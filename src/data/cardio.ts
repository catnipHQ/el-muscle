import type { CardioIntensity, CardioKind, Equipment } from './types'

export interface CardioModality {
  kind: CardioKind
  label: string
  description: string
  equipment: Equipment[]
  impact: boolean
  /** Valores MET aproximados por intensidade — Compêndio de Atividades Físicas (Ainsworth et al., 2011). */
  met: Record<CardioIntensity, number>
  supports: { speed?: boolean; incline?: boolean; distance?: boolean; intervals?: boolean }
  /** Exercício da biblioteca correspondente (instruções e mídia) */
  libraryId?: string
}

export const CARDIO: Record<CardioKind, CardioModality> = {
  walk: {
    kind: 'walk',
    label: 'Caminhada',
    description: 'Ao ar livre ou em ambiente fechado. Ótima para recuperação ativa e gasto energético diário.',
    equipment: ['bodyweight'],
    impact: false,
    met: { leve: 2.8, moderada: 3.5, vigorosa: 5.0 },
    supports: { speed: true, distance: true },
    libraryId: 'caminhada',
  },
  treadmill: {
    kind: 'treadmill',
    label: 'Esteira',
    description: 'Caminhada ou trote em ritmo controlado.',
    equipment: ['treadmill'],
    impact: false,
    met: { leve: 3.0, moderada: 4.3, vigorosa: 8.3 },
    supports: { speed: true, incline: true, distance: true, intervals: true },
    libraryId: 'esteira',
  },
  incline_treadmill: {
    kind: 'incline_treadmill',
    label: 'Esteira inclinada',
    description: 'Caminhada com inclinação: intensidade moderada com baixo impacto.',
    equipment: ['treadmill'],
    impact: false,
    met: { leve: 4.5, moderada: 5.3, vigorosa: 8.0 },
    supports: { speed: true, incline: true, distance: true },
    libraryId: 'esteira_inclinada',
  },
  run: {
    kind: 'run',
    label: 'Corrida',
    description: 'Corrida contínua ou intervalada. Exige adaptação progressiva de tendões e articulações.',
    equipment: ['bodyweight'],
    impact: true,
    met: { leve: 7.0, moderada: 8.3, vigorosa: 10.5 },
    supports: { speed: true, distance: true, intervals: true },
    libraryId: 'corrida',
  },
  bike: {
    kind: 'bike',
    label: 'Bicicleta ergométrica',
    description: 'Baixo impacto, boa opção para quem tem limitações nos joelhos ou tornozelos.',
    equipment: ['bike'],
    impact: false,
    met: { leve: 3.5, moderada: 6.8, vigorosa: 8.8 },
    supports: { speed: true, distance: true, intervals: true },
    libraryId: 'bicicleta_ergometrica',
  },
  elliptical: {
    kind: 'elliptical',
    label: 'Elíptico',
    description: 'Movimento contínuo de membros superiores e inferiores com baixo impacto.',
    equipment: ['elliptical'],
    impact: false,
    met: { leve: 4.0, moderada: 5.0, vigorosa: 7.0 },
    supports: { distance: true, intervals: true },
    libraryId: 'eliptico',
  },
  stairs: {
    kind: 'stairs',
    label: 'Escada',
    description: 'Simulador de escada ou escadaria. Alta demanda para glúteos e quadríceps.',
    equipment: ['stair'],
    impact: false,
    met: { leve: 4.0, moderada: 6.0, vigorosa: 9.0 },
    supports: { intervals: true },
    libraryId: 'escada',
  },
  jump_rope: {
    kind: 'jump_rope',
    label: 'Pular corda',
    description: 'Alta intensidade e impacto. Use em blocos curtos.',
    equipment: ['jump_rope'],
    impact: true,
    met: { leve: 8.8, moderada: 11.8, vigorosa: 12.3 },
    supports: { intervals: true },
    libraryId: 'pular_corda',
  },
  hiit: {
    kind: 'hiit',
    label: 'HIIT',
    description: 'Treino intervalado de alta intensidade. Limite a 1–2 sessões por semana e evite antes de treinos de pernas.',
    equipment: ['bodyweight'],
    impact: false,
    met: { leve: 6.0, moderada: 8.0, vigorosa: 8.0 },
    supports: { intervals: true },
  },
  liss: {
    kind: 'liss',
    label: 'Cardio de baixa intensidade',
    description: 'Ritmo constante e confortável (você consegue conversar). Favorece recuperação e saúde cardiovascular.',
    equipment: ['bodyweight'],
    impact: false,
    met: { leve: 3.0, moderada: 4.0, vigorosa: 4.0 },
    supports: { speed: true, distance: true },
  },
}

export const CARDIO_KINDS = Object.keys(CARDIO) as CardioKind[]

export const INTENSITY_LABEL: Record<CardioIntensity, string> = {
  leve: 'Leve',
  moderada: 'Moderada',
  vigorosa: 'Vigorosa',
}

export const INTENSITY_HINT: Record<CardioIntensity, string> = {
  leve: 'Respiração tranquila, conversa fácil (≈ 50–60% da FC máx.)',
  moderada: 'Respiração acelerada, ainda consegue falar frases (≈ 64–76% da FC máx.)',
  vigorosa: 'Fala apenas palavras soltas (≈ 77–95% da FC máx.)',
}

/**
 * Estimativa de gasto calórico (kcal) — fórmula do ACSM: kcal/min = MET × 3,5 × massa(kg) / 200.
 * Sempre apresentada como ESTIMATIVA: o gasto real varia com eficiência, composição corporal e ambiente.
 */
export function estimateKcal(met: number, weightKg: number, minutes: number): number {
  if (!weightKg || !minutes) return 0
  return Math.round(((met * 3.5 * weightKg) / 200) * minutes)
}

/** Ajusta a intensidade pela frequência cardíaca média, se informada (% da FC máx. estimada = 220 − idade). */
export function intensityFromHr(avgHr: number, age: number): CardioIntensity | null {
  if (!avgHr || !age) return null
  const pct = avgHr / (220 - age)
  if (pct < 0.64) return 'leve'
  if (pct < 0.77) return 'moderada'
  return 'vigorosa'
}

export function cardioKcal(kind: CardioKind, intensity: CardioIntensity, weightKg: number, minutes: number): number {
  return estimateKcal(CARDIO[kind].met[intensity], weightKg, minutes)
}

/** MET aproximado para musculação (Compêndio 2011: treinamento resistido, esforço moderado a vigoroso). */
export const STRENGTH_MET = 5.0
