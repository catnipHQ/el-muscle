import { describe, expect, it } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { BUILTIN_EXERCISES, allExercises, getExercise, searchExercises, timeUnit } from './index'
import { MUSCLES } from '../muscles'

describe('biblioteca de exercícios', () => {
  it('possui pelo menos 100 exercícios com IDs únicos', () => {
    expect(BUILTIN_EXERCISES.length).toBeGreaterThanOrEqual(100)
    const ids = new Set(BUILTIN_EXERCISES.map((e) => e.id))
    expect(ids.size).toBe(BUILTIN_EXERCISES.length)
  })

  it('tem metadados completos e coerentes', () => {
    for (const e of BUILTIN_EXERCISES) {
      expect(e.namePt, e.id).toBeTruthy()
      expect(e.nameEn, e.id).toBeTruthy()
      expect(e.primary.length, e.id).toBeGreaterThan(0)
      for (const m of [...e.primary, ...e.secondary]) expect(MUSCLES[m], `${e.id}:${m}`).toBeDefined()
      expect(e.equipment.length, e.id).toBeGreaterThan(0)
      expect(e.steps.length, e.id).toBeGreaterThanOrEqual(3)
      expect(e.mistakes.length, e.id).toBeGreaterThanOrEqual(2)
      expect(e.cautions.length, e.id).toBeGreaterThanOrEqual(1)
      expect(e.breathing, e.id).toBeTruthy()
      expect(e.repRange[0], e.id).toBeLessThanOrEqual(e.repRange[1])
      expect(e.defaultSets, e.id).toBeGreaterThan(0)
    }
  })

  it('alternativas apontam para exercícios existentes', () => {
    for (const e of BUILTIN_EXERCISES) {
      for (const a of e.alternatives) {
        expect(getExercise(a), `${e.id} -> ${a}`).toBeDefined()
        expect(a).not.toBe(e.id)
      }
    }
  })

  // Confere as mídias contra o índice do dataset aberto, quando disponível localmente.
  const indexPath = process.env.FEDB_INDEX
  it.skipIf(!indexPath || !existsSync(indexPath))('mídias existem no free-exercise-db', () => {
    const ids = new Set(
      readFileSync(indexPath!, 'utf8')
        .split('\n')
        .map((l) => l.split(' | ')[0].trim()),
    )
    for (const e of BUILTIN_EXERCISES) {
      if (e.media?.freeExerciseDbId) expect(ids.has(e.media.freeExerciseDbId), e.id).toBe(true)
    }
  })
})

describe('busca e unidade de tempo', () => {
  it('encontra por nome sem acento, por músculo e por equipamento', () => {
    const all = allExercises()
    expect(searchExercises(all, 'esteira').map((e) => e.id)).toContain('esteira')
    expect(searchExercises(all, 'triceps').length).toBeGreaterThan(0)
    expect(searchExercises(all, 'halteres').length).toBeGreaterThan(0)
    // Resultado pelo nome vem antes dos que só batem pelo músculo
    expect(searchExercises(all, 'supino')[0].namePt.toLowerCase()).toMatch(/^supino/)
  })
  it('cardio é em minutos e isometria em segundos', () => {
    expect(timeUnit(getExercise('esteira'))).toBe('min')
    expect(timeUnit(allExercises().find((e) => e.loadType === 'time' && e.type !== 'cardio'))).toBe('s')
    expect(timeUnit(allExercises().find((e) => e.loadType === 'weight'))).toBeNull()
  })
})
