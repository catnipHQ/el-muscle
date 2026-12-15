import { db, getSettings } from '../db/db'
import type { PersonalRecord, Plan, PlanDay, PlannedExercise, Session, SessionExercise, SetLog, Weekday, CardioEntry } from '../db/models'
import { getExercise } from '../data/exercises'
import { applyWeekModifiers, suggestNext } from '../engine/progression'
import { exerciseHistory } from './history'
import { uid } from '../lib/id'
import { isoDate } from '../lib/dates'
import { e1rm } from '../lib/format'
import { STRENGTH_MET, estimateKcal } from '../data/cardio'
import { checkAchievements } from './gamification'

function blankSets(n: number, weight: number, reps: number): SetLog[] {
  return Array.from({ length: n }, () => ({ uid: uid('set'), weightKg: weight, reps, done: false }))
}

/** Cria o exercício da sessão com valores pré-preenchidos a partir do último treino (sem aplicar progressões sozinho). */
export async function buildSessionExercise(exerciseId: string, sets: number, repMin: number, repMax: number, rir: number, restSec: number): Promise<SessionExercise> {
  const ex = getExercise(exerciseId)
  const hist = await exerciseHistory(exerciseId, 1)
  const last = hist[0]
  let list: SetLog[]
  if (last) {
    const lastSets = last.sets.filter((s) => !s.warmup)
    list = Array.from({ length: sets }, (_, i) => {
      const ref = lastSets[Math.min(i, lastSets.length - 1)]
      return { uid: uid('set'), weightKg: ref.weightKg, reps: ref.reps, done: false }
    })
  } else {
    list = blankSets(sets, 0, ex?.loadType === 'time' ? repMin : repMax)
  }
  return { uid: uid('se'), exerciseId, repMin, repMax, rir, restSec, sets: list }
}

export async function startSessionFromDay(plan: Plan, weekday: Weekday, opts: { lighter?: boolean } = {}): Promise<Session> {
  const existing = await db.sessions.where('status').equals('active').first()
  if (existing) return existing
  let day: PlanDay = applyWeekModifiers(plan.days[weekday], plan)
  if (opts.lighter) {
    day = {
      ...day,
      exercises: day.exercises.map((pe) => ({ ...pe, sets: pe.role === 'main' ? pe.sets : Math.max(1, pe.sets - 1), rir: pe.rir + 1 })),
    }
  }
  const exercises: SessionExercise[] = []
  for (const pe of day.exercises) exercises.push(await buildSessionExercise(pe.exerciseId, pe.sets, pe.repMin, pe.repMax, pe.rir, pe.restSec))
  const now = Date.now()
  const session: Session = {
    id: uid('ses'),
    date: isoDate(),
    startedAt: now,
    status: 'active',
    paused: false,
    pausedMs: 0,
    planId: plan.id,
    weekday,
    title: day.title,
    exercises,
    plannedCardio: day.cardio,
    currentIndex: 0,
    notes: '',
    demo: plan.demo,
  }
  await db.sessions.put(session)
  return session
}

/** Inicia um treino montado na hora (por foco ou salvo em "Meus treinos"). */
export async function startCustomSession(title: string, planned: PlannedExercise[]): Promise<Session> {
  const existing = await db.sessions.where('status').equals('active').first()
  if (existing) return existing
  const exercises: SessionExercise[] = []
  for (const pe of planned) exercises.push(await buildSessionExercise(pe.exerciseId, pe.sets, pe.repMin, pe.repMax, pe.rir, pe.restSec))
  const session: Session = {
    id: uid('ses'),
    date: isoDate(),
    startedAt: Date.now(),
    status: 'active',
    paused: false,
    pausedMs: 0,
    title,
    exercises,
    plannedCardio: [],
    currentIndex: 0,
    notes: '',
  }
  await db.sessions.put(session)
  return session
}

export async function startEmptySession(title = 'Treino livre'): Promise<Session> {
  const existing = await db.sessions.where('status').equals('active').first()
  if (existing) return existing
  const session: Session = {
    id: uid('ses'),
    date: isoDate(),
    startedAt: Date.now(),
    status: 'active',
    paused: false,
    pausedMs: 0,
    title,
    exercises: [],
    plannedCardio: [],
    currentIndex: 0,
    notes: '',
  }
  await db.sessions.put(session)
  return session
}

/** Marca um dia como treinado pelo calendário, sem registrar séries. */
export async function markDayTrained(date: string, title: string, weekday?: Weekday, planId?: string): Promise<Session> {
  const t = new Date(`${date}T12:00:00`).getTime()
  const session: Session = {
    id: uid('ses'),
    date,
    startedAt: t,
    endedAt: t,
    status: 'completed',
    paused: false,
    pausedMs: 0,
    planId,
    weekday,
    title,
    exercises: [],
    plannedCardio: [],
    currentIndex: 0,
    notes: '',
    quick: true,
  }
  await db.sessions.put(session)
  const settings = await getSettings()
  await checkAchievements(settings.weeklyGoalSessions ?? 3)
  return session
}

/** Desfaz uma marcação rápida do calendário (treinos registrados com séries não são apagados aqui). */
export async function unmarkDay(date: string): Promise<void> {
  const quick = await db.sessions.where('date').equals(date).filter((s) => !!s.quick).primaryKeys()
  await db.sessions.bulkDelete(quick)
}

export async function saveSession(s: Session): Promise<void> {
  await db.sessions.put(s)
}

export function activeMs(s: Session, now = Date.now()): number {
  const end = s.endedAt ?? (s.paused && s.pausedAt ? s.pausedAt : now)
  return Math.max(0, end - s.startedAt - s.pausedMs)
}

export interface NewRecord {
  exerciseId: string
  kind: PersonalRecord['kind']
  value: number
  previous?: number
}

/** Verifica se uma série concluída supera recordes anteriores (para alertas durante o treino). */
export async function checkSetRecord(exerciseId: string, set: SetLog, sessionId: string): Promise<NewRecord | null> {
  const ex = getExercise(exerciseId)
  if (!ex || !set.done || set.warmup || set.reps <= 0) return null
  const recs = await db.records.where('exerciseId').equals(exerciseId).toArray()
  const by = (k: PersonalRecord['kind']) => recs.find((r) => r.kind === k && r.sessionId !== sessionId)
  if (ex.loadType === 'weight' && set.weightKg > 0) {
    const est = e1rm(set.weightKg, set.reps)
    const prev = by('e1rm')
    if (!prev) return null // primeira vez: não é "recorde" ainda
    if (est > prev.value + 0.01) return { exerciseId, kind: 'e1rm', value: est, previous: prev.value }
    const pw = by('weight')
    if (pw && set.weightKg > pw.value) return { exerciseId, kind: 'weight', value: set.weightKg, previous: pw.value }
  } else {
    const prev = by('reps')
    if (prev && set.reps > prev.value) return { exerciseId, kind: 'reps', value: set.reps, previous: prev.value }
  }
  return null
}

/** Atualiza a tabela de recordes com os dados de uma sessão concluída. Retorna os recordes batidos. */
export async function updateRecords(session: Session): Promise<NewRecord[]> {
  const fresh: NewRecord[] = []
  for (const se of session.exercises) {
    const ex = getExercise(se.exerciseId)
    if (!ex || ex.type === 'cardio' || ex.type === 'mobility') continue
    const done = se.sets.filter((s) => s.done && !s.warmup && s.reps > 0)
    if (!done.length) continue
    const recs = await db.records.where('exerciseId').equals(se.exerciseId).toArray()
    const existing = new Map(recs.map((r) => [r.kind, r]))
    const candidates: { kind: PersonalRecord['kind']; value: number; set: SetLog }[] = []
    if (ex.loadType === 'weight') {
      const heaviest = done.reduce((a, b) => (b.weightKg > a.weightKg || (b.weightKg === a.weightKg && b.reps > a.reps) ? b : a))
      const best = done.reduce((a, b) => (e1rm(b.weightKg, b.reps) > e1rm(a.weightKg, a.reps) ? b : a))
      candidates.push({ kind: 'weight', value: heaviest.weightKg, set: heaviest })
      candidates.push({ kind: 'e1rm', value: Math.round(e1rm(best.weightKg, best.reps) * 10) / 10, set: best })
      const vol = done.reduce((v, s) => v + s.weightKg * s.reps, 0)
      candidates.push({ kind: 'volume', value: vol, set: best })
    } else {
      const most = done.reduce((a, b) => (b.reps > a.reps ? b : a))
      candidates.push({ kind: 'reps', value: most.reps, set: most })
    }
    for (const c of candidates) {
      const prev = existing.get(c.kind)
      if (c.value <= 0) continue
      if (!prev || c.value > prev.value + 0.001) {
        await db.records.put({
          id: `${se.exerciseId}:${c.kind}`,
          exerciseId: se.exerciseId,
          kind: c.kind,
          value: c.value,
          weightKg: c.set.weightKg,
          reps: c.set.reps,
          date: session.date,
          sessionId: session.id,
          demo: session.demo,
        })
        if (prev && c.kind !== 'volume') {
          fresh.push({ exerciseId: se.exerciseId, kind: c.kind, value: c.value, previous: prev.value })
          c.set.pr = true
        }
      }
    }
  }
  return fresh
}

export async function finishSession(s: Session, weightKg: number): Promise<{ session: Session; records: NewRecord[]; achievements: string[] }> {
  const now = Date.now()
  const ended: Session = { ...s, status: 'completed', endedAt: s.paused && s.pausedAt ? s.pausedAt : now, paused: false, restEndsAt: undefined }
  // Remove séries não concluídas de exercícios sem nenhuma série feita? Mantemos o registro fiel: apenas séries concluídas contam.
  const minutes = activeMs(ended) / 60000
  ended.kcalEstimate = estimateKcal(STRENGTH_MET, weightKg, Math.min(minutes, 180) * 0.8)
  const records = await updateRecords(ended)
  await db.sessions.put(ended)
  const settings = await getSettings()
  const plan = ended.planId ? await db.plans.get(ended.planId) : undefined
  const weeklyGoal = settings.weeklyGoalSessions ?? plan?.days.filter((d) => d.kind === 'strength').length ?? 3
  const ach = await checkAchievements(weeklyGoal, ended.demo)
  return { session: ended, records, achievements: ach.map((a) => a.title) }
}

export async function discardSession(s: Session): Promise<void> {
  await db.sessions.delete(s.id)
}

export async function logCardio(entry: Omit<CardioEntry, 'id'>): Promise<CardioEntry> {
  const e = { ...entry, id: uid('car') }
  await db.cardio.put(e)
  const settings = await getSettings()
  await checkAchievements(settings.weeklyGoalSessions ?? 3, entry.demo)
  return e
}

export { suggestNext }

// ---------------------------------------------------------------- Edição de dias que já passaram

/**
 * Rascunho de um treino registrado depois do dia (ex.: o de ontem). Não é salvo aqui:
 * a tela de edição só grava ao tocar em Salvar. Com `fromPlan`, já vem com os
 * exercícios que o plano previa para aquele dia, com as séries marcadas como feitas.
 */
export async function draftPastSession(date: string, opts: { plan?: Plan; weekday?: Weekday; fromPlan?: boolean } = {}): Promise<Session> {
  const start = new Date(`${date}T12:00:00`).getTime()
  const day = opts.plan && opts.weekday !== undefined ? opts.plan.days[opts.weekday] : undefined
  const exercises: SessionExercise[] = []
  if (opts.fromPlan && day?.kind === 'strength') {
    for (const pe of day.exercises) {
      const se = await buildSessionExercise(pe.exerciseId, pe.sets, pe.repMin, pe.repMax, pe.rir, pe.restSec)
      se.sets = se.sets.map((x) => ({ ...x, done: true }))
      exercises.push(se)
    }
  }
  return {
    id: uid('ses'),
    date,
    startedAt: start,
    endedAt: start + 60 * 60000,
    status: 'completed',
    paused: false,
    pausedMs: 0,
    planId: opts.plan?.id,
    weekday: opts.weekday,
    title: day?.kind === 'strength' ? day.title : 'Musculação',
    exercises,
    plannedCardio: [],
    currentIndex: 0,
    notes: '',
  }
}

/** Grava um treino editado depois de concluído (ou registrado num dia que já passou). */
export async function saveEditedSession(s: Session, weightKg: number): Promise<Session> {
  const hasSets = s.exercises.some((e) => e.sets.some((x) => x.done))
  const minutes = activeMs(s) / 60000
  const out: Session = {
    ...s,
    status: 'completed',
    paused: false,
    pausedAt: undefined,
    restEndsAt: undefined,
    restTotalSec: undefined,
    currentIndex: 0,
    quick: hasSets ? undefined : true,
    kcalEstimate: estimateKcal(STRENGTH_MET, weightKg, Math.min(minutes, 180) * 0.8),
  }
  await updateRecords(out)
  await db.sessions.put(out)
  const settings = await getSettings()
  await checkAchievements(settings.weeklyGoalSessions ?? 3, out.demo)
  return out
}

/** Apaga um treino concluído e os recordes que vinham dele. */
export async function deleteSession(id: string): Promise<void> {
  await db.transaction('rw', db.sessions, db.records, async () => {
    await db.sessions.delete(id)
    await db.records.filter((r) => r.sessionId === id).delete()
  })
}
