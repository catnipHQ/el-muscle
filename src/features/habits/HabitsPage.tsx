import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, Minus, Pencil, Plus, Settings2, Skull, Sparkles, Trash2 } from 'lucide-react'
import { db } from '../../db/db'
import type { HabitDef, HabitKind } from '../../db/models'
import { useToast } from '../../app/toast'
import { Button, ConfirmSheet, Field, IconButton, Input, PageHeader, ProgressBar, SectionTitle, Segmented, Sheet, Stepper, cx } from '../../components/ui'
import { addDays, formatDateBR, isoDate, parseIso } from '../../lib/dates'
import {
  EMOJI_CHOICES,
  HABIT_IDEAS,
  PERFECT_DAY_XP,
  deleteHabitDef,
  ensureHabitDefs,
  goodDone,
  habitDay,
  habitXp,
  markHabit,
  moveHabitDef,
  saveHabitDef,
} from '../../services/habits'
import { HabitsFull } from './HabitsPanel'

export default function HabitsPage() {
  const toast = useToast()
  const [date, setDate] = useState(isoDate())
  const [manage, setManage] = useState(false)
  const [checkin, setCheckin] = useState(false)
  useEffect(() => {
    void ensureHabitDefs()
  }, [])
  const defs = useLiveQuery(async () => (await db.habitDefs.toArray()).sort((a, b) => a.order - b.order), [])
  const entry = useLiveQuery(() => db.habits.get(date), [date])
  const isToday = date === isoDate()
  const marks = entry?.marks ?? {}
  const active = (defs ?? []).filter((d) => !d.archived)
  const good = active.filter((d) => d.kind === 'good')
  const bad = active.filter((d) => d.kind === 'bad')
  const day = habitDay(entry, active)

  const tap = async (def: HabitDef, delta: number) => {
    const before = marks[def.id] ?? 0
    const after = await markHabit(date, def, delta)
    if (after === before) return
    const diff = habitXp(def, after) - habitXp(def, before)
    if (navigator.vibrate) navigator.vibrate(def.kind === 'bad' && delta > 0 ? [40, 40, 40] : 15)
    if (def.kind === 'bad' && delta > 0) toast(`${def.emoji} ${def.name}: ${diff} XP`, 'penalty')
    else if (diff > 0) toast(`${def.emoji} ${def.name}: +${diff} XP`, 'xp')
    // Bônus de dia perfeito
    if (def.kind === 'good' && delta > 0) {
      const next = habitDay({ date, marks: { ...marks, [def.id]: after } }, active)
      if (next.perfect && !day.perfect) toast(`Todos os hábitos bons cumpridos! +${PERFECT_DAY_XP} XP`, 'xp')
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Hábitos"
        subtitle="Hábitos bons dão XP. Os ruins tiram. Tudo personalizável."
        action={
          <Button variant="secondary" size="sm" onClick={() => setManage(true)} icon={<Settings2 className="size-4" />}>
            Editar
          </Button>
        }
      />

      {/* Navegação de data + resumo do dia */}
      <section className="sys-window mb-5 overflow-hidden rounded-[var(--radius-card)]">
        <div className="flex items-center justify-between border-b border-xp/20 px-2 py-1">
          <IconButton label="Dia anterior" onClick={() => setDate(isoDate(addDays(parseIso(date), -1)))}>
            <ChevronLeft className="size-5" />
          </IconButton>
          <p className="sys-label text-[13px]">{isToday ? 'Hoje' : formatDateBR(date, { weekday: 'short', day: '2-digit', month: 'short' })}</p>
          <IconButton label="Próximo dia" onClick={() => setDate(isoDate(addDays(parseIso(date), 1)))} disabled={isToday} className="disabled:opacity-30">
            <ChevronRight className="size-5" />
          </IconButton>
        </div>
        <div className="grid grid-cols-3 divide-x divide-xp/15 py-3 text-center">
          <div>
            <p className="tabular text-glow-xp font-display text-3xl font-bold leading-none text-xp">+{day.gained}</p>
            <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-subtle">Ganho</p>
          </div>
          <div>
            <p className={cx('tabular font-display text-3xl font-bold leading-none', day.lost ? 'text-danger [text-shadow:0_0_14px_var(--em-danger)]' : 'text-subtle')}>−{day.lost}</p>
            <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-subtle">Penalidade</p>
          </div>
          <div>
            <p className={cx('tabular font-display text-3xl font-bold leading-none', day.gained - day.lost >= 0 ? 'text-fg' : 'text-danger')}>
              {day.gained - day.lost >= 0 ? '+' : ''}
              {day.gained - day.lost}
            </p>
            <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-subtle">Saldo XP</p>
          </div>
        </div>
        <div className="px-4 pb-3">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="text-muted">Hábitos bons cumpridos</span>
            <span className={cx('tabular font-semibold', day.perfect ? 'text-success' : 'text-muted')}>
              {day.goodDone}/{day.goodTotal} {day.perfect && `· bônus +${PERFECT_DAY_XP}`}
            </span>
          </div>
          <ProgressBar value={day.goodTotal ? day.goodDone / day.goodTotal : 0} tone={day.perfect ? 'success' : 'accent'} />
        </div>
      </section>

      {!defs ? null : (
        <>
          <SectionTitle>
            <Sparkles className="size-4 text-xp" /> Hábitos bons
          </SectionTitle>
          <ul className="mb-6 space-y-2">
            {good.map((d) => (
              <HabitRow key={d.id} def={d} count={marks[d.id] ?? 0} onTap={(delta) => tap(d, delta)} />
            ))}
            {good.length === 0 && <EmptyLine onAdd={() => setManage(true)} />}
          </ul>

          <SectionTitle>
            <Skull className="size-4 text-danger" /> Hábitos ruins
          </SectionTitle>
          <ul className="mb-6 space-y-2">
            {bad.map((d) => (
              <HabitRow key={d.id} def={d} count={marks[d.id] ?? 0} onTap={(delta) => tap(d, delta)} />
            ))}
            {bad.length === 0 && <EmptyLine onAdd={() => setManage(true)} />}
          </ul>
        </>
      )}

      <HabitHistory defs={active} />

      <section className="sys-panel mt-6 rounded-[var(--radius-card)] p-4">
        <button type="button" onClick={() => setCheckin((o) => !o)} className="flex w-full items-center justify-between gap-3 text-left">
          <div>
            <p className="font-display text-[1.15rem] font-bold uppercase tracking-[0.08em]">Check-in de recuperação</p>
            <p className="text-xs text-subtle">Sono, energia e dor muscular · ajusta a intensidade sugerida · +5 XP</p>
          </div>
          <ChevronDown className={cx('size-5 shrink-0 text-muted transition', checkin && 'rotate-180')} />
        </button>
        {checkin && (
          <div className="animate-fade-up mt-4">
            <HabitsFull date={date} />
          </div>
        )}
      </section>

      <ManageSheet open={manage} onClose={() => setManage(false)} defs={defs ?? []} />
    </div>
  )
}

function EmptyLine({ onAdd }: { onAdd: () => void }) {
  return (
    <li>
      <button type="button" onClick={onAdd} className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-card)] border border-dashed border-line py-4 text-sm text-muted hover:text-fg">
        <Plus className="size-4" /> Adicionar hábito
      </button>
    </li>
  )
}

function HabitRow({ def, count, onTap }: { def: HabitDef; count: number; onTap: (delta: number) => void }) {
  const bad = def.kind === 'bad'
  const done = bad ? count > 0 : goodDone(def, count)
  const xp = habitXp(def, count)
  const info = bad
    ? `−${def.xp} XP ${def.mode === 'count' ? `por ${def.unit ?? 'vez'}` : ''}`
    : def.mode === 'count'
      ? `+${def.xp} XP por ${def.unit ?? 'vez'}${def.target ? ` · meta ${def.target}` : ''}`
      : `+${def.xp} XP`
  return (
    <li
      className={cx(
        'sys-panel flex items-center gap-3 rounded-[var(--radius-card)] p-2.5 pl-3 transition',
        done && !bad && 'border-success/40 shadow-[inset_0_0_24px_-14px_var(--em-success)]',
        done && bad && 'border-danger/45 shadow-[inset_0_0_24px_-12px_var(--em-danger)]',
      )}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-surface-3/70 text-[22px]">{def.emoji}</span>
      <div className="min-w-0 flex-1">
        <p className={cx('truncate font-medium', done && !bad && 'text-success')}>{def.name}</p>
        <p className="truncate text-xs text-subtle">
          {info}
          {xp !== 0 && <span className={cx('ml-1.5 font-semibold', xp > 0 ? 'text-xp' : 'text-danger')}>({xp > 0 ? '+' : ''}{xp})</span>}
        </p>
      </div>
      {def.mode === 'check' ? (
        <button
          type="button"
          aria-pressed={count > 0}
          aria-label={count > 0 ? `Desmarcar ${def.name}` : `Marcar ${def.name}`}
          onClick={() => onTap(count > 0 ? -1 : 1)}
          className={cx(
            'flex size-11 shrink-0 items-center justify-center rounded-lg border-2 transition active:scale-90',
            count > 0 ? (bad ? 'border-danger bg-danger text-white shadow-[0_0_14px_-2px_var(--em-danger)]' : 'border-success bg-success text-bg shadow-[0_0_14px_-2px_var(--em-success)]') : 'border-line bg-surface-2 text-transparent hover:border-xp/50',
          )}
        >
          {bad ? <Skull className="size-5" /> : <Check className="size-5" strokeWidth={3} />}
        </button>
      ) : (
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" aria-label={`Remover ${def.unit ?? 'um'} de ${def.name}`} disabled={count === 0} onClick={() => onTap(-1)} className="flex size-9 items-center justify-center rounded-lg bg-surface-3 text-muted transition active:scale-90 disabled:opacity-30">
            <Minus className="size-4" />
          </button>
          <span className={cx('tabular w-9 text-center font-display text-2xl font-bold', count ? (bad ? 'text-danger' : 'text-fg') : 'text-subtle')}>
            {count}
            {!bad && def.target ? <span className="text-xs text-subtle">/{def.target}</span> : null}
          </span>
          <button
            type="button"
            aria-label={`Adicionar ${def.unit ?? 'um'} de ${def.name}`}
            onClick={() => onTap(1)}
            className={cx('flex size-11 items-center justify-center rounded-lg border transition active:scale-90', bad ? 'border-danger/40 bg-danger/12 text-danger' : 'border-xp/40 bg-xp-soft text-xp')}
          >
            <Plus className="size-5" />
          </button>
        </div>
      )}
    </li>
  )
}

/** Saldo de XP de hábitos nos últimos 14 dias (verde = ganho, vermelho = penalidade). */
function HabitHistory({ defs }: { defs: HabitDef[] }) {
  const since = isoDate(addDays(new Date(), -13))
  const list = useLiveQuery(() => db.habits.where('date').aboveOrEqual(since).toArray(), [since])
  const days = useMemo(() => {
    const out: { date: string; gained: number; lost: number }[] = []
    for (let i = 13; i >= 0; i--) {
      const d = isoDate(addDays(new Date(), -i))
      const s = habitDay(list?.find((h) => h.date === d), defs)
      out.push({ date: d, gained: s.gained, lost: s.lost })
    }
    return out
  }, [list, defs])
  const max = Math.max(10, ...days.map((d) => Math.max(d.gained, d.lost)))
  const net = days.reduce((a, d) => a + d.gained - d.lost, 0)
  return (
    <section>
      <SectionTitle action={<span className={cx('tabular text-sm font-semibold', net >= 0 ? 'text-xp' : 'text-danger')}>{net >= 0 ? '+' : ''}{net} XP</span>}>Últimos 14 dias</SectionTitle>
      <div className="sys-panel rounded-[var(--radius-card)] p-4">
        <div className="flex h-36 items-stretch gap-1" role="img" aria-label="XP ganho e perdido com hábitos nos últimos 14 dias">
          {days.map((d) => (
            <div key={d.date} className="flex min-w-0 flex-1 flex-col">
              <div className="flex flex-1 items-end">
                <div className="w-full rounded-t-[2px] bg-gradient-to-t from-accent to-xp shadow-[0_0_8px_-2px_var(--em-xp)]" style={{ height: `${(d.gained / max) * 100}%` }} />
              </div>
              <div className="h-px bg-line" />
              <div className="flex flex-1 items-start">
                <div className="w-full rounded-b-[2px] bg-danger/80 shadow-[0_0_8px_-2px_var(--em-danger)]" style={{ height: `${(d.lost / max) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-[10px] text-subtle">
          <span>{formatDateBR(days[0].date, { day: '2-digit', month: '2-digit' })}</span>
          <span>hoje</span>
        </div>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- Gerenciar hábitos
type Draft = Omit<HabitDef, 'id' | 'order' | 'createdAt'> & Partial<Pick<HabitDef, 'id' | 'order' | 'createdAt'>>

const blank = (kind: HabitKind): Draft => ({ name: '', emoji: kind === 'good' ? '💧' : '🥤', kind, mode: 'check', xp: kind === 'good' ? 5 : 10 })

function ManageSheet({ open, onClose, defs }: { open: boolean; onClose: () => void; defs: HabitDef[] }) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const [del, setDel] = useState<HabitDef | null>(null)
  const toast = useToast()
  return (
    <>
      <Sheet open={open && !draft} onClose={onClose} title="Seus hábitos" size="lg">
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => setDraft(blank('good'))} icon={<Plus className="size-4" />}>
            Hábito bom
          </Button>
          <Button variant="danger" onClick={() => setDraft(blank('bad'))} icon={<Plus className="size-4" />}>
            Hábito ruim
          </Button>
        </div>
        <ul className="mt-4 divide-y divide-line">
          {defs.map((d, i) => (
            <li key={d.id} className="flex items-center gap-2 py-2">
              <span className="text-xl">{d.emoji}</span>
              <div className="min-w-0 flex-1">
                <p className={cx('truncate text-sm font-medium', d.archived && 'text-subtle line-through')}>{d.name}</p>
                <p className={cx('text-xs', d.kind === 'good' ? 'text-xp' : 'text-danger')}>
                  {d.kind === 'good' ? '+' : '−'}
                  {d.xp} XP {d.mode === 'count' ? `por ${d.unit ?? 'vez'}` : 'por dia'}
                </p>
              </div>
              <IconButton label="Subir" disabled={i === 0} onClick={() => moveHabitDef(defs, d.id, -1)} className="size-9 disabled:opacity-25">
                <ArrowUp className="size-4" />
              </IconButton>
              <IconButton label="Descer" disabled={i === defs.length - 1} onClick={() => moveHabitDef(defs, d.id, 1)} className="size-9 disabled:opacity-25">
                <ArrowDown className="size-4" />
              </IconButton>
              <IconButton label="Editar" onClick={() => setDraft({ ...d })} className="size-9">
                <Pencil className="size-4" />
              </IconButton>
              <IconButton label="Excluir" onClick={() => setDel(d)} className="size-9 hover:text-danger">
                <Trash2 className="size-4" />
              </IconButton>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-subtle">O XP é recalculado a partir das marcações: se você mudar o valor de um hábito, o histórico também muda. Excluir um hábito remove o XP que ele deu ou tirou.</p>
      </Sheet>
      {draft && (
        <HabitForm
          draft={draft}
          onChange={setDraft}
          onClose={() => setDraft(null)}
          onSave={async () => {
            if (!draft.name.trim()) return toast('Dê um nome ao hábito', 'error')
            await saveHabitDef({ ...draft, name: draft.name.trim(), target: draft.kind === 'good' && draft.mode === 'count' ? draft.target : undefined })
            toast(draft.id ? 'Hábito atualizado' : 'Hábito criado')
            setDraft(null)
          }}
        />
      )}
      <ConfirmSheet
        open={!!del}
        onClose={() => setDel(null)}
        onConfirm={() => del && deleteHabitDef(del.id)}
        title="Excluir hábito?"
        message={<>“{del?.name}” será removido, junto com o XP que ele deu ou tirou no histórico.</>}
        confirmLabel="Excluir"
        danger
      />
    </>
  )
}

function HabitForm({ draft, onChange, onClose, onSave }: { draft: Draft; onChange: (d: Draft) => void; onClose: () => void; onSave: () => void }) {
  const set = (p: Partial<Draft>) => onChange({ ...draft, ...p })
  const ideas = HABIT_IDEAS.filter((h) => h.kind === draft.kind)
  return (
    <Sheet
      open
      onClose={onClose}
      title={draft.id ? 'Editar hábito' : draft.kind === 'good' ? 'Novo hábito bom' : 'Novo hábito ruim'}
      footer={
        <Button block onClick={onSave}>
          Salvar
        </Button>
      }
    >
      <div className="space-y-4">
        {!draft.id && (
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-subtle">Ideias</p>
            <div className="flex flex-wrap gap-1.5">
              {ideas.map((h) => (
                <button key={h.name} type="button" onClick={() => onChange({ ...h })} className="rounded-full border border-line bg-surface-2 px-3 py-1.5 text-sm text-muted hover:text-fg">
                  {h.emoji} {h.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <Segmented
          value={draft.kind}
          onChange={(kind) => set({ kind })}
          options={[
            { value: 'good', label: 'Bom (dá XP)' },
            { value: 'bad', label: 'Ruim (tira XP)' },
          ]}
        />
        <Field label="Nome">
          <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder={draft.kind === 'good' ? 'Ex.: Beber água' : 'Ex.: Refrigerante'} maxLength={40} />
        </Field>
        <div>
          <p className="mb-1.5 text-sm font-medium">Ícone</p>
          <div className="flex flex-wrap gap-1.5">
            {EMOJI_CHOICES.map((e) => (
              <button key={e} type="button" onClick={() => set({ emoji: e })} aria-pressed={draft.emoji === e} className={cx('flex size-10 items-center justify-center rounded-lg border text-xl', draft.emoji === e ? 'border-accent bg-accent-soft' : 'border-line bg-surface-2')}>
                {e}
              </button>
            ))}
          </div>
        </div>
        <Segmented
          value={draft.mode}
          onChange={(mode) => set({ mode, unit: mode === 'count' ? (draft.unit ?? (draft.kind === 'good' ? 'vez' : 'copo')) : undefined })}
          options={[
            { value: 'check', label: 'Uma vez por dia' },
            { value: 'count', label: 'Contar (copos, doses…)' },
          ]}
        />
        {draft.mode === 'count' && (
          <Field label="Unidade" hint="Como você conta: copo, dose, porção, unidade…">
            <Input value={draft.unit ?? ''} onChange={(e) => set({ unit: e.target.value })} maxLength={16} />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="mb-1.5 text-sm font-medium">{draft.kind === 'good' ? 'XP ganho' : 'XP perdido'} {draft.mode === 'count' ? `por ${draft.unit || 'vez'}` : ''}</p>
            <Stepper value={draft.xp} onChange={(xp) => set({ xp: Math.max(1, xp) })} min={1} max={200} label="XP" decimals={0} />
          </div>
          {draft.kind === 'good' && draft.mode === 'count' && (
            <div>
              <p className="mb-1.5 text-sm font-medium">Meta diária</p>
              <Stepper value={draft.target ?? 0} onChange={(t) => set({ target: t || undefined })} max={99} label="Meta diária" decimals={0} />
            </div>
          )}
        </div>
        <p className="text-xs text-subtle">
          {draft.kind === 'good'
            ? draft.mode === 'count' && draft.target
              ? `Cada ${draft.unit || 'vez'} vale +${draft.xp} XP até a meta de ${draft.target} (máx. +${draft.xp * draft.target} XP/dia).`
              : `Marcar vale +${draft.xp} XP.`
            : `Cada marcação tira ${draft.xp} XP — sem limite. Ex.: 2 ${draft.unit || 'vezes'} = −${draft.xp * 2} XP.`}
        </p>
      </div>
    </Sheet>
  )
}
