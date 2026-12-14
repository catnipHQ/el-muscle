import Dexie, { type EntityTable } from 'dexie'
import type {
  BodyEntry,
  CardioEntry,
  CustomExercise,
  HabitEntry,
  PersonalRecord,
  Plan,
  Profile,
  ProgressPhoto,
  Session,
  Settings,
  UnlockedAchievement,
} from './models'

export const DB_NAME = 'el-muscle'
export const SCHEMA_VERSION = 1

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

  constructor(name = DB_NAME) {
    super(name)
    // Novas versões do esquema devem ser adicionadas com this.version(n).stores(...).upgrade(...)
    this.version(SCHEMA_VERSION).stores({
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
