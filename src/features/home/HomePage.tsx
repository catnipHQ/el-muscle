import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { BedDouble, Check, ChevronRight, Clock, Footprints, HeartPulse, ListChecks, Play, ShieldAlert, Swords } from 'lucide-react'
import { useState } from 'react'
import { db } from '../../db/db'
import type { Plan, PlanDay } from '../../db/models'
import { useActivePlan, useNow, useProfile, useSettings } from '../../app/hooks'
import { Button, cx } from '../../components/ui'
import { PlayerCard, ProfileButton, useLedger } from '../../components/Level'
import { habitDay } from '../../services/habits'
import type { XpLedger } from '../../services/xp'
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
    <section className="sys-window relative overflow-hidden rounded-[var(--radius-card)]">
      <div className="flex items-center justify-between gap-2 border-b border-xp/20 px-4 py-2">
        <p className="flex items-center gap-2.5">
          <span className="flex size-6 items-center justify-center rounded-[3px] border border-xp/60 bg-xp-soft text-xp shadow-[0_0_10px_-2px_var(--em-xp)]">
            {rest ? <BedDouble className="size-3.5" /> : game ? <span className="font-display text-base font-bold leading-none">!</span> : <Swords className="size-3.5" />}
          </span>
          <span className="sys-label sys-bracket text-[13px]">{game ? 'Missão diária' : 'Treino de hoje'}</span>
        </p>
        {!complete && !rest && (
          <span className="tabular inline-flex items-center gap-1 text-xs text-subtle">
            <Clock className="size-3.5" /> {untilMidnight(now)}
          </span>
        )}
        {complete && <span className="rounded-[3px] border border-success/50 bg-success/10 px-1.5 font-display text-sm font-bold uppercase leading-5 tracking-[0.16em] text-success [text-shadow:0_0_10px_var(--em-success)]">Cumprida</span>}
      </div>

      <div className="p-4">
        <h2 className="font-display text-[1.75rem] font-bold uppercase leading-none tracking-[0.06em]">{rest ? 'Dia de descanso' : day.title}</h2>
        {rest && <p className="mt-1.5 text-sm text-muted">Recuperar também é treino. Uma caminhada leve conta como bônus.</p>}

        <ul className="mt-4 space-y-2.5">
          {goals.map((g) => {
            const ok = g.cur >= g.max
            return (
              <li key={g.label} className="flex items-center gap-3 text-[15px]">
                <span className={cx('flex size-5 shrink-0 items-center justify-center rounded-[3px] border', ok ? 'border-xp bg-xp text-bg shadow-[0_0_10px_-2px_var(--em-xp)]' : 'border-xp/30')}>{ok && <Check className="size-3.5" strokeWidth={3.5} />}</span>
                <span className={cx('flex-1 font-display text-[1.05rem] uppercase tracking-[0.08em]', ok ? 'text-muted line-through decoration-xp/60' : 'text-fg')}>{g.label}</span>
                <span className={cx('tabular font-medium', ok ? 'text-xp' : 'text-muted')}>
                  [{g.cur}/{g.max}]
                </span>
              </li>
            )
          })}
        </ul>

        {game && !complete && (
          <p className="mt-4 text-xs leading-relaxed text-subtle">
            <span className="font-display font-bold tracking-[0.2em] text-danger">AVISO</span> — Recompensa: <span className="font-semibold text-xp">+{XP_RULES.questBonus} XP</span>. Não cumprir não tem penalidade… só a vergonha.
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
            <Button size="lg" className="flex-1" onClick={() => nav(day.cardio.some((c) => c.kind === 'run' || c.kind === 'walk') ? '/corrida' : '/cardio')} icon={<HeartPulse className="size-5" />}>
              Iniciar cardio
            </Button>
          )}
          {!rest && (
            <Link to={`/treinos/dia/${wd}`} className="inline-flex h-13 items-center rounded-xl border border-line bg-surface-2/80 px-4 font-display text-[1.05rem] font-semibold uppercase tracking-[0.1em] text-fg transition hover:border-xp/40">
              Detalhes
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}

/** Atalhos para as três áreas principais. */
function Gates({ ledger }: { ledger: XpLedger }) {
  const today = isoDate()
  const defs = useLiveQuery(() => db.habitDefs.toArray(), [])
  const entry = useLiveQuery(() => db.habits.get(today), [today])
  const hd = defs ? habitDay(entry, defs) : null
  const runToday = useLiveQuery(() => db.cardio.where('date').equals(today).filter((c) => !!c.gps).toArray(), [today])
  const km = (runToday ?? []).reduce((a, c) => a + (c.distanceKm ?? 0), 0)
  const items = [
    { to: '/treinos', icon: Swords, label: 'Treino', info: (ledger.activity.get(today)?.sets ?? 0) + ' séries hoje' },
    { to: '/corrida', icon: Footprints, label: 'Corrida', info: km ? km.toFixed(2).replace('.', ',') + ' km hoje' : 'GPS + mapa' },
    {
      to: '/habitos',
      icon: ListChecks,
      label: 'Hábitos',
      info: hd ? `${hd.goodDone}/${hd.goodTotal} feitos` : '—',
      xp: hd ? hd.gained - hd.lost : 0,
    },
  ]
  return (
    <div className="grid grid-cols-3 gap-2">
      {items.map((it) => (
        <Link key={it.to} to={it.to} className="sys-panel group relative flex flex-col items-start gap-1.5 overflow-hidden rounded-[var(--radius-card)] p-3 transition hover:border-xp/50">
          <span className="flex size-9 items-center justify-center rounded-md border border-arcane/40 bg-arcane-soft text-arcane shadow-[0_0_14px_-6px_var(--em-arcane)]">
            <it.icon className="size-5" />
          </span>
          <span className="font-display text-[1.1rem] font-bold uppercase leading-none tracking-[0.08em]">{it.label}</span>
          <span className="truncate text-[11px] text-subtle">{it.info}</span>
          {'xp' in it && it.xp !== 0 && (
            <span className={cx('tabular absolute right-2 top-2 text-[11px] font-bold', (it.xp ?? 0) > 0 ? 'text-xp' : 'text-danger')}>
              {(it.xp ?? 0) > 0 ? '+' : ''}
              {it.xp} XP
            </span>
          )}
          <ChevronRight className="absolute bottom-2.5 right-2 size-4 text-subtle transition group-hover:translate-x-0.5" />
        </Link>
      ))}
    </div>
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
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 font-display text-[15px] uppercase tracking-[0.14em] text-muted">
          {greeting()}, <span className="text-fg">{firstName}</span> · <span className="capitalize">{WEEKDAYS[wd].long.split('-')[0]}</span>, {formatDateBR(today, { day: '2-digit', month: 'short' })}
        </p>
        <ProfileButton />
      </div>
      {settings.gamification && <PlayerCard name={firstName} />}
      <DailyQuest plan={plan} activity={ledger.activity.get(today)} game={settings.gamification} />
      <Gates ledger={ledger} />
      <WeekCalendar plan={plan} ledger={ledger} />
    </div>
  )
}
