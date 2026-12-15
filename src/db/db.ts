import Dexie, { type EntityTable } from 'dexie'
import type {
  BodyEntry,
  CardioEntry,
  CustomExercise,
  HabitDef,
  HabitEntry,
  LiveRun,
  PersonalRecord,
  Plan,
  Profile,
  ProgressPhoto,
  Session,
  Settings,
  UnlockedAchievement,
  WorkoutTemplate,
} from './models'

export const DB_NAME = 'el-muscle'
export const SCHEMA_VERSION = 2

export class ElMuscleDB extends Dexie {
  profile!: EntityTable<Profile, 'id'>
  settings!: EntityTable<Settings, 'id'>
  plans!: EntityTable<Plan, 'id'>
  sessions!: EntityTable<Session, 'id'>
  cardio!: EntityTable<CardioEntry, 'id'>
  body!: EntityTable<BodyEntry, 'id'>
  photos!: EntityTable<ProgressPhoto, 'id'>
  habits!: EntityTable<HabitEntry, 'date'>
  records!: EntityTable<PersonalRecord, 'id'>
  achievements!: EntityTable<UnlockedAchievement, 'id'>
  customExercises!: EntityTable<CustomExercise, 'id'>
  habitDefs!: EntityTable<HabitDef, 'id'>
  workoutTemplates!: EntityTable<WorkoutTemplate, 'id'>
  liveRun!: EntityTable<LiveRun, 'id'>

  constructor(name = DB_NAME) {
    super(name)
    // Novas versões do esquema devem ser adicionadas com this.version(n).stores(...).upgrade(...)
    this.version(1).stores({
      profile: 'id',
      settings: 'id',
      plans: 'id, active, createdAt',
      sessions: 'id, date, status, startedAt',
      cardio: 'id, date, kind, sessionId',
      body: 'id, date',
      photos: 'id, date, pose',
      habits: 'date',
      records: 'id, exerciseId, date',
      achievements: 'id',
      customExercises: 'id',
    })
    // v2 (El Rise): hábitos personalizáveis, treinos salvos e corrida com GPS em andamento.
    this.version(2).stores({
      habitDefs: 'id, order',
      workoutTemplates: 'id, updatedAt',
      liveRun: 'id',
    })
  }
}

export const db = new ElMuscleDB()

export const ALL_TABLES = [
  'profile',
  'settings',
  'plans',
  'sessions',
  'cardio',
  'body',
  'photos',
  'habits',
  'records',
  'achievements',
  'customExercises',
  'habitDefs',
  'workoutTemplates',
] as const

export type TableName = (typeof ALL_TABLES)[number]

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  theme: 'dark',
  sound: true,
  vibration: true,
  keepAwake: true,
  autoRest: true,
  gamification: true,
  habits: true,
  abFocus: false,
  showRir: true,
  favorites: [],
  hiddenExercises: [],
  demo: false,
  dismissedTips: [],
  videos: {},
  weeklyGoalSessions: undefined,
}

export async function getSettings(): Promise<Settings> {
  const s = await db.settings.get('app')
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) }
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const current = await getSettings()
  await db.settings.put({ ...current, ...patch, id: 'app' })
}

/** Solicita armazenamento persistente para reduzir o risco de o navegador apagar os dados. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true
      return await navigator.storage.persist()
    }
  } catch {
    /* ignore */
  }
  return false
}
