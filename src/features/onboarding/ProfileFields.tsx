import type { ReactNode } from 'react'
import { Check, Home, Building2 } from 'lucide-react'
import type { Experience, GoalId, Profile, SplitId, Weekday } from '../../db/models'
import type { CardioKind, Equipment, Limitation, RegionId } from '../../data/types'
import { EQUIPMENT, GYM_EQUIPMENT, HOME_DEFAULT_EQUIPMENT, LIMITATIONS, REGIONS, REGION_IDS } from '../../data/muscles'
import { CARDIO, CARDIO_KINDS } from '../../data/cardio'
import { GOALS, GOAL_IDS, SPLITS, EXPERIENCE } from '../../engine/goals'
import { WEEKDAYS } from '../../lib/dates'
import { Chip, Field, Input, Segmented, Textarea, cx } from '../../components/ui'
import { MuscleMap } from '../../components/MuscleMap'

export type Draft = Omit<Profile, 'id' | 'createdAt' | 'updatedAt'>

export const EMPTY_DRAFT: Draft = {
  name: '',
  age: 28,
  heightCm: 175,
  weightKg: 75,
  targetWeightKg: undefined,
  experience: 'iniciante',
  trainingDays: [0, 2, 4],
  sessionMinutes: 60,
  location: 'academia',
  equipment: GYM_EQUIPMENT,
  priorityRegions: [],
  limitations: [],
  limitationNotes: '',
  cardioPrefs: [],
  goals: { primary: 'recomposicao', secondary: [] },
  preferredSplit: 'auto',
}

type Setter = (patch: Partial<Draft>) => void

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v]
}

function OptionCard({ selected, onClick, title, text, icon }: { selected: boolean; onClick: () => void; title: string; text?: ReactNode; icon?: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        'flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition active:scale-[0.99]',
        selected ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-subtle',
      )}
    >
      {icon && <div className={cx('mt-0.5 shrink-0', selected ? 'text-accent' : 'text-muted')}>{icon}</div>}
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-fg">{title}</div>
        {text && <div className="mt-0.5 text-sm text-muted">{text}</div>}
      </div>
      <div className={cx('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border', selected ? 'border-accent bg-accent text-on-accent' : 'border-line')}>
        {selected && <Check className="size-3.5" strokeWidth={3} />}
      </div>
    </button>
  )
}

export function AboutFields({ d, set }: { d: Draft; set: Setter }) {
  const bmi = d.heightCm && d.weightKg ? d.weightKg / (d.heightCm / 100) ** 2 : 0
  return (
    <div className="space-y-4">
      <Field label="Como podemos te chamar?">
        <Input value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Seu nome" autoComplete="given-name" maxLength={40} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Idade">
          <Input type="number" inputMode="numeric" min={12} max={100} value={d.age || ''} onChange={(e) => set({ age: Number(e.target.value) })} suffix="anos" />
        </Field>
        <Field label="Sexo (opcional)">
          <select
            className="h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-[15px] text-fg outline-none focus:border-accent"
            value={d.sex ?? ''}
            onChange={(e) => set({ sex: (e.target.value || undefined) as Draft['sex'] })}
          >
            <option value="">Prefiro não informar</option>
            <option value="masculino">Masculino</option>
            <option value="feminino">Feminino</option>
            <option value="outro">Outro</option>
          </select>
        </Field>
        <Field label="Altura">
          <Input type="number" inputMode="numeric" min={120} max={230} value={d.heightCm || ''} onChange={(e) => set({ heightCm: Number(e.target.value) })} suffix="cm" />
        </Field>
        <Field label="Peso atual">
          <Input type="number" inputMode="decimal" step="0.1" min={30} max={300} value={d.weightKg || ''} onChange={(e) => set({ weightKg: Number(e.target.value) })} suffix="kg" />
        </Field>
      </div>
      <Field label="Peso desejado (opcional)" hint="Use como referência, sem pressa. Mudanças graduais são mais sustentáveis.">
        <Input
          type="number"
          inputMode="decimal"
          step="0.1"
          value={d.targetWeightKg ?? ''}
          onChange={(e) => set({ targetWeightKg: e.target.value ? Number(e.target.value) : undefined })}
          suffix="kg"
          placeholder="—"
        />
      </Field>
      {bmi > 0 && <p className="text-xs text-subtle">IMC estimado: {bmi.toFixed(1).replace('.', ',')} — indicador populacional que não diferencia músculo de gordura.</p>}
    </div>
  )
}

export function ExperienceFields({ d, set }: { d: Draft; set: Setter }) {
  const texts: Record<Experience, string> = {
    iniciante: 'Menos de 6 meses de treino regular ou retornando após longa pausa.',
    intermediario: 'De 6 meses a 2–3 anos de treino consistente, conhece os exercícios básicos.',
    avancado: 'Mais de 3 anos de treino estruturado e progressão mais lenta.',
  }
  return (
    <div className="space-y-2.5">
      {(Object.keys(EXPERIENCE) as Experience[]).map((e) => (
        <OptionCard key={e} selected={d.experience === e} onClick={() => set({ experience: e })} title={EXPERIENCE[e].label} text={texts[e]} />
      ))}
    </div>
  )
}

export function GoalFields({ d, set }: { d: Draft; set: Setter }) {
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-medium">Objetivo principal</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {GOAL_IDS.map((g) => (
            <OptionCard
              key={g}
              selected={d.goals.primary === g}
              onClick={() => set({ goals: { primary: g, secondary: d.goals.secondary.filter((x) => x !== g) } })}
              title={GOALS[g].label}
              text={GOALS[g].description}
            />
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">
          Objetivos secundários <span className="font-normal text-subtle">(até 3)</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {GOAL_IDS.filter((g) => g !== d.goals.primary).map((g: GoalId) => (
            <Chip
              key={g}
              selected={d.goals.secondary.includes(g)}
              disabled={!d.goals.secondary.includes(g) && d.goals.secondary.length >= 3}
              onClick={() => set({ goals: { ...d.goals, secondary: toggle(d.goals.secondary, g) } })}
            >
              {GOALS[g].short}
            </Chip>
          ))}
        </div>
      </div>
      {(d.goals.primary === 'gordura_abdominal' || d.goals.secondary.includes('gordura_abdominal')) && (
        <p className="rounded-xl border border-info/30 bg-info/10 p-3 text-sm text-fg">
          Exercícios abdominais fortalecem o core, mas não queimam gordura localizada. O El Muscle combina musculação, cardio e acompanhamento da cintura para uma redução sistêmica e sustentável.
        </p>
      )}
    </div>
  )
}

export function PriorityFields({ d, set }: { d: Draft; set: Setter }) {
  const muscles = d.priorityRegions.flatMap((r) => REGIONS[r].muscles)
  return (
    <div className="grid gap-5 sm:grid-cols-[1fr_200px]">
      <div className="flex flex-wrap content-start gap-2">
        {REGION_IDS.map((r: RegionId) => (
          <Chip
            key={r}
            selected={d.priorityRegions.includes(r)}
            onClick={() => {
              if (r === 'corpo_inteiro') return set({ priorityRegions: d.priorityRegions.includes(r) ? [] : ['corpo_inteiro'] })
              set({ priorityRegions: toggle(d.priorityRegions.filter((x) => x !== 'corpo_inteiro'), r) })
            }}
          >
            {REGIONS[r].label}
          </Chip>
        ))}
        <p className="mt-2 w-full text-xs text-subtle">Regiões prioritárias recebem cerca de 30% mais volume semanal. Escolha até 3 para manter o equilíbrio.</p>
      </div>
      <MuscleMap primary={muscles} className="mx-auto h-56" />
    </div>
  )
}

export function EquipmentFields({ d, set }: { d: Draft; set: Setter }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <OptionCard selected={d.location === 'academia'} onClick={() => set({ location: 'academia', equipment: GYM_EQUIPMENT })} title="Academia" icon={<Building2 className="size-5" />} />
        <OptionCard selected={d.location === 'casa'} onClick={() => set({ location: 'casa', equipment: HOME_DEFAULT_EQUIPMENT })} title="Casa" icon={<Home className="size-5" />} />
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Equipamentos disponíveis</p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(EQUIPMENT) as Equipment[])
            .filter((e) => e !== 'bodyweight')
            .map((e) => (
              <Chip key={e} selected={d.equipment.includes(e)} onClick={() => set({ equipment: toggle(d.equipment, e) })}>
                {EQUIPMENT[e].label}
              </Chip>
            ))}
        </div>
        <p className="mt-2 text-xs text-subtle">Exercícios com peso corporal estão sempre disponíveis.</p>
      </div>
    </div>
  )
}

export function ScheduleFields({ d, set }: { d: Draft; set: Setter }) {
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-medium">Dias disponíveis para treinar</p>
        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAYS.map((w, i) => {
            const sel = d.trainingDays.includes(i as Weekday)
            return (
              <button
                key={i}
                type="button"
                aria-pressed={sel}
                aria-label={w.long}
                onClick={() => set({ trainingDays: toggle(d.trainingDays, i as Weekday).sort() })}
                className={cx('flex h-14 flex-col items-center justify-center rounded-xl border text-sm font-semibold transition', sel ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface text-muted')}
              >
                {w.short}
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-subtle">
          {d.trainingDays.length} dia(s). O El Muscle distribui musculação, cardio e recuperação — nem todo dia disponível será de treino intenso.
        </p>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Tempo por treino</p>
        <Segmented
          value={String(d.sessionMinutes)}
          onChange={(v) => set({ sessionMinutes: Number(v) })}
          options={[30, 45, 60, 75, 90].map((m) => ({ value: String(m), label: `${m}min` }))}
        />
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Divisão de treino</p>
        <select
          className="h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-[15px] text-fg outline-none focus:border-accent"
          value={d.preferredSplit}
          onChange={(e) => set({ preferredSplit: e.target.value as SplitId })}
        >
          <option value="auto">Automática (recomendado)</option>
          {(Object.keys(SPLITS) as Exclude<SplitId, 'auto'>[]).map((s) => (
            <option key={s} value={s}>
              {SPLITS[s].label}
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-xs text-subtle">{d.preferredSplit === 'auto' ? 'Escolhida conforme dias, nível e objetivos, comparando opções e validando a recuperação.' : SPLITS[d.preferredSplit].description}</p>
      </div>
    </div>
  )
}

export function HealthFields({ d, set }: { d: Draft; set: Setter }) {
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-medium">Limitações físicas</p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(LIMITATIONS) as Limitation[]).map((l) => (
            <Chip key={l} selected={d.limitations.includes(l)} onClick={() => set({ limitations: toggle(d.limitations, l) })}>
              {LIMITATIONS[l]}
            </Chip>
          ))}
        </div>
        <div className="mt-3">
          <Textarea placeholder="Observações (ex.: cirurgia no joelho em 2023)" value={d.limitationNotes} onChange={(e) => set({ limitationNotes: e.target.value })} rows={2} />
        </div>
        <p className="mt-2 text-xs text-subtle">O app evita exercícios que sobrecarregam as regiões informadas. Ele não substitui avaliação médica ou de um profissional de educação física.</p>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Cardio preferido</p>
        <div className="flex flex-wrap gap-2">
          {CARDIO_KINDS.map((k: CardioKind) => (
            <Chip key={k} selected={d.cardioPrefs.includes(k)} onClick={() => set({ cardioPrefs: toggle(d.cardioPrefs, k) })}>
              {CARDIO[k].label}
            </Chip>
          ))}
        </div>
        <p className="mt-2 text-xs text-subtle">Sem preferência, o app escolhe opções compatíveis com seus equipamentos. HIIT só entra se selecionado (ou sem preferências) e nunca em excesso.</p>
      </div>
    </div>
  )
}

export function validateDraft(d: Draft): string | null {
  if (!d.name.trim()) return 'Informe seu nome.'
  if (!(d.age >= 12 && d.age <= 100)) return 'Informe uma idade entre 12 e 100 anos.'
  if (!(d.heightCm >= 120 && d.heightCm <= 230)) return 'Informe a altura em centímetros.'
  if (!(d.weightKg >= 30 && d.weightKg <= 300)) return 'Informe o peso em quilogramas.'
  if (!d.trainingDays.length) return 'Escolha pelo menos um dia de treino.'
  return null
}
