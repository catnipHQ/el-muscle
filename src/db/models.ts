import type {
  CardioIntensity,
  CardioKind,
  Equipment,
  Exercise,
  Limitation,
  MuscleId,
  RegionId,
} from '../data/types'

export type Experience = 'iniciante' | 'intermediario' | 'avancado'

export type GoalId =
  | 'perder_gordura'
  | 'gordura_abdominal'
  | 'ganhar_massa'
  | 'hipertrofia'
  | 'definicao'
  | 'recomposicao'
  | 'forca'
  | 'resistencia'
  | 'condicionamento'
  | 'manter_peso'
  | 'mobilidade'

export type SplitId =
  | 'auto'
  | 'full_body'
  | 'upper_lower'
  | 'ppl'
  | 'ul_ppl'
  | 'abc'
  | 'abcd'
  | 'abcde'
  | 'cardio_combo'
  | 'custom'

/** 0 = segunda ... 6 = domingo */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

export interface Profile {
  id: 'me'
  name: string
  age: number
  sex?: 'masculino' | 'feminino' | 'outro'
  heightCm: number
  weightKg: number
  targetWeightKg?: number
  experience: Experience
  trainingDays: Weekday[]
  sessionMinutes: number
  location: 'casa' | 'academia'
  equipment: Equipment[]
  priorityRegions: RegionId[]
  limitations: Limitation[]
  limitationNotes: string
  cardioPrefs: CardioKind[]
  goals: { primary: GoalId; secondary: GoalId[] }
  preferredSplit: SplitId
  createdAt: number
  updatedAt: number
}

export type ThemeMode = 'dark' | 'light' | 'system'

export interface Settings {
  id: 'app'
  theme: ThemeMode
  sound: boolean
  vibration: boolean
  keepAwake: boolean
  autoRest: boolean
  gamification: boolean
  habits: boolean
  abFocus: boolean
  showRir: boolean
  favorites: string[]
  hiddenExercises: string[]
  demo: boolean
  lastBackupAt?: number
  dismissedTips: string[]
  /** Links de vídeo adicionados pelo usuário por exercício */
  videos: Record<string, string>
  weeklyGoalSessions?: number
  /** Hábitos padrão já foram criados (evita recriar se o usuário apagar todos) */
  habitsSeeded?: boolean
}

export interface PlannedExercise {
  uid: string
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
  /** Repetições em reserva alvo */
  rir: number
  restSec: number
  role: 'main' | 'accessory' | 'core'
  notes?: string
}

export interface PlannedCardio {
  uid: string
  kind: CardioKind
  minutes: number
  intensity: CardioIntensity
  intervals?: { workSec: number; restSec: number; rounds: number }
  speedKmh?: number
  inclinePct?: number
  placement: 'after' | 'standalone'
  notes?: string
}

export type DayKind = 'strength' | 'cardio' | 'recovery' | 'rest'

export interface PlanDay {
  weekday: Weekday
  kind: DayKind
  title: string
  /** Código curto do treino (A, B, Upper...) */
  code?: string
  templateId?: string
  muscles: MuscleId[]
  exercises: PlannedExercise[]
  cardio: PlannedCardio[]
  intensity: 'leve' | 'moderada' | 'alta'
  estimatedMin: number
  notes?: string
}

export type IssueSeverity = 'info' | 'warning' | 'error'

export interface ValidationIssue {
  code: string
  severity: IssueSeverity
  message: string
  fixed?: boolean
}

export interface Plan {
  id: string
  createdAt: number
  updatedAt: number
  split: Exclude<SplitId, 'auto'>
  splitLabel: string
  /** ISO (YYYY-MM-DD) da segunda-feira em que o ciclo começou */
  cycleStart: string
  cycleWeeks: number
  /** Semana do ciclo reservada para deload (1-based) ou 0 */
  deloadWeek: number
  days: PlanDay[]
  rationale: string[]
  issues: ValidationIssue[]
  seed: number
  active: 1 | 0
  demo?: boolean
}

export interface SetLog {
  uid: string
  weightKg: number
  /** repetições ou segundos para exercícios por tempo */
  reps: number
  /** repetições em reserva informadas (0 = falha) */
  rir?: number
  done: boolean
  completedAt?: number
  warmup?: boolean
  pr?: boolean
}

export interface SessionExercise {
  uid: string
  exerciseId: string
  repMin: number
  repMax: number
  rir: number
  restSec: number
  sets: SetLog[]
  skipped?: boolean
  replacedFrom?: string
  notes?: string
}

export interface CardioEntry {
  id: string
  date: string
  startedAt: number
  kind: CardioKind
  minutes: number
  intensity: CardioIntensity
  distanceKm?: number
  speedKmh?: number
  inclinePct?: number
  avgHr?: number
  intervals?: { workSec: number; restSec: number; rounds: number }
  kcalEstimate: number
  sessionId?: string
  notes?: string
  demo?: boolean
  /** Atividade gravada com GPS (corrida/caminhada ao ar livre) */
  gps?: boolean
  title?: string
  /** Trajeto: um segmento por trecho sem pausa */
  route?: RunPoint[][]
  /** Tempo em movimento (s) — sem pausas */
  movingSec?: number
  steps?: number
  elevGainM?: number
  /** Tempo (s) de cada quilômetro completo */
  splits?: number[]
}

/** Ponto do GPS: [latitude, longitude, timestamp(ms), altitude(m) | null, precisão(m)] */
export type RunPoint = [number, number, number, number | null, number]

export type RunKind = 'run' | 'walk'

/** Corrida/caminhada em andamento (sobrevive a recarregar a página). */
export interface LiveRun {
  id: 'live'
  kind: RunKind
  startedAt: number
  paused: boolean
  pausedAt?: number
  pausedMs: number
  segments: RunPoint[][]
  steps: number
  /** true quando os passos vêm de um sensor (senão são estimados pela distância) */
  stepSensor: boolean
  /** true quando o sensor é o contador de passos do celular (app nativo, conta em segundo plano) */
  stepNative?: boolean
  /** Último valor lido do contador de passos do celular (cumulativo desde que ele ligou) */
  stepBase?: number
}

export interface Session {
  id: string
  date: string
  startedAt: number
  endedAt?: number
  status: 'active' | 'completed' | 'discarded'
  paused: boolean
  pausedAt?: number
  pausedMs: number
  planId?: string
  weekday?: Weekday
  title: string
  exercises: SessionExercise[]
  plannedCardio: PlannedCardio[]
  currentIndex: number
  restEndsAt?: number
  restTotalSec?: number
  notes: string
  kcalEstimate?: number
  /** Marcado no calendário sem registrar séries ("treinei hoje") */
  quick?: boolean
  demo?: boolean
}

export interface BodyEntry {
  id: string
  date: string
  weightKg?: number
  abdomenCm?: number
  waistCm?: number
  chestCm?: number
  armCm?: number
  forearmCm?: number
  thighCm?: number
  calfCm?: number
  hipCm?: number
  bodyFatPct?: number
  notes?: string
  demo?: boolean
}

export type PhotoPose = 'frente' | 'lado' | 'costas'

export interface ProgressPhoto {
  id: string
  date: string
  pose: PhotoPose
  blob: Blob
  thumb: Blob
  notes?: string
  demo?: boolean
}

export interface HabitEntry {
  date: string
  waterMl?: number
  sleepHours?: number
  sleepQuality?: number
  walkMin?: number
  steps?: number
  energy?: number
  soreness?: number
  readiness?: number
  nutrition?: number
  notes?: string
  demo?: boolean
  /** Hábitos personalizados: id do hábito → quantidade marcada no dia */
  marks?: Record<string, number>
}

export type HabitKind = 'good' | 'bad'

/** Hábito personalizável: bons dão XP, ruins tiram. */
export interface HabitDef {
  id: string
  name: string
  emoji: string
  kind: HabitKind
  /** 'check' = uma vez por dia; 'count' = pode marcar várias vezes (copos, doses...) */
  mode: 'check' | 'count'
  /** Nome da unidade para 'count' (ex.: copo) */
  unit?: string
  /** XP por marcação (sempre positivo; hábitos ruins subtraem) */
  xp: number
  /** Meta diária (hábitos bons do tipo 'count'): o XP conta até a meta */
  target?: number
  order: number
  archived?: boolean
  createdAt: number
}

/** Treino montado pelo usuário (reutilizável). */
export interface WorkoutTemplate {
  id: string
  name: string
  focus: RegionId[]
  exercises: PlannedExercise[]
  createdAt: number
  updatedAt: number
  lastUsedAt?: number
}

export interface PersonalRecord {
  id: string
  exerciseId: string
  kind: 'weight' | 'e1rm' | 'reps' | 'volume'
  value: number
  weightKg: number
  reps: number
  date: string
  sessionId: string
  demo?: boolean
}

export interface UnlockedAchievement {
  id: string
  unlockedAt: number
  demo?: boolean
}

export type CustomExercise = Exercise & { custom: true; createdAt: number }
