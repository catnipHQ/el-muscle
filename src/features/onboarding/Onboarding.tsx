import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, FlaskConical, Lock, Sparkles, WifiOff } from 'lucide-react'
import { db, updateSettings } from '../../db/db'
import type { Profile } from '../../db/models'
import { createPlan } from '../../services/plans'
import { isoDate } from '../../lib/dates'
import { loadDemo } from '../../services/demo'
import { Button, ProgressBar, cx } from '../../components/ui'
import { Logo, LogoMark } from '../../components/Logo'
import { useToast } from '../../app/toast'
import { GOALS, EXPERIENCE } from '../../engine/goals'
import { WEEKDAYS } from '../../lib/dates'
import { AboutFields, EMPTY_DRAFT, EquipmentFields, ExperienceFields, GoalFields, HealthFields, PriorityFields, ScheduleFields, validateDraft, type Draft } from './ProfileFields'

const STEPS = [
  { title: 'Sobre você', subtitle: 'Usamos esses dados apenas neste dispositivo.', C: AboutFields },
  { title: 'Experiência', subtitle: 'Define volume, intensidade e complexidade dos exercícios.', C: ExperienceFields },
  { title: 'Objetivos', subtitle: 'Você pode mudar a qualquer momento.', C: GoalFields },
  { title: 'Prioridades', subtitle: 'Regiões que você quer desenvolver mais (opcional).', C: PriorityFields },
  { title: 'Onde você treina', subtitle: 'O gerador usa apenas exercícios compatíveis.', C: EquipmentFields },
  { title: 'Sua semana', subtitle: 'Dias disponíveis e tempo por sessão.', C: ScheduleFields },
  { title: 'Saúde e cardio', subtitle: 'Limitações e preferências.', C: HealthFields },
]

export default function Onboarding() {
  const [step, setStep] = useState(-1)
  const [d, setD] = useState<Draft>(EMPTY_DRAFT)
  const [busy, setBusy] = useState(false)
  const nav = useNavigate()
  const toast = useToast()
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }))

  const finish = async () => {
    const err = validateDraft(d)
    if (err) {
      toast(err, 'error')
      return
    }
    setBusy(true)
    try {
      const now = Date.now()
      const profile: Profile = { ...d, name: d.name.trim(), id: 'me', createdAt: now, updatedAt: now }
      await updateSettings({ abFocus: d.goals.primary === 'gordura_abdominal' })
      await createPlan(profile)
      await db.profile.put(profile)
      if (d.weightKg) await db.body.put({ id: `body_${now}`, date: isoDate(), weightKg: d.weightKg })
      nav('/treinos', { replace: true })
    } catch (e) {
      toast(`Não foi possível gerar o plano: ${(e as Error).message}`, 'error')
      setBusy(false)
    }
  }

  const demo = async () => {
    setBusy(true)
    try {
      await loadDemo()
      nav('/', { replace: true })
    } catch (e) {
      toast((e as Error).message, 'error')
      setBusy(false)
    }
  }

  if (step === -1) {
    return (
      <div className="pt-safe pb-safe relative flex min-h-full flex-col overflow-hidden bg-bg">
        <div className="pointer-events-none absolute -right-32 -top-32 size-96 rounded-full bg-accent/10 blur-3xl" />
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 py-10">
          <LogoMark className="size-16 rounded-2xl" />
          <h1 className="animate-fade-up mt-10 font-display text-6xl font-bold uppercase leading-[0.9] tracking-wide">
            El
            <br />
            <span className="text-glow-xp text-xp">Rise</span>
          </h1>
          <p className="mt-3 font-display text-lg uppercase tracking-[0.2em] text-arcane">[ Você foi escolhido como Jogador ]</p>
          <p className="mt-2 text-base text-muted">Suba de nível na vida real: treino, corrida e hábitos viram XP.</p>
          <ul className="mt-10 space-y-4 text-sm text-muted">
            <li className="flex gap-3">
              <Sparkles className="size-5 shrink-0 text-accent" /> Rotinas geradas a partir do seu perfil, validadas com princípios do ACSM, NSCA e OMS.
            </li>
            <li className="flex gap-3">
              <WifiOff className="size-5 shrink-0 text-accent" /> Funciona offline. Instale direto do navegador, sem loja e sem custo.
            </li>
            <li className="flex gap-3">
              <Lock className="size-5 shrink-0 text-accent" /> Sem conta, sem anúncios, sem rastreadores. Seus dados ficam só neste dispositivo.
            </li>
          </ul>
          <div className="mt-auto space-y-2.5 pt-10">
            <Button size="xl" block onClick={() => setStep(0)} icon={<ArrowRight className="size-5" />} className="flex-row-reverse">
              Começar
            </Button>
            <Button variant="ghost" block onClick={demo} loading={busy} icon={<FlaskConical className="size-4" />}>
              Explorar com dados de demonstração
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const summary = step === STEPS.length
  const S = STEPS[step]
  const canNext = step !== 0 || !!d.name.trim()
  return (
    <div className="pt-safe pb-safe flex min-h-full flex-col bg-bg">
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 py-5">
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Voltar" onClick={() => setStep((s) => s - 1)} className="flex size-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2">
            <ArrowLeft className="size-5" />
          </button>
          <ProgressBar value={(step + 1) / (STEPS.length + 1)} className="flex-1" />
          <span className="tabular w-10 text-right text-xs text-subtle">
            {Math.min(step + 1, STEPS.length)}/{STEPS.length}
          </span>
        </div>
        <div key={step} className="animate-fade-up mt-8 flex-1">
          {summary ? (
            <Summary d={d} />
          ) : (
            <>
              <h1 className="font-display text-4xl font-bold uppercase leading-none tracking-wide">{S.title}</h1>
              <p className="mb-6 mt-2 text-sm text-muted">{S.subtitle}</p>
              <S.C d={d} set={set} />
            </>
          )}
        </div>
        <div className="sticky bottom-0 -mx-5 mt-6 bg-gradient-to-t from-bg via-bg to-transparent px-5 pb-4 pt-6">
          {summary ? (
            <Button size="xl" block loading={busy} onClick={finish}>
              Gerar meu plano
            </Button>
          ) : (
            <Button size="xl" block disabled={!canNext} onClick={() => setStep((s) => s + 1)}>
              Continuar
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

function Summary({ d }: { d: Draft }) {
  const rows: [string, string][] = [
    ['Nome', d.name],
    ['Dados', `${d.age} anos · ${d.heightCm} cm · ${d.weightKg} kg${d.targetWeightKg ? ` → ${d.targetWeightKg} kg` : ''}`],
    ['Nível', EXPERIENCE[d.experience].label],
    ['Objetivo', GOALS[d.goals.primary].label + (d.goals.secondary.length ? ` + ${d.goals.secondary.map((g) => GOALS[g].short.toLowerCase()).join(', ')}` : '')],
    ['Dias', d.trainingDays.map((i) => WEEKDAYS[i].short).join(', ')],
    ['Tempo', `${d.sessionMinutes} min por treino`],
    ['Local', d.location === 'academia' ? 'Academia' : 'Casa'],
  ]
  return (
    <div>
      <Logo compact />
      <h1 className="mt-5 font-display text-4xl font-bold uppercase leading-none tracking-wide">Tudo pronto, {d.name.split(' ')[0]}</h1>
      <p className="mb-6 mt-2 text-sm text-muted">Revise e gere sua rotina semanal. Você poderá editar tudo depois.</p>
      <dl className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-4 px-4 py-3 text-sm">
            <dt className="w-20 shrink-0 text-subtle">{k}</dt>
            <dd className={cx('min-w-0 flex-1 text-fg')}>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-subtle">
        Este aplicativo oferece orientações gerais de treinamento. Procure avaliação médica antes de iniciar um programa de exercícios, especialmente se tiver condições de saúde.
      </p>
    </div>
  )
}
