import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, BedDouble, Clock, Flame, HeartPulse, Moon, Play, Ruler, Trophy, Zap, Footprints } from 'lucide-react'
import { useState } from 'react'
import { db } from '../../db/db'
import { useActivePlan, useProfile, useSettings } from '../../app/hooks'
import { Badge, Button, Card, Ring, SectionTitle, Stat, cx } from '../../components/ui'
import { MuscleMap } from '../../components/MuscleMap'
import { WEEKDAYS, isoDate, weekDates, weekdayOf, formatDateBR } from '../../lib/dates'
import { fmtMinutes, fmtNumber } from '../../lib/format'
import { getExercise } from '../../data/exercises'
import { CARDIO } from '../../data/cardio'
import { MUSCLES } from '../../data/muscles'
import { estimateRecovery, readinessFrom } from '../../engine/recovery'
import { cycleInfo } from '../../engine/progression'
import { startSessionFromDay } from '../../services/sessions'
import type { PlanDay } from '../../db/models'
import { HabitsQuick } from '../habits/HabitsPanel'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

function DaySummary({ day }: { day: PlanDay }) {
  const sets = day.exercises.reduce((s, e) => s + e.sets, 0)
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
      {day.exercises.length > 0 && (
        <span>
          {day.exercises.length} exercícios · {sets} séries
        </span>
      )}
      {day.cardio.map((c) => (
        <span key={c.uid}>
          {CARDIO[c.kind].label} {c.minutes} min
        </span>
      ))}
      <span className="inline-flex items-center gap-1">
        <Clock className="size-3.5" /> ~{day.estimatedMin} min
      </span>
    </div>
  )
}

export function HomePage() {
  const profile = useProfile()
  const plan = useActivePlan()
  const settings = useSettings()
  const nav = useNavigate()
  const [starting, setStarting] = useState(false)
  const today = isoDate()
  const wd = weekdayOf()
  const week = weekDates()

  const data = useLiveQuery(async () => {
    const since = Date.now() - 14 * 86400000
    const [sessions, cardio, records, body, habit] = await Promise.all([
      db.sessions.where('startedAt').above(since).toArray(),
      db.cardio.where('date').aboveOrEqual(week[0]).toArray(),
      db.records.orderBy('date').reverse().limit(30).toArray(),
      db.body.orderBy('date').toArray(),
      db.habits.get(today),
    ])
    return { sessions, cardio, records, body, habit }
  }, [today])

  if (!profile || !plan || !data) return null
  const day = plan.days[wd]
  const doneThisWeek = data.sessions.filter((s) => s.status === 'completed' && s.date >= week[0])
  const doneToday = doneThisWeek.some((s) => s.date === today)
  const plannedStrength = plan.days.filter((d) => d.kind === 'strength').length
  const goal = settings.weeklyGoalSessions ?? plannedStrength
  const cardioMin = data.cardio.reduce((s, c) => s + c.minutes, 0) + 0
  const cardioTarget = plan.days.reduce((s, d) => s + d.cardio.reduce((a, c) => a + c.minutes, 0), 0)
  const readiness = settings.habits ? readinessFrom(data.habit) : readinessFrom(undefined)
  const recovery = estimateRecovery(data.sessions)
  const fatigued = Object.values(recovery)
    .filter((r) => r.percent < 60 && MUSCLES[r.muscle].size !== 'small')
    .map((r) => MUSCLES[r.muscle].label.toLowerCase())
  const cyc = cycleInfo(plan)
  const nextIdx = [1, 2, 3, 4, 5, 6, 7].map((i) => (wd + i) % 7).find((i) => plan.days[i].kind === 'strength' || plan.days[i].kind === 'cardio')
  const next = nextIdx !== undefined ? plan.days[nextIdx] : undefined
  const recentPrs = data.records.filter((r) => r.kind !== 'volume').slice(0, 3)
  const weights = data.body.filter((b) => b.weightKg)
  const waists = data.body.filter((b) => b.waistCm)
  const trend = (arr: { date: string; v: number }[]) => {
    if (arr.length < 2) return null
    const last = arr.slice(-3)
    const first = arr.filter((x) => x.date >= isoDate(new Date(Date.now() - 35 * 86400000))).slice(0, 3)
    const avg = (a: typeof arr) => a.reduce((s, x) => s + x.v, 0) / a.length
    return first.length ? avg(last) - avg(first) : null
  }
  const wTrend = trend(weights.map((b) => ({ date: b.date, v: b.weightKg! })))
  const waistTrend = trend(waists.map((b) => ({ date: b.date, v: b.waistCm! })))

  const start = async () => {
    setStarting(true)
    await startSessionFromDay(plan, wd, { lighter: false })
    nav('/treino-ativo')
  }

  const firstName = profile.name.split(' ')[0]
  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">
            {greeting()}, {firstName}
          </p>
          <h1 className="mt-0.5 font-display text-[2.1rem] font-bold uppercase leading-none tracking-wide">
            {WEEKDAYS[wd].long.split('-')[0]}
            <span className="ml-2 text-lg font-semibold text-subtle">{formatDateBR(today, { day: '2-digit', month: 'long' })}</span>
          </h1>
        </div>
        <Badge tone={cyc.isDeload ? 'info' : 'neutral'}>
          Semana {cyc.week}/{cyc.totalWeeks}
          {cyc.isDeload && ' · deload'}
        </Badge>
      </header>

      {/* Treino do dia */}
      <Card className="relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-accent/10 blur-2xl" />
        <div className="relative grid gap-5 sm:grid-cols-[1fr_170px]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
              {day.kind === 'strength' ? <Zap className="size-4" /> : day.kind === 'cardio' ? <HeartPulse className="size-4" /> : <BedDouble className="size-4" />}
              Treino de hoje {day.code && `· ${day.code}`}
            </div>
            <h2 className="mt-1.5 font-display text-3xl font-bold uppercase leading-none tracking-wide">{day.title}</h2>
            <div className="mt-3">
              {day.kind === 'rest' ? (
                <p className="text-sm text-muted">Dia de descanso planejado. A recuperação faz parte da evolução — uma caminhada leve é opcional.</p>
              ) : (
                <DaySummary day={day} />
              )}
            </div>
            {day.muscles.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {day.muscles.slice(0, 6).map((m) => (
                  <Badge key={m}>{MUSCLES[m].label}</Badge>
                ))}
              </div>
            )}
            {readiness.suggestLighter && day.kind === 'strength' && !doneToday && (
              <div className="mt-4 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm">
                <p className="font-medium text-warning">Prontidão baixa hoje</p>
                <p className="mt-0.5 text-muted">{readiness.tips[0]}</p>
                <button
                  type="button"
                  className="mt-2 text-sm font-semibold text-fg underline underline-offset-4"
                  onClick={async () => {
                    await startSessionFromDay(plan, wd, { lighter: true })
                    nav('/treino-ativo')
                  }}
                >
                  Iniciar versão mais leve
                </button>
              </div>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              {day.kind === 'strength' && (
                <Button size="lg" onClick={start} loading={starting} icon={<Play className="size-5 fill-current" />}>
                  {doneToday ? 'Treinar novamente' : 'Iniciar treino'}
                </Button>
              )}
              {day.kind !== 'strength' && day.cardio.length > 0 && (
                <Button size="lg" onClick={() => nav('/cardio')} icon={<HeartPulse className="size-5" />}>
                  Iniciar cardio
                </Button>
              )}
              <Button size="lg" variant="secondary" onClick={() => nav(`/treinos/dia/${wd}`)}>
                Ver detalhes
              </Button>
            </div>
          </div>
          {day.muscles.length > 0 && <MuscleMap primary={day.muscles} className="hidden h-52 sm:flex" />}
        </div>
      </Card>

      {/* Progresso semanal */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <SectionTitle>Semana</SectionTitle>
          <div className="flex items-center gap-5">
            <Ring value={doneThisWeek.length / Math.max(1, goal)} size={76} stroke={7}>
              <span className="tabular font-display text-2xl font-bold">
                {doneThisWeek.length}
                <span className="text-sm text-subtle">/{goal}</span>
              </span>
            </Ring>
            <div className="grid flex-1 grid-cols-2 gap-3">
              <Stat label="Treinos" value={doneThisWeek.length} hint={`meta ${goal}`} />
              <Stat label="Cardio" value={fmtMinutes(cardioMin)} hint={cardioTarget ? `plano ${cardioTarget} min` : undefined} />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-7 gap-1.5">
            {week.map((iso, i) => {
              const d = plan.days[i]
              const done = data.sessions.some((s) => s.status === 'completed' && s.date === iso) || data.cardio.some((c) => c.date === iso)
              const isToday = iso === today
              return (
                <Link key={iso} to={`/treinos/dia/${i}`} className="flex flex-col items-center gap-1.5">
                  <span className={cx('text-[11px]', isToday ? 'font-semibold text-fg' : 'text-subtle')}>{WEEKDAYS[i].letter}</span>
                  <span
                    className={cx(
                      'flex size-8 items-center justify-center rounded-full text-[10px] font-semibold',
                      done ? 'bg-accent text-on-accent' : d.kind === 'rest' ? 'bg-surface-2 text-subtle' : 'border border-line text-muted',
                      isToday && !done && 'ring-2 ring-accent',
                    )}
                    title={d.title}
                  >
                    {done ? '✓' : d.kind === 'rest' ? '–' : d.kind === 'strength' ? shortCode(d.code) : d.kind === 'cardio' ? <HeartPulse className="size-3.5" aria-label="cardio" /> : 'R'}
                  </span>
                </Link>
              )
            })}
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle action={<Link to="/evolucao" className="text-sm text-accent">Ver evolução</Link>}>Corpo</SectionTitle>
          {weights.length === 0 && waists.length === 0 ? (
            <div className="text-sm text-muted">
              Registre peso e cintura para acompanhar tendências — não apenas o número da balança.
              <div className="mt-3">
                <Button size="sm" variant="secondary" icon={<Ruler className="size-4" />} onClick={() => nav('/evolucao?tab=corpo&novo=1')}>
                  Registrar medidas
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              {weights.length > 0 && (
                <Stat
                  label="Peso"
                  value={fmtNumber(weights[weights.length - 1].weightKg!)}
                  unit="kg"
                  hint={wTrend !== null ? `${wTrend > 0 ? '+' : ''}${fmtNumber(wTrend)} kg em ~5 semanas` : 'tendência após mais registros'}
                />
              )}
              {waists.length > 0 && (
                <Stat
                  label="Cintura"
                  value={fmtNumber(waists[waists.length - 1].waistCm!)}
                  unit="cm"
                  hint={waistTrend !== null ? `${waistTrend > 0 ? '+' : ''}${fmtNumber(waistTrend)} cm em ~5 semanas` : undefined}
                />
              )}
            </div>
          )}
          {recentPrs.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-subtle">
                <Trophy className="size-3.5 text-accent" /> Últimos recordes
              </p>
              <ul className="space-y-1.5">
                {recentPrs.map((r) => (
                  <li key={r.id} className="flex justify-between gap-3 text-sm">
                    <span className="truncate text-muted">{getExercise(r.exerciseId)?.namePt ?? r.exerciseId}</span>
                    <span className="tabular shrink-0 font-medium">
                      {r.kind === 'reps' ? `${r.value} reps` : r.kind === 'e1rm' ? `${fmtNumber(r.value)} kg (1RM est.)` : `${fmtNumber(r.value)} kg`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>

      {/* Hábitos e recuperação */}
      <div className="grid gap-4 md:grid-cols-2">
        {settings.habits && <HabitsQuick date={today} />}
        <Card className="p-5">
          <SectionTitle>Recuperação</SectionTitle>
          <ul className="space-y-3 text-sm">
            {readiness.level !== 'sem_dados' && (
              <li className="flex gap-3">
                <Moon className="size-5 shrink-0 text-accent" />
                <span className="text-muted">
                  Prontidão <span className="font-medium text-fg">{readiness.level}</span> ({readiness.score}/100). {readiness.tips[0] ?? 'Siga o plano normalmente.'}
                </span>
              </li>
            )}
            {fatigued.length > 0 ? (
              <li className="flex gap-3">
                <Flame className="size-5 shrink-0 text-warning" />
                <span className="text-muted">
                  Treinados recentemente (estimativa): <span className="text-fg">{fatigued.slice(0, 4).join(', ')}</span>. Evite volume pesado nesses grupos nas próximas 24–48 h.
                </span>
              </li>
            ) : (
              <li className="flex gap-3">
                <Flame className="size-5 shrink-0 text-success" />
                <span className="text-muted">Nenhum grande grupo muscular com treino intenso nas últimas 48 h.</span>
              </li>
            )}
            <li className="flex gap-3">
              <Footprints className="size-5 shrink-0 text-accent" />
              <span className="text-muted">Caminhadas leves e 7–9 h de sono aceleram a recuperação entre os treinos.</span>
            </li>
          </ul>
          {next && (
            <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
              <div className="min-w-0">
                <p className="text-xs text-subtle">Próximo treino · {WEEKDAYS[next.weekday].long}</p>
                <p className="truncate font-semibold">{next.title}</p>
              </div>
              <Link to={`/treinos/dia/${next.weekday}`} className="flex size-10 items-center justify-center rounded-xl bg-surface-2 text-muted hover:text-fg" aria-label="Ver próximo treino">
                <ArrowRight className="size-5" />
              </Link>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}

function shortCode(code?: string): string {
  if (!code) return 'M'
  if (code.length <= 2) return code
  return ({ Push: 'Ps', Pull: 'Pl', Legs: 'Le' } as Record<string, string>)[code] ?? code.slice(0, 2)
}
