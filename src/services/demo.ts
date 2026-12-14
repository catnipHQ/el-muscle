import { db, getSettings, updateSettings, ALL_TABLES } from '../db/db'
import type { BodyEntry, CardioEntry, HabitEntry, Profile, ProgressPhoto, Session, SessionExercise } from '../db/models'
import { GYM_EQUIPMENT } from '../data/muscles'
import { getExercise } from '../data/exercises'
import { cardioKcal, STRENGTH_MET, estimateKcal } from '../data/cardio'
import { addDays, isoDate, startOfWeek, weekdayOf } from '../lib/dates'
import { uid, rng } from '../lib/id'
import { createPlan } from './plans'
import { updateRecords, finishSession } from './sessions'
import { checkAchievements } from './gamification'

export const DEMO_PROFILE: Omit<Profile, 'createdAt' | 'updatedAt'> = {
  id: 'me',
  name: 'Atleta Demo',
  age: 29,
  sex: 'masculino',
  heightCm: 178,
  weightKg: 86,
  targetWeightKg: 80,
  experience: 'intermediario',
  trainingDays: [0, 1, 2, 3, 4, 5],
  sessionMinutes: 60,
  location: 'academia',
  equipment: GYM_EQUIPMENT,
  priorityRegions: ['abdomen', 'peitoral'],
  limitations: [],
  limitationNotes: '',
  cardioPrefs: ['incline_treadmill', 'bike', 'walk', 'hiit'],
  goals: { primary: 'recomposicao', secondary: ['gordura_abdominal'] },
  preferredSplit: 'auto',
}

/** Desenha uma "foto" fictícia (silhueta com o rótulo DEMO) para testar a comparação de fotos. */
async function fakePhoto(label: string, waist: number): Promise<Blob> {
  const c = document.createElement('canvas')
  c.width = 480
  c.height = 640
  const g = c.getContext('2d')
  if (!g) return new Blob([], { type: 'image/png' })
  const grd = g.createLinearGradient(0, 0, 0, 640)
  grd.addColorStop(0, '#26262b')
  grd.addColorStop(1, '#141416')
  g.fillStyle = grd
  g.fillRect(0, 0, 480, 640)
  g.fillStyle = '#3a3a41'
  g.beginPath()
  g.arc(240, 120, 48, 0, Math.PI * 2)
  g.fill()
  const w = 70 + (waist - 80) * 2.2
  g.beginPath()
  g.moveTo(240 - 110, 190)
  g.quadraticCurveTo(240, 170, 240 + 110, 190)
  g.lineTo(240 + w, 390)
  g.lineTo(240 + 80, 600)
  g.lineTo(240 - 80, 600)
  g.lineTo(240 - w, 390)
  g.closePath()
  g.fill()
  g.fillStyle = '#ff5a1f'
  g.font = 'bold 28px sans-serif'
  g.fillText('DEMO', 20, 44)
  g.fillStyle = '#a1a1aa'
  g.font = '20px sans-serif'
  g.fillText(label, 20, 620)
  return new Promise((res) => c.toBlob((b) => res(b ?? new Blob()), 'image/jpeg', 0.8))
}

export async function loadDemo(weeks = 8): Promise<void> {
  const hadProfile = !!(await db.profile.get('me'))
  if (hadProfile) throw new Error('Já existe um perfil. Apague seus dados ou exporte um backup antes de carregar a demonstração.')
  const now = Date.now()
  const profile: Profile = { ...DEMO_PROFILE, createdAt: now, updatedAt: now }
  await db.profile.put(profile)
  await updateSettings({ demo: true, abFocus: true })
  const plan = await createPlan(profile, { demo: true })
  const random = rng(2026)

  const start = addDays(startOfWeek(new Date()), -weeks * 7)
  plan.cycleStart = isoDate(start)
  await db.plans.put(plan)

  // Cargas iniciais por exercício (simula progressão ao longo das semanas)
  const baseLoad = (id: string) => {
    const ex = getExercise(id)!
    if (ex.loadType !== 'weight') return 0
    const big = ex.type === 'compound' ? (ex.equipment.includes('barbell') || ex.equipment.includes('machine') ? 50 : 20) : 10
    return big + Math.round(random() * 10)
  }
  const loads = new Map<string, number>()

  let weight = 86.4
  let waist = 94
  const body: BodyEntry[] = []
  const habits: HabitEntry[] = []
  const cardio: CardioEntry[] = []
  for (let d = 0; d < weeks * 7 + weekdayOf(); d++) {
    const date = addDays(start, d)
    const iso = isoDate(date)
    const wd = weekdayOf(date)
    const day = plan.days[wd]
    weight += -0.045 + (random() - 0.5) * 0.5
    waist -= 0.05
    if (wd === 0 || wd === 3) body.push({ id: uid('body'), date: iso, weightKg: Math.round(weight * 10) / 10, waistCm: Math.round(waist * 10) / 10, abdomenCm: Math.round((waist + 3) * 10) / 10, demo: true })
    if (random() > 0.25)
      habits.push({
        date: iso,
        demo: true,
        waterMl: 1500 + Math.round(random() * 8) * 250,
        sleepHours: Math.round((6 + random() * 2.5) * 2) / 2,
        sleepQuality: 2 + Math.round(random() * 3),
        energy: 2 + Math.round(random() * 3),
        soreness: 1 + Math.round(random() * 3),
        steps: 5000 + Math.round(random() * 7000),
        nutrition: 2 + Math.round(random() * 3),
      })
    const missed = random() < 0.1
    if (day.kind === 'strength' && !missed && date.getTime() < now - 3600000) {
      const startedAt = date.getTime() + 18 * 3600000 + Math.round(random() * 3600000)
      const week = Math.floor(d / 7)
      const exercises: SessionExercise[] = day.exercises.map((pe) => {
        if (!loads.has(pe.exerciseId)) loads.set(pe.exerciseId, baseLoad(pe.exerciseId))
        const ex = getExercise(pe.exerciseId)!
        const w = (loads.get(pe.exerciseId) ?? 0) + (ex.loadIncrementKg || 0) * Math.floor(week / 2)
        return {
          uid: uid('se'),
          exerciseId: pe.exerciseId,
          repMin: pe.repMin,
          repMax: pe.repMax,
          rir: pe.rir,
          restSec: pe.restSec,
          sets: Array.from({ length: pe.sets }, (_, i) => ({
            uid: uid('set'),
            weightKg: w,
            reps: Math.max(pe.repMin, pe.repMax - i - Math.round(random() * 2) + (week % 2)),
            rir: 1 + Math.round(random() * 2),
            done: true,
            completedAt: startedAt + i * 120000,
          })),
        }
      })
      const session: Session = {
        id: uid('ses'),
        date: iso,
        startedAt,
        endedAt: startedAt + day.estimatedMin * 60000,
        status: 'completed',
        paused: false,
        pausedMs: 0,
        planId: plan.id,
        weekday: wd,
        title: day.title,
        exercises,
        plannedCardio: day.cardio,
        currentIndex: 0,
        notes: '',
        kcalEstimate: estimateKcal(STRENGTH_MET, weight, day.estimatedMin * 0.8),
        demo: true,
      }
      await updateRecords(session)
      await db.sessions.put(session)
    }
    for (const c of day.cardio) {
      if (missed || date.getTime() > now) continue
      cardio.push({
        id: uid('car'),
        date: iso,
        startedAt: date.getTime() + 19 * 3600000,
        kind: c.kind,
        minutes: c.minutes,
        intensity: c.intensity,
        speedKmh: c.speedKmh,
        inclinePct: c.inclinePct,
        intervals: c.intervals,
        kcalEstimate: cardioKcal(c.kind, c.intensity, weight, c.minutes),
        demo: true,
      })
    }
  }
  await db.body.bulkPut(body)
  await db.habits.bulkPut(habits)
  await db.cardio.bulkPut(cardio)
  const photos: ProgressPhoto[] = []
  for (const [i, entry] of [body[0], body[body.length - 1]].entries()) {
    if (!entry) continue
    const blob = await fakePhoto(`${entry.date.split('-').reverse().join('/')} · cintura ${entry.waistCm} cm`, entry.waistCm ?? 90)
    photos.push({ id: uid('ph'), date: entry.date, pose: 'frente', blob, thumb: blob, notes: i === 0 ? 'Início (demonstração)' : 'Atual (demonstração)', demo: true })
  }
  await db.photos.bulkPut(photos)
  await db.profile.update('me', { weightKg: Math.round(weight * 10) / 10 })
  await checkAchievements(plan.days.filter((d) => d.kind === 'strength').length, true)
}

/** Remove todos os registros marcados como demonstração. Se o perfil foi criado pela demo, ele também é removido. */
export async function clearDemo(): Promise<void> {
  const settings = await getSettings()
  await db.transaction('rw', ALL_TABLES.map((t) => db.table(t)), async () => {
    for (const t of ['plans', 'sessions', 'cardio', 'body', 'photos', 'habits', 'records', 'achievements'] as const) {
      await db.table(t).filter((r: { demo?: boolean }) => !!r.demo).delete()
    }
    if (settings.demo) {
      await db.profile.delete('me')
      await db.settings.update('app', { demo: false, abFocus: false })
    }
  })
}

/** Simula um treino rápido (modo de testes): conclui o treino do dia com valores sugeridos. */
export async function simulateWorkout(sessionId: string): Promise<void> {
  const s = await db.sessions.get(sessionId)
  if (!s) return
  const profile = await db.profile.get('me')
  const t = Date.now()
  for (const se of s.exercises)
    se.sets = se.sets.map((x, i) => ({ ...x, weightKg: x.weightKg || 20, reps: x.reps || se.repMax, rir: 2, done: true, completedAt: t + i }))
  s.startedAt = t - 50 * 60000
  await finishSession(s, profile?.weightKg ?? 75)
}
