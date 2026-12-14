import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, HeartPulse, Pause, Play, Plus, Square, Timer, Trash2 } from 'lucide-react'
import { db } from '../../db/db'
import type { CardioEntry, PlannedCardio } from '../../db/models'
import type { CardioIntensity, CardioKind } from '../../data/types'
import { CARDIO, CARDIO_KINDS, INTENSITY_HINT, INTENSITY_LABEL, cardioKcal, intensityFromHr } from '../../data/cardio'
import { useActivePlan, useNow, useProfile, useSettings } from '../../app/hooks'
import { useToast } from '../../app/toast'
import { BarChart } from '../../components/Charts'
import { Badge, Button, Card, ConfirmSheet, EmptyState, Field, Input, PageHeader, ProgressBar, SectionTitle, Segmented, Select, Sheet, Stepper, Textarea, cx } from '../../components/ui'
import { logCardio } from '../../services/sessions'
import { addDays, formatDateBR, isoDate, startOfWeek, weekdayOf } from '../../lib/dates'
import { fmtDuration, fmtNumber } from '../../lib/format'
import { beep, keepScreenOn, unlockAudio, vibrate } from '../../lib/device'

// ------------------------------------------------------------------ Cronômetro (persistido para sobreviver a navegação/recarga)
interface CardioTimer {
  kind: CardioKind
  intensity: CardioIntensity
  targetMin: number
  startedAt: number
  pausedAt?: number
  pausedMs: number
  intervals?: { workSec: number; restSec: number; rounds: number }
  sessionId?: string
}
const TIMER_KEY = 'elm-cardio-timer'
const loadTimer = (): CardioTimer | null => {
  try {
    const raw = localStorage.getItem(TIMER_KEY)
    return raw ? (JSON.parse(raw) as CardioTimer) : null
  } catch {
    return null
  }
}
const saveTimer = (t: CardioTimer | null) => (t ? localStorage.setItem(TIMER_KEY, JSON.stringify(t)) : localStorage.removeItem(TIMER_KEY))

function timerElapsed(t: CardioTimer, now: number) {
  return Math.max(0, ((t.pausedAt ?? now) - t.startedAt - t.pausedMs) / 1000)
}

function intervalPhase(t: CardioTimer, elapsed: number) {
  if (!t.intervals) return null
  const { workSec, restSec, rounds } = t.intervals
  const cycle = workSec + restSec
  const round = Math.floor(elapsed / cycle)
  if (round >= rounds) return { done: true, round: rounds, work: false, left: 0, total: cycle }
  const within = elapsed - round * cycle
  const work = within < workSec
  return { done: false, round: round + 1, work, left: Math.ceil(work ? workSec - within : cycle - within), total: work ? workSec : restSec }
}

interface Draft {
  date: string
  kind: CardioKind
  intensity: CardioIntensity
  minutes: number
  distanceKm?: number
  speedKmh?: number
  inclinePct?: number
  avgHr?: number
  notes?: string
  intervals?: CardioTimer['intervals']
  sessionId?: string
}

export default function CardioPage() {
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const profile = useProfile()
  const settings = useSettings()
  const plan = useActivePlan()
  const toast = useToast()
  const [timer, setTimerState] = useState<CardioTimer | null>(loadTimer)
  const setTimer = (t: CardioTimer | null) => {
    saveTimer(t)
    setTimerState(t)
  }
  const [setup, setSetup] = useState<CardioTimer | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [del, setDel] = useState<CardioEntry | null>(null)
  const weightKg = profile?.weightKg ?? 75

  // Pré-configuração vinda do treino ativo ou do plano (?kind=&min=&int=&w=&r=&n=&session=)
  useEffect(() => {
    const kind = params.get('kind') as CardioKind | null
    if (!kind || !CARDIO[kind] || timer) return
    const w = Number(params.get('w'))
    setSetup({
      kind,
      intensity: (params.get('int') as CardioIntensity) || 'moderada',
      targetMin: Number(params.get('min')) || 20,
      startedAt: 0,
      pausedMs: 0,
      intervals: w ? { workSec: w, restSec: Number(params.get('r')) || 60, rounds: Number(params.get('n')) || 8 } : undefined,
      sessionId: params.get('session') ?? undefined,
    })
    setParams({}, { replace: true })
  }, [params, setParams, timer])

  const today = isoDate()
  const todayPlan: PlannedCardio[] = plan?.days[weekdayOf()]?.cardio ?? []

  const data = useLiveQuery(async () => {
    const from = isoDate(addDays(startOfWeek(), -7 * 7))
    const list = await db.cardio.where('date').aboveOrEqual(from).toArray()
    return list.sort((a, b) => b.startedAt - a.startedAt)
  }, [])

  const weekly = useMemo(() => {
    const out: { label: string; value: number; sub?: string }[] = []
    const start = startOfWeek()
    for (let i = 7; i >= 0; i--) {
      const ws = addDays(start, -7 * i)
      const from = isoDate(ws)
      const to = isoDate(addDays(ws, 6))
      const mins = (data ?? []).filter((c) => c.date >= from && c.date <= to)
      const eq = mins.reduce((a, c) => a + c.minutes * (c.intensity === 'vigorosa' || c.kind === 'hiit' ? 2 : c.intensity === 'leve' ? 0.5 : 1), 0)
      out.push({ label: i === 0 ? 'Atual' : formatDateBR(from, { day: '2-digit', month: '2-digit' }), value: Math.round(eq), sub: `${mins.reduce((a, c) => a + c.minutes, 0)} min` })
    }
    return out
  }, [data])

  const weekStart = isoDate(startOfWeek())
  const thisWeek = (data ?? []).filter((c) => c.date >= weekStart)
  const last7 = (data ?? []).filter((c) => c.date >= isoDate(addDays(new Date(), -6)))
  const hardLast7 = last7.filter((c) => c.kind === 'hiit' || c.intensity === 'vigorosa').length

  const startTimer = (cfg: CardioTimer) => {
    unlockAudio()
    if (settings.sound) beep('start')
    setTimer({ ...cfg, startedAt: Date.now(), pausedMs: 0, pausedAt: undefined })
    setSetup(null)
  }

  const stopTimer = (t: CardioTimer) => {
    const raw = timerElapsed(t, Date.now())
    const elapsed = t.intervals ? Math.min(raw, (t.intervals.workSec + t.intervals.restSec) * t.intervals.rounds) : raw
    setTimer(null)
    setDraft({
      date: today,
      kind: t.kind,
      intensity: t.intensity,
      minutes: Math.max(1, Math.round(elapsed / 60)),
      intervals: t.intervals ? { ...t.intervals, rounds: Math.min(t.intervals.rounds, Math.max(1, Math.round(elapsed / (t.intervals.workSec + t.intervals.restSec)))) } : undefined,
      sessionId: t.sessionId,
    })
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10">
      <PageHeader
        title="Cardio"
        subtitle="Cronômetro contínuo ou intervalado e registro manual"
        action={
          <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setDraft({ date: today, kind: 'walk', intensity: 'moderada', minutes: 30 })}>
            Registrar
          </Button>
        }
      />

      {timer ? (
        <TimerCard timer={timer} setTimer={setTimer} onStop={stopTimer} sound={settings.sound} vibration={settings.vibration} keepAwake={settings.keepAwake} />
      ) : (
        <>
          {todayPlan.length > 0 && (
            <section className="mb-6">
              <SectionTitle>Planejado para hoje</SectionTitle>
              <div className="space-y-2">
                {todayPlan.map((c) => {
                  const done = thisWeek.some((x) => x.date === today && x.kind === c.kind)
                  return (
                    <Card key={c.uid} className="flex items-center gap-3 p-3.5">
                      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info">
                        <HeartPulse className="size-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{CARDIO[c.kind].label}</p>
                        <p className="text-sm text-muted">
                          {c.minutes} min · {INTENSITY_LABEL[c.intensity]}
                          {c.intervals && ` · ${c.intervals.rounds}× ${c.intervals.workSec}s/${c.intervals.restSec}s`}
                          {c.inclinePct ? ` · ${c.inclinePct}% inclinação` : ''}
                        </p>
                      </div>
                      {done ? (
                        <Badge tone="success">Feito</Badge>
                      ) : (
                        <Button size="sm" icon={<Play className="size-4" />} onClick={() => setSetup({ kind: c.kind, intensity: c.intensity, targetMin: c.minutes, intervals: c.intervals, startedAt: 0, pausedMs: 0 })}>
                          Iniciar
                        </Button>
                      )}
                    </Card>
                  )
                })}
              </div>
            </section>
          )}

          <section className="mb-6">
            <SectionTitle>Começar agora</SectionTitle>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {CARDIO_KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() =>
                    setSetup({
                      kind: k,
                      intensity: k === 'hiit' ? 'vigorosa' : k === 'liss' || k === 'walk' ? 'leve' : 'moderada',
                      targetMin: k === 'hiit' ? 15 : 25,
                      intervals: k === 'hiit' ? { workSec: 30, restSec: 60, rounds: 8 } : undefined,
                      startedAt: 0,
                      pausedMs: 0,
                    })
                  }
                  className="flex min-h-16 flex-col justify-center rounded-2xl border border-line bg-surface px-3 py-2.5 text-left transition hover:border-accent/50 active:scale-[0.98]"
                >
                  <span className="text-sm font-semibold leading-tight">{CARDIO[k].label}</span>
                  {CARDIO[k].impact && <span className="mt-0.5 text-[11px] text-subtle">alto impacto</span>}
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      <section className="mb-6">
        <SectionTitle>Minutos por semana</SectionTitle>
        <Card className="p-4">
          <BarChart data={weekly} target={150} unit=" min" highlightLast ariaLabel="Minutos de cardio equivalentes a intensidade moderada nas últimas 8 semanas" />
          <p className="mt-3 text-xs text-subtle">
            Barras em minutos equivalentes a intensidade moderada (vigorosa/HIIT contam em dobro; leve conta metade). A linha tracejada marca 150 min — o mínimo semanal recomendado pela OMS (2020) para adultos.
          </p>
        </Card>
      </section>

      {hardLast7 >= 2 && (
        <div className="mb-6 flex gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-3.5 text-sm">
          <AlertTriangle className="size-5 shrink-0 text-warning" />
          <p>
            Você fez {hardLast7} sessões de alta intensidade nos últimos 7 dias. Prefira cardio leve ou moderado até a próxima semana para não prejudicar a recuperação da musculação.
          </p>
        </div>
      )}

      <section>
        <SectionTitle>Histórico recente</SectionTitle>
        {!data ? null : data.length === 0 ? (
          <EmptyState icon={<HeartPulse className="size-6" />} title="Nenhum cardio registrado" text="Use o cronômetro ou registre manualmente uma sessão já feita." />
        ) : (
          <Card className="divide-y divide-line">
            {data.slice(0, 30).map((c) => (
              <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {CARDIO[c.kind].label} {c.demo && <Badge className="ml-1">demo</Badge>}
                  </p>
                  <p className="tabular text-sm text-muted">
                    {formatDateBR(c.date, { weekday: 'short', day: '2-digit', month: 'short' })} · {c.minutes} min · {INTENSITY_LABEL[c.intensity]}
                    {c.distanceKm ? ` · ${fmtNumber(c.distanceKm, 2)} km` : ''}
                    {c.avgHr ? ` · ${c.avgHr} bpm` : ''} · ~{c.kcalEstimate} kcal
                  </p>
                </div>
                <button type="button" aria-label="Excluir registro" onClick={() => setDel(c)} className="rounded-lg p-2 text-subtle hover:bg-surface-2 hover:text-danger">
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </Card>
        )}
        <p className="mt-3 text-xs text-subtle">
          As calorias são estimativas pela fórmula do ACSM com valores MET do Compêndio de Atividades Físicas (Ainsworth et al., 2011). O gasto real varia de pessoa para pessoa.
        </p>
      </section>

      <SetupSheet cfg={setup} onClose={() => setSetup(null)} onChange={setSetup} onStart={startTimer} hardLast7={hardLast7} />
      <LogSheet
        draft={draft}
        onClose={() => setDraft(null)}
        onChange={setDraft}
        weightKg={weightKg}
        age={profile?.age}
        onSave={async (d) => {
          await logCardio({
            date: d.date,
            startedAt: Date.now(),
            kind: d.kind,
            intensity: d.intensity,
            minutes: d.minutes,
            distanceKm: d.distanceKm || undefined,
            speedKmh: d.speedKmh || undefined,
            inclinePct: d.inclinePct || undefined,
            avgHr: d.avgHr || undefined,
            intervals: d.intervals,
            notes: d.notes || undefined,
            kcalEstimate: cardioKcal(d.kind, d.intensity, weightKg, d.minutes),
            sessionId: d.sessionId,
          })
          setDraft(null)
          toast('Cardio registrado', 'success')
          if (d.sessionId) nav('/treino-ativo')
        }}
      />
      <ConfirmSheet
        open={!!del}
        onClose={() => setDel(null)}
        onConfirm={() => del && void db.cardio.delete(del.id)}
        title="Excluir registro?"
        message="Este registro de cardio será removido do histórico."
        confirmLabel="Excluir"
        danger
      />
    </div>
  )
}

function TimerCard({
  timer,
  setTimer,
  onStop,
  sound,
  vibration,
  keepAwake,
}: {
  timer: CardioTimer
  setTimer: (t: CardioTimer | null) => void
  onStop: (t: CardioTimer) => void
  sound: boolean
  vibration: boolean
  keepAwake: boolean
}) {
  const now = useNow(250, !timer.pausedAt)
  const elapsed = timerElapsed(timer, now)
  const phase = intervalPhase(timer, elapsed)
  const lastKey = useRef<string>('')
  const lastTick = useRef<string>('')
  const targetReached = useRef(false)

  useEffect(() => {
    if (!keepAwake) return
    void keepScreenOn(true)
    return () => void keepScreenOn(false)
  }, [keepAwake])

  // Sinais sonoros nas trocas de fase e nos 3 segundos finais de cada fase
  useEffect(() => {
    if (timer.pausedAt) return
    if (phase) {
      const key = phase.done ? 'done' : `${phase.round}-${phase.work}`
      if (lastKey.current && key !== lastKey.current) {
        if (sound) beep(phase.done ? 'end' : phase.work ? 'start' : 'end')
        if (vibration) vibrate(phase.work ? [150, 80, 150] : 300)
      } else if (!phase.done && phase.left <= 3 && phase.left > 0 && sound) {
        const tickKey = `${key}-t${phase.left}`
        if (lastTick.current !== tickKey) beep('tick')
        lastTick.current = tickKey
      }
      lastKey.current = key
    } else if (!targetReached.current && elapsed >= timer.targetMin * 60) {
      targetReached.current = true
      if (sound) beep('end')
      if (vibration) vibrate([200, 100, 200])
    }
  }, [phase, elapsed, timer, sound, vibration])

  const togglePause = () => {
    const t = Date.now()
    if (timer.pausedAt) setTimer({ ...timer, pausedMs: timer.pausedMs + (t - timer.pausedAt), pausedAt: undefined })
    else setTimer({ ...timer, pausedAt: t })
  }

  const m = CARDIO[timer.kind]
  const progress = phase ? (phase.done ? 1 : 1 - phase.left / phase.total) : Math.min(1, elapsed / (timer.targetMin * 60))
  return (
    <Card className={cx('mb-6 overflow-hidden p-5 transition-colors', phase && !phase.done && (phase.work ? 'border-accent/60 bg-accent-soft' : 'border-info/40 bg-info/8'))}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{m.label}</p>
          <p className="text-sm text-muted">
            {INTENSITY_LABEL[timer.intensity]} · {timer.intervals ? `${timer.intervals.rounds}× ${timer.intervals.workSec}s/${timer.intervals.restSec}s` : `meta ${timer.targetMin} min`}
          </p>
        </div>
        {timer.pausedAt && <Badge tone="warning">Pausado</Badge>}
      </div>

      {phase ? (
        <div className="py-6 text-center">
          <p className={cx('font-display text-2xl font-bold uppercase tracking-widest', phase.done ? 'text-success' : phase.work ? 'text-accent' : 'text-info')}>
            {phase.done ? 'Concluído' : phase.work ? 'Esforço' : 'Recuperação'}
          </p>
          <p className="tabular font-display text-8xl font-bold leading-none">{phase.done ? '✓' : phase.left}</p>
          <p className="tabular mt-2 text-muted">
            Rodada {phase.round} de {timer.intervals!.rounds} · total {fmtDuration(phase.done ? (timer.intervals!.workSec + timer.intervals!.restSec) * timer.intervals!.rounds : elapsed)}
          </p>
        </div>
      ) : (
        <div className="py-6 text-center">
          <p className="tabular font-display text-8xl font-bold leading-none">{fmtDuration(elapsed)}</p>
          <p className="tabular mt-2 text-muted">{elapsed >= timer.targetMin * 60 ? 'Meta atingida! Continue ou finalize.' : `faltam ${fmtDuration(timer.targetMin * 60 - elapsed)}`}</p>
        </div>
      )}
      <ProgressBar value={progress} tone={phase?.done || (!phase && progress >= 1) ? 'success' : 'accent'} />
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button size="lg" variant="secondary" icon={timer.pausedAt ? <Play className="size-5" /> : <Pause className="size-5" />} onClick={togglePause}>
          {timer.pausedAt ? 'Retomar' : 'Pausar'}
        </Button>
        <Button size="lg" icon={<Square className="size-5" />} onClick={() => onStop(timer)}>
          Finalizar
        </Button>
      </div>
      <button type="button" onClick={() => setTimer(null)} className="mt-3 w-full text-center text-sm text-subtle hover:text-danger">
        Cancelar sem registrar
      </button>
      <p className="mt-3 text-center text-xs text-subtle">O tempo é medido pelo relógio do aparelho e continua correto mesmo com a tela bloqueada ou o app em segundo plano.</p>
    </Card>
  )
}

function SetupSheet({
  cfg,
  onClose,
  onChange,
  onStart,
  hardLast7,
}: {
  cfg: CardioTimer | null
  onClose: () => void
  onChange: (c: CardioTimer) => void
  onStart: (c: CardioTimer) => void
  hardLast7: number
}) {
  if (!cfg) return null
  const m = CARDIO[cfg.kind]
  const total = cfg.intervals ? Math.max(1, Math.round(((cfg.intervals.workSec + cfg.intervals.restSec) * cfg.intervals.rounds) / 60)) : cfg.targetMin
  const hard = cfg.kind === 'hiit' || cfg.intensity === 'vigorosa'
  return (
    <Sheet
      open
      onClose={onClose}
      title={m.label}
      footer={
        <Button block size="lg" icon={<Timer className="size-5" />} onClick={() => onStart({ ...cfg, targetMin: total })}>
          Iniciar cronômetro
        </Button>
      }
    >
      <p className="text-sm text-muted">{m.description}</p>
      <div className="mt-4 space-y-4">
        <Field label="Intensidade" hint={INTENSITY_HINT[cfg.intensity]}>
          <Segmented value={cfg.intensity} onChange={(v) => onChange({ ...cfg, intensity: v })} options={(['leve', 'moderada', 'vigorosa'] as const).map((v) => ({ value: v, label: INTENSITY_LABEL[v] }))} />
        </Field>
        {m.supports.intervals && (
          <Field label="Modo">
            <Segmented
              value={cfg.intervals ? 'int' : 'cont'}
              onChange={(v) => onChange({ ...cfg, intervals: v === 'int' ? { workSec: 30, restSec: 60, rounds: 8 } : undefined })}
              options={[
                { value: 'cont', label: 'Contínuo' },
                { value: 'int', label: 'Intervalado' },
              ]}
            />
          </Field>
        )}
        {cfg.intervals ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Esforço (s)">
              <Stepper value={cfg.intervals.workSec} onChange={(v) => onChange({ ...cfg, intervals: { ...cfg.intervals!, workSec: Math.max(5, v) } })} step={5} min={5} max={600} label="segundos de esforço" decimals={0} />
            </Field>
            <Field label="Recuperação (s)">
              <Stepper value={cfg.intervals.restSec} onChange={(v) => onChange({ ...cfg, intervals: { ...cfg.intervals!, restSec: v } })} step={5} min={0} max={600} label="segundos de recuperação" decimals={0} />
            </Field>
            <Field label="Rodadas">
              <Stepper value={cfg.intervals.rounds} onChange={(v) => onChange({ ...cfg, intervals: { ...cfg.intervals!, rounds: Math.max(1, v) } })} min={1} max={50} label="rodadas" decimals={0} />
            </Field>
            <p className="text-sm text-muted sm:col-span-3">Duração total: ~{total} min. Faça 5 min de aquecimento leve antes.</p>
          </div>
        ) : (
          <Field label="Duração alvo (min)">
            <Stepper value={cfg.targetMin} onChange={(v) => onChange({ ...cfg, targetMin: Math.max(1, v) })} step={5} min={1} max={240} label="minutos" decimals={0} />
          </Field>
        )}
        {hard && hardLast7 >= 2 && (
          <p className="flex gap-2 rounded-xl bg-warning/10 p-3 text-sm text-warning">
            <AlertTriangle className="size-4 shrink-0" /> Já foram {hardLast7} sessões intensas nos últimos 7 dias. Considere uma opção leve hoje.
          </p>
        )}
      </div>
    </Sheet>
  )
}

function LogSheet({
  draft,
  onClose,
  onChange,
  onSave,
  weightKg,
  age,
}: {
  draft: Draft | null
  onClose: () => void
  onChange: (d: Draft) => void
  onSave: (d: Draft) => Promise<void>
  weightKg: number
  age?: number
}) {
  const [saving, setSaving] = useState(false)
  if (!draft) return null
  const m = CARDIO[draft.kind]
  const num = (v: string) => (v === '' ? undefined : Number(v.replace(',', '.')))
  const hrIntensity = draft.avgHr && age ? intensityFromHr(draft.avgHr, age) : null
  const kcal = cardioKcal(draft.kind, draft.intensity, weightKg, draft.minutes)
  return (
    <Sheet
      open
      onClose={onClose}
      title="Registrar cardio"
      footer={
        <Button
          block
          size="lg"
          loading={saving}
          disabled={!draft.minutes}
          onClick={async () => {
            setSaving(true)
            try {
              await onSave(draft)
            } finally {
              setSaving(false)
            }
          }}
        >
          Salvar
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Modalidade">
            <Select value={draft.kind} onChange={(e) => onChange({ ...draft, kind: e.target.value as CardioKind })}>
              {CARDIO_KINDS.map((k) => (
                <option key={k} value={k}>
                  {CARDIO[k].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Data">
            <Input type="date" value={draft.date} max={isoDate()} onChange={(e) => onChange({ ...draft, date: e.target.value || isoDate() })} />
          </Field>
        </div>
        <Field label="Intensidade" hint={INTENSITY_HINT[draft.intensity]}>
          <Segmented value={draft.intensity} onChange={(v) => onChange({ ...draft, intensity: v })} options={(['leve', 'moderada', 'vigorosa'] as const).map((v) => ({ value: v, label: INTENSITY_LABEL[v] }))} />
        </Field>
        <Field label="Duração (min)">
          <Stepper value={draft.minutes} onChange={(v) => onChange({ ...draft, minutes: v })} step={5} min={1} max={600} label="minutos" decimals={0} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          {m.supports.distance && (
            <Field label="Distância">
              <Input type="number" inputMode="decimal" suffix="km" value={draft.distanceKm ?? ''} onChange={(e) => onChange({ ...draft, distanceKm: num(e.target.value) })} />
            </Field>
          )}
          {m.supports.speed && (
            <Field label="Velocidade">
              <Input type="number" inputMode="decimal" suffix="km/h" value={draft.speedKmh ?? ''} onChange={(e) => onChange({ ...draft, speedKmh: num(e.target.value) })} />
            </Field>
          )}
          {m.supports.incline && (
            <Field label="Inclinação">
              <Input type="number" inputMode="decimal" suffix="%" value={draft.inclinePct ?? ''} onChange={(e) => onChange({ ...draft, inclinePct: num(e.target.value) })} />
            </Field>
          )}
          <Field label="FC média (opcional)">
            <Input type="number" inputMode="numeric" suffix="bpm" value={draft.avgHr ?? ''} onChange={(e) => onChange({ ...draft, avgHr: num(e.target.value) })} />
          </Field>
        </div>
        {hrIntensity && hrIntensity !== draft.intensity && (
          <button type="button" onClick={() => onChange({ ...draft, intensity: hrIntensity })} className="w-full rounded-xl bg-info/10 p-3 text-left text-sm text-info">
            Pela FC média e sua idade, a intensidade parece <b>{INTENSITY_LABEL[hrIntensity].toLowerCase()}</b>. Toque para ajustar.
          </button>
        )}
        <Field label="Observações">
          <Textarea rows={2} value={draft.notes ?? ''} onChange={(e) => onChange({ ...draft, notes: e.target.value })} />
        </Field>
        <p className="text-sm text-muted">
          Gasto estimado: <b className="text-fg">~{kcal} kcal</b> <span className="text-subtle">(estimativa aproximada)</span>
        </p>
      </div>
    </Sheet>
  )
}
