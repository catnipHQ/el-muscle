import type { Profile } from '../db/models'
import { GYM_EQUIPMENT } from '../data/muscles'

export function makeProfile(patch: Partial<Profile> = {}): Profile {
  return {
    id: 'me',
    name: 'Teste',
    age: 30,
    heightCm: 178,
    weightKg: 82,
    experience: 'intermediario',
    trainingDays: [0, 1, 2, 3, 4],
    sessionMinutes: 60,
    location: 'academia',
    equipment: GYM_EQUIPMENT,
    priorityRegions: [],
    limitations: [],
    limitationNotes: '',
    cardioPrefs: [],
    goals: { primary: 'hipertrofia', secondary: [] },
    preferredSplit: 'auto',
    createdAt: 0,
    updatedAt: 0,
    ...patch,
  }
}
