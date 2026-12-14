/**
 * Testes de integração dos serviços com IndexedDB simulado (fake-indexeddb):
 * plano → sessão → recordes → backup/restauração → demonstração.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { db, ALL_TABLES, getSettings } from '../db/db'
import type { SetLog } from '../db/models'
import { makeProfile } from '../test/fixtures'
import { createPlan, activePlan } from './plans'
import { startSessionFromDay, finishSession, checkSetRecord, discardSession, logCardio, buildSessionExercise } from './sessions'
import { exportBackup, importBackup, parseBackup, wipeAll } from './backup'
import { loadDemo, clearDemo } from './demo'
import { computeStats } from './gamification'
import { exerciseHistory } from './history'

async function reset() {
  await db.transaction('rw', ALL_TABLES.map((t) => db.table(t)), async () => {
    for (const t of ALL_TABLES) await db.table(t).clear()
  })
}

function doAll(sets: SetLog[], weightKg: number, reps: number): SetLog[] {
  return sets.map((s, i) => ({ ...s, weightKg, reps, done: true, completedAt: Date.now() + i }))
}

async function completeWorkout(weightKg: number, reps: number) {
  const plan = (await activePlan())!
  const wd = plan.days.find((d) => d.kind === 'strength')!.weekday
  const s = await startSessionFromDay(plan, wd)
  s.exercises = s.exercises.map((e) => ({ ...e, sets: doAll(e.sets, weightKg, reps) }))
  return finishSession(s, 80)
}

describe('fluxo de treino', () => {
  beforeEach(reset)

  it('cria plano ativo e inicia sessão com os exercícios do dia', async () => {
    const profile = makeProfile()
    await db.profile.put(profile)
    const plan = await createPlan(profile)
    expect(plan.active).toBe(1)
    const wd = plan.days.find((d) => d.kind === 'strength')!.weekday
    const s = await startSessionFromDay(plan, wd)
    expect(s.status).toBe('active')
    expect(s.exercises.length).toBe(plan.days[wd].exercises.length)
    // Iniciar de novo retoma a mesma sessão ativa (sem duplicar)
    const again = await startSessionFromDay(plan, wd)
    expect(again.id).toBe(s.id)
    await discardSession(s)
    expect(await db.sessions.count()).toBe(0)
  })

  it('gerar novo plano desativa o anterior', async () => {
    const profile = makeProfile()
    const a = await createPlan(profile)
    const b = await createPlan(profile, { newCycle: true })
    expect((await db.plans.get(a.id))!.active).toBe(0)
    expect((await activePlan())!.id).toBe(b.id)
  })

  it('registra recordes só quando superam um recorde anterior', async () => {
    const profile = makeProfile()
    await db.profile.put(profile)
    await createPlan(profile)
    const first = await completeWorkout(40, 8)
    expect(first.session.status).toBe('completed')
    expect(first.records).toHaveLength(0) // primeira vez não é "recorde batido"
    expect(await db.records.count()).toBeGreaterThan(0)

    const second = await completeWorkout(45, 8)
    expect(second.records.length).toBeGreaterThan(0)
    expect(second.records.every((r) => r.previous !== undefined && r.value > r.previous)).toBe(true)
    // Sets marcados como PR contam para a estatística de recordes
    const stats = await computeStats(3)
    expect(stats.prs).toBeGreaterThan(0)
    expect(stats.sessions).toBe(2)
  })

  it('alerta de recorde durante o treino compara com sessões anteriores', async () => {
    const profile = makeProfile()
    await db.profile.put(profile)
    await createPlan(profile)
    const done = await completeWorkout(50, 8)
    const exId = done.session.exercises.find((e) => e.sets.some((s) => s.weightKg > 0))!.exerciseId
    const better = await checkSetRecord(exId, { uid: 'x', weightKg: 60, reps: 8, done: true }, 'outra-sessao')
    expect(better).not.toBeNull()
    const worse = await checkSetRecord(exId, { uid: 'y', weightKg: 30, reps: 5, done: true }, 'outra-sessao')
    expect(worse).toBeNull()
  })

  it('pré-preenche cargas a partir do último treino, sem progredir sozinho', async () => {
    const profile = makeProfile()
    await db.profile.put(profile)
    await createPlan(profile)
    const done = await completeWorkout(42.5, 10)
    const exId = done.session.exercises[0].exerciseId
    const hist = await exerciseHistory(exId)
    expect(hist[0].sets[0].weightKg).toBe(42.5)
    const se = await buildSessionExercise(exId, 3, 6, 10, 2, 120)
    expect(se.sets.every((s) => s.weightKg === 42.5 && s.reps === 10 && !s.done)).toBe(true)
  })

  it('tempo de treino desconta pausas (relógio real)', async () => {
    const profile = makeProfile()
    await db.profile.put(profile)
    const plan = await createPlan(profile)
    const s = await startSessionFromDay(plan, plan.days.find((d) => d.kind === 'strength')!.weekday)
    const t0 = Date.now()
    s.startedAt = t0 - 30 * 60000
    s.pausedMs = 10 * 60000
    const { session } = await finishSession(s, 80)
    const activeMin = (session.endedAt! - session.startedAt - session.pausedMs) / 60000
    expect(Math.round(activeMin)).toBe(20)
    expect(session.kcalEstimate).toBeGreaterThan(0)
  })
})

describe('backup', () => {
  beforeEach(reset)

  it('exporta e restaura todos os dados (ida e volta)', async () => {
    const profile = makeProfile({ name: 'Backup' })
    await db.profile.put(profile)
    await createPlan(profile)
    await completeWorkout(40, 10)
    await db.body.put({ id: 'b1', date: '2026-01-01', weightKg: 80, waistCm: 90 })
    await logCardio({ date: '2026-01-02', startedAt: 1, kind: 'walk', minutes: 30, intensity: 'moderada', kcalEstimate: 140 })
    const before = Object.fromEntries(await Promise.all(ALL_TABLES.filter((t) => t !== 'photos').map(async (t) => [t, await db.table(t).count()] as const)))

    const file = await exportBackup({ includePhotos: false })
    const text = JSON.stringify(file)
    await wipeAll()
    expect(await db.profile.count()).toBe(0)

    await importBackup(parseBackup(text))
    for (const [t, n] of Object.entries(before)) expect(await db.table(t).count(), t).toBe(n)
    expect((await db.profile.get('me'))!.name).toBe('Backup')
    expect((await db.body.get('b1'))!.waistCm).toBe(90)
  })

  it('rejeita arquivos inválidos ou de outro app', () => {
    expect(() => parseBackup('não é json')).toThrow(/JSON/)
    expect(() => parseBackup(JSON.stringify({ app: 'outro', schema: 1, tables: {} }))).toThrow(/não é um backup/)
    expect(() => parseBackup(JSON.stringify({ app: 'el-muscle', schema: 999, tables: {} }))).toThrow(/versão mais nova/)
  })
})

describe('modo demonstração', () => {
  beforeEach(reset)

  it('carrega dados fictícios marcados e remove tudo ao limpar', async () => {
    await loadDemo(3)
    expect((await getSettings()).demo).toBe(true)
    expect((await db.profile.get('me'))!.name).toMatch(/Demo/)
    const sessions = await db.sessions.toArray()
    expect(sessions.length).toBeGreaterThan(3)
    expect(sessions.every((s) => s.demo)).toBe(true)
    expect((await db.body.toArray()).every((b) => b.demo)).toBe(true)

    await clearDemo()
    for (const t of ['plans', 'sessions', 'cardio', 'body', 'photos', 'habits', 'records', 'achievements'] as const) expect(await db.table(t).count(), t).toBe(0)
    expect(await db.profile.count()).toBe(0)
    expect((await getSettings()).demo).toBe(false)
  })

  it('não sobrescreve um perfil real', async () => {
    await db.profile.put(makeProfile())
    await expect(loadDemo(2)).rejects.toThrow(/Já existe um perfil/)
  })
})
