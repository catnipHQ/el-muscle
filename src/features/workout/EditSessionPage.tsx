import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Check, Minus, Plus, Trash2, X } from 'lucide-react'
import { db } from '../../db/db'
import type { Session, SessionExercise, Weekday } from '../../db/models'
import { getExercise, timeUnit } from '../../data/exercises'
import { useActivePlan, useProfile, useSettings } from '../../app/hooks'
import { useToast } from '../../app/toast'
import { Button, ConfirmSheet, Field, IconButton, Input, Spinner, Stepper, Textarea, cx } from '../../components/ui'
import { ExerciseThumb } from '../../components/ExerciseMedia'
import { ExercisePicker } from '../../components/ExercisePicker'
import { activeMs, buildSessionExercise, deleteSession, draftPastSession, saveEditedSession } from '../../services/sessions'
import { levelInfo, loadLedger } from '../../services/xp'
import { formatDateBR, isoDate, parseIso, weekdayOf } from '../../lib/dates'
import { uid } from '../../lib/id'

/**
 * Registrar ou corrigir um treino de um dia que já passou: exercícios, séries,
 * carga, repetições (ou minutos no cardio) e duração.
 * `/editar-treino/:id` edita um treino salvo; `/editar-treino/novo?data=AAAA-MM-DD[&plano=1]` cria um.
 */
export default function EditSessionPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const plan = useActivePlan()
  const [draft, setDraft] = useState<Session | null | undefined>(undefined)
  const [isNew, setIsNew] = useState(false)
  const loaded = useRef(false)

  useEffect(() => {
    if (loaded.current || plan === undefined || !id) return
    loaded.current = true
    void (async () => {
      if (id === 'novo') {
        const date = params.get('data') ?? isoDate()
        const wd = weekdayOf(parseIso(date)) as Weekday
        setIsNew(true)
        setDraft(await draftPastSession(date, { plan: plan ?? undefined, weekday: wd, fromPlan: params.get('plano') === '1' }))
      } else {
        setDraft((await db.sessions.get(id)) ?? null)
      }
    })()
  }, [id, params, plan])

  if (draft === undefined) return <Spinner label="Carregando treino…" />
  if (draft === null) return <Navigate to="/" replace />
  if (draft.status === 'active') return <Navigate to="/treino-ativo" replace />
  return <Editor initial={draft} isNew={isNew} />
}

function Editor({ initial, isNew }: { initial: Session; isNew: boolean }) {
  const nav = useNavigate()
  const toast = useToast()
  const settings = useSettings()
  const profile = useProfile()
  const [s, setS] = useState<Session>(initial)
  const [minutes, setMinutes] = useState(() => {
    const m = Math.round(activeMs(initial) / 60000)
    return m >= 1 ? m : 60
  })
  const [picker, setPicker] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  const edit = (fn: (x: Session) => void) =>
    setS((cur) => {
      const next = structuredClone(cur)
      fn(next)
      return next
    })
  const editEx = (exUid: string, fn: (e: SessionExercise) => void) =>
    edit((x) => {
      const e = x.exercises.find((z) => z.uid === exUid)
      if (e) fn(e)
    })

  const back = () => (history.length > 1 ? nav(-1) : nav('/', { replace: true }))
  const doneSets = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)

  const save = async () => {
    setBusy(true)
    try {
      const before = (await loadLedger()).total
      const toSave: Session = { ...s, title: s.title.trim() || 'Musculação', pausedMs: 0, endedAt: s.startedAt + minutes * 60000 }
      await saveEditedSession(toSave, profile?.weightKg ?? 75)
      const after = (await loadLedger()).total
      const diff = after - before
      if (settings.gamification && diff !== 0) {
        const up = levelInfo(after).level > levelInfo(before).level
        toast(up ? `Subiu para o nível ${levelInfo(after).level}!` : `Treino salvo · ${diff > 0 ? '+' : ''}${diff} XP`, 'success')
      } else toast('Treino salvo', 'success')
      back()
    } catch (e) {
      toast(`Erro ao salvar: ${(e as Error).message}`, 'error')
      setBusy(false)
    }
  }

  const remove = async () => {
    await deleteSession(s.id)
    toast('Treino excluído')
    back()
  }

  return (
    <div className="pt-safe flex min-h-dvh flex-col bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-3 py-2">
          <IconButton label="Cancelar" onClick={back}>
            <X className="size-6" />
          </IconButton>
          <div className="min-w-0 flex-1 text-center">
            <p className="sys-label text-[13px]">{isNew ? 'Registrar treino' : 'Editar treino'}</p>
            <p className="truncate text-sm text-muted first-letter:uppercase">{formatDateBR(s.date, { weekday: 'long', day: '2-digit', month: 'long' })}</p>
          </div>
          <span className="w-11" />
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 space-y-4 px-4 pb-36 pt-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
          <Field label="Treino">
            <Input value={s.title} onChange={(e) => edit((x) => void (x.title = e.target.value))} placeholder="Ex.: Peito e tríceps" maxLength={60} />
          </Field>
          <div>
            <span className="mb-1.5 block text-sm font-medium text-fg">Duração (min)</span>
            <Stepper value={minutes} onChange={setMinutes} step={5} min={1} max={300} decimals={0} label="duração em minutos" />
          </div>
        </div>

        {s.exercises.length === 0 && (
          <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
            Adicione os exercícios que você fez para registrar séries, carga e repetições. Sem exercícios, o dia fica só marcado como treinado.
          </p>
        )}

        {s.exercises.map((se) => (
          <ExerciseBlock
            key={se.uid}
            se={se}
            onChange={(fn) => editEx(se.uid, fn)}
            onRemove={() => edit((x) => void (x.exercises = x.exercises.filter((z) => z.uid !== se.uid)))}
          />
        ))}

        <Button variant="secondary" block icon={<Plus className="size-4" />} onClick={() => setPicker(true)}>
          Adicionar exercício
        </Button>

        <Field label="Observações">
          <Textarea rows={3} value={s.notes} onChange={(e) => edit((x) => void (x.notes = e.target.value))} placeholder="Como foi o treino?" />
        </Field>

        {!isNew && (
          <Button variant="danger" block icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)}>
            Excluir treino
          </Button>
        )}
      </main>

      <footer className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/97 backdrop-blur">
        <div className="mx-auto max-w-2xl px-4 py-3">
          <Button size="lg" block loading={busy} icon={<Check className="size-5" strokeWidth={3} />} onClick={save}>
            Salvar{doneSets ? ` · ${doneSets} ${doneSets === 1 ? 'série' : 'séries'}` : ''}
          </Button>
        </div>
      </footer>

      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        exclude={s.exercises.map((e) => e.exerciseId)}
        onPick={async (pick) => {
          setPicker(false)
          const fresh = await buildSessionExercise(pick.id, pick.defaultSets, pick.repRange[0], pick.repRange[1], 2, pick.restSec)
          fresh.sets = fresh.sets.map((x) => ({ ...x, done: true }))
          edit((x) => void x.exercises.push(fresh))
        }}
      />
      <ConfirmSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={remove}
        title="Excluir treino?"
        message="O treino e as séries registradas nele serão apagados deste dia. Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        danger
      />
    </div>
  )
}

function ExerciseBlock({ se, onChange, onRemove }: { se: SessionExercise; onChange: (fn: (e: SessionExercise) => void) => void; onRemove: () => void }) {
  const ex = getExercise(se.exerciseId)
  const isWeight = ex?.loadType === 'weight'
  const unit = timeUnit(ex)
  const repsLabel = unit === 'min' ? 'Minutos' : unit === 's' ? 'Segundos' : 'Reps'
  const cols = isWeight ? 'grid-cols-[1.5rem_1fr_1fr_2.75rem]' : 'grid-cols-[1.5rem_1fr_2.75rem]'

  return (
    <section className="sys-panel rounded-[var(--radius-card)] p-3">
      <div className="mb-3 flex items-center gap-3">
        {ex && <ExerciseThumb exercise={ex} className="size-11" />}
        <p className="min-w-0 flex-1 truncate font-medium">{ex?.namePt ?? se.exerciseId}</p>
        <IconButton label={`Remover ${ex?.namePt ?? 'exercício'}`} onClick={onRemove} className="size-9 text-subtle hover:text-danger">
          <Trash2 className="size-4" />
        </IconButton>
      </div>
      <div className={cx('mb-1.5 grid items-center gap-1.5 px-0.5 text-[11px] uppercase tracking-wider text-subtle', cols)}>
        <span>#</span>
        {isWeight && <span className="text-center">Carga (kg)</span>}
        <span className="text-center">{repsLabel}</span>
        <span className="text-center">Feito</span>
      </div>
      <div className="space-y-1.5">
        {se.sets.map((st, i) => (
          <div key={st.uid} className={cx('grid items-center gap-1.5', cols)}>
            <span className={cx('tabular text-center font-display text-lg font-bold', st.done ? 'text-success' : 'text-subtle')}>{i + 1}</span>
            {isWeight && (
              <Stepper
                value={st.weightKg}
                onChange={(v) => onChange((e) => void (e.sets[i].weightKg = v))}
                step={ex?.loadIncrementKg || 1}
                max={600}
                size="auto"
                decimals={2}
                label={`Carga da série ${i + 1}`}
              />
            )}
            <Stepper
              value={st.reps}
              onChange={(v) => onChange((e) => void (e.sets[i].reps = v))}
              step={unit === 's' ? 5 : 1}
              max={unit === 'min' ? 300 : unit === 's' ? 900 : 200}
              size="auto"
              decimals={0}
              label={`${repsLabel} da série ${i + 1}`}
            />
            <button
              type="button"
              aria-label={st.done ? `Desmarcar série ${i + 1}` : `Marcar série ${i + 1} como feita`}
              aria-pressed={st.done}
              onClick={() => onChange((e) => void (e.sets[i].done = !e.sets[i].done))}
              className={cx('flex h-12 items-center justify-center rounded-xl transition active:scale-95', st.done ? 'bg-success text-white' : 'border border-line bg-surface-2 text-subtle')}
            >
              <Check className="size-5" strokeWidth={3} />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <Button
          size="sm"
          variant="secondary"
          icon={<Plus className="size-4" />}
          onClick={() =>
            onChange((e) => {
              const last = e.sets[e.sets.length - 1]
              e.sets.push({ uid: uid('set'), weightKg: last?.weightKg ?? 0, reps: last?.reps ?? e.repMax, done: true })
            })
          }
        >
          Série
        </Button>
        <Button size="sm" variant="secondary" icon={<Minus className="size-4" />} disabled={se.sets.length <= 1} onClick={() => onChange((e) => void e.sets.pop())}>
          Série
        </Button>
      </div>
    </section>
  )
}
