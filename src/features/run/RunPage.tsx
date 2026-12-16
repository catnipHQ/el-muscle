import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Dumbbell, Flag, Footprints, LocateFixed, MapPin, Pause, Play, Satellite, Square, Trash2, Zap } from 'lucide-react'
import { db } from '../../db/db'
import type { CardioEntry, LiveRun, RunKind, RunPoint } from '../../db/models'
import { useNow, useProfile } from '../../app/hooks'
import { useToast } from '../../app/toast'
import { Button, ConfirmSheet, Field, Input, PageHeader, SectionTitle, Segmented, Sheet, Textarea, cx } from '../../components/ui'
import { formatDateBR, isoDate, startOfWeek } from '../../lib/dates'
import { fmtDuration, fmtNumber } from '../../lib/format'
import { beep, unlockAudio, vibrate } from '../../lib/device'
import { cardioXp } from '../../services/xp'
import {
  RUN_LABEL,
  autoTitle,
  currentPace,
  discardRun,
  estimateSteps,
  finishRun,
  fmtKm,
  fmtPace,
  liveElapsedMs,
  pauseRun,
  startRun,
  totalMeters,
} from '../../services/run'
import { RunMap } from './RunMap'
import { flushTracker, geoSupported, requestMotion, useGps, useGpsPreview } from './tracker'
import { isNative, openAppSettings, prepareNativeSteps } from '../../lib/native'

export default function RunPage() {
  const live = useLiveQuery(async () => (await db.liveRun.get('live')) ?? null, [])
  if (live === undefined) return null
  return live ? <LiveView run={live} /> : <StartView />
}

// ---------------------------------------------------------------- Antes de começar
function GpsBadge() {
  const { pos, error } = useGps()
  const acc = pos?.acc
  const tone = error && !pos ? 'danger' : !acc ? 'muted' : acc <= 12 ? 'success' : acc <= 30 ? 'warning' : 'danger'
  const label = error && !pos ? 'Sem GPS' : !acc ? 'Procurando GPS…' : acc <= 12 ? `GPS ótimo · ±${Math.round(acc)} m` : acc <= 30 ? `GPS razoável · ±${Math.round(acc)} m` : `GPS fraco · ±${Math.round(acc)} m`
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-md border bg-bg/85 px-2 py-1 text-xs font-semibold backdrop-blur',
        tone === 'success' && 'border-success/50 text-success',
        tone === 'warning' && 'border-warning/50 text-warning',
        tone === 'danger' && 'border-danger/50 text-danger',
        tone === 'muted' && 'border-line text-muted',
      )}
    >
      <Satellite className={cx('size-3.5', !acc && !error && 'animate-pulse')} /> {label}
    </span>
  )
}

function StartView() {
  const [kind, setKind] = useState<RunKind>('run')
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const gps = useGps()
  useGpsPreview(true)
  const supported = geoSupported()

  const start = async () => {
    if (!supported) return toast('Este navegador não tem GPS disponível.', 'error')
    setBusy(true)
    unlockAudio()
    if (isNative()) {
      // Contador de passos do celular + notificação do GPS em segundo plano
      const hw = await prepareNativeSteps()
      await startRun(kind, hw || (await requestMotion()), hw)
    } else await startRun(kind, await requestMotion())
    beep('start')
    vibrate([60, 40, 60])
    setBusy(false)
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Corrida" subtitle="GPS, mapa do trajeto, ritmo, passos e parciais por km." />

      <section className="sys-window relative mb-4 overflow-hidden rounded-[var(--radius-card)]">
        <RunMap segments={[]} current={gps.pos ?? null} follow className="h-64 sm:h-80" />
        <div className="pointer-events-none absolute left-3 top-3 z-[500]">
          <GpsBadge />
        </div>
        {gps.error && !gps.pos && <p className="border-t border-danger/30 bg-danger/10 px-4 py-2 text-xs text-danger">{gps.error}</p>}
      </section>

      <Segmented
        className="mb-3"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'run', label: '🏃 Corrida' },
          { value: 'walk', label: '🚶 Caminhada' },
        ]}
      />
      <Button size="xl" block loading={busy} onClick={start} icon={<Play className="size-6 fill-current" />}>
        Iniciar {RUN_LABEL[kind].toLowerCase()}
      </Button>
      {isNative() ? (
        <p className="mt-2 text-center text-xs text-subtle">
          Pode bloquear a tela ou usar outros apps: o GPS e os passos continuam contando enquanto a notificação “atividade em andamento” estiver ativa.
          {gps.error && !gps.pos && (
            <button type="button" onClick={() => void openAppSettings()} className="ml-1 font-semibold text-accent underline">
              Abrir configurações
            </button>
          )}
        </p>
      ) : (
        <p className="mt-2 text-center text-xs text-subtle">
          Mantenha o app aberto: a tela fica acesa durante a atividade. No navegador, com a tela bloqueada, o GPS e os passos param — para contar em segundo plano, use o app Android.
        </p>
      )}

      <RunStats />
      <RunHistory />

      <Link to="/cardio" className="sys-panel mt-6 flex items-center gap-3 rounded-[var(--radius-card)] p-4 transition hover:border-xp/40">
        <Dumbbell className="size-5 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Cardio na academia</p>
          <p className="truncate text-xs text-muted">Esteira, bike, elíptico, HIIT e registros manuais</p>
        </div>
        <ChevronRight className="size-5 text-subtle" />
      </Link>
    </div>
  )
}

function useGpsRuns() {
  return useLiveQuery(async () => (await db.cardio.filter((c) => !!c.gps).toArray()).sort((a, b) => b.startedAt - a.startedAt), [])
}

function RunStats() {
  const runs = useGpsRuns()
  const s = useMemo(() => {
    const wk = isoDate(startOfWeek())
    const week = (runs ?? []).filter((r) => r.date >= wk)
    const km = (l: CardioEntry[]) => l.reduce((a, r) => a + (r.distanceKm ?? 0), 0)
    const min = (l: CardioEntry[]) => l.reduce((a, r) => a + (r.movingSec ?? r.minutes * 60), 0)
    return { weekKm: km(week), weekN: week.length, weekSec: min(week), totalKm: km(runs ?? []), longest: Math.max(0, ...(runs ?? []).map((r) => r.distanceKm ?? 0)) }
  }, [runs])
  if (!runs?.length) return null
  return (
    <section className="mt-6">
      <SectionTitle>Esta semana</SectionTitle>
      <div className="sys-panel grid grid-cols-3 divide-x divide-line rounded-[var(--radius-card)] py-3 text-center">
        <Big value={fmtNumber(s.weekKm, 1)} unit="km" label="Distância" />
        <Big value={String(s.weekN)} label="Atividades" />
        <Big value={fmtDuration(s.weekSec)} label="Tempo" />
      </div>
      <p className="mt-2 text-xs text-subtle">
        Total: {fmtNumber(s.totalKm, 1)} km · maior distância: {fmtNumber(s.longest, 2)} km
      </p>
    </section>
  )
}

function Big({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <div className="min-w-0 px-2">
      <p className="tabular truncate font-display text-[1.7rem] font-bold leading-none">
        {value}
        {unit && <span className="ml-0.5 text-sm text-muted">{unit}</span>}
      </p>
      <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-subtle">{label}</p>
    </div>
  )
}

function RunHistory() {
  const runs = useGpsRuns()
  if (!runs) return null
  return (
    <section className="mt-6">
      <SectionTitle>Atividades</SectionTitle>
      {runs.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-dashed border-line px-6 py-8 text-center text-sm text-muted">
          <MapPin className="mx-auto mb-2 size-6 text-subtle" />
          Suas corridas e caminhadas aparecem aqui, com o mapa do trajeto.
        </p>
      ) : (
        <ul className="space-y-2">
          {runs.slice(0, 30).map((r) => (
            <RunRow key={r.id} r={r} />
          ))}
        </ul>
      )}
    </section>
  )
}

export function RunRow({ r }: { r: CardioEntry }) {
  const sec = r.movingSec ?? r.minutes * 60
  const pace = r.distanceKm ? sec / r.distanceKm : null
  return (
    <li>
      <Link to={`/corrida/${r.id}`} className="sys-panel group flex items-center gap-3 rounded-[var(--radius-card)] p-3 transition hover:border-xp/40">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-md border border-xp/40 bg-xp-soft text-xl">{r.kind === 'run' ? '🏃' : '🚶'}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{r.title ?? RUN_LABEL[r.kind as RunKind] ?? 'Atividade'}</p>
          <p className="truncate text-xs text-subtle">
            {formatDateBR(r.date, { weekday: 'short', day: '2-digit', month: 'short' })} · {fmtDuration(sec)} · {fmtPace(pace)} /km
          </p>
        </div>
        <div className="text-right">
          <p className="tabular font-display text-xl font-bold leading-none">
            {fmtNumber(r.distanceKm ?? 0, 2)}
            <span className="ml-0.5 text-xs text-muted">km</span>
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-xp">+{cardioXp(r)} XP</p>
        </div>
      </Link>
    </li>
  )
}

// ---------------------------------------------------------------- Durante a atividade
function LiveView({ run }: { run: LiveRun }) {
  const now = useNow(1000, !run.paused)
  const gps = useGps()
  const profile = useProfile()
  const nav = useNavigate()
  const toast = useToast()
  const [finish, setFinish] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const meters = useMemo(() => totalMeters(run.segments), [run.segments])
  // No mapa, liga o trajeto salvo à posição atual (os pontos são gravados a cada poucos segundos)
  const drawn = useMemo(() => {
    const last = run.segments[run.segments.length - 1]
    if (run.paused || !gps.pos || !last?.length) return run.segments
    const tail: RunPoint = [gps.pos.lat, gps.pos.lng, gps.pos.t, null, gps.pos.acc]
    return [...run.segments.slice(0, -1), [...last, tail]]
  }, [run.segments, run.paused, gps.pos])
  const elapsed = liveElapsedMs(run, now) / 1000
  const avgPace = meters > 30 ? elapsed / (meters / 1000) : null
  const pace = run.paused ? null : currentPace(run.segments)
  const steps = run.stepSensor && run.steps > 0 ? run.steps : estimateSteps(run.kind, meters, profile?.heightCm ?? 170)

  const togglePause = async () => {
    vibrate(30)
    if (!run.paused) await flushTracker()
    await pauseRun(!run.paused)
  }

  const save = async () => {
    if (!profile) return
    setSaving(true)
    await flushTracker()
    const e = await finishRun({ weightKg: profile.weightKg, heightCm: profile.heightCm, title: title.trim() || autoTitle(run.kind, run.startedAt), notes: notes.trim() || undefined })
    beep('end')
    if (e) {
      toast(`${RUN_LABEL[run.kind]} concluída: ${fmtNumber(e.distanceKm ?? 0, 2)} km · +${cardioXp(e)} XP`, 'xp')
      nav(`/corrida/${e.id}`, { replace: true })
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center justify-between">
        <p className="sys-label sys-bracket text-[13px]">
          {RUN_LABEL[run.kind]} {run.paused ? 'pausada' : 'em andamento'}
        </p>
        <GpsBadge />
      </div>

      <section className="sys-window relative mb-4 overflow-hidden rounded-[var(--radius-card)]">
        <RunMap segments={drawn} current={gps.pos ?? null} follow className="h-[38vh] min-h-56" />
        {run.paused && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 z-[500] -translate-y-1/2 text-center">
            <span className="rounded-md border border-warning/60 bg-bg/85 px-3 py-1.5 font-display text-xl font-bold uppercase tracking-[0.2em] text-warning">Pausado</span>
          </div>
        )}
      </section>

      <div className="sys-window mb-4 rounded-[var(--radius-card)] p-4">
        <div className="text-center">
          <p className="tabular text-glow-xp font-display text-[5rem] font-bold leading-[0.85] text-xp">{fmtKm(meters)}</p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.3em] text-subtle">Quilômetros</p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-y-4 border-t border-xp/15 pt-4 text-center sm:grid-cols-4">
          <Big value={fmtDuration(elapsed)} label="Tempo" />
          <Big value={fmtPace(pace)} unit="/km" label="Ritmo atual" />
          <Big value={fmtPace(avgPace)} unit="/km" label="Ritmo médio" />
          <Big value={fmtNumber(steps, 0)} label={run.stepSensor ? 'Passos' : 'Passos (est.)'} />
        </div>
      </div>

      <div className="flex items-center justify-center gap-4">
        {run.paused && (
          <button type="button" onClick={() => setDiscard(true)} aria-label="Descartar atividade" className="flex size-14 items-center justify-center rounded-full border border-line bg-surface-2 text-muted active:scale-95">
            <Trash2 className="size-5" />
          </button>
        )}
        <button
          type="button"
          onClick={togglePause}
          aria-label={run.paused ? 'Retomar' : 'Pausar'}
          className={cx(
            'flex size-20 items-center justify-center rounded-full text-white transition active:scale-95',
            run.paused ? 'glow-accent bg-accent' : 'bg-warning text-bg shadow-[0_0_24px_-4px_var(--em-warning)]',
          )}
        >
          {run.paused ? <Play className="size-8 fill-current" /> : <Pause className="size-8 fill-current" />}
        </button>
        {run.paused && (
          <button
            type="button"
            onClick={() => {
              setTitle(autoTitle(run.kind, run.startedAt))
              setFinish(true)
            }}
            aria-label="Finalizar"
            className="flex size-14 items-center justify-center rounded-full bg-danger text-white shadow-[0_0_20px_-4px_var(--em-danger)] active:scale-95"
          >
            <Square className="size-5 fill-current" />
          </button>
        )}
      </div>
      <p className="mt-3 text-center text-xs text-subtle">{run.paused ? 'Toque no quadrado vermelho para finalizar e salvar.' : 'Pause para finalizar.'}</p>

      <Sheet
        open={finish}
        onClose={() => setFinish(false)}
        title="Finalizar atividade"
        footer={
          <Button block size="lg" loading={saving} onClick={save} icon={<Flag className="size-5" />}>
            Salvar atividade
          </Button>
        }
      >
        <div className="mb-4 grid grid-cols-3 gap-2 text-center">
          <Mini icon={<Footprints className="size-4" />} value={`${fmtKm(meters)} km`} />
          <Mini icon={<LocateFixed className="size-4" />} value={fmtDuration(elapsed)} />
          <Mini icon={<Zap className="size-4" />} value={`${fmtPace(avgPace)} /km`} />
        </div>
        <div className="space-y-3">
          <Field label="Título">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} />
          </Field>
          <Field label="Como foi? (opcional)">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: subida pesada no km 3" />
          </Field>
        </div>
        {meters < 50 && <p className="mt-3 text-xs text-warning">Quase nenhuma distância foi registrada. Verifique se o GPS estava ativo.</p>}
      </Sheet>

      <ConfirmSheet
        open={discard}
        onClose={() => setDiscard(false)}
        onConfirm={() => void discardRun()}
        title="Descartar atividade?"
        message="O trajeto e o tempo desta atividade serão apagados e não contam XP."
        confirmLabel="Descartar"
        danger
      />
    </div>
  )
}

function Mini({ icon, value }: { icon: React.ReactNode; value: string }) {
  return (
    <div className="sys-panel flex flex-col items-center gap-1 rounded-lg py-2.5">
      <span className="text-xp">{icon}</span>
      <span className="tabular text-sm font-semibold">{value}</span>
    </div>
  )
}
