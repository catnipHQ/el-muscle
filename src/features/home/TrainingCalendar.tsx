import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronLeft, ChevronRight, HeartPulse, Play, Undo2 } from 'lucide-react'
import { db } from '../../db/db'
import type { Plan, Weekday } from '../../db/models'
import { Button, Card, IconButton, Sheet, cx } from '../../components/ui'
import { useToast } from '../../app/toast'
import { useSettings } from '../../app/hooks'
import { WEEKDAYS, addDays, formatDateBR, isoDate, parseIso, weekDates, weekdayOf } from '../../lib/dates'
import { CARDIO } from '../../data/cardio'
import { levelInfo, loadLedger, type XpLedger } from '../../services/xp'
import { markDayTrained, startSessionFromDay, unmarkDay } from '../../services/sessions'

const trained = (ledger: XpLedger, iso: string) => {
  const a = ledger.activity.get(iso)
  return !!a && (a.sessions > 0 || a.cardioMin > 0)
}

function DayDot({ iso, ledger, plan, today, onClick, size = 'md' }: { iso: string; ledger: XpLedger; plan: Plan; today: string; onClick: () => void; size?: 'md' | 'sm' }) {
  const done = trained(ledger, iso)
  const kind = plan.days[weekdayOf(parseIso(iso))].kind
  const isToday = iso === today
  const future = iso > today
  const rest = kind === 'rest' || kind === 'recovery'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${formatDateBR(iso, { weekday: 'long', day: '2-digit', month: 'long' })}${done ? ', treinado' : ''}`}
      className={cx(
        'tabular flex items-center justify-center rounded-md font-semibold transition active:scale-90',
        size === 'md' ? 'size-10 text-sm' : 'size-9 text-[13px]',
        done && 'bg-accent bg-gradient-to-b from-white/15 to-transparent text-on-accent shadow-[0_0_14px_-2px_var(--em-accent)]',
        !done && isToday && 'border border-xp text-fg shadow-[0_0_12px_-3px_var(--em-xp),inset_0_0_10px_-4px_var(--em-xp)]',
        !done && !isToday && future && (rest ? 'text-subtle/60' : 'border border-line text-muted'),
        !done && !isToday && !future && (rest ? 'text-subtle' : 'bg-surface-2 text-subtle'),
      )}
    >
      {done ? <Check className="size-[18px]" strokeWidth={3} /> : parseIso(iso).getDate()}
    </button>
  )
}

/** Calendário da semana com os dias treinados marcados. Toque em um dia para marcar/desmarcar. */
export function WeekCalendar({ plan, ledger }: { plan: Plan; ledger: XpLedger }) {
  const [day, setDay] = useState<string | null>(null)
  const [month, setMonth] = useState(false)
  const today = isoDate()
  const week = weekDates()
  const done = week.filter((d) => trained(ledger, d)).length
  const settings = useSettings()
  const goal = settings.weeklyGoalSessions ?? plan.days.filter((d) => d.kind === 'strength').length

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="flex items-baseline gap-2">
          <span className="sys-label text-[13px]">Semana</span> <span className="tabular text-sm text-muted">{done}/{goal} dias</span>
        </p>
        <button type="button" onClick={() => setMonth(true)} className="-mr-1 inline-flex h-8 items-center gap-0.5 rounded-lg px-2 font-display text-[15px] font-semibold uppercase tracking-[0.1em] text-accent">
          Mês <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {week.map((iso, i) => (
          <div key={iso} className="flex flex-col items-center gap-1.5">
            <span className={cx('font-display text-[13px] tracking-wider', iso === today ? 'font-bold text-xp' : 'text-subtle')}>{WEEKDAYS[i].letter}</span>
            <DayDot iso={iso} ledger={ledger} plan={plan} today={today} onClick={() => setDay(iso)} />
          </div>
        ))}
      </div>
      <MonthSheet open={month} onClose={() => setMonth(false)} plan={plan} ledger={ledger} onPick={setDay} />
      <DaySheet iso={day} onClose={() => setDay(null)} plan={plan} ledger={ledger} />
    </Card>
  )
}

function MonthSheet({ open, onClose, plan, ledger, onPick }: { open: boolean; onClose: () => void; plan: Plan; ledger: XpLedger; onPick: (iso: string) => void }) {
  const [offset, setOffset] = useState(0)
  const today = isoDate()
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1)
  const lead = weekdayOf(first)
  const daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const cells = Array.from({ length: lead + daysIn }, (_, i) => (i < lead ? null : isoDate(addDays(first, i - lead))))
  const count = cells.filter((c) => c && trained(ledger, c)).length
  return (
    <Sheet open={open} onClose={onClose} title="Calendário">
      <div className="mb-3 flex items-center justify-between">
        <IconButton label="Mês anterior" onClick={() => setOffset((o) => o - 1)} className="-ml-2">
          <ChevronLeft className="size-5" />
        </IconButton>
        <div className="text-center">
          <p className="font-semibold">
            <span className="capitalize">{first.toLocaleDateString('pt-BR', { month: 'long' })}</span> {first.getFullYear()}
          </p>
          <p className="text-xs text-muted">
            {count} {count === 1 ? 'dia treinado' : 'dias treinados'}
          </p>
        </div>
        <IconButton label="Próximo mês" onClick={() => setOffset((o) => o + 1)} disabled={offset >= 0} className="-mr-2 disabled:opacity-30">
          <ChevronRight className="size-5" />
        </IconButton>
      </div>
      <div className="grid grid-cols-7 gap-y-2 justify-items-center">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="text-xs text-subtle">
            {w.letter}
          </span>
        ))}
        {cells.map((iso, i) => (iso ? <DayDot key={iso} iso={iso} ledger={ledger} plan={plan} today={today} size="sm" onClick={() => onPick(iso)} /> : <span key={`e${i}`} />))}
      </div>
      <p className="mt-4 text-center text-xs text-subtle">Toque em um dia para marcar ou ver o que foi feito.</p>
    </Sheet>
  )
}

function DaySheet({ iso, onClose, plan, ledger }: { iso: string | null; onClose: () => void; plan: Plan; ledger: XpLedger }) {
  const nav = useNavigate()
  const toast = useToast()
  const settings = useSettings()
  const [busy, setBusy] = useState(false)
  const data = useLiveQuery(async () => {
    if (!iso) return null
    const [sessions, cardio] = await Promise.all([db.sessions.where('date').equals(iso).filter((s) => s.status === 'completed').toArray(), db.cardio.where('date').equals(iso).toArray()])
    return { sessions, cardio }
  }, [iso])
  if (!iso) return null
  const wd = weekdayOf(parseIso(iso)) as Weekday
  const planned = plan.days[wd]
  const today = isoDate()
  const done = trained(ledger, iso)
  const hasQuick = !!data?.sessions.some((s) => s.quick)

  const mark = async () => {
    setBusy(true)
    const before = levelInfo((await loadLedger()).total)
    await markDayTrained(iso, planned.kind === 'strength' ? planned.title : 'Treino', wd, plan.id)
    const afterLedger = await loadLedger()
    const after = levelInfo(afterLedger.total)
    setBusy(false)
    if (settings.gamification) {
      toast(after.level > before.level ? `Subiu para o nível ${after.level}!` : `Dia marcado · +${afterLedger.total - before.total} XP`)
    } else toast('Dia marcado como treinado')
    onClose()
  }

  return (
    <Sheet open onClose={onClose} title={formatDateBR(iso, { weekday: 'long', day: '2-digit', month: 'short' })}>
      <p className="text-sm text-muted">
        Plano do dia: <span className="text-fg">{planned.kind === 'rest' ? 'Descanso' : planned.title}</span>
      </p>

      {done && data && (
        <ul className="mt-4 space-y-2">
          {data.sessions.map((s) => (
            <li key={s.id} className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5 text-sm">
              <Check className="size-4 shrink-0 text-accent" />
              <span className="min-w-0 flex-1 truncate">{s.title}</span>
              <span className="shrink-0 text-xs text-subtle">{s.quick ? 'marcado' : `${s.exercises.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0)} séries`}</span>
            </li>
          ))}
          {data.cardio.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5 text-sm">
              <HeartPulse className="size-4 shrink-0 text-info" />
              <span className="min-w-0 flex-1 truncate">{CARDIO[c.kind].label}</span>
              <span className="shrink-0 text-xs text-subtle">{c.minutes} min</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 grid gap-2">
        {iso > today ? (
          <p className="text-center text-sm text-subtle">Esse dia ainda não chegou.</p>
        ) : (
          <>
            {!done && (
              <Button size="lg" loading={busy} icon={<Check className="size-5" strokeWidth={3} />} onClick={mark}>
                Marcar como treinado
              </Button>
            )}
            {iso === today && planned.kind === 'strength' && !done && (
              <Button
                size="lg"
                variant="secondary"
                icon={<Play className="size-4 fill-current" />}
                onClick={async () => {
                  await startSessionFromDay(plan, wd)
                  nav('/treino-ativo')
                }}
              >
                Registrar séries
              </Button>
            )}
            {hasQuick && (
              <Button
                variant="ghost"
                icon={<Undo2 className="size-4" />}
                onClick={async () => {
                  await unmarkDay(iso)
                  toast('Marcação removida')
                  onClose()
                }}
              >
                Desmarcar dia
              </Button>
            )}
          </>
        )}
      </div>
      {!done && iso <= today && settings.gamification && <p className="mt-3 text-center text-xs text-subtle">Registrar as séries no treino rende mais XP do que só marcar o dia.</p>}
    </Sheet>
  )
}
