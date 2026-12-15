import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, ChevronLeft, Dices, Minus, Play, Plus, Repeat2, Save, Trash2 } from 'lucide-react'
import { db } from '../../db/db'
import type { PlannedExercise, WorkoutTemplate } from '../../db/models'
import type { RegionId } from '../../data/types'
import { getExercise } from '../../data/exercises'
import { REGIONS } from '../../data/muscles'
import { useProfile, useSettings } from '../../app/hooks'
import { useToast } from '../../app/toast'
import { Button, Chip, IconButton, Input, PageHeader, SectionTitle, Sheet, Spinner, cx } from '../../components/ui'
import { ExercisePicker } from '../../components/ExercisePicker'
import { ExerciseThumb } from '../../components/ExerciseMedia'
import { FOCUS_PRESETS, FOCUS_REGIONS, buildFocusWorkout, focusAlternatives, focusTitle, prescribe } from '../../engine/focus'
import { startCustomSession } from '../../services/sessions'
import { uid } from '../../lib/id'

/** Monta o treino do dia: por foco (grupos musculares) ou do zero, com opção de salvar. */
export default function BuilderPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const profile = useProfile()
  const settings = useSettings()
  const template = useLiveQuery(async () => (id ? ((await db.workoutTemplates.get(id)) ?? null) : null), [id])
  const [regions, setRegions] = useState<RegionId[]>([])
  const [list, setList] = useState<PlannedExercise[]>([])
  const [name, setName] = useState('')
  const [nameTouched, setNameTouched] = useState(false)
  const [picker, setPicker] = useState(false)
  const [swap, setSwap] = useState<PlannedExercise | null>(null)
  const [busy, setBusy] = useState<'start' | 'save' | null>(null)
  const [loaded, setLoaded] = useState(false)

  // Carrega um treino salvo para edição
  useEffect(() => {
    if (loaded || template === undefined) return
    if (template) {
      setRegions(template.focus)
      setList(template.exercises)
      setName(template.name)
      setNameTouched(true)
    }
    setLoaded(true)
  }, [template, loaded])

  const generate = (rs: RegionId[], seed = Date.now()) => {
    if (!profile) return
    setList(buildFocusWorkout({ profile, regions: rs, hidden: settings.hiddenExercises, favorites: settings.favorites, seed }))
    if (!nameTouched) setName(focusTitle(rs))
  }

  const toggle = (r: RegionId) => {
    const next = regions.includes(r) ? regions.filter((x) => x !== r) : [...regions, r]
    setRegions(next)
    generate(next)
  }

  const totalSets = useMemo(() => list.reduce((a, e) => a + e.sets, 0), [list])
  const minutes = Math.round(list.reduce((a, e) => a + e.sets * (45 + e.restSec), 0) / 60)

  if (!profile || !loaded) return <Spinner />

  const patch = (uidv: string, p: Partial<PlannedExercise>) => setList((l) => l.map((e) => (e.uid === uidv ? { ...e, ...p } : e)))
  const move = (i: number, d: -1 | 1) =>
    setList((l) => {
      const n = [...l]
      const j = i + d
      if (j < 0 || j >= n.length) return l
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })

  const title = name.trim() || focusTitle(regions)

  const saveTemplate = async (): Promise<WorkoutTemplate> => {
    const now = Date.now()
    const t: WorkoutTemplate = { id: template?.id ?? uid('tpl'), name: title, focus: regions, exercises: list, createdAt: template?.createdAt ?? now, updatedAt: now, lastUsedAt: template?.lastUsedAt }
    await db.workoutTemplates.put(t)
    return t
  }

  const start = async () => {
    if (!list.length) return toast('Adicione pelo menos um exercício', 'error')
    setBusy('start')
    if (template) await db.workoutTemplates.update(template.id, { lastUsedAt: Date.now() })
    await startCustomSession(title, list)
    nav('/treino-ativo')
  }

  return (
    <div className="mx-auto max-w-2xl pb-28">
      <PageHeader
        title={template ? 'Editar treino' : 'Montar treino'}
        subtitle="Escolha o foco do dia — o sistema monta, você ajusta."
        back={
          <IconButton label="Voltar" onClick={() => nav(-1)} className="-ml-2">
            <ChevronLeft className="size-6" />
          </IconButton>
        }
      />

      <section className="sys-window mb-5 rounded-[var(--radius-card)] p-4">
        <p className="sys-label sys-bracket mb-3 text-[13px]">Foco de hoje</p>
        <div className="flex flex-wrap gap-1.5">
          {FOCUS_REGIONS.map((r) => (
            <Chip key={r} selected={regions.includes(r)} onClick={() => toggle(r)}>
              {REGIONS[r].label}
            </Chip>
          ))}
        </div>
        <p className="mb-1.5 mt-4 text-xs font-semibold uppercase tracking-wider text-subtle">Combinações rápidas</p>
        <div className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4">
          {FOCUS_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setRegions(p.regions)
                generate(p.regions)
              }}
              className="h-9 shrink-0 rounded-md border border-arcane/35 bg-arcane-soft px-3 font-display text-sm font-semibold uppercase tracking-[0.08em] text-fg transition hover:border-arcane"
            >
              {p.label}
            </button>
          ))}
        </div>
      </section>

      <SectionTitle
        action={
          regions.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => generate(regions)} icon={<Dices className="size-4" />}>
              Outra variação
            </Button>
          )
        }
      >
        Exercícios
      </SectionTitle>

      {list.length > 0 && (
        <p className="-mt-1 mb-3 text-xs text-subtle">
          {list.length} exercícios · {totalSets} séries · ~{minutes} min
        </p>
      )}

      <ul className="space-y-2">
        {list.map((pe, i) => {
          const ex = getExercise(pe.exerciseId)
          if (!ex) return null
          return (
            <li key={pe.uid} className="sys-panel flex items-center gap-3 rounded-[var(--radius-card)] p-2.5">
              <ExerciseThumb exercise={ex} className="size-14 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-medium">{ex.namePt}</p>
                <p className="text-xs text-subtle">
                  {pe.repMin}–{pe.repMax} {ex.loadType === 'time' ? 's' : 'reps'} · descanso {Math.round(pe.restSec / 15) * 15}s
                </p>
                <div className="mt-1.5 flex items-center gap-1">
                  <button type="button" aria-label="Menos séries" onClick={() => patch(pe.uid, { sets: Math.max(1, pe.sets - 1) })} className="flex size-7 items-center justify-center rounded-md bg-surface-3 text-muted active:scale-90">
                    <Minus className="size-3.5" />
                  </button>
                  <span className="tabular w-16 text-center text-sm font-semibold">{pe.sets} séries</span>
                  <button type="button" aria-label="Mais séries" onClick={() => patch(pe.uid, { sets: Math.min(10, pe.sets + 1) })} className="flex size-7 items-center justify-center rounded-md bg-surface-3 text-muted active:scale-90">
                    <Plus className="size-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-0.5">
                <IconButton label="Subir" onClick={() => move(i, -1)} disabled={i === 0} className="size-9 disabled:opacity-25">
                  <ArrowUp className="size-4" />
                </IconButton>
                <IconButton label="Trocar exercício" onClick={() => setSwap(pe)} className="size-9">
                  <Repeat2 className="size-4" />
                </IconButton>
                <IconButton label="Descer" onClick={() => move(i, 1)} disabled={i === list.length - 1} className="size-9 disabled:opacity-25">
                  <ArrowDown className="size-4" />
                </IconButton>
                <IconButton label="Remover" onClick={() => setList((l) => l.filter((e) => e.uid !== pe.uid))} className="size-9 hover:text-danger">
                  <Trash2 className="size-4" />
                </IconButton>
              </div>
            </li>
          )
        })}
      </ul>

      {list.length === 0 && (
        <p className="rounded-[var(--radius-card)] border border-dashed border-line px-6 py-8 text-center text-sm text-muted">
          Escolha um ou mais grupos acima para gerar o treino — ou adicione os exercícios você mesmo.
        </p>
      )}

      <Button variant="outline" block className="mt-3" onClick={() => setPicker(true)} icon={<Plus className="size-4" />}>
        Adicionar exercício
      </Button>

      <div className="mt-6">
        <label className="mb-1.5 block text-sm font-medium" htmlFor="tpl-name">
          Nome do treino
        </label>
        <Input
          id="tpl-name"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setNameTouched(true)
          }}
          placeholder={focusTitle(regions)}
          maxLength={40}
        />
      </div>

      {/* Ações fixas no rodapé */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-arcane/25 bg-bg/92 px-4 py-3 backdrop-blur-xl lg:bottom-0 lg:left-64">
        <div className="mx-auto flex max-w-2xl gap-2">
          <Button
            variant="secondary"
            size="lg"
            loading={busy === 'save'}
            disabled={!list.length}
            icon={<Save className="size-5" />}
            onClick={async () => {
              setBusy('save')
              await saveTemplate()
              setBusy(null)
              toast(template ? 'Treino atualizado' : 'Salvo em Meus treinos')
              if (!template) nav('/treinos', { replace: true })
            }}
          >
            {template ? 'Salvar' : 'Salvar'}
          </Button>
          <Button size="lg" className="flex-1" loading={busy === 'start'} disabled={!list.length} onClick={start} icon={<Play className="size-5 fill-current" />}>
            Começar
          </Button>
        </div>
      </div>

      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        exclude={list.map((e) => e.exerciseId)}
        onPick={(ex) => {
          setList((l) => [...l, { uid: uid('pe'), exerciseId: ex.id, ...prescribe(profile, ex, false) }])
          setPicker(false)
        }}
      />

      <Sheet open={!!swap} onClose={() => setSwap(null)} title="Trocar exercício">
        {swap &&
          (() => {
            const ex = getExercise(swap.exerciseId)
            if (!ex) return null
            const alts = focusAlternatives(profile, ex, list.map((e) => e.exerciseId), settings.hiddenExercises)
            return (
              <div className="space-y-1">
                {alts.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      patch(swap.uid, { exerciseId: a.id, ...prescribe(profile, a, swap.role === 'main') })
                      setSwap(null)
                    }}
                    className={cx('flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-surface-2')}
                  >
                    <ExerciseThumb exercise={a} className="size-12" />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{a.namePt}</p>
                      <p className="truncate text-xs text-subtle">{a.nameEn}</p>
                    </div>
                  </button>
                ))}
                {alts.length === 0 && <p className="py-6 text-center text-sm text-muted">Nenhuma alternativa compatível. Use “Adicionar exercício”.</p>}
              </div>
            )
          })()}
      </Sheet>
    </div>
  )
}
