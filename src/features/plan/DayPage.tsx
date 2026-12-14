import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowDown, ArrowLeft, ArrowUp, Copy, HeartPulse, MoveHorizontal, MoreHorizontal, Pencil, Play, Plus, RefreshCw, Repeat, Trash2, Wand2, AlertTriangle, Info } from 'lucide-react'
import type { DayKind, Plan, PlanDay, PlannedCardio, PlannedExercise, Weekday } from '../../db/models'
import type { CardioIntensity, CardioKind } from '../../data/types'
import { useActivePlan, useProfile, useSettings } from '../../app/hooks'
import { useToast } from '../../app/toast'
import { Badge, Button, Card, ConfirmSheet, EmptyState, Field, IconButton, Input, Segmented, Sheet, Spinner, Stepper, cx } from '../../components/ui'
import { MuscleMap } from '../../components/MuscleMap'
import { ExerciseThumb } from '../../components/ExerciseMedia'
import { ExercisePicker } from '../../components/ExercisePicker'
import { WEEKDAYS } from '../../lib/dates'
import { getExercise } from '../../data/exercises'
import { CARDIO, CARDIO_KINDS, INTENSITY_LABEL } from '../../data/cardio'
import { substitutes } from '../../engine/generator'
import { validatePlan } from '../../engine/validator'
import { clearDay, duplicateDay, plannedFromExercise, regenerateDayAndSave, savePlan, swapDays, updateDay } from '../../services/plans'
import { startSessionFromDay } from '../../services/sessions'
import { uid } from '../../lib/id'
import { fmtDuration } from '../../lib/format'

const KIND_LABEL: Record<DayKind, string> = { strength: 'Musculação', cardio: 'Cardio', recovery: 'Recuperação', rest: 'Descanso' }

export default function DayPage() {
  const { wd } = useParams()
  const weekday = Number(wd) as Weekday
  const plan = useActivePlan()
  const profile = useProfile()
  const settings = useSettings()
  const toast = useToast()
  const nav = useNavigate()
  const [picker, setPicker] = useState(false)
  const [replaceFor, setReplaceFor] = useState<PlannedExercise | null>(null)
  const [editEx, setEditEx] = useState<PlannedExercise | null>(null)
  const [editCardio, setEditCardio] = useState<PlannedCardio | null>(null)
  const [menu, setMenu] = useState(false)
  const [target, setTarget] = useState<'move' | 'dup' | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [busy, setBusy] = useState(false)
  const [rename, setRename] = useState(false)

  if (!plan || !profile) return <Spinner />
  if (!(weekday >= 0 && weekday <= 6)) return <EmptyState title="Dia inválido" />
  const day = plan.days[weekday]

  const save = async (next: Plan, msg?: string) => {
    await savePlan(next, profile)
    if (msg) toast(msg)
  }
  const patchDay = (fn: (d: PlanDay) => PlanDay, msg?: string) => save(updateDay(plan, weekday, fn), msg)
  const setExercises = (fn: (l: PlannedExercise[]) => PlannedExercise[]) =>
    patchDay((d) => {
      const exercises = fn(d.exercises)
      return { ...d, exercises, kind: exercises.length && d.kind === 'rest' ? 'strength' : d.kind, title: exercises.length && d.kind === 'rest' ? 'Treino personalizado' : d.title }
    })
  const dayIssues = validatePlan(plan, { profile }).filter((i) => i.code.includes(`:${weekday}`) || i.code.endsWith(`:${weekday}`))
  const sets = day.exercises.reduce((s, e) => s + e.sets, 0)

  const start = async () => {
    await startSessionFromDay(plan, weekday)
    nav('/treino-ativo')
  }

  return (
    <div>
      <div className="mb-5 flex items-start gap-2">
        <IconButton label="Voltar" onClick={() => nav(-1)} className="-ml-2">
          <ArrowLeft className="size-5" />
        </IconButton>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted">{WEEKDAYS[weekday].long}</p>
          <button type="button" onClick={() => setRename(true)} className="group flex items-center gap-2 text-left">
            <h1 className="font-display text-[2rem] font-bold uppercase leading-none tracking-wide">{day.title}</h1>
            <Pencil className="size-4 text-subtle opacity-0 transition group-hover:opacity-100" />
          </button>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone="accent">{KIND_LABEL[day.kind]}</Badge>
            {day.kind !== 'rest' && <Badge>~{day.estimatedMin} min</Badge>}
            {sets > 0 && <Badge>{sets} séries</Badge>}
            {day.kind !== 'rest' && <Badge>intensidade {day.intensity}</Badge>}
          </div>
        </div>
        <IconButton label="Mais opções" onClick={() => setMenu(true)}>
          <MoreHorizontal className="size-5" />
        </IconButton>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_260px]">
        <div className="space-y-5">
          {(day.kind === 'strength' || day.exercises.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {day.exercises.length > 0 && (
                <Button size="lg" onClick={start} icon={<Play className="size-5 fill-current" />}>
                  Iniciar treino
                </Button>
              )}
              {day.templateId && (
                <Button
                  size="lg"
                  variant="secondary"
                  loading={busy}
                  icon={<Wand2 className="size-4" />}
                  onClick={async () => {
                    setBusy(true)
                    await regenerateDayAndSave(plan, weekday, profile)
                    setBusy(false)
                    toast('Dia gerado novamente')
                  }}
                >
                  Gerar novamente
                </Button>
              )}
            </div>
          )}

          {dayIssues.length > 0 && (
            <div className="space-y-1.5 rounded-2xl border border-warning/30 bg-warning/8 p-3.5">
              {dayIssues.map((i) => (
                <p key={i.code} className="flex gap-2 text-sm">
                  {i.severity === 'info' ? <Info className="mt-0.5 size-4 shrink-0 text-info" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />}
                  {i.message}
                </p>
              ))}
            </div>
          )}

          {/* Exercícios */}
          {day.kind !== 'rest' || day.exercises.length > 0 ? (
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold uppercase tracking-wide">Exercícios</h2>
                <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setPicker(true)}>
                  Adicionar
                </Button>
              </div>
              {day.exercises.length === 0 ? (
                <EmptyState title="Nenhum exercício" text="Adicione exercícios para montar este treino." action={<Button size="sm" onClick={() => setPicker(true)}>Adicionar exercício</Button>} />
              ) : (
                <ol className="space-y-2">
                  {day.exercises.map((pe, i) => {
                    const ex = getExercise(pe.exerciseId)
                    if (!ex) return null
                    return (
                      <li key={pe.uid}>
                        <Card className="flex items-center gap-3 p-3">
                          <Link to={`/exercicios/${ex.id}`} className="shrink-0">
                            <ExerciseThumb exercise={ex} className="size-14" />
                          </Link>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="tabular text-xs text-subtle">{i + 1}</span>
                              <p className="truncate font-medium">{ex.namePt}</p>
                            </div>
                            <p className="tabular mt-0.5 text-sm text-muted">
                              {pe.sets} × {pe.repMin === pe.repMax ? pe.repMin : `${pe.repMin}–${pe.repMax}`}
                              {ex.loadType === 'time' ? ' s' : ''} · descanso {fmtDuration(pe.restSec)}
                              {settings.showRir && ex.type !== 'mobility' && ` · RIR ${pe.rir}`}
                            </p>
                            {pe.role === 'main' && <span className="mt-1 inline-block text-[11px] font-semibold uppercase tracking-wider text-accent">Principal</span>}
                          </div>
                          <div className="flex shrink-0 flex-col">
                            <button type="button" aria-label="Mover para cima" disabled={i === 0} onClick={() => setExercises((l) => { const n = [...l]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n })} className="p-1 text-subtle disabled:opacity-20">
                              <ArrowUp className="size-4" />
                            </button>
                            <button type="button" aria-label="Mover para baixo" disabled={i === day.exercises.length - 1} onClick={() => setExercises((l) => { const n = [...l]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; return n })} className="p-1 text-subtle disabled:opacity-20">
                              <ArrowDown className="size-4" />
                            </button>
                          </div>
                          <div className="flex shrink-0">
                            <IconButton label="Substituir" onClick={() => setReplaceFor(pe)} className="size-9">
                              <Repeat className="size-4" />
                            </IconButton>
                            <IconButton label="Editar" onClick={() => setEditEx(pe)} className="size-9">
                              <Pencil className="size-4" />
                            </IconButton>
                          </div>
                        </Card>
                      </li>
                    )
                  })}
                </ol>
              )}
            </section>
          ) : (
            <EmptyState
              title="Dia de descanso"
              text="Descanso planejado faz parte do progresso. Você pode transformar este dia em treino, cardio ou recuperação."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button size="sm" onClick={() => setPicker(true)}>
                    Adicionar exercício
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setEditCardio({ uid: uid('pc'), kind: 'walk', minutes: 30, intensity: 'leve', placement: 'standalone' })}>
                    Adicionar cardio
                  </Button>
                </div>
              }
            />
          )}

          {/* Cardio */}
          {(day.cardio.length > 0 || day.kind !== 'rest') && (
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold uppercase tracking-wide">Cardio</h2>
                <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setEditCardio({ uid: uid('pc'), kind: 'walk', minutes: 20, intensity: 'moderada', placement: day.exercises.length ? 'after' : 'standalone' })}>
                  Adicionar
                </Button>
              </div>
              {day.cardio.length === 0 ? (
                <p className="text-sm text-subtle">Sem cardio programado neste dia.</p>
              ) : (
                <div className="space-y-2">
                  {day.cardio.map((c) => (
                    <Card key={c.uid} className="flex items-center gap-3 p-3.5">
                      <div className="flex size-11 items-center justify-center rounded-xl bg-info/12 text-info">
                        <HeartPulse className="size-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{CARDIO[c.kind].label}</p>
                        <p className="text-sm text-muted">
                          {c.minutes} min · {INTENSITY_LABEL[c.intensity].toLowerCase()}
                          {c.intervals && ` · ${c.intervals.rounds}× ${c.intervals.workSec}s/${c.intervals.restSec}s`}
                          {c.speedKmh && ` · ${c.speedKmh} km/h`}
                          {c.inclinePct ? ` · ${c.inclinePct}%` : ''}
                          {c.placement === 'after' && ' · após a musculação'}
                        </p>
                        {c.notes && <p className="mt-0.5 text-xs text-subtle">{c.notes}</p>}
                      </div>
                      <IconButton label="Editar cardio" onClick={() => setEditCardio(c)} className="size-9">
                        <Pencil className="size-4" />
                      </IconButton>
                    </Card>
                  ))}
                  <Link to="/cardio" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent">
                    <Play className="size-3.5" /> Abrir cronômetro de cardio
                  </Link>
                </div>
              )}
            </section>
          )}
        </div>

        {day.muscles.length > 0 && (
          <aside className="order-first lg:order-none">
            <Card className="p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">Músculos trabalhados</p>
              <MuscleMap primary={day.muscles} className="h-56" />
            </Card>
          </aside>
        )}
      </div>

      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        exclude={day.exercises.map((e) => e.exerciseId)}
        onPick={async (ex) => {
          setPicker(false)
          await setExercises((l) => [...l, plannedFromExercise(ex.id)])
          toast(`${ex.namePt} adicionado`)
        }}
      />
      <ExercisePicker
        open={!!replaceFor}
        title="Substituir exercício"
        onClose={() => setReplaceFor(null)}
        exclude={day.exercises.map((e) => e.exerciseId)}
        suggestions={replaceFor ? substitutes(replaceFor.exerciseId, profile, settings.hiddenExercises, day.exercises.map((e) => e.exerciseId)) : []}
        onPick={async (ex) => {
          const old = replaceFor!
          setReplaceFor(null)
          await setExercises((l) => l.map((e) => (e.uid === old.uid ? { ...e, exerciseId: ex.id, ...(ex.loadType === 'time' ? { repMin: ex.repRange[0], repMax: ex.repRange[1] } : {}) } : e)))
          toast('Exercício substituído')
        }}
      />
      {editEx && (
        <EditExerciseSheet
          pe={editEx}
          onClose={() => setEditEx(null)}
          onSave={(pe) => setExercises((l) => l.map((e) => (e.uid === pe.uid ? pe : e)))}
          onDelete={() => setExercises((l) => l.filter((e) => e.uid !== editEx.uid))}
        />
      )}
      {editCardio && (
        <EditCardioSheet
          c={editCardio}
          isNew={!day.cardio.some((x) => x.uid === editCardio.uid)}
          onClose={() => setEditCardio(null)}
          onSave={(c) =>
            patchDay((d) => {
              const exists = d.cardio.some((x) => x.uid === c.uid)
              const cardio = exists ? d.cardio.map((x) => (x.uid === c.uid ? c : x)) : [...d.cardio, c]
              const kind: DayKind = d.kind === 'rest' ? 'cardio' : d.kind
              return { ...d, cardio, kind, title: d.kind === 'rest' ? 'Cardio' : d.title }
            })
          }
          onDelete={() => patchDay((d) => ({ ...d, cardio: d.cardio.filter((x) => x.uid !== editCardio.uid) }))}
        />
      )}

      <Sheet open={menu} onClose={() => setMenu(false)} title="Opções do dia">
        <div className="grid gap-1">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-subtle">Tipo do dia</p>
          <Segmented
            value={day.kind}
            onChange={(k) => {
              void patchDay((d) => ({ ...d, kind: k, title: d.exercises.length && k === 'strength' ? d.title : KIND_LABEL[k] === 'Recuperação' ? 'Recuperação ativa' : KIND_LABEL[k] }), 'Tipo do dia alterado')
            }}
            options={(Object.keys(KIND_LABEL) as DayKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
            size="sm"
          />
          <div className="mt-4 grid gap-1">
            <MenuItem icon={MoveHorizontal} label="Mover para outro dia" onClick={() => { setMenu(false); setTarget('move') }} />
            <MenuItem icon={Copy} label="Duplicar para outro dia" onClick={() => { setMenu(false); setTarget('dup') }} />
            {day.templateId && <MenuItem icon={RefreshCw} label="Gerar novamente este dia" onClick={async () => { setMenu(false); await regenerateDayAndSave(plan, weekday, profile); toast('Dia gerado novamente') }} />}
            <MenuItem icon={Trash2} label="Excluir treino (transformar em descanso)" danger onClick={() => { setMenu(false); setConfirmClear(true) }} />
          </div>
        </div>
      </Sheet>

      <Sheet open={!!target} onClose={() => setTarget(null)} title={target === 'move' ? 'Mover para…' : 'Duplicar para…'}>
        <p className="mb-3 text-sm text-muted">{target === 'move' ? 'Os dois dias trocam de lugar.' : 'O dia escolhido será substituído por uma cópia deste treino.'}</p>
        <div className="grid gap-1.5">
          {plan.days
            .filter((d) => d.weekday !== weekday)
            .map((d) => (
              <button
                key={d.weekday}
                type="button"
                onClick={async () => {
                  setTarget(null)
                  if (target === 'move') {
                    await save(swapDays(plan, weekday, d.weekday), `Movido para ${WEEKDAYS[d.weekday].long}`)
                    nav(`/treinos/dia/${d.weekday}`, { replace: true })
                  } else await save(duplicateDay(plan, weekday, d.weekday), `Duplicado para ${WEEKDAYS[d.weekday].long}`)
                }}
                className="flex items-center justify-between rounded-xl border border-line px-4 py-3 text-left hover:bg-surface-2"
              >
                <span className="font-medium">{WEEKDAYS[d.weekday].long}</span>
                <span className="text-sm text-subtle">{d.title}</span>
              </button>
            ))}
        </div>
      </Sheet>
      <ConfirmSheet open={confirmClear} onClose={() => setConfirmClear(false)} onConfirm={() => save(clearDay(plan, weekday), 'Dia transformado em descanso')} title="Excluir treino?" message="Os exercícios e o cardio deste dia serão removidos da rotina. Seu histórico não é afetado." confirmLabel="Excluir" danger />
      <RenameSheet open={rename} value={day.title} onClose={() => setRename(false)} onSave={(t) => patchDay((d) => ({ ...d, title: t || d.title }))} />
    </div>
  )
}

function MenuItem({ icon: Icon, label, onClick, danger }: { icon: typeof Copy; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cx('flex h-12 items-center gap-3 rounded-xl px-3 text-left text-[15px] hover:bg-surface-2', danger ? 'text-danger' : 'text-fg')}>
      <Icon className="size-5" /> {label}
    </button>
  )
}

function RenameSheet({ open, value, onClose, onSave }: { open: boolean; value: string; onClose: () => void; onSave: (v: string) => void }) {
  const [v, setV] = useState(value)
  return (
    <Sheet open={open} onClose={onClose} title="Nome do treino">
      <Input value={v} onChange={(e) => setV(e.target.value)} maxLength={40} autoFocus />
      <Button
        block
        className="mt-4"
        onClick={() => {
          onSave(v.trim())
          onClose()
        }}
      >
        Salvar
      </Button>
    </Sheet>
  )
}

function EditExerciseSheet({ pe, onClose, onSave, onDelete }: { pe: PlannedExercise; onClose: () => void; onSave: (p: PlannedExercise) => void; onDelete: () => void }) {
  const ex = getExercise(pe.exerciseId)!
  const [d, setD] = useState(pe)
  const unit = ex.loadType === 'time' ? 's' : 'reps'
  return (
    <Sheet
      open
      onClose={onClose}
      title={ex.namePt}
      footer={
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <Button
            variant="danger"
            icon={<Trash2 className="size-4" />}
            onClick={() => {
              onDelete()
              onClose()
            }}
          >
            Remover
          </Button>
          <Button
            onClick={() => {
              onSave({ ...d, repMax: Math.max(d.repMin, d.repMax) })
              onClose()
            }}
          >
            Salvar
          </Button>
        </div>
      }
    >
      <div className="space-y-6 pt-2">
        <Field label="Séries">
          <Stepper value={d.sets} onChange={(v) => setD({ ...d, sets: v })} min={1} max={10} label="Séries" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Mínimo (${unit})`}>
            <Stepper value={d.repMin} onChange={(v) => setD({ ...d, repMin: v })} min={1} max={300} label="Mínimo" step={ex.loadType === 'time' ? 5 : 1} />
          </Field>
          <Field label={`Máximo (${unit})`}>
            <Stepper value={d.repMax} onChange={(v) => setD({ ...d, repMax: v })} min={1} max={300} label="Máximo" step={ex.loadType === 'time' ? 5 : 1} />
          </Field>
        </div>
        <Field label="Descanso entre séries" hint={fmtDuration(d.restSec)}>
          <Stepper value={d.restSec} onChange={(v) => setD({ ...d, restSec: v })} min={0} max={600} step={15} label="Descanso em segundos" />
        </Field>
        <Field label="Repetições em reserva (RIR)" hint="Quantas repetições você ainda conseguiria fazer ao terminar a série.">
          <Stepper value={d.rir} onChange={(v) => setD({ ...d, rir: v })} min={0} max={5} label="RIR" />
        </Field>
        <Field label="Função no treino">
          <Segmented
            value={d.role}
            onChange={(v) => setD({ ...d, role: v })}
            options={[
              { value: 'main', label: 'Principal' },
              { value: 'accessory', label: 'Acessório' },
              { value: 'core', label: 'Core' },
            ]}
          />
        </Field>
      </div>
    </Sheet>
  )
}

function EditCardioSheet({ c, isNew, onClose, onSave, onDelete }: { c: PlannedCardio; isNew: boolean; onClose: () => void; onSave: (c: PlannedCardio) => void; onDelete: () => void }) {
  const [d, setD] = useState(c)
  const mod = CARDIO[d.kind]
  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? 'Adicionar cardio' : 'Editar cardio'}
      footer={
        <div className={cx('grid gap-2', !isNew && 'grid-cols-[auto_1fr]')}>
          {!isNew && (
            <Button
              variant="danger"
              icon={<Trash2 className="size-4" />}
              onClick={() => {
                onDelete()
                onClose()
              }}
            >
              Remover
            </Button>
          )}
          <Button
            onClick={() => {
              onSave(d)
              onClose()
            }}
          >
            Salvar
          </Button>
        </div>
      }
    >
      <div className="space-y-5 pt-2">
        <Field label="Modalidade">
          <select className="h-12 w-full rounded-xl border border-line bg-surface-2 px-3 outline-none focus:border-accent" value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as CardioKind, intervals: e.target.value === 'hiit' ? d.intervals ?? { workSec: 30, restSec: 60, rounds: 8 } : d.intervals })}>
            {CARDIO_KINDS.map((k) => (
              <option key={k} value={k}>
                {CARDIO[k].label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Duração (min)">
          <Stepper value={d.minutes} onChange={(v) => setD({ ...d, minutes: v })} min={5} max={180} step={5} label="Duração" />
        </Field>
        <Field label="Intensidade">
          <Segmented value={d.intensity} onChange={(v) => setD({ ...d, intensity: v as CardioIntensity })} options={(['leve', 'moderada', 'vigorosa'] as const).map((v) => ({ value: v, label: INTENSITY_LABEL[v] }))} />
        </Field>
        {mod.supports.speed && (
          <Field label="Velocidade (km/h)">
            <Stepper value={d.speedKmh ?? 0} onChange={(v) => setD({ ...d, speedKmh: v || undefined })} min={0} max={30} step={0.5} label="Velocidade" decimals={1} />
          </Field>
        )}
        {mod.supports.incline && (
          <Field label="Inclinação (%)">
            <Stepper value={d.inclinePct ?? 0} onChange={(v) => setD({ ...d, inclinePct: v || undefined })} min={0} max={20} step={0.5} label="Inclinação" decimals={1} />
          </Field>
        )}
        {(mod.supports.intervals || d.kind === 'hiit') && (
          <div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={!!d.intervals} onChange={(e) => setD({ ...d, intervals: e.target.checked ? { workSec: 30, restSec: 60, rounds: 8 } : undefined })} className="size-4 accent-[var(--em-accent)]" />
              Intervalos
            </label>
            {d.intervals && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                <Field label="Esforço (s)">
                  <Input type="number" value={d.intervals.workSec} onChange={(e) => setD({ ...d, intervals: { ...d.intervals!, workSec: Number(e.target.value) } })} />
                </Field>
                <Field label="Pausa (s)">
                  <Input type="number" value={d.intervals.restSec} onChange={(e) => setD({ ...d, intervals: { ...d.intervals!, restSec: Number(e.target.value) } })} />
                </Field>
                <Field label="Rounds">
                  <Input type="number" value={d.intervals.rounds} onChange={(e) => setD({ ...d, intervals: { ...d.intervals!, rounds: Number(e.target.value) } })} />
                </Field>
              </div>
            )}
          </div>
        )}
        <Field label="Momento">
          <Segmented value={d.placement} onChange={(v) => setD({ ...d, placement: v })} options={[{ value: 'after', label: 'Após musculação' }, { value: 'standalone', label: 'Sessão separada' }]} />
        </Field>
      </div>
    </Sheet>
  )
}
