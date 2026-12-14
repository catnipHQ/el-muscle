import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { BedDouble, Check, Clock, HeartPulse, Play, ShieldAlert, Swords } from 'lucide-react'
import { useState } from 'react'
import { db } from '../../db/db'
import type { Plan, PlanDay } from '../../db/models'
import { useActivePlan, useNow, useProfile, useSettings } from '../../app/hooks'
import { Button, cx } from '../../components/ui'
import { PlayerCard, useLedger } from '../../components/Level'
import { WEEKDAYS, formatDateBR, isoDate, weekdayOf } from '../../lib/dates'
import { CARDIO } from '../../data/cardio'
import { readinessFrom } from '../../engine/recovery'
import { applyWeekModifiers } from '../../engine/progression'
import { startSessionFromDay } from '../../services/sessions'
import { QUEST_CARDIO_MIN, XP_RULES, questDone, type DayActivity } from '../../services/xp'
import { WeekCalendar } from './TrainingCalendar'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

function untilMidnight(now: number) {
  const d = new Date(now)
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime()
  const s = Math.max(0, Math.floor((end - now) / 1000))
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`
}

interface Goal {
  label: string
  cur: number
  max: number
}

function goalsFor(day: PlanDay, a: DayActivity | undefined): Goal[] {
  const sets = day.exercises.reduce((s, e) => s + e.sets, 0)
  const cardioTarget = day.cardio.reduce((s, c) => s + c.minutes, 0)
  const g: Goal[] = []
  if (day.kind === 'strength') {
    g.push({ label: 'Concluir o treino', cur: Math.min(1, a?.sessions ?? 0), max: 1 })
    if (sets) g.push({ label: 'Séries', cur: Math.min(sets, a?.sets ?? 0), max: sets })
  }
  if (cardioTarget) g.push({ label: day.cardio.length === 1 ? CARDIO[day.cardio[0].kind].label : 'Cardio', cur: Math.min(cardioTarget, Math.round(a?.cardioMin ?? 0)), max: cardioTarget })
  if (!g.length) g.push({ label: 'Movimento leve (opcional)', cur: Math.min(QUEST_CARDIO_MIN, Math.round(a?.cardioMin ?? 0)), max: QUEST_CARDIO_MIN })
  return g
}

function DailyQuest({ plan, activity, game }: { plan: Plan; activity: DayActivity | undefined; game: boolean }) {
  const nav = useNavigate()
  const now = useNow(1000)
  const [starting, setStarting] = useState(false)
  const settings = useSettings()
  const today = isoDate()
  const habit = useLiveQuery(() => db.habits.get(today), [today])
  const wd = weekdayOf()
  const day = applyWeekModifiers(plan.days[wd], plan)
  const rest = day.kind === 'rest' || day.kind === 'recovery'
  const complete = questDone(day.kind, activity)
  const goals = goalsFor(day, activity)
  const readiness = settings.habits ? readinessFrom(habit) : readinessFrom(undefined)

  const start = async (lighter = false) => {
    setStarting(true)
    await startSessionFromDay(plan, wd, { lighter })
    nav('/treino-ativo')
  }

  return (
    <section className={cx('relative overflow-hidden rounded-[var(--radius-card)] bg-surface', complete ? 'glow-xp' : 'border border-line')}>
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-xp">
          {rest ? <BedDouble className="size-4" /> : <Swords className="size-4" />}
          {game ? 'Missão diária' : 'Treino de hoje'}
        </p>
        {!complete && !rest && (
          <span className="tabular inline-flex items-center gap-1 text-xs text-subtle">
            <Clock className="size-3.5" /> {untilMidnight(now)}
          </span>
        )}
        {complete && <span className="text-xs font-semibold uppercase tracking-wider text-xp">Cumprida</span>}
      </div>

      <div className="p-4">
        <h2 className="font-display text-[1.75rem] font-bold uppercase leading-none tracking-wide">{rest ? 'Dia de descanso' : day.title}</h2>
        {rest && <p className="mt-1.5 text-sm text-muted">Recuperar também é treino. Uma caminhada leve conta como bônus.</p>}

        <ul className="mt-4 space-y-2.5">
          {goals.map((g) => {
            const ok = g.cur >= g.max
            return (
              <li key={g.label} className="flex items-center gap-3 text-[15px]">
                <span className={cx('flex size-5 shrink-0 items-center justify-center rounded-md border', ok ? 'border-xp bg-xp text-bg' : 'border-line')}>{ok && <Check className="size-3.5" strokeWidth={3.5} />}</span>
                <span className={cx('flex-1 uppercase tracking-wide', ok ? 'text-muted line-through decoration-xp/60' : 'text-fg')}>{g.label}</span>
                <span className={cx('tabular font-medium', ok ? 'text-xp' : 'text-muted')}>
                  [{g.cur}/{g.max}]
                </span>
              </li>
            )
          })}
        </ul>

        {game && !complete && (
          <p className="mt-4 text-xs leading-relaxed text-subtle">
            <span className="font-semibold text-warning">AVISO</span> — Recompensa: <span className="font-semibold text-xp">+{XP_RULES.questBonus} XP</span>. Não cumprir não tem penalidade… só a vergonha.
          </p>
        )}

        {!complete && day.kind === 'strength' && readiness.suggestLighter && (
          <button type="button" onClick={() => start(true)} className="mt-3 flex items-center gap-2 text-sm text-warning">
            <ShieldAlert className="size-4" /> Prontidão baixa — fazer versão mais leve
          </button>
        )}

        <div className="mt-4 flex gap-2">
          {day.kind === 'strength' && (
            <Button size="lg" className="flex-1" onClick={() => start()} loading={starting} icon={<Play className="size-5 fill-current" />}>
              {complete ? 'Treinar de novo' : game ? 'Iniciar missão' : 'Iniciar treino'}
            </Button>
          )}
          {day.kind !== 'strength' && day.cardio.length > 0 && !complete && (
            <Button size="lg" className="flex-1" onClick={() => nav('/cardio')} icon={<HeartPulse className="size-5" />}>
              Iniciar cardio
            </Button>
          )}
          {!rest && (
            <Link to={`/treinos/dia/${wd}`} className="inline-flex h-13 items-center rounded-2xl border border-line bg-surface-2 px-4 text-sm font-medium text-fg">
              Detalhes
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}

export function HomePage() {
  const profile = useProfile()
  const plan = useActivePlan()
  const settings = useSettings()
  const ledger = useLedger()
  const today = isoDate()

  if (!profile || !plan || !ledger) return null
  const firstName = profile.name.split(' ')[0]
  const wd = weekdayOf()

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <p className="text-sm text-muted">
        {greeting()}, {firstName} · <span className="capitalize">{WEEKDAYS[wd].long.split('-')[0]}</span>, {formatDateBR(today, { day: '2-digit', month: 'short' })}
      </p>
      {settings.gamification && <PlayerCard name={firstName} />}
      <DailyQuest plan={plan} activity={ledger.activity.get(today)} game={settings.gamification} />
      <WeekCalendar plan={plan} ledger={ledger} />
    </div>
  )
}
