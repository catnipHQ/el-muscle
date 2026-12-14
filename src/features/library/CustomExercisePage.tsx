import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { db } from '../../db/db'
import type { CustomExercise } from '../../db/models'
import type { Equipment, ExerciseType, Limitation, LoadType, MovementPattern, MuscleId } from '../../data/types'
import { EQUIPMENT, LIMITATIONS, MUSCLES, MUSCLE_IDS, PATTERN_LABEL } from '../../data/muscles'
import { TYPE_LABEL } from '../../data/labels'
import { useToast } from '../../app/toast'
import { Button, Chip, Field, IconButton, Input, PageHeader, Segmented, Stepper, Textarea } from '../../components/ui'
import { uid } from '../../lib/id'

type Form = Omit<CustomExercise, 'createdAt'>

const blank = (): Form => ({
  id: uid('custom'),
  namePt: '',
  nameEn: '',
  primary: [],
  secondary: [],
  equipment: ['bodyweight'],
  pattern: 'full_body',
  type: 'compound',
  difficulty: 1,
  complexity: 1,
  recoveryDemand: 2,
  repRange: [8, 12],
  defaultSets: 3,
  restSec: 90,
  setDurationSec: 40,
  loadType: 'weight',
  loadIncrementKg: 2.5,
  contraindications: [],
  alternatives: [],
  steps: [],
  breathing: '',
  mistakes: [],
  cautions: [],
  custom: true,
})

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const toggle = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v])

export default function CustomExercisePage() {
  const { id } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const [f, setF] = useState<Form>(blank)
  const [text, setText] = useState({ steps: '', mistakes: '', cautions: '' })
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }))

  useEffect(() => {
    if (!id) return
    void db.customExercises.get(id).then((e) => {
      if (!e) return
      setF(e)
      setText({ steps: e.steps.join('\n'), mistakes: e.mistakes.join('\n'), cautions: e.cautions.join('\n') })
    })
  }, [id])

  const save = async () => {
    if (!f.namePt.trim()) return toast('Informe o nome do exercício.', 'error')
    if (!f.primary.length) return toast('Escolha pelo menos um músculo principal.', 'error')
    const ex: CustomExercise = {
      ...f,
      namePt: f.namePt.trim(),
      nameEn: f.nameEn.trim() || f.namePt.trim(),
      steps: lines(text.steps).length ? lines(text.steps) : ['Execute o movimento com controle, em toda a amplitude confortável.'],
      mistakes: lines(text.mistakes),
      cautions: lines(text.cautions),
      breathing: f.breathing.trim() || 'Expire na fase de esforço e inspire no retorno.',
      secondary: f.secondary.filter((m) => !f.primary.includes(m)),
      repRange: [Math.min(f.repRange[0], f.repRange[1]), Math.max(f.repRange[0], f.repRange[1])],
      loadIncrementKg: f.loadType === 'weight' ? f.loadIncrementKg : 0,
      custom: true,
      createdAt: Date.now(),
    }
    await db.customExercises.put(ex)
    toast('Exercício salvo')
    nav(`/exercicios/${ex.id}`, { replace: true })
  }

  return (
    <div className="max-w-2xl">
      <PageHeader
        title={id ? 'Editar exercício' : 'Novo exercício'}
        subtitle="Exercícios personalizados ficam disponíveis no gerador, nos treinos e na biblioteca."
        back={
          <IconButton label="Voltar" onClick={() => nav(-1)} className="-ml-2">
            <ArrowLeft className="size-5" />
          </IconButton>
        }
      />
      <div className="space-y-6">
        <Field label="Nome em português">
          <Input value={f.namePt} onChange={(e) => set({ namePt: e.target.value })} maxLength={60} placeholder="Ex.: Remada na máquina articulada" />
        </Field>
        <Field label="Nome original (opcional)">
          <Input value={f.nameEn} onChange={(e) => set({ nameEn: e.target.value })} maxLength={60} placeholder="Ex.: Machine Row" />
        </Field>
        <Field label="Tipo">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(TYPE_LABEL) as ExerciseType[]).map((t) => (
              <Chip key={t} selected={f.type === t} onClick={() => set({ type: t, loadType: t === 'cardio' ? 'time' : f.loadType })}>
                {TYPE_LABEL[t]}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Músculos principais">
          <div className="flex flex-wrap gap-2">
            {MUSCLE_IDS.map((m: MuscleId) => (
              <Chip key={m} selected={f.primary.includes(m)} onClick={() => set({ primary: toggle(f.primary, m) })}>
                {MUSCLES[m].label}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Músculos secundários">
          <div className="flex flex-wrap gap-2">
            {MUSCLE_IDS.filter((m) => !f.primary.includes(m)).map((m) => (
              <Chip key={m} selected={f.secondary.includes(m)} onClick={() => set({ secondary: toggle(f.secondary, m) })}>
                {MUSCLES[m].label}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Equipamentos necessários">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(EQUIPMENT) as Equipment[]).map((e) => (
              <Chip key={e} selected={f.equipment.includes(e)} onClick={() => set({ equipment: toggle(f.equipment, e).length ? toggle(f.equipment, e) : ['bodyweight'] })}>
                {EQUIPMENT[e].label}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Padrão de movimento">
          <select className="h-12 w-full rounded-xl border border-line bg-surface-2 px-3 outline-none focus:border-accent" value={f.pattern} onChange={(e) => set({ pattern: e.target.value as MovementPattern })}>
            {(Object.keys(PATTERN_LABEL) as MovementPattern[]).map((p) => (
              <option key={p} value={p}>
                {PATTERN_LABEL[p]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Registro">
          <Segmented
            value={f.loadType}
            onChange={(v) => set({ loadType: v as LoadType })}
            options={[
              { value: 'weight', label: 'Carga' },
              { value: 'bodyweight', label: 'Peso corporal' },
              { value: 'time', label: 'Tempo' },
            ]}
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label={f.loadType === 'time' ? 'Mínimo (s)' : 'Repetições mín.'}>
            <Stepper value={f.repRange[0]} onChange={(v) => set({ repRange: [v, f.repRange[1]] })} min={1} max={600} label="Mínimo" />
          </Field>
          <Field label={f.loadType === 'time' ? 'Máximo (s)' : 'Repetições máx.'}>
            <Stepper value={f.repRange[1]} onChange={(v) => set({ repRange: [f.repRange[0], v] })} min={1} max={600} label="Máximo" />
          </Field>
          <Field label="Séries sugeridas">
            <Stepper value={f.defaultSets} onChange={(v) => set({ defaultSets: v })} min={1} max={8} label="Séries" />
          </Field>
          <Field label="Descanso (s)">
            <Stepper value={f.restSec} onChange={(v) => set({ restSec: v })} min={0} max={600} step={15} label="Descanso" />
          </Field>
          {f.loadType === 'weight' && (
            <Field label="Incremento de carga (kg)">
              <Stepper value={f.loadIncrementKg} onChange={(v) => set({ loadIncrementKg: v })} min={0.5} max={20} step={0.5} label="Incremento" decimals={1} />
            </Field>
          )}
          <Field label="Nível">
            <Segmented size="sm" value={String(f.difficulty)} onChange={(v) => set({ difficulty: Number(v) as 1, complexity: Number(v) as 1 })} options={[{ value: '1', label: 'Inic.' }, { value: '2', label: 'Inter.' }, { value: '3', label: 'Avan.' }]} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!f.unilateral} onChange={(e) => set({ unilateral: e.target.checked })} className="size-4 accent-[var(--em-accent)]" /> Executado um lado por vez
        </label>
        <Field label="Passo a passo" hint="Um passo por linha.">
          <Textarea rows={5} value={text.steps} onChange={(e) => setText({ ...text, steps: e.target.value })} />
        </Field>
        <Field label="Respiração">
          <Input value={f.breathing} onChange={(e) => set({ breathing: e.target.value })} placeholder="Expire na fase de esforço…" />
        </Field>
        <Field label="Erros comuns" hint="Um por linha.">
          <Textarea rows={3} value={text.mistakes} onChange={(e) => setText({ ...text, mistakes: e.target.value })} />
        </Field>
        <Field label="Cuidados" hint="Um por linha.">
          <Textarea rows={3} value={text.cautions} onChange={(e) => setText({ ...text, cautions: e.target.value })} />
        </Field>
        <Field label="Evitar para limitações">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(LIMITATIONS) as Limitation[]).map((l) => (
              <Chip key={l} selected={f.contraindications.includes(l)} onClick={() => set({ contraindications: toggle(f.contraindications, l) })}>
                {LIMITATIONS[l]}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Vídeo (opcional)" hint="Link do YouTube ou Vimeo de fonte confiável.">
          <Input value={f.media?.videoUrl ?? ''} onChange={(e) => set({ media: { ...(f.media ?? {}), videoUrl: e.target.value || undefined } })} inputMode="url" placeholder="https://" />
        </Field>
        <div className="flex gap-2 pb-6">
          <Button variant="secondary" onClick={() => nav(-1)}>
            Cancelar
          </Button>
          <Button onClick={save} className="flex-1">
            Salvar exercício
          </Button>
        </div>
      </div>
    </div>
  )
}
