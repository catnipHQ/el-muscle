import { useLiveQuery } from 'dexie-react-hooks'
import { Droplets, Moon, Footprints, Battery, Activity, Salad, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { db } from '../../db/db'
import type { HabitEntry } from '../../db/models'
import { Card, Scale5, SectionTitle, Stepper, cx } from '../../components/ui'
import { fmtNumber } from '../../lib/format'

async function patchHabit(date: string, patch: Partial<HabitEntry>) {
  const cur = (await db.habits.get(date)) ?? { date }
  await db.habits.put({ ...cur, ...patch, date })
}

export function useHabit(date: string) {
  return useLiveQuery(async () => (await db.habits.get(date)) ?? { date }, [date])
}

const WATER_GOAL = 2500

export function HabitsQuick({ date }: { date: string }) {
  const h = useHabit(date)
  const [open, setOpen] = useState(false)
  if (!h) return null
  const set = (p: Partial<HabitEntry>) => patchHabit(date, p)
  return (
    <Card className="p-5">
      <SectionTitle
        action={
          <button type="button" onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 text-sm text-accent">
            {open ? 'Menos' : 'Mais'} <ChevronDown className={cx('size-4 transition', open && 'rotate-180')} />
          </button>
        }
      >
        Hábitos de hoje
      </SectionTitle>
      <p className="-mt-2 mb-4 text-xs text-subtle">Opcional. Ajuda a sugerir a intensidade do treino.</p>
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-muted">
              <Droplets className="size-4 text-info" /> Água
            </span>
            <span className="tabular font-medium">
              {fmtNumber((h.waterMl ?? 0) / 1000)} / {fmtNumber(WATER_GOAL / 1000)} L
            </span>
          </div>
          <div className="flex gap-1.5">
            {[250, 500].map((ml) => (
              <button key={ml} type="button" onClick={() => set({ waterMl: (h.waterMl ?? 0) + ml })} className="h-10 flex-1 rounded-xl border border-line bg-surface-2 text-sm font-medium active:scale-95">
                +{ml} ml
              </button>
            ))}
            <button type="button" onClick={() => set({ waterMl: Math.max(0, (h.waterMl ?? 0) - 250) })} className="h-10 w-12 rounded-xl border border-line bg-surface-2 text-sm text-muted active:scale-95" aria-label="Remover 250 ml">
              −
            </button>
          </div>
        </div>
        <div>
          <p className="mb-1.5 flex items-center gap-2 text-sm text-muted">
            <Moon className="size-4 text-accent" /> Horas de sono
          </p>
          <Stepper value={h.sleepHours ?? 0} onChange={(v) => set({ sleepHours: v || undefined })} step={0.5} max={14} label="Horas de sono" decimals={1} />
        </div>
        <div>
          <p className="mb-1.5 flex items-center gap-2 text-sm text-muted">
            <Battery className="size-4 text-success" /> Energia
          </p>
          <Scale5 ariaLabel="Nível de energia" value={h.energy} onChange={(v) => set({ energy: v })} labels={['Baixa', 'Alta']} />
        </div>
        {open && <HabitsExtra h={h} set={set} />}
      </div>
    </Card>
  )
}

function HabitsExtra({ h, set }: { h: HabitEntry; set: (p: Partial<HabitEntry>) => void }) {
  return (
    <div className="animate-fade-up space-y-4">
      <div>
        <p className="mb-1.5 text-sm text-muted">Qualidade do sono</p>
        <Scale5 ariaLabel="Qualidade do sono" value={h.sleepQuality} onChange={(v) => set({ sleepQuality: v })} labels={['Ruim', 'Ótima']} />
      </div>
      <div>
        <p className="mb-1.5 flex items-center gap-2 text-sm text-muted">
          <Activity className="size-4 text-warning" /> Dor muscular
        </p>
        <Scale5 ariaLabel="Dor muscular" value={h.soreness} onChange={(v) => set({ soreness: v })} labels={['Nenhuma', 'Muita']} />
      </div>
      <div>
        <p className="mb-1.5 text-sm text-muted">Disposição para treinar</p>
        <Scale5 ariaLabel="Disposição para treinar" value={h.readiness} onChange={(v) => set({ readiness: v })} labels={['Pouca', 'Muita']} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="mb-1.5 flex items-center gap-2 text-sm text-muted">
            <Footprints className="size-4" /> Caminhada (min)
          </p>
          <Stepper value={h.walkMin ?? 0} onChange={(v) => set({ walkMin: v || undefined })} step={5} max={600} label="Minutos de caminhada" decimals={0} />
        </div>
        <div>
          <p className="mb-1.5 text-sm text-muted">Passos</p>
          <Stepper value={h.steps ?? 0} onChange={(v) => set({ steps: v || undefined })} step={500} max={100000} label="Passos" decimals={0} />
        </div>
      </div>
      <div>
        <p className="mb-1.5 flex items-center gap-2 text-sm text-muted">
          <Salad className="size-4 text-success" /> Alimentação
        </p>
        <Scale5 ariaLabel="Qualidade da alimentação" value={h.nutrition} onChange={(v) => set({ nutrition: v })} labels={['Desorganizada', 'Equilibrada']} />
        <p className="mt-2 text-xs text-subtle">Avaliação simples: refeições com proteína, frutas e vegetais, sem extremos. Evite dietas muito restritivas.</p>
      </div>
    </div>
  )
}

export function HabitsFull({ date }: { date: string }) {
  const h = useHabit(date)
  if (!h) return null
  const set = (p: Partial<HabitEntry>) => patchHabit(date, p)
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 text-sm text-muted">Água (ml)</p>
        <Stepper value={h.waterMl ?? 0} onChange={(v) => set({ waterMl: v || undefined })} step={250} max={8000} label="Água em ml" decimals={0} />
      </div>
      <div>
        <p className="mb-1.5 text-sm text-muted">Horas de sono</p>
        <Stepper value={h.sleepHours ?? 0} onChange={(v) => set({ sleepHours: v || undefined })} step={0.5} max={14} label="Horas de sono" decimals={1} />
      </div>
      <div>
        <p className="mb-1.5 text-sm text-muted">Energia</p>
        <Scale5 ariaLabel="Nível de energia" value={h.energy} onChange={(v) => set({ energy: v })} labels={['Baixa', 'Alta']} />
      </div>
      <HabitsExtra h={h} set={set} />
    </div>
  )
}
