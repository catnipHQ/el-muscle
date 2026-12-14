/**
 * Sistema de nível ("Suba de nível na vida real").
 *
 * Todo o XP é derivado do histórico (treinos, cardio, recordes, registros), então não há
 * tabela nova no banco: backup/restauração e modo demonstração continuam funcionando
 * sem migração, e o nível nunca fica dessincronizado do que foi realmente feito.
 */
import { db } from '../db/db'
import type { BodyEntry, CardioEntry, DayKind, HabitEntry, Plan, Session } from '../db/models'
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
  habit: 5,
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
  return Math.round(Math.min(c.minutes, XP_RULES.maxCardioMin) * XP_RULES.cardioPerMin)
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
  { from: 1, title: 'Frango de Academia' },
  { from: 3, title: 'Carregador de Sacola' },
  { from: 5, title: 'Abridor de Pote' },
  { from: 8, title: 'Ameaça ao Supino' },
  { from: 12, title: 'Destruidor de Halteres' },
  { from: 16, title: 'Pesadelo do Personal' },
  { from: 20, title: 'Lenda do Vestiário' },
  { from: 25, title: 'Monstro do Agachamento' },
  { from: 30, title: 'Titã de Academia' },
  { from: 40, title: 'Divindade do Ferro' },
  { from: 50, title: 'Chefe Final' },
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

// ---------------------------------------------------------------- Livro-razão
export interface XpLedger {
  total: number
  byDate: Map<string, number>
  activity: Map<string, DayActivity>
  questDays: Set<string>
  streak: number
}

interface LedgerInput {
  sessions: Session[]
  cardio: CardioEntry[]
  body: BodyEntry[]
  habits: HabitEntry[]
  plan: Plan | null | undefined
}

/** Calcula o XP total. `excludeSession` permite medir o "antes" de um treino recém-concluído. */
export function buildLedger({ sessions, cardio, body, habits, plan }: LedgerInput, excludeSession?: string, today = new Date()): XpLedger {
  const byDate = new Map<string, number>()
  const activity = new Map<string, DayActivity>()
  const add = (d: string, xp: number) => byDate.set(d, (byDate.get(d) ?? 0) + xp)
  const act = (d: string) => {
    let a = activity.get(d)
    if (!a) activity.set(d, (a = { sessions: 0, sets: 0, cardioMin: 0 }))
    return a
  }

  for (const s of sessions) {
    if (s.status !== 'completed' || s.id === excludeSession) continue
    add(s.date, sessionXp(s))
    const a = act(s.date)
    a.sessions++
    for (const e of s.exercises) for (const x of e.sets) if (x.done && !x.warmup) a.sets++
  }
  for (const c of cardio) {
    if (excludeSession && c.sessionId === excludeSession) continue
    add(c.date, cardioXp(c))
    act(c.date).cardioMin += c.minutes
  }
  for (const b of body) add(b.date, XP_RULES.body)
  for (const h of habits) add(h.date, XP_RULES.habit)

  const kindOf = (iso: string): DayKind | undefined => plan?.days[weekdayOf(parseIso(iso))]?.kind
  const questDays = new Set<string>()
  for (const [d, a] of activity) {
    if (questDone(kindOf(d), a)) {
      questDays.add(d)
      add(d, XP_RULES.questBonus)
    }
  }

  // Sequência em dias: dias de descanso planejados não quebram; hoje ainda pode ser cumprido.
  let streak = 0
  const todayIso = isoDate(today)
  for (let i = 0; i < 400; i++) {
    const d = isoDate(addDays(today, -i))
    if (questDays.has(d)) streak++
    else if (d === todayIso) continue
    else {
      const k = kindOf(d)
      if (k === 'rest' || k === 'recovery') continue
      break
    }
  }

  let total = 0
  for (const v of byDate.values()) total += v
  return { total, byDate, activity, questDays, streak }
}

export async function loadLedger(excludeSession?: string): Promise<XpLedger> {
  const [sessions, cardio, body, habits, plan] = await Promise.all([
    db.sessions.where('status').equals('completed').toArray(),
    db.cardio.toArray(),
    db.body.toArray(),
    db.habits.toArray(),
    db.plans.where('active').equals(1).first(),
  ])
  return buildLedger({ sessions, cardio, body, habits, plan }, excludeSession)
}
