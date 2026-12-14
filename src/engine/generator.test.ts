import { describe, expect, it } from 'vitest'
import { generatePlan, regenerateDay, substitutes } from './generator'
import { makeProfile } from '../test/fixtures'
import { getExercise, hasEquipment, isContraindicated } from '../data/exercises'
import { weeklyVolume, dayMinutes, cardioModerateEquivalent } from './volume'
import { validatePlan } from './validator'
import { GOAL_IDS } from './goals'
import type { Experience, Weekday } from '../db/models'
import type { Equipment } from '../data/types'

const LEVELS: Experience[] = ['iniciante', 'intermediario', 'avancado']
const DAYSETS: Weekday[][] = [
  [0, 2, 4],
  [0, 1, 3, 4],
  [0, 1, 2, 3, 4],
  [0, 1, 2, 3, 4, 5],
  [0, 1, 2, 3, 4, 5, 6],
]

describe('gerador de treinos', () => {
  it('gera rotinas válidas para todos os objetivos, níveis e de 3 a 7 dias', () => {
    for (const goal of GOAL_IDS)
      for (const level of LEVELS)
        for (const days of DAYSETS) {
          const profile = makeProfile({ experience: level, trainingDays: days, goals: { primary: goal, secondary: [] } })
          const plan = generatePlan({ profile, seed: 7 })
          const label = `${goal}/${level}/${days.length}d`
          expect(plan.days).toHaveLength(7)
          const errors = plan.issues.filter((i) => i.severity === 'error' && !i.fixed)
          expect(errors, label + JSON.stringify(errors)).toEqual([])
          // Sempre há pelo menos um dia de descanso ou recuperação
          expect(plan.days.some((d) => d.kind === 'rest' || d.kind === 'recovery'), label).toBe(true)
          // Grandes grupos musculares recebem estímulo
          const vol = weeklyVolume(plan.days)
          for (const m of ['chest', 'lats', 'quads', 'hamstrings'] as const) expect(vol[m], `${label} ${m}`).toBeGreaterThan(0)
          // Nenhum treino muito acima do tempo disponível
          for (const d of plan.days) expect(dayMinutes(d), label).toBeLessThanOrEqual(profile.sessionMinutes * 1.15)
          // Musculação apenas nos dias disponíveis
          for (const d of plan.days) if (d.kind === 'strength') expect(days).toContain(d.weekday)
          // Cardio intenso limitado
          const intense = plan.days.filter((d) => d.cardio.some((c) => c.kind === 'hiit' || c.intensity === 'vigorosa'))
          expect(intense.length, label).toBeLessThanOrEqual(level === 'iniciante' ? 1 : 2)
          expect(cardioModerateEquivalent(plan)).toBeLessThanOrEqual(360)
        }
  })

  it('é determinístico para a mesma semente', () => {
    const profile = makeProfile()
    const a = generatePlan({ profile, seed: 123 })
    const b = generatePlan({ profile, seed: 123 })
    expect(a.days.map((d) => d.exercises.map((e) => e.exerciseId))).toEqual(b.days.map((d) => d.exercises.map((e) => e.exerciseId)))
  })

  it('respeita os equipamentos disponíveis (treino em casa)', () => {
    const equipment: Equipment[] = ['bodyweight', 'dumbbell', 'band']
    const profile = makeProfile({ location: 'casa', equipment })
    const plan = generatePlan({ profile, seed: 3 })
    for (const d of plan.days) for (const pe of d.exercises) expect(hasEquipment(getExercise(pe.exerciseId)!, equipment), pe.exerciseId).toBe(true)
  })

  it('funciona apenas com peso corporal', () => {
    const profile = makeProfile({ location: 'casa', equipment: ['bodyweight'], trainingDays: [0, 2, 4], experience: 'iniciante' })
    const plan = generatePlan({ profile, seed: 1 })
    expect(plan.days.filter((d) => d.kind === 'strength').length).toBeGreaterThan(0)
    for (const d of plan.days) for (const pe of d.exercises) expect(getExercise(pe.exerciseId)!.equipment.every((e) => e === 'bodyweight')).toBe(true)
  })

  it('exclui exercícios contraindicados para limitações informadas', () => {
    const profile = makeProfile({ limitations: ['lombar', 'joelho', 'impacto'] })
    const plan = generatePlan({ profile, seed: 9 })
    for (const d of plan.days) for (const pe of d.exercises) expect(isContraindicated(getExercise(pe.exerciseId)!, profile.limitations), pe.exerciseId).toBe(false)
    for (const d of plan.days) for (const c of d.cardio) expect(['run', 'jump_rope']).not.toContain(c.kind)
  })

  it('evita treinar o mesmo grupo intensamente em dias consecutivos quando há opção', () => {
    const profile = makeProfile({ trainingDays: [0, 1, 2, 3, 4, 5], experience: 'avancado' })
    const plan = generatePlan({ profile, seed: 5 })
    const issues = validatePlan(plan, { profile })
    expect(issues.filter((i) => i.code.startsWith('recovery')).length).toBeLessThanOrEqual(1)
  })

  it('aumenta o volume das regiões prioritárias', () => {
    const base = generatePlan({ profile: makeProfile(), seed: 11 })
    const prio = generatePlan({ profile: makeProfile({ priorityRegions: ['peitoral'] }), seed: 11 })
    expect(weeklyVolume(prio.days).chest).toBeGreaterThan(weeklyVolume(base.days).chest)
  })

  it('foco abdominal inclui core em 3 dias e explica que não há perda localizada', () => {
    const profile = makeProfile({ goals: { primary: 'gordura_abdominal', secondary: [] } })
    const plan = generatePlan({ profile, seed: 2, abFocus: true })
    const coreDays = plan.days.filter((d) => d.exercises.some((pe) => getExercise(pe.exerciseId)!.type === 'core'))
    expect(coreDays.length).toBeGreaterThanOrEqual(3)
    expect(plan.rationale.join(' ')).toMatch(/não queimam gordura localizada/)
  })

  it('treinos começam pelos exercícios principais', () => {
    const plan = generatePlan({ profile: makeProfile(), seed: 4 })
    for (const d of plan.days.filter((x) => x.kind === 'strength')) expect(d.exercises[0].role).toBe('main')
  })

  it('iniciantes não recebem treinos até a falha nem exercícios muito técnicos', () => {
    const plan = generatePlan({ profile: makeProfile({ experience: 'iniciante' }), seed: 8 })
    for (const d of plan.days)
      for (const pe of d.exercises) {
        expect(pe.rir).toBeGreaterThanOrEqual(1)
        expect(getExercise(pe.exerciseId)!.complexity).toBeLessThanOrEqual(2)
      }
  })

  it('divisões escolhidas pelo usuário são respeitadas', () => {
    for (const split of ['abc', 'abcd', 'abcde', 'ppl', 'upper_lower', 'full_body', 'cardio_combo'] as const) {
      const profile = makeProfile({ preferredSplit: split, trainingDays: [0, 1, 2, 3, 4, 5], experience: 'avancado' })
      const plan = generatePlan({ profile, seed: 6 })
      expect(plan.split).toBe(split)
      expect(plan.issues.filter((i) => i.severity === 'error' && !i.fixed), split).toEqual([])
    }
  })

  it('regenera apenas o dia escolhido', () => {
    const profile = makeProfile()
    const plan = generatePlan({ profile, seed: 21 })
    const day = plan.days.find((d) => d.kind === 'strength')!
    const next = regenerateDay(plan, day.weekday, { profile, seed: 99 })
    for (const d of plan.days)
      if (d.weekday !== day.weekday) expect(next.days[d.weekday].exercises.map((e) => e.exerciseId)).toEqual(d.exercises.map((e) => e.exerciseId))
    expect(next.days[day.weekday].exercises.map((e) => e.exerciseId)).not.toEqual(day.exercises.map((e) => e.exerciseId))
  })

  it('preserva exercícios principais ao gerar novo ciclo', () => {
    const profile = makeProfile()
    const first = generatePlan({ profile, seed: 31 })
    const second = generatePlan({ profile, seed: 77, previousPlan: first, rotateAccessories: true })
    const mains = (p: typeof first) => new Set(p.days.flatMap((d) => d.exercises.filter((e) => e.role === 'main').map((e) => e.exerciseId)))
    const a = mains(first)
    const b = mains(second)
    const kept = [...a].filter((x) => b.has(x)).length
    expect(kept / a.size).toBeGreaterThanOrEqual(0.6)
  })

  it('sugere substitutos compatíveis', () => {
    const profile = makeProfile({ location: 'casa', equipment: ['bodyweight', 'dumbbell'] })
    const subs = substitutes('supino_reto_barra', profile)
    expect(subs.length).toBeGreaterThan(0)
    for (const s of subs) expect(hasEquipment(s, profile.equipment)).toBe(true)
  })
})
