/**
 * Sistema de nível ("Suba de nível na vida real").
 *
 * Todo o XP é derivado do histórico (treinos, cardio, recordes, registros), então não há
 * tabela nova no banco: backup/restauração e modo demonstração continuam funcionando
 * sem migração, e o nível nunca fica dessincronizado do que foi realmente feito.
 */
import { db } from '../db/db'
import type { BodyEntry, CardioEntry, DayKind, HabitDef, HabitEntry, Plan, Session } from '../db/models'
import { habitDay, hasCheckin } from './habits'
import { addDays, isoDate, weekdayOf, parseIso } from '../lib/dates'

// ---------------------------------------------------------------- Regras de XP
export const XP_RULES = {
  workout: 40,
  perSet: 3,
  maxSetsCounted: 30,
  pr: 20,
  cardioPerMin: 1,
  maxCardioMin: 90,
  questBonus: 30,
  body: 10,
  /** Check-in de recuperação (sono, energia, dor muscular...) */
  habit: 5,
  /** Bônus por km em corrida/caminhada gravada com GPS */
  perKm: 5,
  maxKm: 42,
}

/** Minutos mínimos de cardio para a missão de um dia de cardio contar. */
export const QUEST_CARDIO_MIN = 15

export function sessionXp(s: Session): number {
  let sets = 0
  let prs = 0
  for (const e of s.exercises)
    for (const x of e.sets) {
      if (!x.done || x.warmup) continue
      sets++
      if (x.pr) prs++
    }
  return XP_RULES.workout + Math.min(sets, XP_RULES.maxSetsCounted) * XP_RULES.perSet + prs * XP_RULES.pr
}

export function cardioXp(c: CardioEntry): number {
  const base = Math.min(c.minutes, XP_RULES.maxCardioMin) * XP_RULES.cardioPerMin
  const km = c.gps && c.distanceKm ? Math.min(c.distanceKm, XP_RULES.maxKm) * XP_RULES.perKm : 0
  return Math.round(base + km)
}

// ---------------------------------------------------------------- Níveis
/** XP necessário para ir do nível n para o n+1. */
export function xpForNext(level: number): number {
  return 100 + 20 * (level - 1)
}

export function levelInfo(totalXp: number) {
  let level = 1
  let floor = 0
  while (totalXp >= floor + xpForNext(level)) {
    floor += xpForNext(level)
    level++
  }
  const need = xpForNext(level)
  const into = totalXp - floor
  return { level, into, need, progress: into / need, total: totalXp }
}

export type RankId = 'E' | 'D' | 'C' | 'B' | 'A' | 'S'
export const RANKS: { id: RankId; from: number }[] = [
  { id: 'E', from: 1 },
  { id: 'D', from: 5 },
  { id: 'C', from: 10 },
  { id: 'B', from: 20 },
  { id: 'A', from: 35 },
  { id: 'S', from: 50 },
]

export function rankOf(level: number): RankId {
  let r: RankId = 'E'
  for (const x of RANKS) if (level >= x.from) r = x.id
  return r
}

/** Títulos engraçados por nível — o "prêmio" de cada fase. */
export const TITLES: { from: number; title: string }[] = [
  { from: 1, title: 'Jogador Recém-Desperto' },
  { from: 3, title: 'Caçador de Masmorra Baixa' },
  { from: 5, title: 'Sobrevivente do Portão' },
  { from: 8, title: 'Quebrador de Limites' },
  { from: 12, title: 'Caçador de Elite' },
  { from: 16, title: 'Senhor da Disciplina' },
  { from: 20, title: 'Conquistador de Portões' },
  { from: 25, title: 'Lâmina Ascendente' },
  { from: 30, title: 'Comandante das Sombras' },
  { from: 40, title: 'Soberano do Ferro' },
  { from: 50, title: 'Aquele que Ascendeu' },
]

export function titleOf(level: number): string {
  let t = TITLES[0].title
  for (const x of TITLES) if (level >= x.from) t = x.title
  return t
}

// ---------------------------------------------------------------- Missão diária
export interface DayActivity {
  sessions: number
  sets: number
  cardioMin: number
}

export function questDone(kind: DayKind | undefined, a: DayActivity | undefined): boolean {
  if (!a) return false
  if (kind === 'strength') return a.sessions > 0
  return a.sessions > 0 || a.cardioMin >= QUEST_CARDIO_MIN
}

// ---------------------------------------------------------------- Sequência
/**
 * Sequência de dias treinados (treino ou cardio). Dias de descanso/recuperação planejados sem
 * treino não quebram nem somam; hoje ainda pode ser cumprido, então não quebra a sequência atual.
 */
export function computeStreaks(trained: Set<string>, kindOf: (iso: string) => DayKind | undefined, today = new Date()): { current: number; best: number; first?: string } {
  const todayIso = isoDate(today)
  const days = [...trained].filter((d) => d <= todayIso).sort()
  if (!days.length) return { current: 0, best: 0 }
  let best = 0
  let run = 0
  for (let d = parseIso(days[0]); isoDate(d) <= todayIso; d = addDays(d, 1)) {
    const iso = isoDate(d)
    const k = kindOf(iso)
    if (trained.has(iso)) run++
    else if (iso === todayIso || k === 'rest' || k === 'recovery') continue
    else run = 0
    best = Math.max(best, run)
  }
  return { current: run, best, first: days[0] }
}

// ---------------------------------------------------------------- Livro-razão
export interface Attributes {
  /** Força: séries e recordes */
  str: number
  /** Agilidade: corrida e cardio */
  agi: number
  /** Vitalidade: hábitos bons (e penalidades dos ruins) */
  vit: number
  /** Disciplina: missões cumpridas */
  dis: number
}

export interface XpLedger {
  total: number
  byDate: Map<string, number>
  /** XP de hábitos por dia (ganho e perdido) */
  habitByDate: Map<string, { gained: number; lost: number }>
  activity: Map<string, DayActivity>
  questDays: Set<string>
  /** Dias com qualquer treino ou cardio registrado */
  trainedDays: Set<string>
  /** Sequência atual de dias treinados (descanso planejado não quebra) */
  streak: number
  /** Maior sequência já feita */
  bestStreak: number
  /** Primeiro dia com atividade registrada */
  firstDay?: string
  attributes: Attributes
  runKm: number
}

interface LedgerInput {
  sessions: Session[]
  cardio: CardioEntry[]
  body: BodyEntry[]
  habits: HabitEntry[]
  habitDefs?: HabitDef[]
  plan: Plan | null | undefined
}

/** Calcula o XP total. `excludeSession` permite medir o "antes" de um treino recém-concluído. */
export function buildLedger({ sessions, cardio, body, habits, habitDefs = [], plan }: LedgerInput, excludeSession?: string, today = new Date()): XpLedger {
  const byDate = new Map<string, number>()
  const activity = new Map<string, DayActivity>()
  const add = (d: string, xp: number) => byDate.set(d, (byDate.get(d) ?? 0) + xp)
  const act = (d: string) => {
    let a = activity.get(d)
    if (!a) activity.set(d, (a = { sessions: 0, sets: 0, cardioMin: 0 }))
    return a
  }

  let totalSets = 0
  let prs = 0
  let runKm = 0
  let cardioMin = 0
  let habitPlus = 0
  let habitMinus = 0
  const habitByDate = new Map<string, { gained: number; lost: number }>()

  for (const s of sessions) {
    if (s.status !== 'completed' || s.id === excludeSession) continue
    add(s.date, sessionXp(s))
    const a = act(s.date)
    a.sessions++
    for (const e of s.exercises)
      for (const x of e.sets)
        if (x.done && !x.warmup) {
          a.sets++
          totalSets++
          if (x.pr) prs++
        }
  }
  for (const c of cardio) {
    if (excludeSession && c.sessionId === excludeSession) continue
    add(c.date, cardioXp(c))
    act(c.date).cardioMin += c.minutes
    cardioMin += c.minutes
    if (c.gps && c.distanceKm) runKm += c.distanceKm
  }
  for (const b of body) add(b.date, XP_RULES.body)
  for (const h of habits) {
    if (hasCheckin(h)) add(h.date, XP_RULES.habit)
    if (h.marks && habitDefs.length) {
      const d = habitDay(h, habitDefs)
      if (d.gained || d.lost) {
        add(h.date, d.gained - d.lost)
        habitByDate.set(h.date, { gained: d.gained, lost: d.lost })
        habitPlus += d.gained
        habitMinus += d.lost
      }
    }
  }

  const kindOf = (iso: string): DayKind | undefined => plan?.days[weekdayOf(parseIso(iso))]?.kind
  const questDays = new Set<string>()
  for (const [d, a] of activity) {
    if (questDone(kindOf(d), a)) {
      questDays.add(d)
      add(d, XP_RULES.questBonus)
    }
  }

  const trainedDays = new Set<string>()
  for (const [d, a] of activity) if (a.sessions > 0 || a.cardioMin > 0) trainedDays.add(d)
  const { current: streak, best: bestStreak, first: firstDay } = computeStreaks(trainedDays, kindOf, today)

  let total = 0
  for (const v of byDate.values()) total += v
  total = Math.max(0, total)
  const attributes: Attributes = {
    str: 10 + Math.floor(totalSets / 40) + Math.floor(prs / 4),
    agi: 10 + Math.floor(runKm / 3) + Math.floor(cardioMin / 60),
    vit: Math.max(1, 10 + Math.floor(habitPlus / 40) - Math.floor(habitMinus / 40)),
    dis: 10 + Math.floor(questDays.size / 2) + Math.floor(streak / 7),
  }
  return { total, byDate, habitByDate, activity, questDays, trainedDays, streak, bestStreak, firstDay, attributes, runKm }
}

export async function loadLedger(excludeSession?: string): Promise<XpLedger> {
  const [sessions, cardio, body, habits, habitDefs, plan] = await Promise.all([
    db.sessions.where('status').equals('completed').toArray(),
    db.cardio.toArray(),
    db.body.toArray(),
    db.habits.toArray(),
    db.habitDefs.toArray(),
    db.plans.where('active').equals(1).first(),
  ])
  return buildLedger({ sessions, cardio, body, habits, habitDefs, plan }, excludeSession)
}
