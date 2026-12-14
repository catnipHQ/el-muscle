import { db } from '../db/db'
import type { Session } from '../db/models'
import type { ExerciseHistoryEntry } from '../engine/progression'

/** Histórico de um exercício (mais recente primeiro). */
export async function exerciseHistory(exerciseId: string, limit = 12, excludeSessionId?: string): Promise<ExerciseHistoryEntry[]> {
  const sessions = await db.sessions.where('status').equals('completed').reverse().sortBy('startedAt')
  return historyFromSessions(sessions, exerciseId, limit, excludeSessionId)
}

export function historyFromSessions(sessions: Session[], exerciseId: string, limit = 12, excludeSessionId?: string): ExerciseHistoryEntry[] {
  const out: ExerciseHistoryEntry[] = []
  const sorted = [...sessions].filter((s) => s.status === 'completed').sort((a, b) => b.startedAt - a.startedAt)
  for (const s of sorted) {
    if (s.id === excludeSessionId) continue
    for (const se of s.exercises) {
      if (se.exerciseId !== exerciseId || se.skipped) continue
      const sets = se.sets.filter((x) => x.done)
      if (!sets.length) continue
      out.push({ date: s.date, sessionId: s.id, repMin: se.repMin, repMax: se.repMax, sets })
    }
    if (out.length >= limit) break
  }
  return out
}

export async function recentExerciseIds(days = 60): Promise<string[]> {
  const since = Date.now() - days * 86400000
  const sessions = await db.sessions.where('startedAt').above(since).toArray()
  return [...new Set(sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId)))]
}
