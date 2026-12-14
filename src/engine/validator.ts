import type { Plan, PlanDay, Profile, ValidationIssue } from '../db/models'
import type { MuscleId } from '../data/types'
import { getExercise, hasEquipment, isContraindicated } from '../data/exercises'
import { MUSCLES, PULL_PATTERNS, PUSH_PATTERNS, LOWER_MUSCLES, UPPER_MUSCLES } from '../data/muscles'
import { EXPERIENCE, MAJOR_MUSCLES, goalParams } from './goals'
import { cardioModerateEquivalent, dayMinutes, totalSets, weeklyVolume } from './volume'

export interface ValidationContext {
  profile: Profile
  /** Alvos semanais por músculo calculados pelo gerador (opcional, para planos editados manualmente). */
  targets?: Partial<Record<MuscleId, number>>
}

const isLifting = (d: PlanDay) => d.exercises.some((e) => getExercise(e.exerciseId)?.type !== 'mobility')

/** Volume máximo recomendado por músculo/semana (séries efetivas) antes de sinalizar excesso. */
export function maxWeeklySets(profile: Profile): number {
  return profile.experience === 'iniciante' ? 16 : profile.experience === 'intermediario' ? 22 : 26
}

/**
 * Validação de qualidade da rotina. Retorna problemas encontrados com severidade.
 * O gerador usa esta função para corrigir o plano antes de apresentá-lo ao usuário.
 */
export function validatePlan(plan: Pick<Plan, 'days'>, ctx: ValidationContext): ValidationIssue[] {
  const { profile } = ctx
  const issues: ValidationIssue[] = []
  const ep = EXPERIENCE[profile.experience]
  const gp = goalParams(profile.goals.primary, profile.goals.secondary)
  const vol = weeklyVolume(plan.days)
  const maxSets = maxWeeklySets(profile)
  const liftingDays = plan.days.filter(isLifting)

  // 1. Volume excessivo / insuficiente
  for (const m of Object.keys(vol) as MuscleId[]) {
    if (vol[m] > maxSets) {
      issues.push({ code: `volume_excess:${m}`, severity: 'warning', message: `${MUSCLES[m].label}: ${Math.round(vol[m])} séries semanais — acima do recomendado para seu nível (${maxSets}).` })
    }
  }
  if (liftingDays.length) {
    const minMajor = gp.volumeFactor < 0.85 ? 4 : 6
    for (const m of MAJOR_MUSCLES) {
      if (vol[m] === 0) {
        issues.push({ code: `neglected:${m}`, severity: 'error', message: `${MUSCLES[m].label} não recebe nenhum estímulo na semana.` })
      } else if (vol[m] < minMajor) {
        issues.push({ code: `volume_low:${m}`, severity: 'warning', message: `${MUSCLES[m].label}: apenas ${Math.round(vol[m] * 10) / 10} séries semanais (mínimo sugerido ${minMajor}).` })
      }
    }
  }

  // 2. Recuperação: mesmo músculo com volume direto relevante em dias consecutivos
  for (let i = 0; i < 7; i++) {
    const a = plan.days[i]
    const b = plan.days[(i + 1) % 7]
    if (!a || !b || !isLifting(a) || !isLifting(b)) continue
    const heavy = (d: PlanDay) => {
      const res = new Map<MuscleId, number>()
      for (const pe of d.exercises) {
        const ex = getExercise(pe.exerciseId)
        if (!ex || ex.type === 'core' || ex.type === 'mobility') continue
        for (const m of ex.primary) res.set(m, (res.get(m) ?? 0) + pe.sets * (ex.recoveryDemand >= 2 ? 1 : 0.6))
      }
      return res
    }
    const ha = heavy(a)
    const hb = heavy(b)
    const conflicts = [...ha.keys()].filter((m) => (ha.get(m) ?? 0) >= 4 && (hb.get(m) ?? 0) >= 4 && MUSCLES[m].size !== 'small')
    if (conflicts.length) {
      issues.push({
        code: `recovery:${a.weekday}`,
        severity: 'warning',
        message: `Pouca recuperação: ${conflicts.map((m) => MUSCLES[m].label.toLowerCase()).join(', ')} treinados intensamente em dias seguidos.`,
      })
    }
  }

  // 3. Exercícios redundantes e incompatibilidades
  for (const d of plan.days) {
    const seen = new Set<string>()
    const patternKey = new Map<string, number>()
    for (const pe of d.exercises) {
      const ex = getExercise(pe.exerciseId)
      if (!ex) {
        issues.push({ code: `missing:${pe.uid}`, severity: 'error', message: `Exercício desconhecido no plano (${pe.exerciseId}).` })
        continue
      }
      if (seen.has(ex.id)) issues.push({ code: `duplicate:${d.weekday}:${ex.id}`, severity: 'error', message: `${ex.namePt} aparece duas vezes no mesmo treino.` })
      seen.add(ex.id)
      const key = `${ex.pattern}|${ex.primary[0]}|${ex.equipment.join('+')}`
      patternKey.set(key, (patternKey.get(key) ?? 0) + 1)
      if (!hasEquipment(ex, profile.equipment))
        issues.push({ code: `equipment:${d.weekday}:${ex.id}`, severity: 'error', message: `${ex.namePt} exige equipamento indisponível.` })
      if (isContraindicated(ex, profile.limitations))
        issues.push({ code: `limitation:${d.weekday}:${ex.id}`, severity: 'error', message: `${ex.namePt} não é indicado para as limitações informadas.` })
      if (profile.experience === 'iniciante' && ex.complexity > ep.maxComplexity)
        issues.push({ code: `complexity:${d.weekday}:${ex.id}`, severity: 'warning', message: `${ex.namePt} tem alta complexidade técnica para iniciantes.` })
      if (pe.rir < 1 && profile.experience !== 'avancado')
        issues.push({ code: `intensity:${d.weekday}:${ex.id}`, severity: 'warning', message: `${ex.namePt}: treinar até a falha com frequência não é necessário no seu nível.` })
    }
    for (const [key, count] of patternKey)
      if (count > 1) {
        const [pattern] = key.split('|')
        if (!['elbow_flexion', 'elbow_extension', 'shoulder_abduction'].includes(pattern))
          issues.push({ code: `redundant:${d.weekday}:${key}`, severity: 'info', message: `${d.title}: exercícios muito semelhantes no mesmo treino.` })
      }

    // 4. Duração
    if (d.kind === 'strength' || d.exercises.length) {
      const min = dayMinutes(d)
      if (min > profile.sessionMinutes * 1.1)
        issues.push({ code: `duration:${d.weekday}`, severity: 'warning', message: `${d.title}: duração estimada de ${min} min excede o tempo disponível (${profile.sessionMinutes} min).` })
    }
    if (totalSets(d) > ep.maxSetsPerSession + 2)
      issues.push({ code: `session_sets:${d.weekday}`, severity: 'warning', message: `${d.title}: ${totalSets(d)} séries em uma sessão — fadiga elevada para seu nível.` })
  }

  // 5. Equilíbrio empurrar x puxar e superiores x inferiores
  let push = 0
  let pull = 0
  for (const d of plan.days)
    for (const pe of d.exercises) {
      const ex = getExercise(pe.exerciseId)
      if (!ex) continue
      if (PUSH_PATTERNS.includes(ex.pattern) && ex.pattern !== 'elbow_extension') push += pe.sets
      if (PULL_PATTERNS.includes(ex.pattern) && ex.pattern !== 'elbow_flexion' && ex.pattern !== 'shrug') pull += pe.sets
    }
  if (push > 0 && pull > 0) {
    const ratio = push / pull
    if (ratio > 1.5) issues.push({ code: 'push_pull', severity: 'warning', message: `Mais empurrar (${push} séries) do que puxar (${pull}) — risco de desequilíbrio nos ombros.` })
    else if (ratio < 0.6) issues.push({ code: 'pull_push', severity: 'info', message: `Volume de puxar bem maior que o de empurrar (${pull} x ${push}).` })
  } else if (push > 0 && pull === 0) issues.push({ code: 'push_pull', severity: 'warning', message: 'Nenhum exercício de puxar na semana.' })

  const upper = UPPER_MUSCLES.reduce((s, m) => s + vol[m], 0)
  const lower = LOWER_MUSCLES.reduce((s, m) => s + vol[m], 0)
  const legPriority = profile.priorityRegions.some((r) => ['pernas', 'gluteos', 'panturrilhas'].includes(r))
  const upperPriority = profile.priorityRegions.some((r) => ['peitoral', 'costas', 'ombros', 'biceps', 'triceps', 'antebracos'].includes(r))
  if (upper + lower > 0) {
    const lowerShare = lower / (upper + lower)
    if (lowerShare < 0.25 && !upperPriority) issues.push({ code: 'upper_lower', severity: 'warning', message: 'Membros inferiores com pouco volume em relação aos superiores.' })
    if (lowerShare > 0.6 && !legPriority) issues.push({ code: 'lower_upper', severity: 'info', message: 'Membros superiores com pouco volume em relação aos inferiores.' })
  }

  // 6. Cardio
  const hiitDays = plan.days.filter((d) => d.cardio.some((c) => c.kind === 'hiit' || c.intensity === 'vigorosa'))
  const hiitLimit = profile.experience === 'iniciante' ? 1 : 2
  if (hiitDays.length > hiitLimit)
    issues.push({ code: 'hiit_excess', severity: 'warning', message: `${hiitDays.length} sessões de cardio intenso na semana — máximo sugerido ${hiitLimit}.` })
  for (let i = 0; i < 7; i++) {
    const a = plan.days[i]
    const b = plan.days[(i + 1) % 7]
    const intense = (d: PlanDay) => d.cardio.some((c) => c.kind === 'hiit' || c.intensity === 'vigorosa')
    if (a && b && intense(a) && intense(b))
      issues.push({ code: `hiit_consecutive:${a.weekday}`, severity: 'warning', message: 'Cardio intenso em dias consecutivos.' })
    const legHeavy = (d: PlanDay) =>
      d.exercises.some((pe) => {
        const ex = getExercise(pe.exerciseId)
        return !!ex && pe.sets >= 3 && ex.recoveryDemand >= 2 && ex.primary.some((m) => m === 'quads' || m === 'hamstrings' || m === 'glutes')
      })
    if (a && b && intense(a) && legHeavy(b))
      issues.push({ code: `hiit_before_legs:${a.weekday}`, severity: 'info', message: 'Cardio intenso na véspera de treino de pernas pode reduzir o desempenho.' })
  }
  const cardioEq = cardioModerateEquivalent(plan)
  if (cardioEq > 360) issues.push({ code: 'cardio_excess', severity: 'warning', message: `Cardio semanal muito alto (≈${cardioEq} min equivalentes) — pode prejudicar a recuperação.` })

  // 7. Descanso
  const restDays = plan.days.filter((d) => d.kind === 'rest' || d.kind === 'recovery').length
  if (restDays === 0) issues.push({ code: 'no_rest', severity: 'error', message: 'A semana não tem nenhum dia de descanso ou recuperação.' })
  let streak = 0
  let maxStreak = 0
  for (let i = 0; i < 14; i++) {
    const d = plan.days[i % 7]
    if (d && isLifting(d)) streak++
    else streak = 0
    maxStreak = Math.max(maxStreak, Math.min(streak, 7))
  }
  if (maxStreak >= 5 && profile.experience !== 'avancado')
    issues.push({ code: 'streak', severity: 'info', message: `${maxStreak} dias seguidos de musculação — monitore a recuperação.` })

  return issues
}

export function issueScore(issues: ValidationIssue[]): number {
  return issues.reduce((s, i) => s + (i.fixed ? 0 : i.severity === 'error' ? 10 : i.severity === 'warning' ? 3 : 0.5), 0)
}
