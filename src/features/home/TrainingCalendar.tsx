import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronLeft, ChevronRight, Dumbbell, Flame, HeartPulse, ListChecks, Pencil, Play, Plus, Timer, Trash2, X } from 'lucide-react'
import { db } from '../../db/db'
import type { CardioEntry, Plan, Weekday } from '../../db/models'
import type { CardioIntensity, CardioKind } from '../../data/types'
import { Button, Card, Field, IconButton, Input, Segmented, Select, Sheet, Stepper, cx } from '../../components/ui'
import { useToast } from '../../app/toast'
import { useProfile, useSettings } from '../../app/hooks'
import { WEEKDAYS, addDays, formatDateBR, isoDate, parseIso, weekDates, weekdayOf } from '../../lib/dates'
import { CARDIO, CARDIO_KINDS, INTENSITY_LABEL, cardioKcal } from '../../data/cardio'
import { levelInfo, loadLedger, type XpLedger } from '../../services/xp'
import { logCardio, markDayTrained, startSessionFromDay } from '../../services/sessions'

type DayState = 'done' | 'missed' | 'rest' | 'today' | 'future' | 'idle'

function dayState(iso: string, ledger: XpLedger, plan: Plan, today: string): DayState {
  if (ledger.trainedDays.has(iso)) return 'done'
  if (iso === today) return 'today'
  if (iso > today) return 'future'
  const kind = plan.days[weekdayOf(parseIso(iso))].kind
  if (kind === 'rest' || kind === 'recovery') return 'rest'
  // Antes do primeiro registro não há o que cobrar.
  if (!ledger.firstDay || iso < ledger.firstDay) return 'idle'
  return 'missed'
}

const STATE_LABEL: Record<DayState, string> = {
  done: ', treinado',
  missed: ', não treinado',
  rest: ', descanso',
  today: ', hoje',
  future: '',
  idle: '',
}

function DayDot({ iso, ledger, plan, today, onClick, size = 'md' }: { iso: string; ledger: XpLedger; plan: Plan; today: string; onClick: () => void; size?: 'md' | 'sm' }) {
  const st = dayState(iso, ledger, plan, today)
  const rest = ['rest', 'recovery'].includes(plan.days[weekdayOf(parseIso(iso))].kind)
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${formatDateBR(iso, { weekday: 'long', day: '2-digit', month: 'long' })}${STATE_LABEL[st]}`}
      className={cx(
        'tabular relative flex items-center justify-center rounded-md font-semibold transition active:scale-90',
        size === 'md' ? 'size-10 text-sm' : 'size-9 text-[13px]',
        st === 'done' && 'bg-accent bg-gradient-to-b from-white/15 to-transparent text-on-accent shadow-[0_0_14px_-2px_var(--em-accent)]',
        st === 'today' && 'border border-xp text-fg shadow-[0_0_12px_-3px_var(--em-xp),inset_0_0_10px_-4px_var(--em-xp)]',
        st === 'future' && (rest ? 'text-subtle/60' : 'border border-line text-muted'),
        st === 'rest' && 'text-subtle',
        st === 'idle' && 'bg-surface-2 text-subtle',
        st === 'missed' && 'border border-danger/40 bg-danger/10 text-danger/90',
      )}
    >
      {st === 'done' ? <Check className="size-[18px]" strokeWidth={3} /> : st === 'missed' ? <X className="size-4" strokeWidth={2.5} /> : parseIso(iso).getDate()}
    </button>
  )
}

/** Sequência atual + recorde. */
function StreakBadge({ ledger }: { ledger: XpLedger }) {
  const on = ledger.streak > 0
  return (
    <div className="flex items-center gap-3">
      <span
        className={cx(
          'flex size-12 shrink-0 flex-col items-center justify-center rounded-lg border',
          on ? 'border-warning/50 bg-warning/10 text-warning shadow-[0_0_16px_-6px_var(--em-warning)]' : 'border-line bg-surface-2 text-subtle',
        )}
      >
        <Flame className={cx('size-4', on && 'fill-current')} />
        <span className="tabular font-display text-lg font-bold leading-none">{ledger.streak}</span>
      </span>
      <div className="min-w-0">
        <p className="font-display text-[1.15rem] font-bold uppercase leading-tight tracking-[0.06em]">
          {on ? `${ledger.streak} ${ledger.streak === 1 ? 'dia' : 'dias'} seguidos` : 'Sem sequência'}
        </p>
        <p className="text-xs text-subtle">
          {ledger.bestStreak > 0 ? (
            <>
              Recorde: <span className="tabular text-muted">{ledger.bestStreak} dias</span> · descanso planejado não quebra
            </>
          ) : (
            'Registre um treino ou cardio para começar'
          )}
        </p>
      </div>
    </div>
  )
}

/** Calendário da semana com streak e os dias treinados. Toque em um dia para registrar ou ver o que foi feito. */
export function WeekCalendar({ plan, ledger }: { plan: Plan; ledger: XpLedger }) {
  const [day, setDay] = useState<string | null>(null)
  const [month, setMonth] = useState(false)
  const today = isoDate()
  const week = weekDates()
  const done = week.filter((d) => ledger.trainedDays.has(d)).length
  const settings = useSettings()
  const goal = settings.weeklyGoalSessions ?? plan.days.filter((d) => d.kind === 'strength').length
  const todayDone = ledger.trainedDays.has(today)

  return (
    <Card className="p-4">
      <div className="mb-4 flex items-start justify-between gap-2">
        <StreakBadge ledger={ledger} />
        <button type="button" onClick={() => setMonth(true)} className="-mr-1 inline-flex h-8 shrink-0 items-center gap-0.5 rounded-lg px-2 font-display text-[15px] font-semibold uppercase tracking-[0.1em] text-accent">
          Mês <ChevronRight className="size-4" />
        </button>
      </div>
      <p className="mb-2 flex items-baseline gap-2">
        <span className="sys-label text-[13px]">Semana</span> <span className="tabular text-sm text-muted">{done}/{goal} dias</span>
      </p>
      <div className="grid grid-cols-7 gap-1">
        {week.map((iso, i) => (
          <div key={iso} className="flex flex-col items-center gap-1.5">
            <span className={cx('font-display text-[13px] tracking-wider', iso === today ? 'font-bold text-xp' : 'text-subtle')}>{WEEKDAYS[i].letter}</span>
            <DayDot iso={iso} ledger={ledger} plan={plan} today={today} onClick={() => setDay(iso)} />
          </div>
        ))}
      </div>
      <Button variant={todayDone ? 'secondary' : 'primary'} className="mt-4 w-full" icon={todayDone ? <Plus className="size-4" /> : <Check className="size-4" strokeWidth={3} />} onClick={() => setDay(today)}>
        {todayDone ? 'Ver / adicionar ao dia de hoje' : 'Registrar treino ou cardio de hoje'}
      </Button>
      <MonthSheet open={month} onClose={() => setMonth(false)} plan={plan} ledger={ledger} onPick={setDay} />
      <DaySheet iso={day} onClose={() => setDay(null)} plan={plan} ledger={ledger} />
    </Card>
  )
}

function Legend() {
  const item = (cls: string, label: string, icon?: ReactNode) => (
    <span className="inline-flex items-center gap-1.5">
      <span className={cx('flex size-4 items-center justify-center rounded-[4px]', cls)}>{icon}</span>
      {label}
    </span>
  )
  return (
    <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-subtle">
      {item('bg-accent text-on-accent', 'Treinou', <Check className="size-3" strokeWidth={3} />)}
      {item('border border-danger/40 bg-danger/10 text-danger', 'Não treinou', <X className="size-3" strokeWidth={3} />)}
      {item('border border-line', 'Descanso / futuro')}
    </div>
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
  const days = cells.filter((c): c is string => !!c)
  const count = days.filter((c) => ledger.trainedDays.has(c)).length
  const missed = days.filter((c) => dayState(c, ledger, plan, today) === 'missed').length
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
            <span className="text-accent">{count}</span> {count === 1 ? 'dia treinado' : 'dias treinados'} · <span className="text-danger">{missed}</span> {missed === 1 ? 'perdido' : 'perdidos'}
          </p>
        </div>
        <IconButton label="Próximo mês" onClick={() => setOffset((o) => o + 1)} disabled={offset >= 0} className="-mr-2 disabled:opacity-30">
          <ChevronRight className="size-5" />
        </IconButton>
      </div>
      <div className="grid grid-cols-7 justify-items-center gap-y-2">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="text-xs text-subtle">
            {w.letter}
          </span>
        ))}
        {cells.map((iso, i) => (iso ? <DayDot key={iso} iso={iso} ledger={ledger} plan={plan} today={today} size="sm" onClick={() => onPick(iso)} /> : <span key={`e${i}`} />))}
      </div>
      <Legend />
      <p className="mt-3 text-center text-xs text-subtle">Toque em um dia para registrar ou ver o que foi feito.</p>
    </Sheet>
  )
}

type LogType = 'strength' | 'cardio'

function DaySheet({ iso, onClose, plan, ledger }: { iso: string | null; onClose: () => void; plan: Plan; ledger: XpLedger }) {
  const nav = useNavigate()
  const toast = useToast()
  const settings = useSettings()
  const profile = useProfile()
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [editCardio, setEditCardio] = useState<CardioEntry | null>(null)
  const [type, setType] = useState<LogType>('strength')
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<CardioKind>('walk')
  const [minutes, setMinutes] = useState(30)
  const [intensity, setIntensity] = useState<CardioIntensity>('moderada')

  const wd = iso ? (weekdayOf(parseIso(iso)) as Weekday) : 0
  const planned = plan.days[wd]

  // Ao abrir um dia, pré-preenche com o que o plano previa.
  useEffect(() => {
    if (!iso) return
    setAdding(false)
    setEditCardio(null)
    const p = plan.days[weekdayOf(parseIso(iso))]
    const isCardio = p.kind !== 'strength' && p.cardio.length > 0
    setType(isCardio ? 'cardio' : 'strength')
    setTitle(p.kind === 'strength' ? p.title : '')
    if (p.cardio[0]) {
      setKind(p.cardio[0].kind)
      setMinutes(p.cardio[0].minutes)
      setIntensity(p.cardio[0].intensity)
    }
  }, [iso, plan])

  const data = useLiveQuery(async () => {
    if (!iso) return null
    const [sessions, cardio] = await Promise.all([db.sessions.where('date').equals(iso).filter((s) => s.status === 'completed').toArray(), db.cardio.where('date').equals(iso).toArray()])
    return { sessions, cardio }
  }, [iso])
  if (!iso) return null
  const today = isoDate()
  const done = ledger.trainedDays.has(iso)
  const showForm = iso <= today && (!done || adding)

  const save = async () => {
    setBusy(true)
    const before = levelInfo((await loadLedger()).total)
    if (editCardio) {
      await db.cardio.update(editCardio.id, { kind, intensity, minutes, kcalEstimate: cardioKcal(kind, intensity, profile?.weightKg ?? 75, minutes) })
    } else if (type === 'strength') {
      await markDayTrained(iso, title.trim() || 'Musculação', wd, plan.id)
    } else {
      await logCardio({
        date: iso,
        startedAt: new Date(`${iso}T12:00:00`).getTime(),
        kind,
        intensity,
        minutes,
        kcalEstimate: cardioKcal(kind, intensity, profile?.weightKg ?? 75, minutes),
      })
    }
    const afterLedger = await loadLedger()
    const after = levelInfo(afterLedger.total)
    setBusy(false)
    setAdding(false)
    const what = editCardio ? 'Cardio atualizado' : type === 'strength' ? 'Treino registrado' : 'Cardio registrado'
    setEditCardio(null)
    const gained = afterLedger.total - before.total
    if (settings.gamification && gained !== 0) toast(after.level > before.level ? `Subiu para o nível ${after.level}!` : `${what} · ${gained > 0 ? '+' : ''}${gained} XP`, 'success')
    else toast(what, 'success')
  }

  const remove = async (what: 'session' | 'cardio', id: string) => {
    if (what === 'session') await db.sessions.delete(id)
    else await db.cardio.delete(id)
    toast('Registro removido')
  }

  const items = data ? data.sessions.length + data.cardio.length : 0

  return (
    <Sheet open onClose={onClose} title={formatDateBR(iso, { weekday: 'long', day: '2-digit', month: 'short' })}>
      <p className="text-sm text-muted">
        Plano do dia: <span className="text-fg">{planned.kind === 'rest' ? 'Descanso' : planned.title}</span>
      </p>

      {data && items > 0 && (
        <ul className="mt-4 space-y-2">
          {data.sessions.map((s) => (
            <li key={s.id} className="flex items-center gap-3 rounded-xl bg-surface-2 py-1.5 pl-3 pr-1.5 text-sm">
              <Dumbbell className="size-4 shrink-0 text-accent" />
              <span className="min-w-0 flex-1 truncate">{s.title}</span>
              <span className="shrink-0 text-xs text-subtle">{s.quick ? 'registrado' : `${s.exercises.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0)} séries`}</span>
              <IconButton label={`Editar ${s.title}`} onClick={() => nav(`/editar-treino/${s.id}`)} className="size-8 text-subtle hover:text-fg">
                <Pencil className="size-4" />
              </IconButton>
              {s.quick && (
                <IconButton label={`Remover ${s.title}`} onClick={() => remove('session', s.id)} className="size-8 text-subtle hover:text-danger">
                  <Trash2 className="size-4" />
                </IconButton>
              )}
            </li>
          ))}
          {data.cardio.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-xl bg-surface-2 py-1.5 pl-3 pr-1.5 text-sm">
              <HeartPulse className="size-4 shrink-0 text-info" />
              <span className="min-w-0 flex-1 truncate">{c.title || CARDIO[c.kind].label}</span>
              <span className="shrink-0 text-xs text-subtle">
                {c.minutes} min{c.distanceKm ? ` · ${c.distanceKm.toFixed(1).replace('.', ',')} km` : ''}
              </span>
              {!c.gps && !c.sessionId ? (
                <>
                  <IconButton
                    label={`Editar ${CARDIO[c.kind].label}`}
                    onClick={() => {
                      setEditCardio(c)
                      setType('cardio')
                      setKind(c.kind)
                      setMinutes(c.minutes)
                      setIntensity(c.intensity)
                      setAdding(true)
                    }}
                    className="size-8 text-subtle hover:text-fg"
                  >
                    <Pencil className="size-4" />
                  </IconButton>
                  <IconButton label={`Remover ${CARDIO[c.kind].label}`} onClick={() => remove('cardio', c.id)} className="size-8 text-subtle hover:text-danger">
                    <Trash2 className="size-4" />
                  </IconButton>
                </>
              ) : (
                <span className="w-2" />
              )}
            </li>
          ))}
        </ul>
      )}

      {iso > today ? (
        <p className="mt-5 text-center text-sm text-subtle">Esse dia ainda não chegou.</p>
      ) : showForm ? (
        <div className="mt-5 space-y-4 rounded-2xl border border-line p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="sys-label text-[13px]">{editCardio ? 'Editar cardio' : done ? 'Adicionar atividade' : 'Registrar o que você fez'}</p>
            {(editCardio || (done && adding)) && (
              <button type="button" onClick={() => (setEditCardio(null), setAdding(false))} className="text-xs font-medium text-muted">
                Cancelar
              </button>
            )}
          </div>
          {!editCardio && (
            <Segmented<LogType>
              value={type}
              onChange={setType}
              options={[
                { value: 'strength', label: 'Musculação' },
                { value: 'cardio', label: 'Cardio' },
              ]}
            />
          )}
          {type === 'strength' ? (
            <Field label="Treino" hint="Ex.: Peito e tríceps, Pernas, Full body">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Musculação" maxLength={60} />
            </Field>
          ) : (
            <>
              <Field label="Modalidade">
                <Select value={kind} onChange={(e) => setKind(e.target.value as CardioKind)}>
                  {CARDIO_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {CARDIO[k].label}
                    </option>
                  ))}
                </Select>
              </Field>
              <div>
                <span className="mb-1.5 block text-sm font-medium text-fg">Duração</span>
                <Stepper value={minutes} onChange={setMinutes} step={1} min={1} max={600} decimals={0} suffix="min" label="minutos" />
              </div>
              <div className="pt-2">
                <span className="mb-1.5 block text-sm font-medium text-fg">Intensidade</span>
                <Segmented<CardioIntensity> value={intensity} onChange={setIntensity} options={(['leve', 'moderada', 'vigorosa'] as const).map((v) => ({ value: v, label: INTENSITY_LABEL[v] }))} />
              </div>
            </>
          )}
          <Button size="lg" className="w-full" loading={busy} icon={<Check className="size-5" strokeWidth={3} />} onClick={save}>
            Salvar
          </Button>
          {iso < today && type === 'strength' && !editCardio && (
            <Button variant="secondary" className="w-full" icon={<ListChecks className="size-4" />} onClick={() => nav(`/editar-treino/novo?data=${iso}${planned.kind === 'strength' ? '&plano=1' : ''}`)}>
              Registrar séries, carga e reps
            </Button>
          )}
          {iso === today && !editCardio && (
            <div className="grid grid-cols-2 gap-2">
              {planned.kind === 'strength' && (
                <Button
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
              <Button variant="secondary" icon={<Timer className="size-4" />} onClick={() => nav('/cardio')} className={planned.kind === 'strength' ? '' : 'col-span-2'}>
                Cronômetro
              </Button>
            </div>
          )}
          {settings.gamification && type === 'strength' && <p className="text-center text-xs text-subtle">Registrar as séries no treino rende mais XP do que só marcar o dia.</p>}
        </div>
      ) : (
        <Button variant="secondary" className="mt-5 w-full" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
          Adicionar outra atividade
        </Button>
      )}
    </Sheet>
  )
}
