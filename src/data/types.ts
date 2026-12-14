/**
 * Modelos de domínio do El Muscle.
 * Todos os identificadores são strings estáveis (snake_case) para permitir backups e migrações.
 */

/** Músculos individuais usados pelo mapa anatômico e pelo motor de volume. */
export type MuscleId =
  | 'chest'
  | 'front_delts'
  | 'side_delts'
  | 'rear_delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'obliques'
  | 'traps'
  | 'lats'
  | 'upper_back'
  | 'lower_back'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'adductors'
  | 'abductors'
  | 'calves'

/** Regiões que o usuário escolhe como prioridade (agrupam músculos). */
export type RegionId =
  | 'abdomen'
  | 'peitoral'
  | 'biceps'
  | 'triceps'
  | 'antebracos'
  | 'costas'
  | 'ombros'
  | 'pernas'
  | 'gluteos'
  | 'panturrilhas'
  | 'corpo_inteiro'

export type Equipment =
  | 'barbell' // barra livre
  | 'ez_bar' // barra W
  | 'dumbbell' // halteres
  | 'kettlebell'
  | 'cable' // polia / crossover
  | 'machine' // máquinas guiadas (inclui leg press, cadeira extensora...)
  | 'smith'
  | 'bench' // banco reto/inclinado
  | 'pullup_bar' // barra fixa
  | 'dip_bars' // paralelas
  | 'band' // elástico
  | 'bodyweight' // peso corporal (sempre disponível)
  | 'treadmill' // esteira
  | 'bike' // bicicleta ergométrica
  | 'elliptical' // elíptico
  | 'stair' // escada / simulador de escada
  | 'jump_rope' // corda de pular

export type MovementPattern =
  | 'horizontal_push'
  | 'vertical_push'
  | 'horizontal_pull'
  | 'vertical_pull'
  | 'squat'
  | 'hinge'
  | 'lunge'
  | 'knee_flexion' // flexão de joelhos (mesa flexora)
  | 'knee_extension' // extensão de joelhos (cadeira extensora)
  | 'hip_abduction'
  | 'hip_adduction'
  | 'hip_extension' // elevação pélvica, glúteo
  | 'elbow_flexion' // roscas
  | 'elbow_extension' // tríceps
  | 'shoulder_abduction' // elevação lateral
  | 'shoulder_flexion' // elevação frontal
  | 'rear_delt' // crucifixo inverso / face pull
  | 'chest_fly' // crucifixo / crossover
  | 'shrug'
  | 'wrist' // punho / antebraço
  | 'calf_raise'
  | 'core_flexion' // abdominal, crunch
  | 'core_anti_extension' // prancha, dead bug, rollout
  | 'core_anti_rotation' // pallof, prancha lateral
  | 'core_rotation'
  | 'hip_flexion' // elevação de pernas
  | 'carry'
  | 'full_body'
  | 'cardio'
  | 'mobility'

export type ExerciseType = 'compound' | 'isolation' | 'core' | 'cardio' | 'mobility'

/** Limitações físicas declaradas pelo usuário. */
export type Limitation =
  | 'lombar'
  | 'joelho'
  | 'ombro'
  | 'punho'
  | 'cotovelo'
  | 'quadril'
  | 'cervical'
  | 'tornozelo'
  | 'impacto' // evitar exercícios de impacto (saltos, corrida)

/** 1 = baixo, 2 = médio, 3 = alto */
export type Level3 = 1 | 2 | 3

export type LoadType = 'weight' | 'bodyweight' | 'assisted' | 'time'

export interface ExerciseMedia {
  /**
   * Pasta do exercício no dataset aberto free-exercise-db (domínio público / Unlicense).
   * As imagens são `${id}/0.jpg` (posição inicial) e `${id}/1.jpg` (posição final).
   */
  freeExerciseDbId?: string
  /** URL de vídeo incorporável adicionada pelo usuário (opcional). */
  videoUrl?: string
}

export interface Exercise {
  id: string
  namePt: string
  nameEn: string
  primary: MuscleId[]
  secondary: MuscleId[]
  /** Todos os equipamentos necessários (AND). `bodyweight` sozinho = sem equipamento. */
  equipment: Equipment[]
  pattern: MovementPattern
  type: ExerciseType
  /** Dificuldade/nível recomendado (1 iniciante, 2 intermediário, 3 avançado). */
  difficulty: Level3
  /** Complexidade técnica do movimento. */
  complexity: Level3
  /** Demanda de recuperação (fadiga sistêmica e local). */
  recoveryDemand: Level3
  /** Faixa de repetições adequada para o exercício [min, max]. Para isométricos, segundos. */
  repRange: [number, number]
  /** Séries sugeridas em uma sessão típica. */
  defaultSets: number
  /** Descanso sugerido entre séries, em segundos. */
  restSec: number
  /** Tempo médio de execução de uma série, em segundos. */
  setDurationSec: number
  loadType: LoadType
  unilateral?: boolean
  /** Incremento de carga sugerido em kg para progressão (0 para peso corporal). */
  loadIncrementKg: number
  /** Limitações para as quais o exercício deve ser evitado ou adaptado. */
  contraindications: Limitation[]
  /** IDs de exercícios que podem substituí-lo. */
  alternatives: string[]
  steps: string[]
  breathing: string
  mistakes: string[]
  cautions: string[]
  media?: ExerciseMedia
  /** true para exercícios criados pelo usuário. */
  custom?: boolean
  /** Exercício de alto impacto (saltos, corrida). */
  impact?: boolean
}

export type CardioKind =
  | 'walk'
  | 'treadmill'
  | 'incline_treadmill'
  | 'run'
  | 'bike'
  | 'elliptical'
  | 'stairs'
  | 'jump_rope'
  | 'hiit'
  | 'liss'

export type CardioIntensity = 'leve' | 'moderada' | 'vigorosa'
