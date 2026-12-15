import type { Exercise, Equipment, Limitation, MuscleId } from '../types'
import { chestShouldersTriceps } from './chestShouldersTriceps'
import { backBicepsForearms } from './backBicepsForearms'
import { legs } from './legs'
import { coreCardioMobility } from './coreCardioMobility'
import { EQUIPMENT, MUSCLES } from '../muscles'

/** Biblioteca embutida (funciona offline: os textos fazem parte do bundle). */
export const BUILTIN_EXERCISES: Exercise[] = [
  ...chestShouldersTriceps,
  ...backBicepsForearms,
  ...legs,
  ...coreCardioMobility,
]

const builtinMap = new Map(BUILTIN_EXERCISES.map((e) => [e.id, e]))
let customMap = new Map<string, Exercise>()

/** Registra exercícios personalizados (carregados do IndexedDB) para o restante do app. */
export function registerCustomExercises(list: Exercise[]): void {
  customMap = new Map(list.map((e) => [e.id, e]))
}

export function getExercise(id: string): Exercise | undefined {
  return builtinMap.get(id) ?? customMap.get(id)
}

export function allExercises(): Exercise[] {
  return [...BUILTIN_EXERCISES, ...customMap.values()]
}

/** URLs das imagens de demonstração (posição inicial e final) do dataset aberto free-exercise-db. */
export const MEDIA_CDN = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/'
export const MEDIA_FALLBACK = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/'

export function exerciseImages(ex: Exercise): string[] {
  const id = ex.media?.freeExerciseDbId
  if (!id) return []
  return [`${MEDIA_CDN}${id}/0.jpg`, `${MEDIA_CDN}${id}/1.jpg`]
}

export function hasEquipment(ex: Exercise, available: Equipment[]): boolean {
  const set = new Set<Equipment>([...available, 'bodyweight'])
  return ex.equipment.every((e) => set.has(e))
}

export function isContraindicated(ex: Exercise, limitations: Limitation[]): boolean {
  if (!limitations.length) return false
  if (limitations.includes('impacto') && ex.impact) return true
  return ex.contraindications.some((c) => limitations.includes(c))
}

export function worksMuscle(ex: Exercise, m: MuscleId, includeSecondary = false): boolean {
  return ex.primary.includes(m) || (includeSecondary && ex.secondary.includes(m))
}

/** Unidade das "repetições" de exercícios por tempo: cardio é registrado em minutos, isometria em segundos. */
export function timeUnit(ex: Exercise | undefined): 'min' | 's' | null {
  if (!ex || ex.loadType !== 'time') return null
  return ex.type === 'cardio' ? 'min' : 's'
}

/** Minúsculas, sem acentos e sem pontuação ("Rosca-direta" → "rosca direta"). */
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const searchIndex = new WeakMap<Exercise, { name: string; extra: string }>()
function indexOf(e: Exercise) {
  let idx = searchIndex.get(e)
  if (!idx) {
    idx = {
      name: ` ${normalize(`${e.namePt} ${e.nameEn} ${e.id}`)}`,
      extra: normalize([...e.primary, ...e.secondary].map((m) => MUSCLES[m]?.label ?? '').concat(e.equipment.map((q) => EQUIPMENT[q]?.label ?? '')).join(' ')),
    }
    searchIndex.set(e, idx)
  }
  return idx
}

/** Busca por nome (pt/en), músculo ou equipamento. Resultados pelo nome vêm primeiro. */
export function searchExercises(list: Exercise[], query: string): Exercise[] {
  const q = normalize(query)
  if (!q) return list
  const terms = q.split(' ')
  const hits: { e: Exercise; score: number }[] = []
  for (const e of list) {
    const { name, extra } = indexOf(e)
    if (!terms.every((t) => name.includes(t) || extra.includes(t))) continue
    const score = name.startsWith(` ${q}`) ? 0 : terms.every((t) => name.includes(` ${t}`)) ? 1 : terms.every((t) => name.includes(t)) ? 2 : 3
    hits.push({ e, score })
  }
  return hits.sort((a, b) => a.score - b.score).map((h) => h.e)
}
