import { describe, expect, it } from 'vitest'
import { suggestNext, cycleInfo, weekRir, applyWeekModifiers } from './progression'
import { getExercise } from '../data/exercises'
import { readinessFrom, estimateRecovery } from './recovery'
import type { SetLog, Session } from '../db/models'

const sets = (w: number, reps: number[], rir?: number): SetLog[] => reps.map((r, i) => ({ uid: String(i), weightKg: w, reps: r, rir, done: true }))
const bench = getExercise('supino_reto_barra')!
const target = { repMin: 8, repMax: 12, rir: 2 }

describe('progressão de carga', () => {
  it('primeira vez orienta a escolha de carga', () => {
    expect(suggestNext(bench, [], target).kind).toBe('first_time')
  })
  it('sugere aumento de carga quando todas as séries atingem o topo da faixa com esforço adequado', () => {
    const s = suggestNext(bench, [{ date: '2026-12-01', sessionId: 'a', repMin: 8, repMax: 12, sets: sets(60, [12, 12, 12], 2) }], target)
    expect(s.kind).toBe('increase_load')
    expect(s.weightKg).toBe(60 + bench.loadIncrementKg)
    expect(s.reps).toBe(8)
  })
  it('não aumenta carga se a série foi até a falha', () => {
    const s = suggestNext(bench, [{ date: '2026-12-01', sessionId: 'a', repMin: 8, repMax: 12, sets: sets(60, [12, 12, 12], 0) }], target)
    expect(s.kind).not.toBe('increase_load')
  })
  it('progressão dupla: sugere +1 repetição dentro da faixa', () => {
    const s = suggestNext(bench, [{ date: '2026-12-01', sessionId: 'a', repMin: 8, repMax: 12, sets: sets(60, [10, 9, 9], 2) }], target)
    expect(s.kind).toBe('increase_reps')
    expect(s.weightKg).toBe(60)
    expect(s.reps).toBe(10)
  })
  it('sugere reduzir carga após duas sessões abaixo da faixa', () => {
    const h = [
      { date: '2026-12-08', sessionId: 'b', repMin: 8, repMax: 12, sets: sets(70, [7, 6, 6], 1) },
      { date: '2026-12-04', sessionId: 'a', repMin: 8, repMax: 12, sets: sets(70, [7, 7, 6], 1) },
    ]
    const s = suggestNext(bench, h, target)
    expect(s.kind).toBe('reduce_load')
    expect(s.weightKg).toBeLessThan(70)
  })
  it('detecta queda de desempenho (fadiga)', () => {
    const h = [
      { date: '2026-12-10', sessionId: 'c', repMin: 8, repMax: 12, sets: sets(60, [8, 8, 8], 1) },
      { date: '2026-12-07', sessionId: 'b', repMin: 8, repMax: 12, sets: sets(65, [8, 8, 8], 1) },
      { date: '2026-12-04', sessionId: 'a', repMin: 8, repMax: 12, sets: sets(70, [8, 8, 8], 1) },
    ]
    expect(suggestNext(bench, h, target).fatigue).toBe(true)
  })
  it('exercícios por tempo progridem em segundos', () => {
    const plank = getExercise('prancha')!
    const s = suggestNext(plank, [{ date: '2026-12-01', sessionId: 'a', repMin: 20, repMax: 60, sets: sets(0, [60, 60]) }], { repMin: 20, repMax: 60, rir: 2 })
    expect(s.kind).toBe('increase_time')
  })
})

describe('periodização', () => {
  const plan = { cycleStart: '2026-11-30', cycleWeeks: 5, deloadWeek: 5 }
  it('calcula semana do ciclo e deload', () => {
    expect(cycleInfo(plan, new Date(2026, 10, 30)).week).toBe(1)
    expect(cycleInfo(plan, new Date(2026, 11, 28)).isDeload).toBe(true)
    expect(cycleInfo(plan, new Date(2027, 0, 4)).week).toBe(1)
  })
  it('RIR começa mais leve e deload reduz volume', () => {
    expect(weekRir(2, 1, plan)).toBe(3)
    expect(weekRir(2, 4, plan)).toBe(1)
    expect(weekRir(2, 5, plan)).toBe(4)
    const day = { weekday: 0 as const, kind: 'strength' as const, title: 'x', muscles: [], cardio: [], intensity: 'moderada' as const, estimatedMin: 0, exercises: [{ uid: '1', exerciseId: 'supino_reto_barra', sets: 4, repMin: 8, repMax: 12, rir: 2, restSec: 120, role: 'main' as const }] }
    expect(applyWeekModifiers(day, plan, new Date(2026, 11, 28)).exercises[0].sets).toBe(2)
  })
})

describe('prontidão e recuperação', () => {
  it('sono curto e energia baixa sugerem treino mais leve', () => {
    expect(readinessFrom({ date: '2026-12-14', sleepHours: 4.5, energy: 1, soreness: 4 }).suggestLighter).toBe(true)
    expect(readinessFrom({ date: '2026-12-14', sleepHours: 8, energy: 4 }).level).toBe('alta')
    expect(readinessFrom(undefined).level).toBe('sem_dados')
  })
  it('estima recuperação muscular pelo histórico', () => {
    const now = Date.now()
    const session: Session = {
      id: 's', date: '2026-12-14', startedAt: now - 3600000, endedAt: now - 3600000, status: 'completed', paused: false, pausedMs: 0, title: 't',
      plannedCardio: [], currentIndex: 0, notes: '',
      exercises: [{ uid: 'e', exerciseId: 'supino_reto_barra', repMin: 8, repMax: 12, rir: 2, restSec: 120, sets: sets(60, [10, 10, 10, 10]) }],
    }
    const r = estimateRecovery([session], now)
    expect(r.chest.percent).toBeLessThan(10)
    expect(r.quads.percent).toBe(100)
  })
})
