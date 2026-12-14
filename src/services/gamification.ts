import { db } from '../db/db'
import type { Session } from '../db/models'
import { isoDate, startOfWeek, addDays } from '../lib/dates'

export interface Stats {
  sessions: number
  volumeKg: number
  prs: number
  cardioMin: number
  bodyEntries: number
  photos: number
  habitDays: number
  consistentWeeks: number
  bestStreakWeeks: number
  maxSessionVolume: number
}

export interface AchievementDef {
  id: string
  title: string
  description: string
  icon: 'dumbbell' | 'flame' | 'trophy' | 'heart' | 'ruler' | 'camera' | 'calendar' | 'moon' | 'zap' | 'mountain'
  check: (s: Stats) => boolean
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_workout', title: 'Primeiro passo', description: 'Conclua seu primeiro treino.', icon: 'dumbbell', check: (s) => s.sessions >= 1 },
  { id: 'ten_workouts', title: 'Hábito em construção', description: 'Conclua 10 treinos.', icon: 'dumbbell', check: (s) => s.sessions >= 10 },
  { id: 'fifty_workouts', title: 'Disciplina', description: 'Conclua 50 treinos.', icon: 'mountain', check: (s) => s.sessions >= 50 },
  { id: 'hundred_workouts', title: 'Centurião', description: 'Conclua 100 treinos.', icon: 'mountain', check: (s) => s.sessions >= 100 },
  { id: 'first_pr', title: 'Recorde pessoal', description: 'Bata seu primeiro recorde.', icon: 'trophy', check: (s) => s.prs >= 1 },
  { id: 'ten_prs', title: 'Em evolução', description: 'Acumule 10 recordes pessoais.', icon: 'trophy', check: (s) => s.prs >= 10 },
  { id: 'volume_10t', title: '10 toneladas', description: 'Mova 10.000 kg somando todos os treinos.', icon: 'zap', check: (s) => s.volumeKg >= 10000 },
  { id: 'volume_100t', title: '100 toneladas', description: 'Mova 100.000 kg somando todos os treinos.', icon: 'zap', check: (s) => s.volumeKg >= 100000 },
  { id: 'cardio_150', title: 'Coração em dia', description: 'Some 150 minutos de cardio.', icon: 'heart', check: (s) => s.cardioMin >= 150 },
  { id: 'cardio_1000', title: 'Fôlego de aço', description: 'Some 1.000 minutos de cardio.', icon: 'heart', check: (s) => s.cardioMin >= 1000 },
  { id: 'consistent_4', title: 'Um mês consistente', description: 'Cumpra a meta semanal por 4 semanas (seguidas ou não).', icon: 'calendar', check: (s) => s.consistentWeeks >= 4 },
  { id: 'streak_8', title: 'Constância', description: 'Cumpra a meta semanal por 8 semanas seguidas.', icon: 'flame', check: (s) => s.bestStreakWeeks >= 8 },
  { id: 'first_measure', title: 'Ponto de partida', description: 'Registre seu peso ou medidas.', icon: 'ruler', check: (s) => s.bodyEntries >= 1 },
  { id: 'measure_10', title: 'Acompanhamento', description: 'Faça 10 registros corporais.', icon: 'ruler', check: (s) => s.bodyEntries >= 10 },
  { id: 'first_photo', title: 'Antes e depois', description: 'Registre uma foto de progresso.', icon: 'camera', check: (s) => s.photos >= 1 },
  { id: 'habits_7', title: 'Recuperação consciente', description: 'Registre hábitos em 7 dias.', icon: 'moon', check: (s) => s.habitDays >= 7 },
]

/**
 * Semanas consistentes: semana em que o número de sessões concluídas atingiu a meta semanal
 * (dias de treino planejados). Dias de descanso planejados nunca contam contra o usuário.
 */
export function weeklyConsistency(sessions: Session[], weeklyGoal: number, now = new Date()) {
  const byWeek = new Map<string, number>()
  for (const s of sessions) {
    if (s.status !== 'completed') continue
    const wk = isoDate(startOfWeek(new Date(s.startedAt)))
    byWeek.set(wk, (byWeek.get(wk) ?? 0) + 1)
  }
  const goal = Math.max(1, weeklyGoal)
  let consistent = 0
  for (const v of byWeek.values()) if (v >= goal) consistent++
  // Sequência atual e melhor sequência (a semana atual em andamento não quebra a sequência)
  let best = 0
  let run = 0
  const first = sessions.length ? Math.min(...sessions.map((s) => s.startedAt)) : now.getTime()
  let wk = startOfWeek(new Date(first))
  const thisWeek = isoDate(startOfWeek(now))
  let current = 0
  while (isoDate(wk) <= thisWeek) {
    const key = isoDate(wk)
    const ok = (byWeek.get(key) ?? 0) >= goal
    if (ok) run++
    else if (key !== thisWeek) run = 0
    best = Math.max(best, run)
    current = run
    wk = addDays(wk, 7)
  }
  return { consistent, best, current, byWeek }
}

export async function computeStats(weeklyGoal: number): Promise<Stats> {
  const [sessions, cardio, body, photos, habits] = await Promise.all([
    db.sessions.where('status').equals('completed').toArray(),
    db.cardio.toArray(),
    db.body.count(),
    db.photos.count(),
    db.habits.count(),
  ])
  let volumeKg = 0
  let maxSessionVolume = 0
  // Recordes batidos = séries marcadas como PR (só ocorre quando já havia um recorde anterior)
  let prs = 0
  for (const s of sessions) {
    let v = 0
    for (const e of s.exercises)
      for (const x of e.sets) {
        if (x.done && !x.warmup) v += x.weightKg * x.reps
        if (x.pr) prs++
      }
    volumeKg += v
    maxSessionVolume = Math.max(maxSessionVolume, v)
  }
  const c = weeklyConsistency(sessions, weeklyGoal)
  return {
    sessions: sessions.length,
    volumeKg,
    prs,
    cardioMin: cardio.reduce((a, x) => a + x.minutes, 0),
    bodyEntries: body,
    photos,
    habitDays: habits,
    consistentWeeks: c.consistent,
    bestStreakWeeks: c.best,
    maxSessionVolume,
  }
}

export function xpFrom(s: Stats): number {
  return s.sessions * 50 + Math.round(s.cardioMin) + s.prs * 25 + s.bodyEntries * 10 + s.habitDays * 5 + s.consistentWeeks * 40
}

export function levelFrom(xp: number): { level: number; progress: number; next: number } {
  const level = Math.floor(Math.sqrt(xp / 120)) + 1
  const cur = (level - 1) ** 2 * 120
  const next = level ** 2 * 120
  return { level, progress: (xp - cur) / (next - cur), next }
}

/** Verifica e registra conquistas novas. Retorna as desbloqueadas agora. */
export async function checkAchievements(weeklyGoal: number, demo = false): Promise<AchievementDef[]> {
  const stats = await computeStats(weeklyGoal)
  const unlocked = new Set((await db.achievements.toArray()).map((a) => a.id))
  const fresh = ACHIEVEMENTS.filter((a) => !unlocked.has(a.id) && a.check(stats))
  if (fresh.length) await db.achievements.bulkPut(fresh.map((a) => ({ id: a.id, unlockedAt: Date.now(), demo: demo || undefined })))
  return fresh
}
