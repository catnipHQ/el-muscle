import type { MuscleId, RegionId, Equipment, Limitation, MovementPattern } from './types'

export const MUSCLES: Record<MuscleId, { label: string; view: 'front' | 'back' | 'both'; size: 'large' | 'medium' | 'small' }> = {
  chest: { label: 'Peitoral', view: 'front', size: 'large' },
  front_delts: { label: 'Deltoide anterior', view: 'front', size: 'small' },
  side_delts: { label: 'Deltoide lateral', view: 'both', size: 'small' },
  rear_delts: { label: 'Deltoide posterior', view: 'back', size: 'small' },
  biceps: { label: 'Bíceps', view: 'front', size: 'small' },
  triceps: { label: 'Tríceps', view: 'back', size: 'medium' },
  forearms: { label: 'Antebraços', view: 'both', size: 'small' },
  abs: { label: 'Reto abdominal', view: 'front', size: 'medium' },
  obliques: { label: 'Oblíquos', view: 'front', size: 'small' },
  traps: { label: 'Trapézio', view: 'back', size: 'medium' },
  lats: { label: 'Latíssimo do dorso', view: 'back', size: 'large' },
  upper_back: { label: 'Romboides e dorsal média', view: 'back', size: 'medium' },
  lower_back: { label: 'Lombar (eretores)', view: 'back', size: 'medium' },
  glutes: { label: 'Glúteos', view: 'back', size: 'large' },
  quads: { label: 'Quadríceps', view: 'front', size: 'large' },
  hamstrings: { label: 'Posteriores de coxa', view: 'back', size: 'large' },
  adductors: { label: 'Adutores', view: 'front', size: 'medium' },
  abductors: { label: 'Abdutores (glúteo médio)', view: 'back', size: 'small' },
  calves: { label: 'Panturrilhas', view: 'both', size: 'small' },
}

export const MUSCLE_IDS = Object.keys(MUSCLES) as MuscleId[]

export const REGIONS: Record<RegionId, { label: string; muscles: MuscleId[] }> = {
  abdomen: { label: 'Abdômen', muscles: ['abs', 'obliques'] },
  peitoral: { label: 'Peitoral', muscles: ['chest'] },
  biceps: { label: 'Bíceps', muscles: ['biceps'] },
  triceps: { label: 'Tríceps', muscles: ['triceps'] },
  antebracos: { label: 'Antebraços', muscles: ['forearms'] },
  costas: { label: 'Costas', muscles: ['lats', 'upper_back', 'traps', 'lower_back'] },
  ombros: { label: 'Ombros', muscles: ['front_delts', 'side_delts', 'rear_delts'] },
  pernas: { label: 'Pernas', muscles: ['quads', 'hamstrings', 'adductors'] },
  gluteos: { label: 'Glúteos', muscles: ['glutes', 'abductors'] },
  panturrilhas: { label: 'Panturrilhas', muscles: ['calves'] },
  corpo_inteiro: { label: 'Corpo inteiro', muscles: [] },
}

export const REGION_IDS = Object.keys(REGIONS) as RegionId[]

/** Região "de exibição" de cada músculo, para agrupar na biblioteca e gráficos. */
export const MUSCLE_REGION: Record<MuscleId, RegionId> = {
  chest: 'peitoral',
  front_delts: 'ombros',
  side_delts: 'ombros',
  rear_delts: 'ombros',
  biceps: 'biceps',
  triceps: 'triceps',
  forearms: 'antebracos',
  abs: 'abdomen',
  obliques: 'abdomen',
  traps: 'costas',
  lats: 'costas',
  upper_back: 'costas',
  lower_back: 'costas',
  glutes: 'gluteos',
  abductors: 'gluteos',
  quads: 'pernas',
  hamstrings: 'pernas',
  adductors: 'pernas',
  calves: 'panturrilhas',
}

export const EQUIPMENT: Record<Equipment, { label: string; home: boolean }> = {
  barbell: { label: 'Barra livre e anilhas', home: false },
  ez_bar: { label: 'Barra W', home: false },
  dumbbell: { label: 'Halteres', home: true },
  kettlebell: { label: 'Kettlebell', home: true },
  cable: { label: 'Polia / crossover', home: false },
  machine: { label: 'Máquinas', home: false },
  smith: { label: 'Smith', home: false },
  bench: { label: 'Banco', home: true },
  pullup_bar: { label: 'Barra fixa', home: true },
  dip_bars: { label: 'Paralelas', home: false },
  band: { label: 'Elásticos', home: true },
  bodyweight: { label: 'Peso corporal', home: true },
  treadmill: { label: 'Esteira', home: false },
  bike: { label: 'Bicicleta ergométrica', home: false },
  elliptical: { label: 'Elíptico', home: false },
  stair: { label: 'Escada / simulador', home: false },
  jump_rope: { label: 'Corda de pular', home: true },
}

export const GYM_EQUIPMENT: Equipment[] = Object.keys(EQUIPMENT) as Equipment[]
export const HOME_DEFAULT_EQUIPMENT: Equipment[] = ['bodyweight', 'dumbbell', 'band', 'bench']

export const LIMITATIONS: Record<Limitation, string> = {
  lombar: 'Lombar / coluna',
  joelho: 'Joelhos',
  ombro: 'Ombros',
  punho: 'Punhos',
  cotovelo: 'Cotovelos',
  quadril: 'Quadril',
  cervical: 'Cervical / pescoço',
  tornozelo: 'Tornozelos',
  impacto: 'Evitar impacto (saltos e corrida)',
}

export const PATTERN_LABEL: Record<MovementPattern, string> = {
  horizontal_push: 'Empurrar horizontal',
  vertical_push: 'Empurrar vertical',
  horizontal_pull: 'Puxar horizontal',
  vertical_pull: 'Puxar vertical',
  squat: 'Agachar',
  hinge: 'Dobradiça de quadril',
  lunge: 'Avanço / unilateral',
  knee_flexion: 'Flexão de joelho',
  knee_extension: 'Extensão de joelho',
  hip_abduction: 'Abdução de quadril',
  hip_adduction: 'Adução de quadril',
  hip_extension: 'Extensão de quadril',
  elbow_flexion: 'Flexão de cotovelo',
  elbow_extension: 'Extensão de cotovelo',
  shoulder_abduction: 'Abdução de ombro',
  shoulder_flexion: 'Flexão de ombro',
  rear_delt: 'Abdução horizontal',
  chest_fly: 'Adução horizontal',
  shrug: 'Elevação escapular',
  wrist: 'Punho',
  calf_raise: 'Flexão plantar',
  core_flexion: 'Flexão de tronco',
  core_anti_extension: 'Antiextensão',
  core_anti_rotation: 'Antirrotação',
  core_rotation: 'Rotação de tronco',
  hip_flexion: 'Flexão de quadril',
  carry: 'Carregamento',
  full_body: 'Corpo inteiro',
  cardio: 'Cardio',
  mobility: 'Mobilidade',
}

export const PUSH_PATTERNS: MovementPattern[] = ['horizontal_push', 'vertical_push', 'chest_fly', 'elbow_extension', 'shoulder_flexion']
export const PULL_PATTERNS: MovementPattern[] = ['horizontal_pull', 'vertical_pull', 'rear_delt', 'elbow_flexion', 'shrug']

export const UPPER_MUSCLES: MuscleId[] = ['chest', 'front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps', 'forearms', 'traps', 'lats', 'upper_back']
export const LOWER_MUSCLES: MuscleId[] = ['glutes', 'quads', 'hamstrings', 'adductors', 'abductors', 'calves']
