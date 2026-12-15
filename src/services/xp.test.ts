import { describe, expect, it } from 'vitest'
import type { Plan, Session } from '../db/models'
import { buildLedger, levelInfo, rankOf, xpForNext } from './xp'
import { isoDate, addDays, weekdayOf } from '../lib/dates'

const session = (date: string, sets = 10, id = date): Session => ({
  id,
  date,
  startedAt: 0,
  status: 'completed',
  paused: false,
  pausedMs: 0,
  title: 'T',
  exercises: [{ uid: 'e', exerciseId: 'x', repMin: 8, repMax: 12, rir: 2, restSec: 60, sets: Array.from({ length: sets }, (_, i) => ({ uid: `s${i}`, weightKg: 10, reps: 10, done: true })) }],
  plannedCardio: [],
  currentIndex: 0,
  notes: '',
})

/** Plano em que só `restWd` é descanso. */
const planWithRest = (restWd: number) =>
  ({ days: Array.from({ length: 7 }, (_, i) => ({ weekday: i, kind: i === restWd ? 'rest' : 'strength', exercises: [], cardio: [], muscles: [], title: '' })) }) as unknown as Plan

describe('níveis', () => {
  it('sobe de nível nos limiares', () => {
    expect(levelInfo(0).level).toBe(1)
    expect(levelInfo(xpForNext(1) - 1).level).toBe(1)
    expect(levelInfo(xpForNext(1)).level).toBe(2)
    expect(rankOf(1)).toBe('E')
    expect(rankOf(5)).toBe('D')
    expect(rankOf(50)).toBe('S')
  })

  it('treino concluído rende XP base + séries + bônus da missão', () => {
    const today = new Date()
    const l = buildLedger({ sessions: [session(isoDate(today))], cardio: [], body: [], habits: [], plan: planWithRest(-1) }, undefined, today)
    expect(l.total).toBe(40 + 30 + 30)
    expect(l.streak).toBe(1)
  })

  it('descanso planejado não quebra a sequência; dia de treino perdido quebra', () => {
    const today = new Date()
    const d = (n: number) => isoDate(addDays(today, -n))
    const restWd = weekdayOf(addDays(today, -1))
    const sessions = [session(d(0)), session(d(2)), session(d(4))]
    const l = buildLedger({ sessions, cardio: [], body: [], habits: [], plan: planWithRest(restWd) }, undefined, today)
    // hoje ✓, ontem descanso, anteontem ✓, d3 perdido → sequência 2
    expect(l.streak).toBe(2)
  })

  it('excluir a sessão recém-concluída mede o XP de antes', () => {
    const today = new Date()
    const s = session(isoDate(today))
    const input = { sessions: [s], cardio: [], body: [], habits: [], plan: planWithRest(-1) }
    expect(buildLedger(input, s.id, today).total).toBe(0)
  })
})

describe('sequência de dias treinados', () => {
  const cardio = (date: string, minutes = 20) => ({ id: `c${date}`, date, startedAt: 0, kind: 'walk' as const, minutes, intensity: 'leve' as const, kcalEstimate: 0 })

  it('cardio também conta para a sequência', () => {
    const today = new Date()
    const d = (n: number) => isoDate(addDays(today, -n))
    const l = buildLedger({ sessions: [session(d(1))], cardio: [cardio(d(0), 5)], body: [], habits: [], plan: planWithRest(-1) }, undefined, today)
    expect(l.trainedDays.has(d(0))).toBe(true)
    expect(l.streak).toBe(2)
  })

  it('hoje ainda sem treino não zera a sequência e o recorde é guardado', () => {
    const today = new Date()
    const d = (n: number) => isoDate(addDays(today, -n))
    // 4 dias seguidos, um dia perdido, depois ontem e anteontem
    const sessions = [d(8), d(7), d(6), d(5), d(2), d(1)].map((x) => session(x))
    const l = buildLedger({ sessions, cardio: [], body: [], habits: [], plan: planWithRest(-1) }, undefined, today)
    expect(l.streak).toBe(2)
    expect(l.bestStreak).toBe(4)
    expect(l.firstDay).toBe(d(8))
  })
})
