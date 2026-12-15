import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { AlertTriangle, BedDouble, CheckCircle2, ChevronRight, Crosshair, HeartPulse, Info, Lightbulb, Pencil, Play, Plus, RefreshCw, Sparkles, Swords, Trash2, Wand2, Zap, BookOpen } from 'lucide-react'
import { db } from '../../db/db'
import type { Plan, SplitId } from '../../db/models'
import { useActivePlan, useProfile } from '../../app/hooks'
import { useToast } from '../../app/toast'
import { Badge, Button, Card, PageHeader, Sheet, Spinner, SectionTitle, cx, Segmented } from '../../components/ui'
import { HBars } from '../../components/Charts'
import { MuscleMap, HeatLegend } from '../../components/MuscleMap'
import { WEEKDAYS, weekDates, weekdayOf, isoDate } from '../../lib/dates'
import { CARDIO } from '../../data/cardio'
import { MUSCLES, MUSCLE_IDS } from '../../data/muscles'
import { SPLITS, EXPERIENCE, goalParams } from '../../engine/goals'
import { cycleInfo, PROGRESSION_GLOSSARY } from '../../engine/progression'
import { weeklyVolume, cardioModerateEquivalent } from '../../engine/volume'
import { weeklyTargets } from '../../engine/generator'
import { maxWeeklySets } from '../../engine/validator'
import { REGIONS } from '../../data/muscles'
import { createEmptyPlan, createPlan } from '../../services/plans'
import { startCustomSession, startEmptySession, startSessionFromDay } from '../../services/sessions'
import { applyWeekModifiers } from '../../engine/progression'
import { getExercise } from '../../data/exercises'
import type { WorkoutTemplate } from '../../db/models'
import { ConfirmSheet } from '../../components/ui'
import { fmtNumber } from '../../lib/format'
import type { MuscleId } from '../../data/types'

const kindIcon = { strength: Zap, cardio: HeartPulse, recovery: Sparkles, rest: BedDouble }

export default function PlanPage() {
  const plan = useActivePlan()
  const profile = useProfile()
  const [why, setWhy] = useState(false)
  const [regen, setRegen] = useState(false)
  const [glossary, setGlossary] = useState(false)
  const week = weekDates()
  const done = useLiveQuery(async () => {
    const s = await db.sessions.where('date').aboveOrEqual(week[0]).filter((x) => x.status === 'completed').toArray()
    const c = await db.cardio.where('date').aboveOrEqual(week[0]).toArray()
    return new Set([...s.map((x) => x.date), ...c.map((x) => x.date)])
  }, [week[0]])

  if (plan === undefined || !profile) return <Spinner />
  if (plan === null)
    return (
      <div>
        <PageHeader title="Treinos" />
        <Card className="p-6 text-center">
          <p className="font-semibold">Nenhuma rotina ativa</p>
          <p className="mt-1 text-sm text-muted">Gere uma rotina personalizada ou monte a sua do zero.</p>
          <div className="mt-4 flex justify-center gap-2">
            <Button onClick={() => setRegen(true)} icon={<Wand2 className="size-4" />}>
              Gerar rotina
            </Button>
          </div>
        </Card>
        <RegenerateSheet open={regen} onClose={() => setRegen(false)} plan={null} />
      </div>
    )

  const cyc = cycleInfo(plan)
  const warnings = plan.issues.filter((i) => !i.fixed && i.severity !== 'info')
  const today = weekdayOf()

  return (
    <div>
      <PageHeader
        title="Treino"
        subtitle="Siga a rotina, escolha o foco do dia ou monte o seu."
        action={
          <Link to="/exercicios" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface-2/80 px-3 text-sm text-fg hover:border-xp/40">
            <BookOpen className="size-4" /> Exercícios
          </Link>
        }
      />

      <TodayChoice plan={plan} />
      <MyWorkouts />

      <SectionTitle
        action={
          <Button variant="ghost" size="sm" onClick={() => setRegen(true)} icon={<RefreshCw className="size-4" />}>
            Nova rotina
          </Button>
        }
      >
        Rotina semanal
      </SectionTitle>
      <p className="-mt-1 mb-3 text-xs text-subtle">
        {plan.splitLabel} · semana {cyc.week} de {cyc.totalWeeks}
        {cyc.isDeload && ' (deload)'}
      </p>

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={() => setWhy(true)} className="sys-panel flex items-center gap-3 rounded-[var(--radius-card)] p-4 text-left transition hover:border-xp/40">
          <Lightbulb className="size-5 shrink-0 text-accent" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Por que esta rotina?</p>
            <p className="truncate text-xs text-muted">Volume por músculo, validação e fundamentos</p>
          </div>
          {warnings.length > 0 ? <Badge tone="warning">{warnings.length}</Badge> : <CheckCircle2 className="size-4 text-success" />}
        </button>
        <Link to="/cardio" className="sys-panel flex items-center gap-3 rounded-[var(--radius-card)] p-4 transition hover:border-xp/40">
          <HeartPulse className="size-5 shrink-0 text-accent" />
          <div className="min-w-0">
            <p className="text-sm font-semibold">Cardio na academia</p>
            <p className="truncate text-xs text-muted">Esteira, bike, intervalos e registros manuais</p>
          </div>
        </Link>
      </div>

      {cyc.isDeload && (
        <div className="mb-5 flex gap-3 rounded-2xl border border-info/30 bg-info/10 p-4 text-sm">
          <Info className="size-5 shrink-0 text-info" />
          <p>
            <span className="font-semibold">Semana de deload.</span> As sessões terão cerca de 40% menos séries e esforço mais leve para dissipar a fadiga acumulada. Ao iniciar o treino, os ajustes são aplicados automaticamente.
          </p>
        </div>
      )}

      <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
        {plan.days.map((d) => {
          const Icon = kindIcon[d.kind]
          const isToday = d.weekday === today
          const completed = done?.has(week[d.weekday])
          const sets = d.exercises.reduce((s, e) => s + e.sets, 0)
          return (
            <Link
              key={d.weekday}
              to={`/treinos/dia/${d.weekday}`}
              className={cx(
                'sys-panel group flex gap-3.5 rounded-[var(--radius-card)] p-4 transition hover:border-xp/40',
                isToday && 'border-accent/70 shadow-[0_0_20px_-10px_var(--em-accent)]',
                d.kind === 'rest' && 'opacity-70',
              )}
            >
              <div className="flex w-11 shrink-0 flex-col items-center">
                <span className={cx('text-xs font-semibold uppercase', isToday ? 'text-accent' : 'text-subtle')}>{WEEKDAYS[d.weekday].short}</span>
                <div
                  className={cx(
                    'mt-1.5 flex size-10 items-center justify-center rounded-xl',
                    completed ? 'bg-success/15 text-success' : d.kind === 'strength' ? 'bg-accent-soft text-accent' : d.kind === 'rest' ? 'bg-surface-2 text-subtle' : 'bg-info/12 text-info',
                  )}
                >
                  {completed ? <CheckCircle2 className="size-5" /> : <Icon className="size-5" />}
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate font-semibold">{d.title}</p>
                  {d.code && d.kind === 'strength' && <Badge>{d.code}</Badge>}
                </div>
                {d.kind === 'rest' ? (
                  <p className="mt-0.5 text-sm text-subtle">Descanso</p>
                ) : (
                  <>
                    {d.muscles.length > 0 && <p className="mt-0.5 truncate text-sm text-muted">{d.muscles.slice(0, 5).map((m) => MUSCLES[m].label).join(' · ')}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
                      {d.exercises.length > 0 && (
                        <span>
                          {d.exercises.length} exerc. · {sets} séries
                        </span>
                      )}
                      {d.cardio.map((c) => (
                        <span key={c.uid} className="inline-flex items-center gap-1">
                          <HeartPulse className="size-3" />
                          {CARDIO[c.kind].label} {c.minutes}′
                        </span>
                      ))}
                      <span>~{d.estimatedMin} min</span>
                      <span className={cx(d.intensity === 'alta' ? 'text-accent' : d.intensity === 'leve' ? 'text-success' : 'text-warning')}>{d.intensity}</span>
                    </div>
                  </>
                )}
              </div>
              <ChevronRight className="mt-3 size-5 shrink-0 text-subtle transition group-hover:translate-x-0.5" />
            </Link>
          )
        })}
      </div>

      <button type="button" onClick={() => setGlossary(true)} className="sys-panel mt-6 flex w-full items-center gap-3 rounded-[var(--radius-card)] p-4 text-left transition hover:border-xp/40">
        <BookOpen className="size-5 shrink-0 text-accent" />
        <div className="flex-1">
          <p className="text-sm font-semibold">Como progredir</p>
          <p className="text-xs text-muted">Progressão dupla, RIR, RPE e deload explicados de forma simples</p>
        </div>
        <ChevronRight className="size-5 text-subtle" />
      </button>

      <WhySheet open={why} onClose={() => setWhy(false)} plan={plan} />
      <RegenerateSheet open={regen} onClose={() => setRegen(false)} plan={plan} />
      <Sheet open={glossary} onClose={() => setGlossary(false)} title="Como progredir">
        <dl className="space-y-4">
          {PROGRESSION_GLOSSARY.map((g) => (
            <div key={g.term}>
              <dt className="font-semibold">{g.term}</dt>
              <dd className="mt-1 text-sm text-muted">{g.text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-xs text-subtle">Treinar com regularidade e sobrecarga progressiva importa mais do que qualquer técnica isolada. Não é necessário ir à falha em todas as séries.</p>
      </Sheet>
    </div>
  )
}

function WhySheet({ open, onClose, plan }: { open: boolean; onClose: () => void; plan: Plan }) {
  const profile = useProfile()
  const [view, setView] = useState<'front' | 'back'>('front')
  if (!profile) return null
  const vol = weeklyVolume(plan.days)
  const gp = goalParams(profile.goals.primary, profile.goals.secondary)
  const prio = new Set<MuscleId>(profile.priorityRegions.flatMap((r) => REGIONS[r].muscles))
  const targets = weeklyTargets(profile, gp, prio)
  const max = Math.max(...Object.values(vol))
  const values = Object.fromEntries(MUSCLE_IDS.map((m) => [m, vol[m] / (max || 1)]))
  const limit = maxWeeklySets(profile)
  const rows = MUSCLE_IDS.filter((m) => vol[m] > 0 || targets[m] >= 4)
    .sort((a, b) => vol[b] - vol[a])
    .map((m) => ({
      label: MUSCLES[m].label,
      value: Math.round(vol[m] * 10) / 10,
      target: targets[m],
      tone: (vol[m] > limit ? 'high' : vol[m] < targets[m] * 0.6 ? 'low' : 'ok') as 'high' | 'low' | 'ok',
    }))
  const sev = { error: AlertTriangle, warning: AlertTriangle, info: Info }
  return (
    <Sheet open={open} onClose={onClose} title="Por que esta rotina?" size="lg">
      <ul className="space-y-2.5 text-sm text-muted">
        {plan.rationale.map((r, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />
            <span>{r}</span>
          </li>
        ))}
      </ul>

      <h4 className="mb-3 mt-7 font-display text-lg font-semibold uppercase tracking-wide">Validação de qualidade</h4>
      {plan.issues.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-success">
          <CheckCircle2 className="size-4" /> Nenhum problema encontrado.
        </p>
      ) : (
        <ul className="space-y-2">
          {plan.issues.map((i) => {
            const Icon = i.fixed ? CheckCircle2 : sev[i.severity]
            return (
              <li key={i.code + i.message} className="flex gap-2.5 text-sm">
                <Icon className={cx('mt-0.5 size-4 shrink-0', i.fixed ? 'text-success' : i.severity === 'info' ? 'text-info' : i.severity === 'warning' ? 'text-warning' : 'text-danger')} />
                <span className={i.fixed ? 'text-muted' : 'text-fg'}>{i.message}</span>
              </li>
            )
          })}
        </ul>
      )}
      <p className="mt-2 text-xs text-subtle">Verificamos volume, recuperação, equilíbrio empurrar/puxar e superiores/inferiores, equipamentos, limitações, duração, cardio e dias de descanso.</p>

      <h4 className="mb-3 mt-7 font-display text-lg font-semibold uppercase tracking-wide">Séries por grupo muscular</h4>
      <div className="grid gap-6 sm:grid-cols-[1fr_200px]">
        <HBars data={rows} unit="séries" />
        <div className="flex flex-col items-center gap-2">
          <Segmented size="sm" value={view} onChange={setView} options={[{ value: 'front', label: 'Frente' }, { value: 'back', label: 'Costas' }]} className="w-full" />
          <MuscleMap values={values} view={view} className="h-60" />
          <HeatLegend />
        </div>
      </div>
      <p className="mt-3 text-xs text-subtle">
        Séries semanais efetivas (secundários contam como meia série). Marcador = alvo para seu nível ({EXPERIENCE[profile.experience].label.toLowerCase()}). Cardio planejado: ≈{fmtNumber(cardioModerateEquivalent(plan), 0)} min em equivalente moderado.
      </p>
    </Sheet>
  )
}

function RegenerateSheet({ open, onClose, plan }: { open: boolean; onClose: () => void; plan: Plan | null }) {
  const profile = useProfile()
  const toast = useToast()
  const nav = useNavigate()
  const [split, setSplit] = useState<SplitId>(profile?.preferredSplit ?? 'auto')
  const [busy, setBusy] = useState<string | null>(null)
  if (!profile) return null
  const run = async (key: string, fn: () => Promise<unknown>, msg: string) => {
    setBusy(key)
    try {
      await fn()
      toast(msg)
      onClose()
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(null)
    }
  }
  return (
    <Sheet open={open} onClose={onClose} title="Nova rotina">
      <p className="text-sm text-muted">A rotina atual será substituída. Seu histórico de treinos, cargas e recordes é mantido.</p>
      <div className="mt-5 space-y-2">
        <label className="block text-sm font-medium" htmlFor="split-select">
          Divisão
        </label>
        <select id="split-select" className="h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-[15px] outline-none focus:border-accent" value={split} onChange={(e) => setSplit(e.target.value as SplitId)}>
          <option value="auto">Automática (recomendado)</option>
          {(Object.keys(SPLITS) as Exclude<SplitId, 'auto'>[])
            .filter((s) => s !== 'custom')
            .map((s) => (
              <option key={s} value={s}>
                {SPLITS[s].label}
              </option>
            ))}
        </select>
        <p className="text-xs text-subtle">{split === 'auto' ? 'Compara divisões adequadas aos seus dias e escolhe a de melhor validação.' : SPLITS[split as Exclude<SplitId, 'auto'>]?.description}</p>
      </div>
      <div className="mt-5 grid gap-2">
        <Button
          loading={busy === 'gen'}
          icon={<Wand2 className="size-4" />}
          onClick={() =>
            run(
              'gen',
              async () => {
                const p = { ...profile, preferredSplit: split, updatedAt: Date.now() }
                await db.profile.put(p)
                await createPlan(p, { split: split === 'auto' ? undefined : (split as Exclude<SplitId, 'auto'>) })
              },
              'Nova rotina gerada',
            )
          }
        >
          Gerar rotina
        </Button>
        {plan && (
          <Button variant="secondary" loading={busy === 'cycle'} icon={<RefreshCw className="size-4" />} onClick={() => run('cycle', () => createPlan(profile, { newCycle: true, split: plan.split === 'custom' ? undefined : plan.split }), 'Novo ciclo iniciado')}>
            Novo ciclo (mantém os principais, varia os acessórios)
          </Button>
        )}
        <Button
          variant="ghost"
          loading={busy === 'empty'}
          icon={<Plus className="size-4" />}
          onClick={() =>
            run(
              'empty',
              async () => {
                await db.profile.put({ ...profile, preferredSplit: 'custom', updatedAt: Date.now() })
                await createEmptyPlan(profile)
                nav(`/treinos/dia/${weekdayOf()}`)
              },
              'Rotina em branco criada',
            )
          }
        >
          Criar do zero (divisão personalizada)
        </Button>
      </div>
      <p className="mt-4 text-xs text-subtle">Dica: manter os mesmos exercícios principais por 4–6 semanas facilita acompanhar a progressão de carga. Hoje: {isoDate().split('-').reverse().join('/')}.</p>
    </Sheet>
  )
}


// ---------------------------------------------------------------- Treino de hoje: 3 caminhos
function TodayChoice({ plan }: { plan: Plan }) {
  const nav = useNavigate()
  const [busy, setBusy] = useState<string | null>(null)
  const wd = weekdayOf()
  const day = applyWeekModifiers(plan.days[wd], plan)
  const hasPlan = day.kind === 'strength' && day.exercises.length > 0
  const go = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key)
    await fn()
    nav('/treino-ativo')
  }
  const tile = 'sys-panel group relative flex flex-col gap-2 overflow-hidden rounded-[var(--radius-card)] p-4 text-left transition hover:border-xp/50 active:scale-[0.99]'
  return (
    <section className="mb-6">
      <p className="sys-label sys-bracket mb-3 text-[13px]">Escolha o treino de hoje</p>
      <div className="grid gap-2.5 sm:grid-cols-3">
        <button type="button" disabled={!hasPlan || !!busy} onClick={() => go('plan', () => startSessionFromDay(plan, wd))} className={cx(tile, hasPlan ? 'sys-window' : 'opacity-60')}>
          <span className="flex size-10 items-center justify-center rounded-md border border-xp/50 bg-xp-soft text-xp shadow-[0_0_14px_-4px_var(--em-xp)]">
            <Swords className="size-5" />
          </span>
          <span className="font-display text-[1.25rem] font-bold uppercase leading-none tracking-[0.06em]">Da rotina</span>
          <span className="text-xs text-muted">{hasPlan ? `Hoje: ${day.title} · ${day.exercises.length} exercícios` : 'Hoje não tem musculação na rotina'}</span>
          {hasPlan && <Play className="absolute right-3 top-3 size-4 fill-current text-xp" />}
        </button>
        <Link to="/treinos/montar" className={tile}>
          <span className="flex size-10 items-center justify-center rounded-md border border-arcane/50 bg-arcane-soft text-arcane shadow-[0_0_14px_-4px_var(--em-arcane)]">
            <Crosshair className="size-5" />
          </span>
          <span className="font-display text-[1.25rem] font-bold uppercase leading-none tracking-[0.06em]">Por foco</span>
          <span className="text-xs text-muted">Escolha: peito e bíceps, costas e tríceps, pernas…</span>
          <ChevronRight className="absolute right-3 top-3 size-4 text-subtle" />
        </Link>
        <button type="button" disabled={!!busy} onClick={() => go('empty', () => startEmptySession())} className={tile}>
          <span className="flex size-10 items-center justify-center rounded-md border border-line bg-surface-3 text-fg">
            <Plus className="size-5" />
          </span>
          <span className="font-display text-[1.25rem] font-bold uppercase leading-none tracking-[0.06em]">Do zero</span>
          <span className="text-xs text-muted">Comece vazio e adicione exercícios durante o treino</span>
        </button>
      </div>
    </section>
  )
}

function MyWorkouts() {
  const nav = useNavigate()
  const list = useLiveQuery(async () => (await db.workoutTemplates.toArray()).sort((a, b) => (b.lastUsedAt ?? b.updatedAt) - (a.lastUsedAt ?? a.updatedAt)), [])
  const [del, setDel] = useState<WorkoutTemplate | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  if (!list) return null
  return (
    <section className="mb-8">
      <SectionTitle
        action={
          <Link to="/treinos/montar" className="inline-flex items-center gap-1 text-sm text-accent">
            <Plus className="size-4" /> Novo
          </Link>
        }
      >
        Meus treinos
      </SectionTitle>
      {list.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-dashed border-line px-5 py-5 text-center text-sm text-muted">
          Monte um treino “Por foco” e toque em <b className="text-fg">Salvar</b> para ele aparecer aqui.
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {list.map((t) => {
            const sets = t.exercises.reduce((a, e) => a + e.sets, 0)
            return (
              <li key={t.id} className="sys-panel flex items-center gap-2 rounded-[var(--radius-card)] p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-[1.1rem] font-bold uppercase tracking-[0.05em]">{t.name}</p>
                  <p className="truncate text-xs text-subtle">
                    {t.exercises.length} exerc. · {sets} séries · {t.exercises.slice(0, 2).map((e) => getExercise(e.exerciseId)?.namePt).filter(Boolean).join(', ')}
                  </p>
                </div>
                <IconButtonLink to={`/treinos/montar/${t.id}`} label="Editar">
                  <Pencil className="size-4" />
                </IconButtonLink>
                <button type="button" aria-label="Excluir" onClick={() => setDel(t)} className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-danger">
                  <Trash2 className="size-4" />
                </button>
                <Button
                  size="sm"
                  loading={busy === t.id}
                  icon={<Play className="size-4 fill-current" />}
                  onClick={async () => {
                    setBusy(t.id)
                    await db.workoutTemplates.update(t.id, { lastUsedAt: Date.now() })
                    await startCustomSession(t.name, t.exercises)
                    nav('/treino-ativo')
                  }}
                >
                  Treinar
                </Button>
              </li>
            )
          })}
        </ul>
      )}
      <ConfirmSheet open={!!del} onClose={() => setDel(null)} onConfirm={() => del && db.workoutTemplates.delete(del.id)} title="Excluir treino?" message={<>“{del?.name}” será removido de Meus treinos. Seu histórico continua salvo.</>} confirmLabel="Excluir" danger />
    </section>
  )
}

function IconButtonLink({ to, label, children }: { to: string; label: string; children: React.ReactNode }) {
  return (
    <Link to={to} aria-label={label} title={label} className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
      {children}
    </Link>
  )
}
