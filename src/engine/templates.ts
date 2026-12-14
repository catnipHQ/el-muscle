import type { SplitId } from '../db/models'
import type { MovementPattern, MuscleId } from '../data/types'

export interface Slot {
  muscle: MuscleId
  patterns?: MovementPattern[]
  role: 'main' | 'accessory' | 'core'
}

export interface DayTemplate {
  id: string
  code: string
  title: string
  family: 'full' | 'upper' | 'lower' | 'push' | 'pull' | 'legs' | 'chest' | 'back' | 'shoulders' | 'arms'
  slots: Slot[]
}

const m = (muscle: MuscleId, role: Slot['role'] = 'accessory', ...patterns: MovementPattern[]): Slot => ({
  muscle,
  role,
  patterns: patterns.length ? patterns : undefined,
})

export const TEMPLATES: Record<string, DayTemplate> = {
  full_a: {
    id: 'full_a',
    code: 'A',
    title: 'Corpo inteiro A',
    family: 'full',
    slots: [
      m('quads', 'main', 'squat'),
      m('chest', 'main', 'horizontal_push'),
      m('lats', 'main', 'vertical_pull'),
      m('hamstrings', 'accessory', 'knee_flexion', 'hinge'),
      m('side_delts', 'accessory', 'shoulder_abduction'),
      m('triceps', 'accessory', 'elbow_extension'),
      m('biceps', 'accessory', 'elbow_flexion'),
      m('calves', 'accessory', 'calf_raise'),
    ],
  },
  full_b: {
    id: 'full_b',
    code: 'B',
    title: 'Corpo inteiro B',
    family: 'full',
    slots: [
      m('hamstrings', 'main', 'hinge'),
      m('front_delts', 'main', 'vertical_push'),
      m('upper_back', 'main', 'horizontal_pull'),
      m('quads', 'accessory', 'lunge', 'squat'),
      m('chest', 'accessory', 'chest_fly', 'horizontal_push'),
      m('rear_delts', 'accessory', 'rear_delt'),
      m('biceps', 'accessory', 'elbow_flexion'),
      m('triceps', 'accessory', 'elbow_extension'),
    ],
  },
  full_c: {
    id: 'full_c',
    code: 'C',
    title: 'Corpo inteiro C',
    family: 'full',
    slots: [
      m('quads', 'main', 'squat', 'lunge'),
      m('chest', 'main', 'horizontal_push'),
      m('lats', 'main', 'vertical_pull', 'horizontal_pull'),
      m('glutes', 'accessory', 'hip_extension'),
      m('side_delts', 'accessory', 'shoulder_abduction'),
      m('hamstrings', 'accessory', 'knee_flexion'),
      m('calves', 'accessory', 'calf_raise'),
    ],
  },
  upper_a: {
    id: 'upper_a',
    code: 'U1',
    title: 'Superiores A',
    family: 'upper',
    slots: [
      m('chest', 'main', 'horizontal_push'),
      m('upper_back', 'main', 'horizontal_pull'),
      m('front_delts', 'main', 'vertical_push'),
      m('lats', 'accessory', 'vertical_pull'),
      m('side_delts', 'accessory', 'shoulder_abduction'),
      m('triceps', 'accessory', 'elbow_extension'),
      m('biceps', 'accessory', 'elbow_flexion'),
    ],
  },
  upper_b: {
    id: 'upper_b',
    code: 'U2',
    title: 'Superiores B',
    family: 'upper',
    slots: [
      m('lats', 'main', 'vertical_pull'),
      m('chest', 'main', 'horizontal_push'),
      m('upper_back', 'accessory', 'horizontal_pull'),
      m('chest', 'accessory', 'chest_fly'),
      m('side_delts', 'accessory', 'shoulder_abduction'),
      m('rear_delts', 'accessory', 'rear_delt'),
      m('biceps', 'accessory', 'elbow_flexion'),
      m('triceps', 'accessory', 'elbow_extension'),
    ],
  },
  lower_a: {
    id: 'lower_a',
    code: 'L1',
    title: 'Inferiores A',
    family: 'lower',
    slots: [
      m('quads', 'main', 'squat'),
      m('hamstrings', 'main', 'hinge'),
      m('quads', 'accessory', 'lunge', 'knee_extension'),
      m('hamstrings', 'accessory', 'knee_flexion'),
      m('calves', 'accessory', 'calf_raise'),
    ],
  },
  lower_b: {
    id: 'lower_b',
    code: 'L2',
    title: 'Inferiores B',
    family: 'lower',
    slots: [
      m('glutes', 'main', 'hip_extension', 'hinge'),
      m('quads', 'main', 'squat', 'lunge'),
      m('hamstrings', 'accessory', 'knee_flexion', 'hinge'),
      m('quads', 'accessory', 'knee_extension'),
      m('abductors', 'accessory', 'hip_abduction'),
      m('calves', 'accessory', 'calf_raise'),
    ],
  },
  push: {
    id: 'push',
    code: 'Push',
    title: 'Empurrar',
    family: 'push',
    slots: [
      m('chest', 'main', 'horizontal_push'),
      m('front_delts', 'main', 'vertical_push'),
      m('chest', 'accessory', 'horizontal_push', 'chest_fly'),
      m('side_delts', 'accessory', 'shoulder_abduction'),
      m('triceps', 'accessory', 'elbow_extension'),
      m('triceps', 'accessory', 'elbow_extension'),
    ],
  },
  pull: {
    id: 'pull',
    code: 'Pull',
    title: 'Puxar',
    family: 'pull',
    slots: [
      m('lats', 'main', 'vertical_pull'),
      m('upper_back', 'main', 'horizontal_pull'),
      m('lats', 'accessory', 'horizontal_pull', 'vertical_pull'),
      m('rear_delts', 'accessory', 'rear_delt'),
      m('biceps', 'accessory', 'elbow_flexion'),
      m('biceps', 'accessory', 'elbow_flexion'),
      m('traps', 'accessory', 'shrug'),
    ],
  },
  legs: {
    id: 'legs',
    code: 'Legs',
    title: 'Pernas',
    family: 'legs',
    slots: [
      m('quads', 'main', 'squat'),
      m('hamstrings', 'main', 'hinge'),
      m('quads', 'accessory', 'knee_extension', 'lunge'),
      m('hamstrings', 'accessory', 'knee_flexion'),
      m('glutes', 'accessory', 'hip_extension'),
      m('calves', 'accessory', 'calf_raise'),
    ],
  },
  abc_a: {
    id: 'abc_a',
    code: 'A',
    title: 'Peito, ombros e tríceps',
    family: 'push',
    slots: [
      m('chest', 'main', 'horizontal_push'),
      m('chest', 'accessory', 'horizontal_push'),
      m('front_delts', 'main', 'vertical_push'),
      m('chest', 'accessory', 'chest_fly'),
      m('side_delts', 'accessory', 'shoulder_abduction'),
      m('triceps', 'accessory', 'elbow_extension'),
      m('triceps', 'accessory', 'elbow_extension'),
    ],
  },
  abc_b: {
    id: 'abc_b',
    code: 'B',
    title: 'Costas, bíceps e antebraços',
    family: 'pull',
    slots: [
      m('lats', 'main', 'vertical_pull'),
      m('upper_back', 'main', 'horizontal_pull'),
      m('lats', 'accessory', 'horizontal_pull', 'vertical_pull'),
      m('rear_delts', 'accessory', 'rear_delt'),
      m('biceps', 'accessory', 'elbow_flexion'),
      m('biceps', 'accessory', 'elbow_flexion'),
      m('forearms', 'accessory', 'wrist'),
    ],
  },
  abc_c: {
    id: 'abc_c',
    code: 'C',
    title: 'Pernas e abdômen',
    family: 'legs',
    slots: [
      m('quads', 'main', 'squat'),
      m('hamstrings', 'main', 'hinge'),
      m('quads', 'accessory', 'knee_extension', 'lunge'),
      m('hamstrings', 'accessory', 'knee_flexion'),
      m('glutes', 'accessory', 'hip_extension'),
      m('calves', 'accessory', 'calf_raise'),
      m('abs', 'core'),
    ],
  },
  abcd_a: {
    id: 'abcd_a',
    code: 'A',
    title: 'Peito e tríceps',
    family: 'chest',
    slots: [
      m('chest', 'main', 'horizontal_push'),
      m('chest', 'accessory', 'horizontal_push'),
      m('chest', 'accessory', 'chest_fly'),
      m('triceps', 'accessory', 'elbow_extension'),
      m('triceps', 'accessory', 'elbow_extension'),
    ],
  },
  abcd_b: {
    id: 'abcd_b',
    code: 'B',
    title: 'Costas e bíceps',
    family: 'back',
    slots: [
      m('lats', 'main', 'vertical_pull'),
      m('upper_back', 'main', 'horizontal_pull'),
      m('lats', 'accessory', 'horizontal_pull', 'vertical_pull'),
      m('biceps', 'accessory', 'elbow_flexion'),
      m('biceps', 'accessory', 'elbow_flexion'),
      m('forearms', 'accessory', 'wrist'),
    ],
  },
  abcd_c: {
    id: 'abcd_c',
    code: 'C',
    title: 'Pernas',
    family: 'legs',
    slots: [
      m('quads', 'main', 'squat'),
      m('hamstrings', 'main', 'hinge'),
      m('quads', 'accessory', 'lunge', 'knee_extension'),
      m('hamstrings', 'accessory', 'knee_flexion'),
      m('glutes', 'accessory', 'hip_extension'),
      m('calves', 'accessory', 'calf_raise'),
    ],
  },
  abcd_d: {
    id: 'abcd_d',
    code: 'D',
    title: 'Ombros e abdômen',
    family: 'shoulders',
    slots: [
      m('front_delts', 'main', 'vertical_push'),
      m('side_delts', 'accessory', 'shoulder_abduction'),
      m('side_delts', 'accessory', 'shoulder_abduction'),
      m('rear_delts', 'accessory', 'rear_delt'),
      m('traps', 'accessory', 'shrug'),
      m('abs', 'core'),
    ],
  },
  abcde_a: {
    id: 'abcde_a',
    code: 'A',
    title: 'Peito',
    family: 'chest',
    slots: [
      m('chest', 'main', 'horizontal_push'),
      m('chest', 'accessory', 'horizontal_push'),
      m('chest', 'accessory', 'chest_fly'),
      m('chest', 'accessory', 'horizontal_push', 'chest_fly'),
      m('triceps', 'accessory', 'elbow_extension'),
    ],
  },
  abcde_b: {
    id: 'abcde_b',
    code: 'B',
    title: 'Costas',
    family: 'back',
    slots: [
      m('lats', 'main', 'vertical_pull'),
      m('upper_back', 'main', 'horizontal_pull'),
      m('lats', 'accessory', 'vertical_pull', 'horizontal_pull'),
      m('upper_back', 'accessory', 'horizontal_pull'),
      m('traps', 'accessory', 'shrug'),
    ],
  },
  abcde_c: {
    id: 'abcde_c',
    code: 'C',
    title: 'Pernas',
    family: 'legs',
    slots: [
      m('quads', 'main', 'squat'),
      m('hamstrings', 'main', 'hinge'),
      m('quads', 'accessory', 'lunge', 'knee_extension'),
      m('hamstrings', 'accessory', 'knee_flexion'),
      m('glutes', 'accessory', 'hip_extension'),
      m('calves', 'accessory', 'calf_raise'),
    ],
  },
  abcde_d: {
    id: 'abcde_d',
    code: 'D',
    title: 'Ombros',
    family: 'shoulders',
    slots: [
      m('front_delts', 'main', 'vertical_push'),
      m('side_delts', 'accessory', 'shoulder_abduction'),
      m('rear_delts', 'accessory', 'rear_delt'),
      m('side_delts', 'accessory', 'shoulder_abduction'),
      m('abs', 'core'),
    ],
  },
  abcde_e: {
    id: 'abcde_e',
    code: 'E',
    title: 'Braços',
    family: 'arms',
    slots: [
      m('biceps', 'accessory', 'elbow_flexion'),
      m('triceps', 'accessory', 'elbow_extension'),
      m('biceps', 'accessory', 'elbow_flexion'),
      m('triceps', 'accessory', 'elbow_extension'),
      m('forearms', 'accessory', 'wrist'),
      m('calves', 'accessory', 'calf_raise'),
    ],
  },
}

/** Sequência de treinos de cada divisão para N dias de musculação. */
export function splitTemplates(split: Exclude<SplitId, 'auto' | 'custom'>, n: number): string[] {
  const cycle = (arr: string[]) => Array.from({ length: n }, (_, i) => arr[i % arr.length])
  switch (split) {
    case 'full_body':
    case 'cardio_combo':
      if (split === 'cardio_combo' && n >= 4) return cycle(['upper_a', 'lower_a', 'upper_b', 'lower_b'])
      return n <= 2 ? cycle(['full_a', 'full_b']) : cycle(['full_a', 'full_b', 'full_c'])
    case 'upper_lower':
      return cycle(['upper_a', 'lower_a', 'upper_b', 'lower_b'])
    case 'ppl':
      return cycle(['push', 'pull', 'legs'])
    case 'ul_ppl':
      return n < 5 ? cycle(['upper_a', 'lower_a', 'upper_b', 'lower_b']) : cycle(['upper_a', 'lower_a', 'push', 'pull', 'legs'])
    case 'abc':
      return cycle(['abc_a', 'abc_b', 'abc_c'])
    case 'abcd':
      return cycle(['abcd_a', 'abcd_b', 'abcd_c', 'abcd_d'])
    case 'abcde':
      return cycle(['abcde_a', 'abcde_b', 'abcde_c', 'abcde_d', 'abcde_e'])
  }
}

/** Carga de cada músculo em um template (main = 2, accessory/core = 1). Usada para avaliar recuperação. */
export function templateLoad(t: DayTemplate): Partial<Record<MuscleId, number>> {
  const load: Partial<Record<MuscleId, number>> = {}
  for (const s of t.slots) load[s.muscle] = (load[s.muscle] ?? 0) + (s.role === 'main' ? 2 : 1)
  return load
}
