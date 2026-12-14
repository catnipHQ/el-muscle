import type { Equipment, ExerciseType } from './types'
import { EQUIPMENT } from './muscles'

export const TYPE_LABEL: Record<ExerciseType, string> = { compound: 'Composto', isolation: 'Isolado', core: 'Core', cardio: 'Cardio', mobility: 'Mobilidade' }
export const LEVEL_LABEL = ['', 'Iniciante', 'Intermediário', 'Avançado']
export const LEVEL3_LABEL = ['', 'Baixa', 'Média', 'Alta']
export const equipmentLabel = (e: Equipment[]) => (e.length === 1 && e[0] === 'bodyweight' ? 'Sem equipamento' : e.filter((x) => x !== 'bodyweight').map((x) => EQUIPMENT[x].label).join(' + '))
