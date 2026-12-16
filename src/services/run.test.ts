import { describe, expect, it } from 'vitest'
import type { HabitDef, RunPoint } from '../db/models'
import { acceptPoint, elevationGain, fmtPace, haversine, kmSplits, nativeStepDelta, totalMeters } from './run'
import { PERFECT_DAY_XP, habitDay, habitXp } from './habits'
import { buildLedger } from './xp'

/** Trajeto reto para o norte: `n` pontos a cada `stepM` metros, um a cada `dtS` segundos. */
function line(n: number, stepM: number, dtS: number, t0 = 0, alt: (i: number) => number | null = () => null): RunPoint[] {
  const dLat = stepM / 111195 // metros por grau de latitude
  return Array.from({ length: n }, (_, i) => [-23.5 + i * dLat, -46.6, t0 + i * dtS * 1000, alt(i), 5] as RunPoint)
}

describe('contador de passos do celular', () => {
  it('primeira leitura só marca a base', () => {
    expect(nativeStepDelta(undefined, 52000)).toEqual({ add: 0, base: 52000 })
  })
  it('soma a diferença desde a última leitura, inclusive passos dados com o app em segundo plano', () => {
    expect(nativeStepDelta(52000, 53240)).toEqual({ add: 1240, base: 53240 })
  })
  it('sem leitura nova mantém tudo', () => {
    expect(nativeStepDelta(52000, null)).toEqual({ add: 0, base: 52000 })
  })
  it('celular reiniciou (contador zerou): conta o valor novo inteiro', () => {
    expect(nativeStepDelta(52000, 300)).toEqual({ add: 300, base: 300 })
  })
})

describe('corrida com GPS', () => {
  it('haversine mede ~1 km para 1 km', () => {
    const d = haversine([-23.5, -46.6], [-23.5 + 1000 / 111195, -46.6])
    expect(d).toBeGreaterThan(995)
    expect(d).toBeLessThan(1005)
  })

  it('soma a distância dos segmentos e calcula parciais de 5:00/km', () => {
    // 2,1 km a 10 m a cada 3 s = 300 s/km
    const seg = line(211, 10, 3)
    expect(totalMeters([seg])).toBeGreaterThan(2090)
    const splits = kmSplits([seg])
    expect(splits).toHaveLength(2)
    for (const s of splits) expect(Math.abs(s - 300)).toBeLessThan(3)
    expect(fmtPace(300)).toBe('5:00')
  })

  it('a pausa (novo segmento) não entra no tempo das parciais', () => {
    const a = line(51, 10, 3) // 500 m
    const last = a[a.length - 1]
    // retoma 10 minutos depois, do mesmo lugar
    const shift = last[0] + 23.5
    const b = line(53, 10, 3, last[2] + 600_000).map((p) => [p[0] + shift, p[1], p[2], p[3], p[4]] as RunPoint)
    const splits = kmSplits([a, b])
    expect(splits).toHaveLength(1)
    expect(splits[0]).toBeLessThan(320)
  })

  it('descarta pontos imprecisos, parados e saltos impossíveis', () => {
    const p0: RunPoint = [-23.5, -46.6, 0, null, 5]
    expect(acceptPoint(undefined, [-23.5, -46.6, 0, null, 80])).toBe(false)
    expect(acceptPoint(p0, [-23.5 + 1 / 111195, -46.6, 1000, null, 5])).toBe(false) // 1 m
    expect(acceptPoint(p0, [-23.5 + 500 / 111195, -46.6, 1000, null, 5])).toBe(false) // 500 m em 1 s
    expect(acceptPoint(p0, [-23.5 + 4 / 111195, -46.6, 1000, null, 5])).toBe(true)
  })

  it('ganho de elevação ignora o ruído pequeno', () => {
    const noisy = line(20, 10, 3, 0, (i) => 100 + (i % 2)) // oscila 1 m
    expect(elevationGain([noisy])).toBe(0)
    const climb = line(20, 10, 3, 0, (i) => 100 + i * 2) // sobe 38 m
    expect(elevationGain([climb])).toBeGreaterThanOrEqual(36)
  })
})

describe('hábitos e XP', () => {
  const water: HabitDef = { id: 'w', name: 'Água', emoji: '💧', kind: 'good', mode: 'count', unit: 'copo', xp: 2, target: 8, order: 0, createdAt: 0 }
  const sleep: HabitDef = { id: 's', name: 'Sono', emoji: '😴', kind: 'good', mode: 'check', xp: 10, order: 1, createdAt: 0 }
  const soda: HabitDef = { id: 'r', name: 'Refri', emoji: '🥤', kind: 'bad', mode: 'count', unit: 'copo', xp: 10, order: 2, createdAt: 0 }

  it('hábito bom conta até a meta; ruim tira por unidade', () => {
    expect(habitXp(water, 3)).toBe(6)
    expect(habitXp(water, 12)).toBe(16)
    expect(habitXp(sleep, 1)).toBe(10)
    expect(habitXp(soda, 2)).toBe(-20)
  })

  it('dia perfeito dá bônus e refrigerante tira XP do total', () => {
    const d = habitDay({ date: '2026-12-01', marks: { w: 8, s: 1, r: 2 } }, [water, sleep, soda])
    expect(d.perfect).toBe(true)
    expect(d.gained).toBe(16 + 10 + PERFECT_DAY_XP)
    expect(d.lost).toBe(20)
    const l = buildLedger({ sessions: [], cardio: [], body: [], habits: [{ date: '2026-12-01', marks: { r: 3 } }], habitDefs: [water, sleep, soda], plan: null }, undefined, new Date(2026, 11, 2))
    // nunca fica negativo
    expect(l.total).toBe(0)
    expect(l.habitByDate.get('2026-12-01')).toEqual({ gained: 0, lost: 30 })
  })
})
