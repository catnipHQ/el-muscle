import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  Info,
  ListOrdered,
  MoreVertical,
  Pause,
  Play,
  Plus,
  Minus,
  Repeat,
  SkipForward,
  StickyNote,
  Timer,
  Trash2,
  TrendingUp,
  X,
  Flag,
  HeartPulse,
  Image as ImageIcon,
} from 'lucide-react'
import { db } from '../../db/db'
import type { Session, SessionExercise, SetLog } from '../../db/models'
import { getExercise, timeUnit } from '../../data/exercises'
import { CARDIO, cardioKcal } from '../../data/cardio'
import { useNow, useProfile, useSettings } from '../../app/hooks'
import { useToast } from '../../app/toast'
import { Button, ConfirmSheet, IconButton, ProgressBar, Sheet, Spinner, Stepper, Textarea, cx } from '../../components/ui'
import { ExerciseMedia } from '../../components/ExerciseMedia'
import { ExercisePicker } from '../../components/ExercisePicker'
import { activeMs, buildSessionExercise, checkSetRecord, discardSession, finishSession, logCardio } from '../../services/sessions'
import { exerciseHistory } from '../../services/history'
import { suggestNext, RIR_OPTIONS, type ExerciseHistoryEntry } from '../../engine/progression'
import { substitutes } from '../../engine/generator'
import { beep, keepScreenOn, notify, unlockAudio, vibrate, wakeLockSupported } from '../../lib/device'
import { fmtDuration, fmtNumber } from '../../lib/format'
import { formatDateBR, isoDate } from '../../lib/dates'
import { uid } from '../../lib/id'

export default function WorkoutPage() {
  const stored = useLiveQuery(async () => (await db.sessions.where('status').equals('active').first()) ?? null, [])
  const [session, setSession] = useState<Session | null>(null)
  const nav = useNavigate()
  useEffect(() => {
    // Carrega do banco apenas uma vez (depois o estado local é a fonte e é salvo a cada alteração)
    if (stored && !session) setSession(stored)
  }, [stored, session])
  if (stored === undefined) return <Spinner label="Carregando treino…" />
  if (stored === null && !session) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="text-lg font-semibold">Nenhum treino em andamento</p>
        <Button onClick={() => nav('/treinos')}>Ver treinos</Button>
      </div>
    )
  }
  if (!session) return <Spinner />
  return <ActiveWorkout initial={session} />
}

function ActiveWorkout({ initial }: { initial: Session }) {
  const [s, setS] = useState<Session>(initial)
  const settings = useSettings()
  const profile = useProfile()
  const toast = useToast()
  const nav = useNavigate()
  const now = useNow(250)
  const [picker, setPicker] = useState<'add' | 'replace' | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [finishOpen, setFinishOpen] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [showMedia, setShowMedia] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [holdTimer, setHoldTimer] = useState<{ setUid: string; endsAt: number } | null>(null)
  const alerted = useRef<number | undefined>(undefined)

  const update = useCallback((fn: (x: Session) => Session) => {
    setS((cur) => {
      const next = fn(structuredClone(cur))
      void db.sessions.put(next)
      return next
    })
  }, [])

  // Mantém a tela ligada
  useEffect(() => {
    if (!settings.keepAwake) return
    void keepScreenOn(true)
    const onVis = () => document.visibilityState === 'visible' && void keepScreenOn(true)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      void keepScreenOn(false)
    }
  }, [settings.keepAwake])

  // Alerta de fim de descanso — calculado pelo relógio real (não perde precisão em segundo plano)
  const restLeft = s.restEndsAt ? Math.max(0, Math.ceil((s.restEndsAt - now) / 1000)) : 0
  useEffect(() => {
    if (!s.restEndsAt || now < s.restEndsAt || alerted.current === s.restEndsAt) return
    alerted.current = s.restEndsAt
    if (settings.sound) beep('end')
    if (settings.vibration) vibrate([200, 100, 200])
    void notify('Descanso concluído', 'Hora da próxima série!')
    update((x) => ({ ...x, restEndsAt: undefined, restTotalSec: undefined }))
  }, [now, s.restEndsAt, settings.sound, settings.vibration, update])

  // Cronômetro de exercícios isométricos (prancha etc.)
  const holdLeft = holdTimer ? Math.max(0, Math.ceil((holdTimer.endsAt - now) / 1000)) : 0
  useEffect(() => {
    if (!holdTimer || now < holdTimer.endsAt) return
    if (settings.sound) beep('end')
    if (settings.vibration) vibrate(300)
    const uidDone = holdTimer.setUid
    setHoldTimer(null)
    const ex = s.exercises[s.currentIndex]
    const set = ex?.sets.find((x) => x.uid === uidDone)
    if (ex && set && !set.done) void completeSet(s.currentIndex, uidDone)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, holdTimer])

  const se = s.exercises[s.currentIndex] as SessionExercise | undefined
  const ex = se ? getExercise(se.exerciseId) : undefined
  const totalSets = s.exercises.filter((e) => !e.skipped).reduce((a, e) => a + e.sets.length, 0)
  const doneSets = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)
  const elapsed = activeMs(s, now) / 1000

  const [hist, setHist] = useState<ExerciseHistoryEntry[]>([])
  useEffect(() => {
    if (!se) return
    void exerciseHistory(se.exerciseId, 12, s.id).then(setHist)
  }, [se?.exerciseId, s.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const suggestion = useMemo(() => (ex && se ? suggestNext(ex, hist, { repMin: se.repMin, repMax: se.repMax, rir: se.rir }) : null), [ex, se, hist])

  const setSet = (exIdx: number, setUid: string, patch: Partial<SetLog>) =>
    update((x) => {
      const e = x.exercises[exIdx]
      const idx = e.sets.findIndex((st) => st.uid === setUid)
      if (idx < 0) return x
      const before = e.sets[idx]
      e.sets = e.sets.map((st, i) => {
        if (i === idx) return { ...st, ...patch }
        // Propaga carga/reps para as séries seguintes ainda não feitas que tinham o mesmo valor
        if (i > idx && !st.done) {
          const next = { ...st }
          if (patch.weightKg !== undefined && st.weightKg === before.weightKg) next.weightKg = patch.weightKg
          if (patch.reps !== undefined && st.reps === before.reps) next.reps = patch.reps
          return next
        }
        return st
      })
      return x
    })

  async function completeSet(exIdx: number, setUid: string) {
    unlockAudio()
    const e = s.exercises[exIdx]
    const st = e.sets.find((x) => x.uid === setUid)
    if (!st) return
    const done = !st.done
    const t = Date.now()
    update((x) => {
      const ee = x.exercises[exIdx]
      ee.sets = ee.sets.map((y) => (y.uid === setUid ? { ...y, done, completedAt: done ? t : undefined } : y))
      if (done && settings.autoRest && e.restSec > 0) {
        const remaining = ee.sets.some((y) => !y.done) || x.exercises.slice(exIdx + 1).some((z) => !z.skipped)
        if (remaining) {
          x.restEndsAt = t + e.restSec * 1000
          x.restTotalSec = e.restSec
        }
      }
      if (!done) {
        x.restEndsAt = undefined
      }
      // Avança automaticamente ao concluir todas as séries do exercício
      if (done && ee.sets.every((y) => y.done) && exIdx === x.currentIndex) {
        const next = x.exercises.findIndex((z, i) => i > exIdx && !z.skipped && z.sets.some((y) => !y.done))
        if (next >= 0) x.currentIndex = next
      }
      return x
    })
    if (done) {
      if (settings.vibration) vibrate(30)
      const rec = await checkSetRecord(e.exerciseId, { ...st, done: true }, s.id)
      if (rec) {
        toast(rec.kind === 'e1rm' ? `Novo recorde! 1RM estimado de ${fmtNumber(rec.value)} kg` : rec.kind === 'weight' ? `Nova carga máxima: ${fmtNumber(rec.value)} kg` : `Recorde: ${rec.value} repetições`, 'pr')
        if (settings.vibration) vibrate([60, 60, 60, 60, 120])
      }
    }
  }

  const goto = (i: number) => update((x) => ({ ...x, currentIndex: Math.max(0, Math.min(x.exercises.length - 1, i)) }))
  const togglePause = () =>
    update((x) => {
      const t = Date.now()
      if (x.paused) {
        const pausedFor = x.pausedAt ? t - x.pausedAt : 0
        return { ...x, paused: false, pausedAt: undefined, pausedMs: x.pausedMs + pausedFor, restEndsAt: x.restEndsAt ? x.restEndsAt + pausedFor : undefined }
      }
      return { ...x, paused: true, pausedAt: t }
    })

  const applySuggestion = () => {
    if (!suggestion || !se) return
    update((x) => {
      const e = x.exercises[x.currentIndex]
      e.sets = e.sets.map((st) => (st.done ? st : { ...st, weightKg: suggestion.weightKg || st.weightKg, reps: suggestion.reps }))
      return x
    })
    toast('Sugestão aplicada às séries restantes')
  }

  const addSet = () =>
    update((x) => {
      const e = x.exercises[x.currentIndex]
      const last = e.sets[e.sets.length - 1]
      e.sets.push({ uid: uid('set'), weightKg: last?.weightKg ?? 0, reps: last?.reps ?? e.repMax, done: false })
      return x
    })
  const removeSet = (setUid: string) =>
    update((x) => {
      const e = x.exercises[x.currentIndex]
      if (e.sets.length > 1) e.sets = e.sets.filter((st) => st.uid !== setUid)
      return x
    })

  const skip = () =>
    update((x) => {
      x.exercises[x.currentIndex].skipped = true
      const next = x.exercises.findIndex((z, i) => i > x.currentIndex && !z.skipped)
      if (next >= 0) x.currentIndex = next
      x.restEndsAt = undefined
      return x
    })

  const finish = async () => {
    setFinishing(true)
    try {
      const res = await finishSession(s, profile?.weightKg ?? 75)
      void keepScreenOn(false)
      nav(`/resumo/${res.session.id}`, { replace: true, state: { records: res.records, achievements: res.achievements } })
    } catch (e) {
      toast(`Erro ao salvar: ${(e as Error).message}`, 'error')
      setFinishing(false)
    }
  }

  const prevForSet = (i: number) => {
    const last = hist[0]
    if (!last) return null
    const st = last.sets.filter((x) => !x.warmup)[i]
    return st ?? null
  }

  const isTime = ex?.loadType === 'time'
  // Cardio (esteira, bike…) é registrado em minutos; isometria (prancha) em segundos
  const isMin = timeUnit(ex) === 'min'
  const unit = isTime ? (isMin ? 'min' : 's') : 'reps'
  const isWeight = ex?.loadType === 'weight'
  const nextEx = s.exercises.find((z, i) => i > s.currentIndex && !z.skipped)
  const nextExData = nextEx ? getExercise(nextEx.exerciseId) : undefined
  const allDone = s.exercises.length > 0 && s.exercises.every((e) => e.skipped || e.sets.every((x) => x.done))

  return (
    <div className="pt-safe flex min-h-dvh flex-col bg-bg">
      {/* Topo */}
      <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-3 py-2">
          <IconButton label="Minimizar treino" onClick={() => nav('/')}>
            <ChevronDown className="size-6" />
          </IconButton>
          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-xs text-subtle">{s.title}</p>
            <p className={cx('tabular font-display text-2xl font-bold leading-none', s.paused && 'text-warning')}>{fmtDuration(elapsed)}</p>
          </div>
          <IconButton label={s.paused ? 'Retomar treino' : 'Pausar treino'} onClick={togglePause}>
            {s.paused ? <Play className="size-5 fill-current text-warning" /> : <Pause className="size-5" />}
          </IconButton>
          <IconButton label="Mais opções" onClick={() => setMenu(true)}>
            <MoreVertical className="size-5" />
          </IconButton>
        </div>
        <ProgressBar value={totalSets ? doneSets / totalSets : 0} className="rounded-none" />
      </header>

      {s.paused && (
        <button type="button" onClick={togglePause} className="mx-auto mt-3 flex items-center gap-2 rounded-full bg-warning/15 px-4 py-2 text-sm font-medium text-warning">
          <Pause className="size-4" /> Treino pausado — toque para retomar
        </button>
      )}

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-48 pt-4">
        {!se || !ex ? (
          <div className="py-16 text-center">
            <p className="font-semibold">Treino sem exercícios</p>
            <p className="mt-1 text-sm text-muted">Adicione o primeiro exercício para começar.</p>
            <Button className="mt-4" icon={<Plus className="size-4" />} onClick={() => setPicker('add')}>
              Adicionar exercício
            </Button>
          </div>
        ) : (
          <div key={se.uid} className="animate-fade-up">
            {/* Cabeçalho do exercício */}
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                  Exercício {s.currentIndex + 1} de {s.exercises.length}
                  {se.skipped && ' · pulado'}
                </p>
                <button type="button" onClick={() => setInfoOpen(true)} className="mt-1 text-left">
                  <h1 className="font-display text-[1.9rem] font-bold uppercase leading-[0.95] tracking-wide">{ex.namePt}</h1>
                </button>
                <p className="tabular mt-1.5 text-sm text-muted">
                  {se.sets.length} séries · {se.repMin}–{se.repMax} {unit}
                  {settings.showRir && ` · RIR ${se.rir}`} · descanso {fmtDuration(se.restSec)}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <IconButton label={showMedia ? 'Ocultar demonstração' : 'Ver demonstração'} onClick={() => setShowMedia((v) => !v)} className={cx(showMedia && 'bg-surface-2 text-fg')}>
                  <ImageIcon className="size-5" />
                </IconButton>
                <IconButton label="Instruções" onClick={() => setInfoOpen(true)}>
                  <Info className="size-5" />
                </IconButton>
              </div>
            </div>

            {showMedia && <ExerciseMedia exercise={ex} videoUrl={settings.videos[ex.id]} className="mt-3 max-h-72" />}

            {/* Anterior e sugestão */}
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => setHistoryOpen(true)} className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-left">
                <History className="size-4 shrink-0 text-subtle" />
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-wider text-subtle">Treino anterior</p>
                  <p className="tabular truncate text-sm">
                    {hist[0] ? hist[0].sets.map((x) => (isWeight ? `${fmtNumber(x.weightKg)}×${x.reps}` : isTime ? `${x.reps} ${unit}` : `${x.reps}`)).join(' · ') : 'Primeira vez'}
                  </p>
                </div>
              </button>
              {suggestion && suggestion.kind !== 'first_time' && (
                <div className="flex items-center gap-2.5 rounded-xl border border-accent/40 bg-accent-soft px-3 py-2.5">
                  <TrendingUp className="size-4 shrink-0 text-accent" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] uppercase tracking-wider text-accent">Sugestão · {suggestion.title}</p>
                    <p className="truncate text-sm" title={suggestion.reason}>
                      {isWeight && suggestion.weightKg ? `${fmtNumber(suggestion.weightKg)} kg × ${suggestion.reps}` : `${suggestion.reps} ${unit}`}
                    </p>
                  </div>
                  {(suggestion.kind === 'increase_load' || suggestion.kind === 'increase_reps' || suggestion.kind === 'reduce_load' || suggestion.kind === 'increase_time') && (
                    <button type="button" onClick={applySuggestion} className="shrink-0 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-on-accent">
                      Aplicar
                    </button>
                  )}
                </div>
              )}
              {suggestion?.kind === 'first_time' && (
                <div className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-muted">
                  <Info className="size-4 shrink-0 text-info" />
                  <p>{suggestion.reason}</p>
                </div>
              )}
            </div>
            {suggestion && (suggestion.stagnation || suggestion.fatigue) && (
              <p className="mt-2 rounded-xl bg-warning/10 px-3 py-2 text-xs text-warning">
                {suggestion.fatigue ? 'Desempenho em queda nas últimas sessões — considere uma semana mais leve.' : 'Sem recordes neste exercício há 3+ semanas. Uma variação ou um deload pode ajudar a retomar a progressão.'}
              </p>
            )}

            {/* Séries */}
            <div className="mt-5 space-y-2.5">
              <div className="grid grid-cols-[1.5rem_1fr_1fr_3rem] sm:grid-cols-[2rem_1fr_1fr_3.5rem] items-center gap-2 px-1 text-[11px] uppercase tracking-wider text-subtle">
                <span>Série</span>
                <span className="text-center">{isWeight ? 'Carga (kg)' : isTime ? '' : ''}</span>
                <span className="text-center">{isTime ? (isMin ? 'Minutos' : 'Segundos') : 'Reps'}</span>
                <span />
              </div>
              {se.sets.map((st, i) => {
                const prev = prevForSet(i)
                const timing = holdTimer?.setUid === st.uid
                return (
                  <div key={st.uid} className={cx('rounded-2xl border p-2.5 transition', st.done ? 'border-success/40 bg-success/8' : 'border-line bg-surface')}>
                    <div className="grid grid-cols-[1.5rem_1fr_1fr_3rem] sm:grid-cols-[2rem_1fr_1fr_3.5rem] items-center gap-1.5 sm:gap-2">
                      <div className="flex flex-col items-center">
                        <span className={cx('tabular font-display text-xl font-bold', st.done ? 'text-success' : 'text-muted')}>{i + 1}</span>
                        {st.pr && <span className="text-[9px] font-bold text-accent">PR</span>}
                      </div>
                      {isWeight ? (
                        <Stepper value={st.weightKg} onChange={(v) => setSet(s.currentIndex, st.uid, { weightKg: v })} step={ex.loadIncrementKg || 1} max={600} label={`Carga da série ${i + 1}`} size="auto" decimals={2} />
                      ) : isTime ? (
                        <button
                          type="button"
                          onClick={() => (timing ? setHoldTimer(null) : (unlockAudio(), setHoldTimer({ setUid: st.uid, endsAt: Date.now() + st.reps * (isMin ? 60 : 1) * 1000 })))}
                          disabled={st.done}
                          className={cx('flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-semibold disabled:opacity-40', timing ? 'bg-accent text-on-accent' : 'bg-surface-3')}
                        >
                          <Timer className="size-4" /> {timing ? (isMin ? fmtDuration(holdLeft) : `${holdLeft}s`) : 'Cronômetro'}
                        </button>
                      ) : (
                        <div className="text-center text-xs text-subtle">peso corporal</div>
                      )}
                      <Stepper value={st.reps} onChange={(v) => setSet(s.currentIndex, st.uid, { reps: v })} step={isTime && !isMin ? 5 : 1} max={isMin ? 300 : isTime ? 900 : 200} label={`Repetições da série ${i + 1}`} size="auto" decimals={0} />
                      <button
                        type="button"
                        aria-label={st.done ? `Desmarcar série ${i + 1}` : `Concluir série ${i + 1}`}
                        onClick={() => completeSet(s.currentIndex, st.uid)}
                        className={cx('flex h-12 w-12 items-center justify-center rounded-xl transition active:scale-95 sm:w-14', st.done ? 'bg-success text-white' : 'bg-accent text-on-accent')}
                      >
                        <Check className="size-6" strokeWidth={3} />
                      </button>
                    </div>
                    {prev && !st.done && (
                      <p className="tabular mt-1.5 pl-10 text-[11px] text-subtle">
                        anterior: {isWeight ? `${fmtNumber(prev.weightKg)} kg × ${prev.reps}` : `${prev.reps}${isTime ? ` ${unit}` : ''}`}
                      </p>
                    )}
                    {st.done && (
                      <div className="mt-2 flex items-center gap-1.5 pl-10">
                        <span className="mr-1 text-[11px] text-subtle">Esforço:</span>
                        {RIR_OPTIONS.map((o) => (
                          <button
                            key={o.value}
                            type="button"
                            title={o.hint}
                            onClick={() => setSet(s.currentIndex, st.uid, { rir: st.rir === o.value ? undefined : o.value })}
                            className={cx('h-8 rounded-lg px-2.5 text-xs font-medium transition', st.rir === o.value ? 'bg-accent text-on-accent' : 'bg-surface-3 text-muted')}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="mt-3 grid grid-cols-4 gap-2">
              <Button variant="secondary" icon={<Plus className="size-4" />} onClick={addSet} aria-label="Adicionar série">
                Série
              </Button>
              <Button
                variant="secondary"
                icon={<Minus className="size-4" />}
                aria-label="Remover última série não concluída"
                disabled={se.sets.length <= 1 || !se.sets.some((x) => !x.done)}
                onClick={() => {
                  const last = [...se.sets].reverse().find((x) => !x.done)
                  if (last) removeSet(last.uid)
                }}
              >
                Série
              </Button>
              <Button variant="secondary" icon={<Repeat className="size-4" />} onClick={() => setPicker('replace')}>
                Trocar
              </Button>
              <Button variant="secondary" icon={<SkipForward className="size-4" />} onClick={skip} disabled={se.skipped}>
                Pular
              </Button>
            </div>

            {allDone && (
              <div className="mt-6 rounded-2xl border border-success/40 bg-success/10 p-4 text-center">
                <p className="font-semibold text-success">Todos os exercícios concluídos!</p>
                {s.plannedCardio.length > 0 && <p className="mt-1 text-sm text-muted">Não esqueça o cardio programado abaixo.</p>}
                <Button className="mt-3" icon={<Flag className="size-4" />} onClick={() => setFinishOpen(true)}>
                  Finalizar treino
                </Button>
              </div>
            )}

            {s.plannedCardio.length > 0 && (
              <div className="mt-6 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-subtle">Cardio programado</p>
                {s.plannedCardio.map((c) => (
                  <PlannedCardioRow key={c.uid} c={c} sessionId={s.id} weightKg={profile?.weightKg ?? 75} />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Rodapé: descanso / próximo */}
      <footer className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/97 backdrop-blur">
        {s.restEndsAt && restLeft > 0 && !s.paused ? (
          <div className="mx-auto max-w-2xl px-4 pb-3 pt-3">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Descanso</p>
                <p className="tabular font-display text-5xl font-bold leading-none">{fmtDuration(restLeft)}</p>
              </div>
              <button type="button" onClick={() => update((x) => ({ ...x, restEndsAt: Math.max(Date.now(), (x.restEndsAt ?? 0) - 15000) }))} className="h-12 w-14 rounded-xl bg-surface-3 text-sm font-semibold">
                −15
              </button>
              <button type="button" onClick={() => update((x) => ({ ...x, restEndsAt: (x.restEndsAt ?? Date.now()) + 15000, restTotalSec: (x.restTotalSec ?? 0) + 15 }))} className="h-12 w-14 rounded-xl bg-surface-3 text-sm font-semibold">
                +15
              </button>
              <button type="button" onClick={() => update((x) => ({ ...x, restEndsAt: undefined }))} className="h-12 rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent">
                Pular
              </button>
            </div>
            <ProgressBar value={s.restTotalSec ? 1 - restLeft / s.restTotalSec : 0} className="mt-3" />
            {nextExData && se?.sets.every((x) => x.done) && <p className="mt-2 truncate text-xs text-subtle">Próximo: {nextExData.namePt}</p>}
          </div>
        ) : (
          <div className="mx-auto flex max-w-2xl items-center gap-2 px-3 py-2.5">
            <IconButton label="Exercício anterior" onClick={() => goto(s.currentIndex - 1)} disabled={s.currentIndex === 0} className="disabled:opacity-30">
              <ChevronLeft className="size-6" />
            </IconButton>
            <button type="button" onClick={() => setListOpen(true)} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-surface-2">
              <ListOrdered className="size-5 shrink-0 text-subtle" />
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-subtle">{nextExData ? 'Próximo' : 'Lista de exercícios'}</p>
                <p className="truncate text-sm font-medium">{nextExData?.namePt ?? `${doneSets}/${totalSets} séries`}</p>
              </div>
            </button>
            <IconButton label="Próximo exercício" onClick={() => goto(s.currentIndex + 1)} disabled={s.currentIndex >= s.exercises.length - 1} className="disabled:opacity-30">
              <ChevronRight className="size-6" />
            </IconButton>
          </div>
        )}
      </footer>

      {/* Lista de exercícios */}
      <Sheet open={listOpen} onClose={() => setListOpen(false)} title="Exercícios do treino">
        <ol className="space-y-1.5">
          {s.exercises.map((e, i) => {
            const d = getExercise(e.exerciseId)
            const n = e.sets.filter((x) => x.done).length
            return (
              <li key={e.uid}>
                <button
                  type="button"
                  onClick={() => {
                    goto(i)
                    setListOpen(false)
                  }}
                  className={cx('flex w-full items-center gap-3 rounded-xl border p-3 text-left', i === s.currentIndex ? 'border-accent bg-accent-soft' : 'border-line')}
                >
                  <span className="tabular w-5 text-sm text-subtle">{i + 1}</span>
                  <span className={cx('min-w-0 flex-1 truncate font-medium', e.skipped && 'text-subtle line-through')}>{d?.namePt ?? e.exerciseId}</span>
                  <span className={cx('tabular text-sm', n === e.sets.length ? 'text-success' : 'text-muted')}>
                    {n}/{e.sets.length}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
        <Button
          variant="secondary"
          block
          className="mt-4"
          icon={<Plus className="size-4" />}
          onClick={() => {
            setListOpen(false)
            setPicker('add')
          }}
        >
          Adicionar exercício
        </Button>
      </Sheet>

      {/* Menu */}
      <Sheet open={menu} onClose={() => setMenu(false)} title="Treino">
        <div className="grid gap-1">
          <MenuBtn icon={Flag} label="Finalizar treino" onClick={() => { setMenu(false); setFinishOpen(true) }} />
          <MenuBtn icon={Plus} label="Adicionar exercício" onClick={() => { setMenu(false); setPicker('add') }} />
          <MenuBtn icon={StickyNote} label="Observações" onClick={() => { setMenu(false); setNotesOpen(true) }} />
          <MenuBtn icon={s.paused ? Play : Pause} label={s.paused ? 'Retomar' : 'Pausar'} onClick={() => { setMenu(false); togglePause() }} />
          {se && <MenuBtn icon={Trash2} label="Remover exercício atual" onClick={() => { setMenu(false); update((x) => { x.exercises.splice(x.currentIndex, 1); x.currentIndex = Math.max(0, Math.min(x.currentIndex, x.exercises.length - 1)); return x }) }} />}
          <MenuBtn icon={X} label="Descartar treino" danger onClick={() => { setMenu(false); setDiscardOpen(true) }} />
        </div>
        <p className="mt-4 text-xs text-subtle">
          O progresso é salvo automaticamente a cada alteração. {settings.keepAwake ? (wakeLockSupported() ? 'A tela permanece ligada durante o treino.' : 'Seu navegador não permite manter a tela ligada.') : ''}
        </p>
      </Sheet>

      <Sheet open={notesOpen} onClose={() => setNotesOpen(false)} title="Observações">
        <Textarea rows={5} value={s.notes} onChange={(e) => update((x) => ({ ...x, notes: e.target.value }))} placeholder="Como foi o treino? Ajustes, sensações, dores…" />
        {se && (
          <>
            <p className="mb-1.5 mt-4 text-sm font-medium">Nota do exercício atual</p>
            <Textarea rows={3} value={se.notes ?? ''} onChange={(e) => update((x) => { x.exercises[x.currentIndex].notes = e.target.value; return x })} placeholder="Ex.: ajuste do banco na posição 4" />
          </>
        )}
        <Button block className="mt-4" onClick={() => setNotesOpen(false)}>
          Pronto
        </Button>
      </Sheet>

      {ex && (
        <Sheet open={infoOpen} onClose={() => setInfoOpen(false)} title={ex.namePt} size="lg">
          <ExerciseMedia exercise={ex} videoUrl={settings.videos[ex.id]} />
          <ol className="mt-4 space-y-2.5">
            {ex.steps.map((st, i) => (
              <li key={i} className="flex gap-3 text-[15px]">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-accent-soft text-xs font-bold text-accent">{i + 1}</span>
                {st}
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-muted">
            <span className="font-semibold text-fg">Respiração: </span>
            {ex.breathing}
          </p>
          <p className="mb-1 mt-4 text-sm font-semibold">Erros comuns</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {ex.mistakes.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </Sheet>
      )}

      <Sheet open={historyOpen} onClose={() => setHistoryOpen(false)} title="Histórico">
        {hist.length === 0 ? (
          <p className="text-sm text-muted">Sem registros anteriores deste exercício.</p>
        ) : (
          <ul className="divide-y divide-line">
            {hist.map((h) => (
              <li key={h.sessionId} className="py-3">
                <p className="text-sm font-medium">{formatDateBR(h.date, { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                <p className="tabular mt-0.5 text-sm text-muted">{h.sets.map((x) => (isWeight ? `${fmtNumber(x.weightKg)} kg × ${x.reps}` : `${x.reps}${isTime ? ` ${unit}` : ''}`)).join(' · ')}</p>
              </li>
            ))}
          </ul>
        )}
        {suggestion && <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm text-muted">{suggestion.reason}</p>}
      </Sheet>

      <ExercisePicker
        open={picker !== null}
        title={picker === 'replace' ? 'Substituir exercício' : 'Adicionar exercício'}
        onClose={() => setPicker(null)}
        exclude={s.exercises.map((e) => e.exerciseId)}
        suggestions={picker === 'replace' && se && profile ? substitutes(se.exerciseId, profile, settings.hiddenExercises, s.exercises.map((e) => e.exerciseId)) : undefined}
        onPick={async (pick) => {
          const mode = picker
          setPicker(null)
          if (mode === 'replace' && se) {
            const fresh = await buildSessionExercise(pick.id, se.sets.length, pick.loadType === 'time' ? pick.repRange[0] : se.repMin, pick.loadType === 'time' ? pick.repRange[1] : se.repMax, se.rir, se.restSec)
            update((x) => {
              const cur = x.exercises[x.currentIndex]
              x.exercises[x.currentIndex] = { ...fresh, uid: cur.uid, replacedFrom: cur.exerciseId, sets: fresh.sets }
              return x
            })
            toast(`Substituído por ${pick.namePt}`)
          } else {
            const fresh = await buildSessionExercise(pick.id, pick.defaultSets, pick.repRange[0], pick.repRange[1], 2, pick.restSec)
            update((x) => {
              x.exercises.push(fresh)
              x.currentIndex = x.exercises.length - 1
              return x
            })
          }
        }}
      />

      <ConfirmSheet
        open={finishOpen}
        onClose={() => setFinishOpen(false)}
        onConfirm={finish}
        title="Finalizar treino?"
        message={
          doneSets < totalSets ? (
            <>
              Você concluiu {doneSets} de {totalSets} séries. Apenas as séries marcadas serão registradas.
            </>
          ) : (
            'Ótimo trabalho! O treino será salvo no seu histórico.'
          )
        }
        confirmLabel={finishing ? 'Salvando…' : 'Finalizar'}
      />
      <ConfirmSheet
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        onConfirm={async () => {
          await discardSession(s)
          void keepScreenOn(false)
          nav('/', { replace: true })
        }}
        title="Descartar treino?"
        message="Todas as séries registradas nesta sessão serão apagadas. Esta ação não pode ser desfeita."
        confirmLabel="Descartar"
        danger
      />
    </div>
  )
}

function MenuBtn({ icon: Icon, label, onClick, danger }: { icon: typeof Flag; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cx('flex h-12 items-center gap-3 rounded-xl px-3 text-left text-[15px] hover:bg-surface-2', danger ? 'text-danger' : 'text-fg')}>
      <Icon className="size-5" /> {label}
    </button>
  )
}

function PlannedCardioRow({ c, sessionId, weightKg }: { c: Session['plannedCardio'][number]; sessionId: string; weightKg: number }) {
  const nav = useNavigate()
  const toast = useToast()
  const logged = useLiveQuery(() => db.cardio.where('sessionId').equals(sessionId).filter((x) => x.kind === c.kind).count(), [sessionId, c.kind])
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
      <HeartPulse className="size-5 shrink-0 text-info" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{CARDIO[c.kind].label}</p>
        <p className="text-xs text-muted">
          {c.minutes} min · {c.intensity}
          {c.intervals && ` · ${c.intervals.rounds}× ${c.intervals.workSec}s/${c.intervals.restSec}s`}
        </p>
      </div>
      {logged ? (
        <span className="text-sm font-medium text-success">Registrado</span>
      ) : (
        <div className="flex gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => nav(`/cardio?kind=${c.kind}&min=${c.minutes}&int=${c.intensity}&session=${sessionId}${c.intervals ? `&w=${c.intervals.workSec}&r=${c.intervals.restSec}&n=${c.intervals.rounds}` : ''}`)}>
            Cronômetro
          </Button>
          <Button
            size="sm"
            onClick={async () => {
              await logCardio({ date: isoDate(), startedAt: Date.now(), kind: c.kind, minutes: c.minutes, intensity: c.intensity, speedKmh: c.speedKmh, inclinePct: c.inclinePct, intervals: c.intervals, kcalEstimate: cardioKcal(c.kind, c.intensity, weightKg, c.minutes), sessionId })
              toast('Cardio registrado')
            }}
          >
            Feito
          </Button>
        </div>
      )}
    </div>
  )
}
