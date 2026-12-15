import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, Dumbbell, Trophy } from 'lucide-react'
import { db } from '../../db/db'
import type { MuscleId } from '../../data/types'
import { getExercise, timeUnit } from '../../data/exercises'
import { MUSCLES } from '../../data/muscles'
import { useActivePlan } from '../../app/hooks'
import { BarChart, HBars, LineChart, type Point } from '../../components/Charts'
import { Card, EmptyState, SectionTitle, Segmented, Select } from '../../components/ui'
import { historyFromSessions } from '../../services/history'
import { bestE1rm, sessionVolume, suggestNext } from '../../engine/progression'
import { performedVolume } from '../../engine/recovery'
import { weeklyVolume } from '../../engine/volume'
import { addDays, formatDateBR, isoDate, parseIso, startOfWeek } from '../../lib/dates'
import { fmtNumber } from '../../lib/format'

type Metric = 'e1rm' | 'top' | 'volume' | 'reps'

export function StrengthTab({ initialExercise }: { initialExercise?: string }) {
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('completed').toArray(), [])
  const records = useLiveQuery(() => db.records.toArray(), [])
  const plan = useActivePlan()
  const [picked, setPicked] = useState<string | undefined>(initialExercise)
  const [metric, setMetric] = useState<Metric>('e1rm')

  const exercises = useMemo(() => {
    const count = new Map<string, number>()
    for (const s of sessions ?? []) for (const se of s.exercises) if (se.sets.some((x) => x.done)) count.set(se.exerciseId, (count.get(se.exerciseId) ?? 0) + 1)
    return [...count.entries()]
      .map(([id, n]) => ({ id, n, ex: getExercise(id) }))
      .filter((x) => x.ex && x.ex.type !== 'cardio' && x.ex.type !== 'mobility')
      .sort((a, b) => b.n - a.n)
  }, [sessions])

  const current = picked && exercises.some((e) => e.id === picked) ? picked : exercises[0]?.id
  const ex = current ? getExercise(current) : undefined
  const isWeight = ex?.loadType === 'weight'
  const effMetric: Metric = isWeight ? (metric === 'reps' ? 'e1rm' : metric) : 'reps'

  const hist = useMemo(() => (current && sessions ? historyFromSessions(sessions, current, 200) : []), [sessions, current])
  const points: Point[] = useMemo(
    () =>
      [...hist].reverse().map((h) => {
        const done = h.sets.filter((x) => !x.warmup)
        const y =
          effMetric === 'e1rm' ? bestE1rm(done) : effMetric === 'top' ? Math.max(...done.map((x) => x.weightKg)) : effMetric === 'volume' ? sessionVolume(done) : Math.max(...done.map((x) => x.reps))
        return { x: parseIso(h.date).getTime(), y: Math.round(y * 10) / 10 }
      }),
    [hist, effMetric],
  )
  const suggestion = ex && hist.length ? suggestNext(ex, hist, { repMin: hist[0].repMin, repMax: hist[0].repMax, rir: 2 }) : null

  // Séries por músculo na semana atual vs planejado
  const muscleRows = useMemo(() => {
    if (!sessions) return []
    const from = isoDate(startOfWeek())
    const done = performedVolume(sessions.filter((s) => s.date >= from))
    const planned = plan ? weeklyVolume(plan.days) : undefined
    return (Object.keys(MUSCLES) as MuscleId[])
      .filter((m) => (planned?.[m] ?? 0) >= 1 || done[m] >= 1)
      .map((m) => {
        const target = planned ? Math.round(planned[m]) : undefined
        const v = Math.round(done[m] * 10) / 10
        return { label: MUSCLES[m].label, value: v, target, tone: (target && v > target * 1.3 ? 'high' : 'ok') as 'ok' | 'high' }
      })
      .sort((a, b) => (b.target ?? b.value) - (a.target ?? a.value))
  }, [sessions, plan])

  const weeklyTonnage = useMemo(() => {
    const out: { label: string; value: number }[] = []
    const start = startOfWeek()
    for (let i = 7; i >= 0; i--) {
      const ws = addDays(start, -7 * i)
      const from = isoDate(ws)
      const to = isoDate(addDays(ws, 6))
      let v = 0
      for (const s of sessions ?? []) {
        if (s.date < from || s.date > to) continue
        for (const se of s.exercises) if (getExercise(se.exerciseId)?.loadType === 'weight') v += sessionVolume(se.sets.filter((x) => !x.warmup))
      }
      out.push({ label: i === 0 ? 'Atual' : formatDateBR(from, { day: '2-digit', month: '2-digit' }), value: Math.round(v) })
    }
    return out
  }, [sessions])

  if (!sessions || !records) return null
  if (sessions.length === 0)
    return <EmptyState icon={<Dumbbell className="size-6" />} title="Nenhum treino concluído" text="Depois do primeiro treino, aqui aparecem cargas, recordes, volume semanal e sugestões de progressão." />

  const exRecords = records.filter((r) => r.exerciseId === current)
  const recent = [...records].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)

  return (
    <div className="space-y-6">
      <section>
        <SectionTitle>Progresso por exercício</SectionTitle>
        <Card className="p-4">
          <Select value={current} onChange={(e) => setPicked(e.target.value)} aria-label="Exercício">
            {exercises.map((e) => (
              <option key={e.id} value={e.id}>
                {e.ex!.namePt} ({e.n})
              </option>
            ))}
          </Select>
          {isWeight && (
            <Segmented<Metric>
              size="sm"
              className="mt-3"
              value={effMetric}
              onChange={setMetric}
              options={[
                { value: 'e1rm', label: '1RM estimado' },
                { value: 'top', label: 'Carga máx.' },
                { value: 'volume', label: 'Volume' },
              ]}
            />
          )}
          <div className="mt-4">
            {points.length >= 2 ? (
              <LineChart data={points} unit={effMetric === 'reps' ? (ex?.loadType === 'time' ? ` ${timeUnit(ex)}` : ' reps') : ' kg'} formatX={(x) => formatDateBR(isoDate(new Date(x)), { day: '2-digit', month: '2-digit' })} ariaLabel={`Evolução de ${ex?.namePt}`} />
            ) : (
              <p className="py-8 text-center text-sm text-muted">Registre este exercício em mais sessões para ver o gráfico.</p>
            )}
          </div>
          {effMetric === 'e1rm' && <p className="mt-2 text-xs text-subtle">1RM estimado pela fórmula de Epley a partir da melhor série — é uma estimativa, não um teste de carga máxima.</p>}
          {suggestion && suggestion.kind !== 'first_time' && (
            <div className="mt-4 rounded-xl bg-surface-2 p-3 text-sm">
              <p className="font-semibold">Próxima sessão: {suggestion.title}</p>
              <p className="mt-0.5 text-muted">{suggestion.reason}</p>
              {(suggestion.stagnation || suggestion.fatigue) && (
                <p className="mt-2 flex gap-2 text-warning">
                  <AlertTriangle className="size-4 shrink-0" />
                  {suggestion.fatigue ? 'Queda de desempenho recente: considere uma semana de deload.' : 'Progresso estagnado: experimente uma variação, ajuste de repetições ou um deload.'}
                </p>
              )}
            </div>
          )}
          {exRecords.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {exRecords.map((r) => (
                <div key={r.id} className="rounded-xl border border-line p-2.5">
                  <p className="text-[11px] uppercase tracking-wider text-subtle">{r.kind === 'e1rm' ? '1RM est.' : r.kind === 'weight' ? 'Carga máx.' : r.kind === 'volume' ? 'Volume' : 'Reps'}</p>
                  <p className="tabular font-semibold">
                    {fmtNumber(r.value)}
                    {r.kind === 'reps' ? '' : ' kg'}
                  </p>
                  <p className="text-[11px] text-subtle">{formatDateBR(r.date)}</p>
                </div>
              ))}
            </div>
          )}
          {current && (
            <Link to={`/exercicios/${current}`} className="mt-3 inline-block text-sm text-accent">
              Ver detalhes do exercício →
            </Link>
          )}
        </Card>
      </section>

      <section>
        <SectionTitle>Séries por músculo nesta semana</SectionTitle>
        <Card className="p-4">
          {muscleRows.length ? <HBars data={muscleRows} unit="séries" /> : <p className="text-sm text-muted">Nenhuma série nesta semana ainda.</p>}
          <p className="mt-3 text-xs text-subtle">Realizado / planejado. Músculos secundários contam como meia série.</p>
        </Card>
      </section>

      <section>
        <SectionTitle>Volume total por semana</SectionTitle>
        <Card className="p-4">
          <BarChart data={weeklyTonnage} unit=" kg" highlightLast ariaLabel="Volume total levantado por semana (carga × repetições)" />
          <p className="mt-2 text-xs text-subtle">Soma de carga × repetições dos exercícios com peso.</p>
        </Card>
      </section>

      {recent.length > 0 && (
        <section>
          <SectionTitle>Recordes recentes</SectionTitle>
          <Card className="divide-y divide-line">
            {recent.map((r) => (
              <div key={r.id} className="flex items-center gap-3 px-4 py-2.5">
                <Trophy className="size-4 shrink-0 text-accent" />
                <span className="min-w-0 flex-1 truncate text-sm">{getExercise(r.exerciseId)?.namePt ?? r.exerciseId}</span>
                <span className="tabular text-sm text-muted">
                  {r.kind === 'reps' ? `${r.value} reps` : r.kind === 'volume' ? `${fmtNumber(r.value)} kg vol.` : `${fmtNumber(r.weightKg)} kg × ${r.reps}`}
                </span>
                <span className="w-14 text-right text-xs text-subtle">{formatDateBR(r.date)}</span>
              </div>
            ))}
          </Card>
        </section>
      )}
    </div>
  )
}
