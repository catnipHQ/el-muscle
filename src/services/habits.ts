/**
 * Hábitos personalizáveis: cada hábito bom marcado dá XP, cada hábito ruim marcado tira.
 * As marcações ficam no registro diário (`habits.marks`) e o XP é sempre recalculado a partir delas.
 */
import { db, getSettings, updateSettings } from '../db/db'
import type { HabitDef, HabitEntry } from '../db/models'
import { uid } from '../lib/id'

/** Bônus quando todos os hábitos bons do dia são cumpridos. */
export const PERFECT_DAY_XP = 15

type Seed = Omit<HabitDef, 'id' | 'order' | 'createdAt'>

export const DEFAULT_HABITS: Seed[] = [
  { name: 'Beber água', emoji: '💧', kind: 'good', mode: 'count', unit: 'copo', xp: 2, target: 8 },
  { name: 'Dormir 7h ou mais', emoji: '😴', kind: 'good', mode: 'check', xp: 10 },
  { name: 'Proteína nas refeições', emoji: '🥩', kind: 'good', mode: 'check', xp: 8 },
  { name: 'Alongar / mobilidade', emoji: '🧘', kind: 'good', mode: 'check', xp: 5 },
  { name: 'Ler 10 páginas', emoji: '📖', kind: 'good', mode: 'check', xp: 5 },
  { name: 'Refrigerante', emoji: '🥤', kind: 'bad', mode: 'count', unit: 'copo', xp: 10 },
  { name: 'Fast food', emoji: '🍔', kind: 'bad', mode: 'count', unit: 'refeição', xp: 15 },
  { name: 'Doces', emoji: '🍫', kind: 'bad', mode: 'count', unit: 'porção', xp: 5 },
  { name: 'Álcool', emoji: '🍺', kind: 'bad', mode: 'count', unit: 'dose', xp: 10 },
]

/** Sugestões rápidas na hora de criar um hábito novo. */
export const HABIT_IDEAS: Seed[] = [
  { name: 'Meditar', emoji: '🧠', kind: 'good', mode: 'check', xp: 5 },
  { name: 'Comer fruta', emoji: '🍎', kind: 'good', mode: 'count', unit: 'porção', xp: 2, target: 3 },
  { name: 'Sem celular antes de dormir', emoji: '📵', kind: 'good', mode: 'check', xp: 5 },
  { name: 'Tomar sol', emoji: '☀️', kind: 'good', mode: 'check', xp: 3 },
  { name: 'Cigarro', emoji: '🚬', kind: 'bad', mode: 'count', unit: 'unidade', xp: 10 },
  { name: 'Redes sociais 2h+', emoji: '📱', kind: 'bad', mode: 'check', xp: 5 },
  { name: 'Dormir depois da 1h', emoji: '🌙', kind: 'bad', mode: 'check', xp: 5 },
  { name: 'Salgadinho', emoji: '🍟', kind: 'bad', mode: 'count', unit: 'pacote', xp: 5 },
]

export const EMOJI_CHOICES = ['💧', '😴', '🥩', '🧘', '📖', '🧠', '🍎', '🥗', '☀️', '🏃', '💊', '🦷', '📵', '✍️', '🥤', '🍔', '🍫', '🍺', '🚬', '📱', '🍟', '🌙', '☕', '🎮']

/** Cria os hábitos padrão na primeira vez (ou depois de restaurar um backup antigo). */
let seeding: Promise<void> | null = null
export function ensureHabitDefs(): Promise<void> {
  // Uma única execução por vez (o app e a tela de hábitos podem chamar juntos)
  seeding ??= db
    .transaction('rw', db.habitDefs, db.settings, async () => {
      const s = await getSettings()
      if (s.habitsSeeded) return
      if ((await db.habitDefs.count()) === 0) {
        const now = Date.now()
        await db.habitDefs.bulkPut(DEFAULT_HABITS.map((h, i) => ({ ...h, id: uid('hab'), order: i, createdAt: now })))
      }
      await updateSettings({ habitsSeeded: true })
    })
    .finally(() => {
      seeding = null
    })
  return seeding
}

export async function saveHabitDef(def: Omit<HabitDef, 'id' | 'order' | 'createdAt'> & Partial<Pick<HabitDef, 'id' | 'order' | 'createdAt'>>): Promise<void> {
  const order = def.order ?? (await db.habitDefs.count())
  await db.habitDefs.put({ ...def, id: def.id ?? uid('hab'), order, createdAt: def.createdAt ?? Date.now() })
}

export async function deleteHabitDef(id: string): Promise<void> {
  await db.habitDefs.delete(id)
}

export async function moveHabitDef(defs: HabitDef[], id: string, dir: -1 | 1): Promise<void> {
  const list = [...defs].sort((a, b) => a.order - b.order)
  const i = list.findIndex((d) => d.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j], list[i]]
  await db.habitDefs.bulkPut(list.map((d, k) => ({ ...d, order: k })))
}

/** Altera a quantidade marcada de um hábito em um dia. */
export async function markHabit(date: string, def: HabitDef, delta: number): Promise<number> {
  const cur: HabitEntry = (await db.habits.get(date)) ?? { date }
  const marks = { ...(cur.marks ?? {}) }
  const max = def.mode === 'check' ? 1 : 99
  const next = Math.max(0, Math.min(max, (marks[def.id] ?? 0) + delta))
  if (next) marks[def.id] = next
  else delete marks[def.id]
  await db.habits.put({ ...cur, marks, date })
  return next
}

/** Um hábito bom foi cumprido no dia? (check marcado ou meta atingida) */
export function goodDone(def: HabitDef, count: number): boolean {
  if (def.kind !== 'good') return false
  if (def.mode === 'count' && def.target) return count >= def.target
  return count > 0
}

/** XP de um hábito num dia (negativo para hábitos ruins). */
export function habitXp(def: HabitDef, count: number): number {
  if (count <= 0) return 0
  if (def.kind === 'bad') return -(def.mode === 'check' ? 1 : count) * def.xp
  if (def.mode === 'check') return def.xp
  return Math.min(count, def.target ?? count) * def.xp
}

export interface HabitDaySummary {
  gained: number
  lost: number
  perfect: boolean
  goodDone: number
  goodTotal: number
  badCount: number
}

export function habitDay(entry: HabitEntry | undefined, defs: HabitDef[]): HabitDaySummary {
  const marks = entry?.marks ?? {}
  let gained = 0
  let lost = 0
  let done = 0
  let total = 0
  let badCount = 0
  for (const d of defs) {
    if (d.archived) continue
    const n = marks[d.id] ?? 0
    const xp = habitXp(d, n)
    if (xp > 0) gained += xp
    else lost += -xp
    if (d.kind === 'good') {
      total++
      if (goodDone(d, n)) done++
    } else badCount += n
  }
  const perfect = total > 0 && done === total
  if (perfect) gained += PERFECT_DAY_XP
  return { gained, lost, perfect, goodDone: done, goodTotal: total, badCount }
}

/** Registro de recuperação (sono, energia, dor…) preenchido — vale XP de check-in. */
export function hasCheckin(h: HabitEntry): boolean {
  return [h.waterMl, h.sleepHours, h.sleepQuality, h.energy, h.soreness, h.readiness, h.nutrition, h.walkMin, h.steps].some((v) => typeof v === 'number' && v > 0)
}
