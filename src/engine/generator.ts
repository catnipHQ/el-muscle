import type {
  DayKind,
  Plan,
  PlanDay,
  PlannedCardio,
  PlannedExercise,
  Profile,
  SplitId,
  ValidationIssue,
  Weekday,
} from '../db/models'
import type { CardioIntensity, CardioKind, Exercise, MovementPattern, MuscleId } from '../data/types'
import { allExercises, getExercise, hasEquipment, isContraindicated } from '../data/exercises'
import { CARDIO } from '../data/cardio'
import { MUSCLES, REGIONS } from '../data/muscles'
import { uid, rng } from '../lib/id'
import { isoDate, startOfWeek } from '../lib/dates'
import { EXPERIENCE, GOALS, MAJOR_MUSCLES, MUSCLE_VOLUME_WEIGHT, SPLITS, goalParams, type GoalParams } from './goals'
import { TEMPLATES, splitTemplates, templateLoad, type DayTemplate, type Slot } from './templates'
import { addExerciseVolume, dayMinutes, emptyVolume, strengthMinutes, totalSets, weeklyVolume } from './volume'
import { issueScore, maxWeeklySets, validatePlan } from './validator'

export interface GenerateOptions {
  profile: Profile
  favorites?: string[]
  hidden?: string[]
  /** IDs de exercícios usados recentemente (familiaridade) */
  recentExerciseIds?: string[]
  /** Plano anterior — preserva os exercícios principais para manter a progressão */
  previousPlan?: Plan
  /** Força a troca dos acessórios (novo ciclo / variação periódica) */
  rotateAccessories?: boolean
  abFocus?: boolean
  seed?: number
  split?: Exclude<SplitId, 'auto'>
  today?: Date
}

type Concrete = Exclude<SplitId, 'auto' | 'custom'>

interface Ctx {
  opts: GenerateOptions
  profile: Profile
  gp: GoalParams
  ep: (typeof EXPERIENCE)[keyof typeof EXPERIENCE]
  pool: Exercise[]
  favorites: Set<string>
  recent: Set<string>
  keepMain: Map<string, string> // templateId|slotIndex -> exerciseId
  previousIds: Set<string>
  priorityMuscles: Set<MuscleId>
  random: () => number
}

interface BuiltSlot extends Slot {
  day: Weekday
  templateId: string
  index: number
  exercise?: Exercise
  sets: number
}

// ---------------------------------------------------------------------------
// Utilidades de contexto
// ---------------------------------------------------------------------------

function buildCtx(opts: GenerateOptions): Ctx {
  const { profile } = opts
  const ep = EXPERIENCE[profile.experience]
  const hidden = new Set(opts.hidden ?? [])
  const pool = allExercises().filter(
    (e) =>
      !hidden.has(e.id) &&
      e.type !== 'cardio' &&
      e.type !== 'mobility' &&
      hasEquipment(e, profile.equipment) &&
      !isContraindicated(e, profile.limitations),
  )
  const priorityMuscles = new Set<MuscleId>()
  for (const r of profile.priorityRegions) for (const m of REGIONS[r].muscles) priorityMuscles.add(m)
  if (opts.abFocus || profile.goals.primary === 'gordura_abdominal') {
    priorityMuscles.add('abs')
    priorityMuscles.add('obliques')
  }
  const keepMain = new Map<string, string>()
  const previousIds = new Set<string>()
  if (opts.previousPlan) {
    for (const d of opts.previousPlan.days) {
      d.exercises.forEach((pe) => {
        previousIds.add(pe.exerciseId)
        if (pe.role === 'main' && d.templateId) keepMain.set(`${d.templateId}|${pe.exerciseId}`, pe.exerciseId)
      })
    }
  }
  return {
    opts,
    profile,
    gp: goalParams(profile.goals.primary, profile.goals.secondary),
    ep,
    pool,
    favorites: new Set(opts.favorites ?? []),
    recent: new Set(opts.recentExerciseIds ?? []),
    keepMain,
    previousIds,
    priorityMuscles,
    random: rng(opts.seed ?? Date.now()),
  }
}

const levelNum = (p: Profile) => (p.experience === 'iniciante' ? 1 : p.experience === 'intermediario' ? 2 : 3)

/** Alvo semanal de séries efetivas por músculo. */
export function weeklyTargets(profile: Profile, gp: GoalParams, priority: Set<MuscleId>): Record<MuscleId, number> {
  const ep = EXPERIENCE[profile.experience]
  const t = emptyVolume()
  const max = maxWeeklySets(profile)
  for (const m of Object.keys(t) as MuscleId[]) {
    let v = ep.baseWeeklySets * MUSCLE_VOLUME_WEIGHT[m] * gp.volumeFactor
    if (priority.has(m)) v *= 1.3
    t[m] = Math.min(max - 2, Math.round(v * 2) / 2)
  }
  return t
}

// ---------------------------------------------------------------------------
// Seleção de exercícios
// ---------------------------------------------------------------------------

function scoreExercise(ctx: Ctx, ex: Exercise, slot: Slot, usedInDay: Exercise[], usedInWeek: Set<string>, templateId: string, avoid?: Set<string>): number {
  let s = 0
  const patterns = slot.patterns ?? []
  const pi = patterns.indexOf(ex.pattern)
  if (pi === 0) s += 12
  else if (pi > 0) s += 8
  if (slot.role === 'main') {
    if (ex.type === 'compound') s += 5
    else s -= 6
    if (ex.loadType === 'weight') s += 1.5
    s += equipmentQuality(ex, ctx.profile)
    if (STAPLES.has(ex.id)) s += 2.5
  } else if (ctx.profile.location === 'academia' && ex.equipment.includes('band')) {
    s -= 3
  } else if (slot.role === 'accessory') {
    if (ex.type === 'isolation' && MUSCLES[slot.muscle].size !== 'large') s += 3
    if (ex.type === 'compound') s += 1
  }
  const lvl = levelNum(ctx.profile)
  if (ex.complexity > lvl) s -= (ex.complexity - lvl) * 3
  if (ex.difficulty > lvl) s -= (ex.difficulty - lvl) * 2
  if (ctx.favorites.has(ex.id)) s += 3
  if (ctx.recent.has(ex.id)) s += 1.5
  // Continuidade: mantém o exercício principal do ciclo anterior para acompanhar a progressão de carga
  if (slot.role === 'main' && ctx.keepMain.has(`${templateId}|${ex.id}`)) s += 9
  if (ctx.opts.rotateAccessories && slot.role !== 'main' && ctx.previousIds.has(ex.id)) s -= 5
  if (usedInWeek.has(ex.id)) s -= 3
  if (avoid?.has(ex.id)) s -= 8
  // Redundância no mesmo treino
  for (const u of usedInDay) {
    if (u.pattern === ex.pattern && u.primary[0] === ex.primary[0]) s -= u.equipment.join() === ex.equipment.join() ? 6 : 3
  }
  // Recuperação: limita exercícios de alta demanda no mesmo dia
  if (ex.recoveryDemand === 3 && usedInDay.some((u) => u.recoveryDemand === 3)) s -= 4
  // Iniciantes: preferir máquinas e halteres a padrões livres muito técnicos
  if (lvl === 1 && ex.recoveryDemand === 3) s -= 2
  s += ctx.random() * 1.5
  return s
}

/** Exercícios básicos amplamente estudados — preferidos como principais por facilitarem a progressão. */
const STAPLES = new Set([
  'supino_reto_barra', 'supino_reto_halteres', 'supino_inclinado_halteres', 'agachamento_livre', 'leg_press', 'agachamento_goblet',
  'puxada_frente', 'barra_fixa', 'remada_curvada_barra', 'remada_baixa_polia', 'remada_unilateral_halter', 'desenvolvimento_halteres',
  'stiff', 'stiff_halteres', 'elevacao_pelvica', 'levantamento_terra',
])

/** Preferência por equipamentos que permitem progressão de carga mais precisa nos exercícios principais. */
function equipmentQuality(ex: Exercise, profile: Profile): number {
  if (ex.equipment.includes('band')) return profile.location === 'academia' ? -6 : -1
  if (ex.equipment.includes('barbell')) return profile.experience === 'iniciante' ? 1 : 2
  if (ex.equipment.includes('dumbbell') || ex.equipment.includes('machine')) return 1.5
  if (ex.equipment.includes('pullup_bar')) return 1.5
  return 1
}

function candidatesFor(ctx: Ctx, slot: Slot, usedInDay: Exercise[]): Exercise[] {
  const used = new Set(usedInDay.map((e) => e.id))
  const maxCx = ctx.ep.maxComplexity
  let c = ctx.pool.filter((e) => !used.has(e.id) && e.complexity <= maxCx)
  if (slot.role === 'core') {
    return c.filter((e) => e.type === 'core' && (e.primary.includes('abs') || e.primary.includes('obliques')))
  }
  c = c.filter((e) => e.type !== 'core' || slot.muscle === 'abs' || slot.muscle === 'obliques')
  const primary = c.filter((e) => e.primary[0] === slot.muscle || (e.primary.includes(slot.muscle) && slot.patterns?.includes(e.pattern)))
  if (primary.length) return primary
  return c.filter((e) => e.primary.includes(slot.muscle))
}

function pickExercise(ctx: Ctx, slot: Slot, usedInDay: Exercise[], usedInWeek: Set<string>, templateId: string, avoid?: Set<string>): Exercise | undefined {
  const cands = candidatesFor(ctx, slot, usedInDay)
  let best: Exercise | undefined
  let bestScore = -Infinity
  for (const ex of cands) {
    const sc = scoreExercise(ctx, ex, slot, usedInDay, usedInWeek, templateId, avoid)
    if (sc > bestScore) {
      bestScore = sc
      best = ex
    }
  }
  return best
}

function prescription(ctx: Ctx, ex: Exercise, role: PlannedExercise['role']): Pick<PlannedExercise, 'repMin' | 'repMax' | 'rir' | 'restSec'> {
  const { gp, ep } = ctx
  if (ex.loadType === 'time' || ex.type === 'core') {
    const rir = Math.max(2, ep.rir)
    return { repMin: ex.repRange[0], repMax: ex.repRange[1], rir, restSec: Math.min(75, Math.max(45, ex.restSec)) }
  }
  let [repMin, repMax] = ex.type === 'compound' ? gp.compoundReps : gp.isolationReps
  // Exercícios de peso corporal usam a faixa própria do exercício
  if (ex.loadType === 'bodyweight' || ex.loadType === 'assisted') {
    repMin = Math.max(repMin, ex.repRange[0])
    repMax = Math.max(repMin + 2, Math.min(Math.max(repMax, ex.repRange[1]), 20))
  }
  // Exercícios de alta demanda técnica não usam faixas muito baixas para iniciantes
  if (ctx.profile.experience === 'iniciante' && repMin < 6) {
    repMin = 6
    repMax = Math.max(repMax, 10)
  }
  let rir = ep.rir
  if (ex.type === 'compound' && ex.recoveryDemand === 3) rir = Math.max(rir, 2)
  if (ex.type === 'isolation') rir = Math.max(1, ep.rir - 1)
  const restSec =
    ex.type === 'compound'
      ? role === 'main'
        ? Math.max(ctx.gp.restCompound, ex.recoveryDemand === 3 ? 150 : 90)
        : Math.max(90, ctx.gp.restCompound - 30)
      : ctx.gp.restIsolation
  return { repMin, repMax, rir, restSec }
}

// ---------------------------------------------------------------------------
// Distribuição semanal
// ---------------------------------------------------------------------------

function combinations<T>(arr: T[], k: number): T[][] {
  const res: T[][] = []
  const rec = (start: number, acc: T[]) => {
    if (acc.length === k) {
      res.push([...acc])
      return
    }
    for (let i = start; i < arr.length; i++) {
      acc.push(arr[i])
      rec(i + 1, acc)
      acc.pop()
    }
  }
  rec(0, [])
  return res
}

function permutations<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr]
  const res: T[][] = []
  const seen = new Set<string>()
  arr.forEach((x, i) => {
    for (const p of permutations([...arr.slice(0, i), ...arr.slice(i + 1)])) {
      const key = [x, ...p].join(',')
      if (!seen.has(key)) {
        seen.add(key)
        res.push([x, ...p])
      }
    }
  })
  return res
}

/** Escolhe em quais dias da semana cada treino acontece, minimizando sobreposição muscular em dias consecutivos. */
export function chooseLayout(available: Weekday[], templates: string[]): Map<Weekday, string> {
  const n = templates.length
  const days = [...available].sort((a, b) => a - b)
  const combos = days.length > n ? combinations(days, n) : [days.slice(0, n)]
  const perms = permutations(templates).slice(0, 720)
  const loads = new Map(templates.map((t) => [t, templateLoad(TEMPLATES[t])]))
  let best: Map<Weekday, string> = new Map()
  let bestScore = Infinity
  for (const combo of combos) {
    for (const perm of perms) {
      const map = new Map<Weekday, string>()
      combo.forEach((d, i) => map.set(d, perm[i]))
      let score = 0
      for (let d = 0; d < 7; d++) {
        const a = map.get(d as Weekday)
        const b = map.get(((d + 1) % 7) as Weekday)
        if (a && b) {
          score += 0.8 // preferir espaçamento
          const la = loads.get(a)!
          const lb = loads.get(b)!
          for (const m of Object.keys(la) as MuscleId[]) {
            const ov = Math.min(la[m] ?? 0, lb[m] ?? 0)
            if (ov) score += ov * (MUSCLES[m].size === 'small' ? 0.4 : 1.5)
          }
          const c = map.get(((d + 2) % 7) as Weekday)
          if (c) score += 1.2 // três dias seguidos
        }
      }
      // Mantém a ordem canônica como desempate (A antes de B...)
      perm.forEach((t, i) => {
        if (templates[i] !== t) score += 0.05
      })
      if (score < bestScore) {
        bestScore = score
        best = map
      }
    }
  }
  return best
}

function liftingDayCount(profile: Profile, gp: GoalParams, split: Concrete): number {
  const n = profile.trainingDays.length
  const ep = EXPERIENCE[profile.experience]
  let lifting = Math.min(n, ep.maxLiftingDays, 6)
  const preferred: Partial<Record<Concrete, number>> = { abc: 3, abcd: 4, abcde: 5, ppl: n >= 6 ? 6 : 3, ul_ppl: 5, upper_lower: 4 }
  if (profile.preferredSplit !== 'auto' && preferred[split]) lifting = Math.min(n, Math.max(lifting, preferred[split]!), 6)
  // Objetivos com mais cardio ou mobilidade: reserva um dia disponível para cardio/recuperação
  if ((gp.cardioWeeklyMin >= 150 || gp.mobility || split === 'cardio_combo') && n >= 4 && lifting >= n) lifting = n - 1
  return Math.max(1, lifting)
}

export function autoSplitCandidates(profile: Profile, lifting: number): Concrete[] {
  const lvl = profile.experience
  if (lifting <= 2) return ['full_body']
  if (lifting === 3) return lvl === 'avancado' ? ['full_body', 'ppl'] : ['full_body', 'upper_lower']
  if (lifting === 4) return lvl === 'iniciante' ? ['upper_lower', 'full_body'] : ['upper_lower', 'abcd']
  if (lifting === 5) return ['ul_ppl', 'upper_lower']
  return ['ppl', 'ul_ppl']
}

// ---------------------------------------------------------------------------
// Construção do plano
// ---------------------------------------------------------------------------

function selectSlots(ctx: Ctx, layout: Map<Weekday, string>): BuiltSlot[] {
  const built: BuiltSlot[] = []
  const usedInWeek = new Set<string>()
  const coreNeed = ctx.opts.abFocus ? Math.max(3, ctx.gp.coreSessions) : ctx.gp.coreSessions
  const ordered = [...layout.entries()].sort((a, b) => a[0] - b[0])
  // Distribui sessões de core nos dias com menos slots
  const coreDays = new Set<Weekday>()
  for (const [d, t] of ordered) if (TEMPLATES[t].slots.some((s) => s.role === 'core')) coreDays.add(d)
  const byLoad = [...ordered].sort((a, b) => TEMPLATES[a[1]].slots.length - TEMPLATES[b[1]].slots.length)
  for (const [d] of byLoad) {
    if (coreDays.size >= Math.min(coreNeed, ordered.length)) break
    coreDays.add(d)
  }
  const corePatterns: MovementPattern[][] = [
    ['core_anti_extension'],
    ['core_flexion', 'hip_flexion'],
    ['core_anti_rotation', 'core_rotation'],
  ]
  let coreIdx = 0
  for (const [day, tid] of ordered) {
    const t = TEMPLATES[tid]
    const slots: Slot[] = t.slots.filter((s) => s.role !== 'core')
    if (coreDays.has(day)) {
      slots.push({ muscle: 'abs', role: 'core', patterns: corePatterns[coreIdx++ % 3] })
      // Foco abdominal: segundo exercício de core em parte das sessões
      if ((ctx.opts.abFocus || ctx.profile.goals.primary === 'gordura_abdominal') && coreIdx % 2 === 1)
        slots.push({ muscle: 'obliques', role: 'core', patterns: corePatterns[(coreIdx + 1) % 3] })
    }
    const usedInDay: Exercise[] = []
    slots.forEach((slot, index) => {
      const ex = pickExercise(ctx, slot, usedInDay, usedInWeek, tid)
      if (!ex) return
      usedInDay.push(ex)
      usedInWeek.add(ex.id)
      built.push({ ...slot, day, templateId: tid, index, exercise: ex, sets: 0 })
    })
  }
  return built
}

function allocateSets(ctx: Ctx, slots: BuiltSlot[], targets: Record<MuscleId, number>): void {
  const maxFor = (s: BuiltSlot) => (s.role === 'main' ? 5 : s.role === 'core' ? 3 : 4)
  const minFor = (s: BuiltSlot) => (s.role === 'main' ? 3 : 2)
  // Distribuição inicial proporcional
  const byMuscle = new Map<MuscleId, BuiltSlot[]>()
  for (const s of slots) {
    const list = byMuscle.get(s.muscle) ?? []
    list.push(s)
    byMuscle.set(s.muscle, list)
  }
  for (const [m, list] of byMuscle) {
    const w = list.map((s) => (s.role === 'main' ? 1.6 : 1))
    const sum = w.reduce((a, b) => a + b, 0)
    list.forEach((s, i) => {
      const share = (targets[m] * w[i]) / sum
      s.sets = Math.max(minFor(s), Math.min(maxFor(s), Math.round(share)))
    })
  }
  const daySets = (d: Weekday) => slots.filter((s) => s.day === d && s.sets > 0).reduce((a, s) => a + s.sets, 0)
  const directInDay = (d: Weekday, m: MuscleId) =>
    slots.filter((s) => s.day === d && s.sets > 0 && s.exercise!.primary.includes(m)).reduce((a, s) => a + s.sets, 0)
  const volume = () => {
    const v = emptyVolume()
    for (const s of slots) if (s.sets > 0) addExerciseVolume(v, s.exercise!.id, s.sets)
    return v
  }
  // Ajuste iterativo considerando o estímulo indireto (secundários = 0,5)
  for (let it = 0; it < 60; it++) {
    const v = volume()
    let worst: { m: MuscleId; dev: number } | null = null
    for (const m of byMuscle.keys()) {
      const dev = (v[m] - targets[m]) / Math.max(1, targets[m])
      if (Math.abs(dev) > 0.15 && (!worst || Math.abs(dev) > Math.abs(worst.dev))) worst = { m, dev }
    }
    if (!worst) break
    const list = (byMuscle.get(worst.m) ?? []).filter((s) => s.exercise)
    let changed = false
    if (worst.dev > 0) {
      // Remove séries de acessórios primeiro
      const cand = [...list].filter((s) => s.sets > 0).sort((a, b) => (a.role === 'main' ? 1 : 0) - (b.role === 'main' ? 1 : 0) || b.sets - a.sets)
      for (const s of cand) {
        if (s.sets > minFor(s)) {
          s.sets--
          changed = true
          break
        }
        if (s.role === 'accessory' && list.filter((x) => x.sets > 0).length > 1) {
          s.sets = 0
          changed = true
          break
        }
      }
    } else {
      const cand = [...list].sort((a, b) => a.sets - b.sets)
      for (const s of cand) {
        if (s.sets === 0) {
          s.sets = 2
          changed = true
          break
        }
        if (s.sets < maxFor(s) && daySets(s.day) < ctx.ep.maxSetsPerSession && directInDay(s.day, worst.m) < ctx.ep.maxSetsPerMusclePerSession) {
          s.sets++
          changed = true
          break
        }
      }
    }
    if (!changed) byMuscle.delete(worst.m) // não há como ajustar mais este músculo
  }
}

function toPlanned(ctx: Ctx, s: BuiltSlot): PlannedExercise {
  const ex = s.exercise!
  return { uid: uid('pe'), exerciseId: ex.id, sets: s.sets, role: s.role, ...prescription(ctx, ex, s.role) }
}

function orderExercises(list: PlannedExercise[]): PlannedExercise[] {
  // Ordem: principais compostos (maior demanda primeiro) → acessórios compostos → isoladores → core
  const rank = (pe: PlannedExercise) => {
    const ex = getExercise(pe.exerciseId)!
    const roleRank = pe.role === 'main' ? 0 : pe.role === 'core' ? 3 : ex.type === 'compound' ? 1 : 2
    return roleRank * 10 - ex.recoveryDemand
  }
  return [...list].sort((a, b) => rank(a) - rank(b))
}

/** Reduz o treino até caber no tempo disponível, preservando exercícios principais e prioridades. */
export function fitToTime(day: PlanDay, minutes: number, priority: Set<MuscleId>): boolean {
  let trimmed = false
  const over = () => dayMinutes(day) > minutes
  const prio = (pe: PlannedExercise) => getExercise(pe.exerciseId)!.primary.some((m) => priority.has(m))
  const weight = (pe: PlannedExercise) => {
    const ex = getExercise(pe.exerciseId)!
    return Math.max(...ex.primary.map((m) => MUSCLE_VOLUME_WEIGHT[m])) + (prio(pe) ? 1 : 0)
  }
  // 1) cardio pós-treino encurtado (mínimo 10 min)
  for (const c of day.cardio) {
    while (over() && c.placement === 'after' && c.minutes > 10) {
      c.minutes -= 5
      trimmed = true
    }
  }
  day.cardio = day.cardio.filter((c) => !(c.placement === 'after' && over() && c.minutes <= 10 && (trimmed = true)))
  // 2) séries de acessórios (não prioritários primeiro)
  const acc = () => day.exercises.filter((pe) => pe.role !== 'main').sort((a, b) => weight(a) - weight(b))
  for (const pe of acc()) while (over() && pe.sets > 2) {
    pe.sets--
    trimmed = true
  }
  // 3) remove acessórios de menor peso
  while (over()) {
    const list = acc()
    const victim = list.find((pe) => !prio(pe)) ?? list[0]
    if (!victim || day.exercises.filter((e) => e.role !== 'core').length <= 3) break
    day.exercises = day.exercises.filter((e) => e !== victim)
    trimmed = true
  }
  // 4) séries dos principais
  for (const pe of day.exercises.filter((e) => e.role === 'main')) while (over() && pe.sets > 2) {
    pe.sets--
    trimmed = true
  }
  return trimmed
}

// ---------------------------------------------------------------------------
// Cardio
// ---------------------------------------------------------------------------

export function availableCardio(profile: Profile): CardioKind[] {
  const eq = new Set([...profile.equipment, 'bodyweight' as const])
  const lowImpactOnly = profile.limitations.some((l) => l === 'impacto' || l === 'joelho' || l === 'tornozelo')
  const ok = (k: CardioKind) => CARDIO[k].equipment.every((e) => eq.has(e)) && !(lowImpactOnly && CARDIO[k].impact)
  const prefs = profile.cardioPrefs.filter(ok)
  if (prefs.length) return prefs
  const defaults: CardioKind[] =
    profile.location === 'academia' ? ['incline_treadmill', 'bike', 'elliptical', 'walk'] : ['walk', 'liss', 'jump_rope', 'run']
  return defaults.filter(ok)
}

function pickModality(list: CardioKind[], i: number, exclude: CardioKind[] = []): CardioKind {
  const l = list.filter((k) => !exclude.includes(k) && k !== 'hiit')
  return l.length ? l[i % l.length] : 'walk'
}

function hiitModality(profile: Profile, mods: CardioKind[]): string {
  const lowImpact = profile.limitations.some((l) => l === 'impacto' || l === 'joelho' || l === 'tornozelo')
  if (mods.includes('bike') || profile.equipment.includes('bike')) return 'na bicicleta ergométrica'
  if (mods.includes('elliptical') || profile.equipment.includes('elliptical')) return 'no elíptico'
  if (!lowImpact && (mods.includes('run') || mods.includes('treadmill'))) return 'em corrida/esteira'
  return 'com exercícios de baixo impacto (escalador lento, agachamento, polichinelo sem salto)'
}

function cardioDefaults(kind: CardioKind, intensity: CardioIntensity): Partial<PlannedCardio> {
  switch (kind) {
    case 'walk':
      return { speedKmh: intensity === 'leve' ? 4.5 : 5.5 }
    case 'treadmill':
      return { speedKmh: intensity === 'leve' ? 5 : 6.5, inclinePct: 1 }
    case 'incline_treadmill':
      return { speedKmh: 5, inclinePct: intensity === 'leve' ? 5 : 9 }
    case 'run':
      return { speedKmh: 8.5 }
    case 'bike':
      return { speedKmh: 20 }
    default:
      return {}
  }
}

function makeCardio(kind: CardioKind, minutes: number, intensity: CardioIntensity, placement: PlannedCardio['placement'], notes?: string): PlannedCardio {
  return { uid: uid('pc'), kind, minutes, intensity, placement, notes, ...cardioDefaults(kind, intensity) }
}

const isLegDay = (d: PlanDay) =>
  d.exercises.some((pe) => {
    const ex = getExercise(pe.exerciseId)
    return !!ex && pe.role === 'main' && ex.primary.some((m) => m === 'quads' || m === 'hamstrings' || m === 'glutes')
  })

function placeCardio(ctx: Ctx, days: PlanDay[], available: Set<Weekday>, rationale: string[]): void {
  const { profile, gp } = ctx
  const mods = availableCardio(profile)
  let target = gp.cardioWeeklyMin
  if (profile.experience === 'iniciante') target = Math.max(60, Math.round((target * 0.85) / 5) * 5)
  const prefsHiit = profile.cardioPrefs.length === 0 || profile.cardioPrefs.includes('hiit')
  let hiit = prefsHiit ? gp.hiitPerWeek : 0
  if (profile.experience === 'iniciante') hiit = Math.min(hiit, profile.goals.primary === 'condicionamento' ? 1 : 0)
  if (profile.age >= 60) hiit = Math.min(hiit, 1)
  const freeDays = days.filter((d) => d.kind !== 'strength' && available.has(d.weekday))
  let remaining = target
  const next = (d: PlanDay) => days[(d.weekday + 1) % 7]
  const prev = (d: PlanDay) => days[(d.weekday + 6) % 7]

  // HIIT em dias livres que não antecedem nem sucedem treino de pernas
  const hiitDays: PlanDay[] = []
  for (const d of freeDays) {
    if (hiitDays.length >= hiit) break
    if (isLegDay(next(d)) || hiitDays.some((h) => Math.abs(h.weekday - d.weekday) <= 1)) continue
    hiitDays.push(d)
  }
  // Sem dias livres adequados: HIIT curto após treino de superiores
  if (hiitDays.length < hiit) {
    for (const d of days.filter((x) => x.kind === 'strength' && !isLegDay(x) && !isLegDay(next(x)))) {
      if (hiitDays.length >= hiit) break
      if (hiitDays.some((h) => Math.abs(h.weekday - d.weekday) <= 1)) continue
      hiitDays.push(d)
    }
  }
  const hiitWhere = hiitModality(profile, mods)
  for (const d of hiitDays) {
    const standalone = d.kind !== 'strength'
    const rounds = profile.experience === 'iniciante' ? 6 : 8
    const c: PlannedCardio = {
      ...makeCardio('hiit', standalone ? 20 : 15, 'vigorosa', standalone ? 'standalone' : 'after', `Intervalos ${hiitWhere}. Aqueça 5 min antes e desaqueça 3–5 min depois.`),
      intervals: { workSec: profile.experience === 'iniciante' ? 20 : 30, restSec: profile.experience === 'iniciante' ? 70 : 60, rounds },
    }
    d.cardio.push(c)
    if (standalone) {
      d.kind = 'cardio'
      d.title = 'Cardio intervalado'
      d.intensity = 'alta'
    }
    remaining -= c.minutes * 2
  }

  // Cardio contínuo moderado nos dias livres restantes
  let mi = 0
  const liss = freeDays.filter((d) => !hiitDays.includes(d))
  // Reserva um dia de recuperação ativa quando há dias livres suficientes
  const recoveryDay = liss.length >= 2 || (liss.length >= 1 && days.filter((d) => available.has(d.weekday)).length === 7) ? liss[liss.length - 1] : undefined
  for (const d of liss) {
    if (d === recoveryDay) continue
    if (remaining <= 0) break
    const minutes = Math.min(45, Math.max(25, Math.round(Math.min(remaining, 40) / 5) * 5))
    const kind = pickModality(mods, mi++)
    const intensity: CardioIntensity = prev(d).kind === 'cardio' && prev(d).intensity === 'alta' ? 'leve' : 'moderada'
    d.cardio.push(makeCardio(kind, minutes, intensity, 'standalone', 'Ritmo em que ainda é possível conversar.'))
    d.kind = 'cardio'
    d.title = 'Cardio moderado'
    d.intensity = 'moderada'
    remaining -= intensity === 'leve' ? minutes * 0.5 : minutes
  }

  // Complemento após a musculação (preferindo dias de superiores)
  const liftDays = days
    .filter((d) => d.kind === 'strength' && !d.cardio.length)
    .sort((a, b) => Number(isLegDay(a)) - Number(isLegDay(b)))
  for (const d of liftDays) {
    if (remaining < 8) break
    const free = profile.sessionMinutes - dayMinutes(d)
    if (free < 10) continue
    const minutes = Math.min(25, Math.floor(Math.min(free, remaining) / 5) * 5)
    if (minutes < 10) continue
    d.cardio.push(makeCardio(pickModality(mods, mi++, ['jump_rope', 'run']), minutes, 'moderada', 'after'))
    remaining -= minutes
  }

  if (recoveryDay) {
    recoveryDay.kind = 'recovery'
    recoveryDay.title = 'Recuperação ativa'
    recoveryDay.intensity = 'leve'
    recoveryDay.cardio.push(makeCardio(mods.includes('walk') ? 'walk' : pickModality(mods, 0), 25, 'leve', 'standalone', 'Caminhada leve para circulação e recuperação.'))
    remaining -= 12
  }

  const achieved = target - Math.max(0, remaining)
  if (target > 0) {
    rationale.push(
      `Cardio: meta de ≈${target} min/semana em equivalente moderado${hiitDays.length ? `, com ${hiitDays.length} sessão(ões) intervalada(s) longe dos treinos de pernas` : ''}. ` +
        `A OMS recomenda 150–300 min moderados (ou 75–150 vigorosos) por semana.`,
    )
    if (remaining > 15)
      rationale.push(`Com o tempo disponível, o plano cobre ≈${Math.round(achieved)} min. Caminhadas no dia a dia (registradas em Hábitos) completam a meta.`)
  }
}

// ---------------------------------------------------------------------------
// Recuperação ativa e mobilidade
// ---------------------------------------------------------------------------

const MOBILITY_IDS = ['gato_camelo', 'mobilidade_quadril_90_90', 'rotacao_toracica', 'alongamento_flexor_quadril', 'alongamento_posterior', 'deslocamento_ombro_elastico']

function mobilityBlock(ctx: Ctx, count: number): PlannedExercise[] {
  const list = MOBILITY_IDS.map((id) => getExercise(id))
    .filter((e): e is Exercise => !!e && hasEquipment(e, ctx.profile.equipment) && !(ctx.opts.hidden ?? []).includes(e.id))
    .slice(0, count)
  return list.map((e) => ({
    uid: uid('pe'),
    exerciseId: e.id,
    sets: Math.min(2, e.defaultSets),
    repMin: e.repRange[0],
    repMax: e.repRange[1],
    rir: 3,
    restSec: e.restSec,
    role: 'accessory' as const,
  }))
}

// ---------------------------------------------------------------------------
// Correções automáticas
// ---------------------------------------------------------------------------

function autoFix(ctx: Ctx, days: PlanDay[], targets: Record<MuscleId, number>): ValidationIssue[] {
  const fixed: ValidationIssue[] = []
  const lifting = () => days.filter((d) => d.kind === 'strength')
  for (let round = 0; round < 3; round++) {
    const issues = validatePlan({ days }, { profile: ctx.profile, targets })
    let any = false
    for (const issue of issues) {
      const [code, arg] = issue.code.split(':')
      if (code === 'neglected' || code === 'volume_low') {
        const m = arg as MuscleId
        // Adiciona séries ou um exercício no dia de musculação com menos volume
        const existing = lifting().flatMap((d) => d.exercises.filter((pe) => getExercise(pe.exerciseId)!.primary.includes(m)).map((pe) => ({ d, pe })))
        const grow = existing.find(({ pe }) => pe.sets < 4)
        if (grow && code === 'volume_low') {
          grow.pe.sets++
          any = true
          fixed.push({ ...issue, fixed: true, message: `${issue.message} Séries adicionadas automaticamente.` })
          continue
        }
        const target = [...lifting()].sort((a, b) => totalSets(a) - totalSets(b))[0]
        if (!target) continue
        const used = target.exercises.map((pe) => getExercise(pe.exerciseId)!).filter(Boolean)
        const ex = pickExercise(ctx, { muscle: m, role: 'accessory' }, used, new Set(), target.templateId ?? '')
        if (ex) {
          target.exercises.push({ uid: uid('pe'), exerciseId: ex.id, sets: 3, role: 'accessory', ...prescription(ctx, ex, 'accessory') })
          target.exercises = orderExercises(target.exercises)
          any = true
          fixed.push({ ...issue, fixed: true, message: `${issue.message} ${ex.namePt} foi adicionado em ${target.title}.` })
        }
      } else if (code === 'volume_excess') {
        const m = arg as MuscleId
        for (const d of lifting())
          for (const pe of d.exercises)
            if (pe.role !== 'main' && getExercise(pe.exerciseId)!.primary.includes(m) && pe.sets > 2) {
              pe.sets--
              any = true
            }
        if (any) fixed.push({ ...issue, fixed: true, message: `${issue.message} Volume reduzido.` })
      } else if (code === 'push_pull') {
        const pulls = lifting().flatMap((d) =>
          d.exercises.filter((pe) => ['horizontal_pull', 'vertical_pull', 'rear_delt'].includes(getExercise(pe.exerciseId)!.pattern)),
        )
        const p = pulls.sort((a, b) => a.sets - b.sets)[0]
        if (p && p.sets < 5) {
          p.sets++
          any = true
          fixed.push({ ...issue, fixed: true, message: `${issue.message} Séries de puxar adicionadas.` })
        }
      } else if (code === 'duration') {
        const d = days[Number(arg)]
        if (d && fitToTime(d, ctx.profile.sessionMinutes, ctx.priorityMuscles)) {
          any = true
          fixed.push({ ...issue, fixed: true, message: `${issue.message} Ajustado para caber no tempo.` })
        }
      } else if (code === 'hiit_excess' || code === 'hiit_consecutive') {
        const hiitDays = days.filter((d) => d.cardio.some((c) => c.kind === 'hiit' || c.intensity === 'vigorosa'))
        const victim = hiitDays[hiitDays.length - 1]
        if (victim) {
          for (const c of victim.cardio) if (c.kind === 'hiit' || c.intensity === 'vigorosa') Object.assign(c, { kind: 'walk', intensity: 'moderada', intervals: undefined, minutes: 30 })
          any = true
          fixed.push({ ...issue, fixed: true, message: `${issue.message} Convertido em cardio moderado.` })
        }
      } else if (code === 'no_rest') {
        const cardioDay = [...days].reverse().find((d) => d.kind === 'cardio')
        if (cardioDay) {
          cardioDay.kind = 'recovery'
          cardioDay.title = 'Recuperação ativa'
          cardioDay.cardio = [makeCardio('walk', 25, 'leve', 'standalone')]
          cardioDay.intensity = 'leve'
          any = true
          fixed.push({ ...issue, fixed: true, message: `${issue.message} Um dia virou recuperação ativa.` })
        }
      } else if (code === 'duplicate' || code === 'equipment' || code === 'limitation' || code === 'complexity') {
        const [, dayStr, exId] = issue.code.split(':')
        const d = days[Number(dayStr)]
        const idx = d?.exercises.findIndex((pe) => pe.exerciseId === exId) ?? -1
        if (d && idx >= 0) {
          const old = getExercise(exId)!
          const used = d.exercises.filter((_, i) => i !== idx).map((pe) => getExercise(pe.exerciseId)!)
          const alt = pickExercise(ctx, { muscle: old.primary[0], role: d.exercises[idx].role, patterns: [old.pattern] }, used, new Set([exId]), d.templateId ?? '', new Set([exId]))
          if (alt && alt.id !== exId) d.exercises[idx] = { ...d.exercises[idx], exerciseId: alt.id, ...prescription(ctx, alt, d.exercises[idx].role) }
          else d.exercises.splice(idx, 1)
          any = true
          fixed.push({ ...issue, fixed: true, message: `${issue.message} Substituído automaticamente.` })
        }
      }
    }
    if (!any) break
  }
  return fixed
}

// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------

function buildPlanForSplit(ctx: Ctx, split: Concrete): { plan: Plan; score: number } {
  const { profile, gp } = ctx
  const lifting = liftingDayCount(profile, gp, split)
  const templates = splitTemplates(split, lifting)
  const available = new Set(profile.trainingDays)
  const layout = chooseLayout(profile.trainingDays.length ? profile.trainingDays : [0, 2, 4], templates)
  const targets = weeklyTargets(profile, gp, ctx.priorityMuscles)
  const slots = selectSlots(ctx, layout)
  allocateSets(ctx, slots, targets)

  const rationale: string[] = []
  const days: PlanDay[] = Array.from({ length: 7 }, (_, i) => {
    const wd = i as Weekday
    const tid = layout.get(wd)
    if (tid) {
      const t: DayTemplate = TEMPLATES[tid]
      const exercises = orderExercises(slots.filter((s) => s.day === wd && s.sets > 0).map((s) => toPlanned(ctx, s)))
      return { weekday: wd, kind: 'strength' as DayKind, title: t.title, code: t.code, templateId: tid, muscles: [], exercises, cardio: [], intensity: 'moderada' as const, estimatedMin: 0 }
    }
    return {
      weekday: wd,
      kind: 'rest' as DayKind,
      title: available.has(wd) ? 'Livre' : 'Descanso',
      muscles: [],
      exercises: [],
      cardio: [],
      intensity: 'leve' as const,
      estimatedMin: 0,
    }
  })

  // Ajuste de tempo antes do cardio. Sem dias livres para cardio, reserva parte da sessão para ele.
  const freeAvailable = profile.trainingDays.length - layout.size
  const reserve = gp.cardioWeeklyMin >= 120 && freeAvailable === 0 ? 15 : 0
  let trimmedAny = false
  for (const d of days)
    if (d.kind === 'strength' && fitToTime(d, Math.max(30, profile.sessionMinutes - reserve), ctx.priorityMuscles)) trimmedAny = true

  placeCardio(ctx, days, available, rationale)

  // Dias livres sem cardio viram descanso; recuperação ganha bloco de mobilidade
  for (const d of days) {
    if (d.kind === 'rest' && available.has(d.weekday) && !d.cardio.length) d.title = 'Descanso'
    if (d.kind === 'recovery') d.exercises = mobilityBlock(ctx, gp.mobility ? 5 : 4)
  }
  // Objetivo de mobilidade: bloco curto ao final de alguns treinos
  if (gp.mobility)
    for (const d of days.filter((x) => x.kind === 'strength').slice(0, 2)) {
      if (strengthMinutes(d) + 6 <= profile.sessionMinutes) d.exercises.push(...mobilityBlock(ctx, 2))
    }

  const fixes = autoFix(ctx, days, targets)
  for (const d of days) finalizeDay(d)

  const remaining = validatePlan({ days }, { profile, targets })
  const issues = [...fixes, ...remaining]
  if (trimmedAny) issues.unshift({ code: 'time_fit', severity: 'info', message: `Treinos ajustados para caber em ${profile.sessionMinutes} min.`, fixed: true })

  const vol = weeklyVolume(days)
  rationale.unshift(...splitRationale(ctx, split, lifting, layout, vol))

  const now = Date.now()
  const today = ctx.opts.today ?? new Date()
  const plan: Plan = {
    id: uid('plan'),
    createdAt: now,
    updatedAt: now,
    split,
    splitLabel: SPLITS[split].label,
    cycleStart: isoDate(startOfWeek(today)),
    cycleWeeks: ctx.ep.cycleWeeks,
    deloadWeek: ctx.ep.deloadWeek,
    days,
    rationale,
    issues,
    seed: ctx.opts.seed ?? 0,
    active: 1,
  }
  return { plan, score: issueScore(remaining) }
}

export function finalizeDay(d: PlanDay): void {
  const muscles: MuscleId[] = []
  for (const pe of d.exercises) {
    const ex = getExercise(pe.exerciseId)
    if (!ex || ex.type === 'mobility') continue
    for (const m of ex.primary) if (!muscles.includes(m)) muscles.push(m)
  }
  d.muscles = muscles
  d.estimatedMin = dayMinutes(d)
  if (d.kind === 'strength') {
    const heavy = d.exercises.filter((pe) => pe.role === 'main' && (getExercise(pe.exerciseId)?.recoveryDemand ?? 0) >= 3).length
    d.intensity = heavy >= 2 || totalSets(d) >= 20 ? 'alta' : 'moderada'
  }
  if (d.kind === 'strength' && !d.exercises.length) {
    d.kind = d.cardio.length ? 'cardio' : 'rest'
    d.title = d.cardio.length ? 'Cardio' : 'Descanso'
  }
}

function splitRationale(ctx: Ctx, split: Concrete, lifting: number, layout: Map<Weekday, string>, vol: Record<MuscleId, number>): string[] {
  const { profile, gp, ep } = ctx
  const out: string[] = []
  const daysPerMuscle = (m: MuscleId) => [...layout.values()].filter((t) => TEMPLATES[t].slots.some((s) => s.muscle === m)).length
  const avgFreq = MAJOR_MUSCLES.reduce((s, m) => s + daysPerMuscle(m), 0) / MAJOR_MUSCLES.length
  out.push(
    `${SPLITS[split].label} em ${lifting} dia(s) de musculação: cada grande grupo muscular é treinado em média ${avgFreq.toFixed(1).replace('.', ',')}x por semana. ` +
      (avgFreq >= 1.8 ? 'Frequência de 2x/semana está associada a maiores ganhos de hipertrofia que 1x (Schoenfeld et al., 2016).' : 'Com essa divisão o volume por sessão é maior; mantenha a técnica e o descanso adequados.'),
  )
  const majors = MAJOR_MUSCLES.map((m) => vol[m])
  const avg = majors.reduce((a, b) => a + b, 0) / majors.length
  out.push(
    `Volume médio de ≈${Math.round(avg)} séries semanais por grupo principal (${ep.label.toLowerCase()}), dentro da relação dose-resposta descrita por Schoenfeld, Ogborn e Krieger (2017). Músculos menores recebem estímulo indireto dos compostos (contado como meia série).`,
  )
  out.push(
    `Faixas de ${gp.compoundReps[0]}–${gp.compoundReps[1]} repetições nos compostos e ${gp.isolationReps[0]}–${gp.isolationReps[1]} nos isoladores, parando com ${ep.rir}–${ep.rir + 1} repetições em reserva (RIR). Não é necessário chegar à falha em todas as séries (Refalo et al., 2023).`,
  )
  if (ctx.priorityMuscles.size) {
    const labels = profile.priorityRegions.map((r) => REGIONS[r].label.toLowerCase())
    if (labels.length) out.push(`Prioridades (${labels.join(', ')}): +30% de volume e posicionamento no início dos treinos quando possível.`)
  }
  if (profile.goals.primary === 'gordura_abdominal' || ctx.opts.abFocus) {
    out.push(
      'Foco abdominal: core treinado 3x por semana para força e estabilidade. Importante: exercícios abdominais não queimam gordura localizada — a redução da cintura vem do déficit calórico moderado, da musculação e do cardio (Vispute et al., 2011).',
    )
  }
  if (profile.limitations.length) out.push('Exercícios com estresse relevante nas articulações informadas foram excluídos. Em caso de dor, interrompa e procure um profissional de saúde.')
  out.push(`Objetivo principal: ${GOALS[profile.goals.primary].label.toLowerCase()}.`)
  return out
}

export function generatePlan(opts: GenerateOptions): Plan {
  const seed = opts.seed ?? Math.floor(Math.random() * 1e9)
  const ctx0 = buildCtx({ ...opts, seed })
  const { profile } = ctx0
  let candidates: Concrete[]
  const forced = opts.split ?? (profile.preferredSplit !== 'auto' && profile.preferredSplit !== 'custom' ? profile.preferredSplit : undefined)
  if (forced && forced !== 'custom') candidates = [forced]
  else {
    const lifting = liftingDayCount(profile, ctx0.gp, 'full_body')
    candidates = autoSplitCandidates(profile, lifting)
  }
  let best: { plan: Plan; score: number } | null = null
  candidates.forEach((split, i) => {
    const ctx = buildCtx({ ...opts, seed })
    const res = buildPlanForSplit(ctx, split)
    const score = res.score + i * 1.5 // preferência pela primeira opção (mais indicada)
    if (!best || score < best.score) best = { plan: res.plan, score }
  })
  const plan = best!.plan
  plan.seed = seed
  return plan
}

/** Gera novamente apenas um dia, mantendo os grupos musculares e o volume aproximado. */
export function regenerateDay(plan: Plan, weekday: Weekday, opts: GenerateOptions): Plan {
  const ctx = buildCtx({ ...opts, seed: opts.seed ?? Math.floor(Math.random() * 1e9) })
  const day = plan.days[weekday]
  const next: Plan = structuredClone(plan)
  const target = next.days[weekday]
  if (day.kind === 'strength' && day.templateId && TEMPLATES[day.templateId]) {
    const avoid = new Set(day.exercises.map((e) => e.exerciseId))
    const usedInWeek = new Set(next.days.filter((d) => d.weekday !== weekday).flatMap((d) => d.exercises.map((e) => e.exerciseId)))
    const usedInDay: Exercise[] = []
    const list: PlannedExercise[] = []
    for (const pe of day.exercises) {
      const old = getExercise(pe.exerciseId)
      if (!old) continue
      if (old.type === 'mobility') {
        list.push({ ...pe, uid: uid('pe') })
        continue
      }
      const slot: Slot = { muscle: old.primary[0], role: pe.role, patterns: [old.pattern] }
      const ex = pickExercise(ctx, slot, usedInDay, usedInWeek, day.templateId, avoid) ?? old
      usedInDay.push(ex)
      list.push({ uid: uid('pe'), exerciseId: ex.id, sets: pe.sets, role: pe.role, ...prescription(ctx, ex, pe.role) })
    }
    target.exercises = orderExercises(list)
    fitToTime(target, opts.profile.sessionMinutes, ctx.priorityMuscles)
  } else if (day.kind === 'cardio') {
    const mods = availableCardio(opts.profile)
    target.cardio = target.cardio.map((c, i) =>
      c.kind === 'hiit' ? c : { ...c, uid: uid('pc'), kind: pickModality(mods, i + Math.floor(ctx.random() * 4), [c.kind]), ...cardioDefaults(c.kind, c.intensity) },
    )
  } else if (day.kind === 'recovery') {
    target.exercises = mobilityBlock(ctx, 4).sort(() => ctx.random() - 0.5)
  }
  finalizeDay(target)
  next.updatedAt = Date.now()
  next.issues = validatePlan(next, { profile: opts.profile })
  return next
}

/** Opções de substituição para um exercício, compatíveis com equipamentos e limitações. */
export function substitutes(exerciseId: string, profile: Profile, hidden: string[] = [], exclude: string[] = []): Exercise[] {
  const ex = getExercise(exerciseId)
  if (!ex) return []
  const ok = (e: Exercise) =>
    e.id !== ex.id && !hidden.includes(e.id) && !exclude.includes(e.id) && hasEquipment(e, profile.equipment) && !isContraindicated(e, profile.limitations)
  const direct = ex.alternatives.map((id) => getExercise(id)).filter((e): e is Exercise => !!e && ok(e))
  const similar = allExercises()
    .filter((e) => ok(e) && !direct.includes(e) && e.type === ex.type && e.primary[0] === ex.primary[0])
    .sort((a, b) => Number(b.pattern === ex.pattern) - Number(a.pattern === ex.pattern))
  return [...direct, ...similar].slice(0, 8)
}

export function revalidate(plan: Plan, profile: Profile): Plan {
  for (const d of plan.days) finalizeDay(d)
  return { ...plan, issues: validatePlan(plan, { profile }), updatedAt: Date.now() }
}
