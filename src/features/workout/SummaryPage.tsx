import { useMemo } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Award, CalendarCheck, Clock, Dumbbell, Flame, Home, Pencil, Trophy, Layers } from 'lucide-react'
import { db } from '../../db/db'
import type { MuscleId } from '../../data/types'
import { getExercise, timeUnit } from '../../data/exercises'
import { MUSCLES } from '../../data/muscles'
import { Button, Card, Spinner, Stat } from '../../components/ui'
import { MuscleMap } from '../../components/MuscleMap'
import { activeMs, type NewRecord } from '../../services/sessions'
import { fmtDuration, fmtNumber } from '../../lib/format'
import { formatDateBR } from '../../lib/dates'
import { useSettings } from '../../app/hooks'
import { XpBar, RankBadge } from '../../components/Level'
import { levelInfo, loadLedger, rankOf, titleOf } from '../../services/xp'

export default function SummaryPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  const settings = useSettings()
  const state = (loc.state ?? {}) as { records?: NewRecord[]; achievements?: string[] }
  const s = useLiveQuery(() => (id ? db.sessions.get(id) : undefined), [id])
  const cardio = useLiveQuery(() => (id ? db.cardio.where('sessionId').equals(id).toArray() : []), [id])
  const xp = useLiveQuery(async () => {
    if (!id) return null
    const [after, before] = await Promise.all([loadLedger(), loadLedger(id)])
    return { before: levelInfo(before.total), after: levelInfo(after.total), gained: after.total - before.total }
  }, [id])

  const data = useMemo(() => {
    if (!s) return null
    let volume = 0
    let sets = 0
    let reps = 0
    const work: Partial<Record<MuscleId, number>> = {}
    const rows: { name: string; sets: string; pr: boolean }[] = []
    for (const se of s.exercises) {
      const ex = getExercise(se.exerciseId)
      const done = se.sets.filter((x) => x.done)
      if (!done.length) continue
      sets += done.length
      for (const st of done) {
        reps += st.reps
        if (ex?.loadType === 'weight') volume += st.weightKg * st.reps
      }
      if (ex) {
        for (const m of ex.primary) work[m] = (work[m] ?? 0) + done.length
        for (const m of ex.secondary) work[m] = (work[m] ?? 0) + done.length * 0.5
      }
      rows.push({
        name: ex?.namePt ?? se.exerciseId,
        sets: done.map((st) => (ex?.loadType === 'weight' ? `${fmtNumber(st.weightKg)}×${st.reps}` : ex?.loadType === 'time' ? `${st.reps} ${timeUnit(ex)}` : `${st.reps}`)).join(' · '),
        pr: done.some((st) => st.pr),
      })
    }
    const max = Math.max(1, ...Object.values(work).map((v) => v ?? 0))
    const values = Object.fromEntries(Object.entries(work).map(([k, v]) => [k, (v ?? 0) / max])) as Partial<Record<MuscleId, number>>
    const top = (Object.entries(work) as [MuscleId, number][]).sort((a, b) => b[1] - a[1]).slice(0, 5)
    return { volume, sets, reps, values, rows, top }
  }, [s])

  if (s === undefined) return <Spinner />
  if (!s || !data) {
    return (
      <div className="p-8 text-center">
        <p>Treino não encontrado.</p>
        <Button className="mt-4" onClick={() => nav('/')}>
          Início
        </Button>
      </div>
    )
  }

  const records = state.records ?? []
  const cardioKcal = (cardio ?? []).reduce((a, c) => a + c.kcalEstimate, 0)
  const cardioMin = (cardio ?? []).reduce((a, c) => a + c.minutes, 0)
  const leveledUp = !!xp && xp.after.level > xp.before.level
  const newTitle = leveledUp && titleOf(xp!.after.level) !== titleOf(xp!.before.level) ? titleOf(xp!.after.level) : null

  return (
    <div className="pt-safe pb-safe mx-auto min-h-dvh max-w-2xl px-4 pb-10">
      <div className="animate-fade-up pt-8 text-center">
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-accent-soft text-accent">
          <CalendarCheck className="size-8" />
        </div>
        <p className="mt-4 text-sm text-muted">{formatDateBR(s.date, { weekday: 'long', day: '2-digit', month: 'long' })}</p>
        <h1 className="font-display text-4xl font-bold uppercase tracking-wide">Treino concluído</h1>
        <p className="mt-1 text-muted">{s.title}</p>
      </div>

      {settings.gamification && xp && xp.gained > 0 && (
        <div className="sys-window animate-levelup relative mt-6 overflow-hidden rounded-[var(--radius-card)] p-5 text-center">
          <div aria-hidden className="animate-scan pointer-events-none absolute inset-x-0 top-0 h-full bg-gradient-to-b from-transparent via-xp/10 to-transparent" />
          {leveledUp ? (
            <>
              <p className="sys-label text-sm">[ Sistema ] Subiu de nível!</p>
              <p className="text-glow-xp mt-1 font-display text-6xl font-bold leading-none text-xp">NÍVEL {xp.after.level}</p>
              {newTitle && <p className="mt-2 text-sm text-muted">Novo título: <b className="text-fg">{newTitle}</b></p>}
              {rankOf(xp.after.level) !== rankOf(xp.before.level) && <RankBadge rank={rankOf(xp.after.level)} className="mt-2" />}
            </>
          ) : (
            <p className="text-glow-xp font-display text-5xl font-bold leading-none text-xp">+{xp.gained} XP</p>
          )}
          <div className="mt-4 flex items-center gap-2.5">
            <span className="tabular text-xs font-semibold text-xp">Nv {xp.after.level}</span>
            <XpBar value={xp.after.progress} className="flex-1" />
            <span className="tabular text-xs text-subtle">
              {xp.after.into}/{xp.after.need}
            </span>
          </div>
          {leveledUp && <p className="mt-2 text-xs text-subtle">+{xp.gained} XP neste treino</p>}
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Card className="p-3.5">
          <Clock className="mb-1.5 size-4 text-subtle" />
          <Stat label="Duração" value={fmtDuration(activeMs(s) / 1000)} />
        </Card>
        <Card className="p-3.5">
          <Layers className="mb-1.5 size-4 text-subtle" />
          <Stat label="Séries" value={data.sets} hint={`${data.reps} repetições`} />
        </Card>
        <Card className="p-3.5">
          <Dumbbell className="mb-1.5 size-4 text-subtle" />
          <Stat label="Volume" value={fmtNumber(Math.round(data.volume))} unit="kg" />
        </Card>
        <Card className="p-3.5">
          <Flame className="mb-1.5 size-4 text-subtle" />
          <Stat label="Gasto estimado" value={`~${Math.round((s.kcalEstimate ?? 0) + cardioKcal)}`} unit="kcal" hint="estimativa aproximada" />
        </Card>
      </div>

      {records.length > 0 && (
        <Card className="mt-4 border-accent/40 bg-accent-soft p-4">
          <p className="flex items-center gap-2 font-semibold text-accent">
            <Trophy className="size-5" /> {records.length === 1 ? 'Novo recorde pessoal!' : `${records.length} novos recordes pessoais!`}
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {records.map((r, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span className="truncate">{getExercise(r.exerciseId)?.namePt ?? r.exerciseId}</span>
                <span className="tabular shrink-0 text-muted">
                  {r.kind === 'e1rm' ? '1RM est. ' : r.kind === 'weight' ? 'carga ' : 'reps '}
                  {r.previous !== undefined && `${fmtNumber(r.previous)} → `}
                  <b className="text-fg">{fmtNumber(r.value)}</b>
                  {r.kind === 'reps' ? '' : ' kg'}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {settings.gamification && (state.achievements?.length ?? 0) > 0 && (
        <Card className="mt-3 p-4">
          <p className="flex items-center gap-2 font-semibold">
            <Award className="size-5 text-warning" /> Conquista desbloqueada
          </p>
          <p className="mt-1 text-sm text-muted">{state.achievements!.join(' · ')}</p>
        </Card>
      )}

      <Card className="mt-4 p-4">
        <p className="mb-3 text-sm font-semibold">Músculos trabalhados</p>
        <div className="grid items-center gap-4 sm:grid-cols-[1fr_auto]">
          <MuscleMap values={data.values} view="both" className="mx-auto h-64" />
          <ul className="space-y-1.5 text-sm">
            {data.top.map(([m, v]) => (
              <li key={m} className="flex justify-between gap-6">
                <span>{MUSCLES[m].label}</span>
                <span className="tabular text-muted">{fmtNumber(v)} séries</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-3 text-xs text-subtle">Músculos secundários contam como meia série.</p>
      </Card>

      <Card className="mt-4 p-4">
        <p className="mb-2 text-sm font-semibold">Exercícios</p>
        {data.rows.length === 0 ? (
          <p className="text-sm text-muted">Nenhuma série foi marcada como concluída.</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.rows.map((r, i) => (
              <li key={i} className="py-2.5">
                <p className="flex items-center gap-2 font-medium">
                  {r.name} {r.pr && <span className="rounded bg-accent px-1.5 text-[10px] font-bold text-on-accent">PR</span>}
                </p>
                <p className="tabular text-sm text-muted">{r.sets}</p>
              </li>
            ))}
          </ul>
        )}
        {cardioMin > 0 && <p className="mt-3 text-sm text-muted">Cardio: {cardioMin} min registrados.</p>}
      </Card>

      {s.notes && (
        <Card className="mt-4 p-4">
          <p className="mb-1 text-sm font-semibold">Observações</p>
          <p className="whitespace-pre-wrap text-sm text-muted">{s.notes}</p>
        </Card>
      )}

      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <Button size="lg" icon={<Home className="size-5" />} onClick={() => nav('/', { replace: true })}>
          Voltar ao início
        </Button>
        <Button size="lg" variant="secondary" onClick={() => nav('/evolucao?tab=forca', { replace: true })}>
          Ver evolução
        </Button>
      </div>
      <Button variant="ghost" block className="mt-2 text-muted" icon={<Pencil className="size-4" />} onClick={() => nav(`/editar-treino/${s.id}`)}>
        Corrigir séries ou duração
      </Button>
    </div>
  )
}
