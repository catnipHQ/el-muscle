import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, RefreshCw, Save } from 'lucide-react'
import { db } from '../../db/db'
import type { Profile } from '../../db/models'
import { useProfile, useSettings } from '../../app/hooks'
import { useToast } from '../../app/toast'
import { Button, Card, IconButton, PageHeader, Spinner } from '../../components/ui'
import { AboutFields, EquipmentFields, ExperienceFields, GoalFields, HealthFields, PriorityFields, ScheduleFields, validateDraft, type Draft } from '../onboarding/ProfileFields'
import { createPlan } from '../../services/plans'

const SECTIONS: { title: string; C: (p: { d: Draft; set: (p: Partial<Draft>) => void }) => React.ReactNode }[] = [
  { title: 'Sobre você', C: AboutFields },
  { title: 'Experiência', C: ExperienceFields },
  { title: 'Objetivos', C: GoalFields },
  { title: 'Prioridades', C: PriorityFields },
  { title: 'Local e equipamentos', C: EquipmentFields },
  { title: 'Agenda', C: ScheduleFields },
  { title: 'Saúde e cardio', C: HealthFields },
]

/** Campos que mudam a prescrição — se alterados, sugerimos gerar um novo plano. */
const PLAN_FIELDS: (keyof Draft)[] = ['experience', 'trainingDays', 'sessionMinutes', 'location', 'equipment', 'priorityRegions', 'limitations', 'cardioPrefs', 'goals', 'preferredSplit']

export default function EditProfilePage() {
  const profile = useProfile()
  const settings = useSettings()
  const nav = useNavigate()
  const toast = useToast()
  const [d, setD] = useState<Draft | null>(null)
  const [busy, setBusy] = useState<'save' | 'regen' | null>(null)

  useEffect(() => {
    if (profile && !d) {
      const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = profile
      void _id
      void _c
      void _u
      setD(rest)
    }
  }, [profile, d])

  if (!profile || !d) return <Spinner />
  const set = (patch: Partial<Draft>) => setD((x) => (x ? { ...x, ...patch } : x))
  const planChanged = PLAN_FIELDS.some((k) => JSON.stringify(d[k]) !== JSON.stringify(profile[k]))

  const save = async (regen: boolean) => {
    const err = validateDraft(d)
    if (err) {
      toast(err, 'error')
      return
    }
    setBusy(regen ? 'regen' : 'save')
    try {
      const next: Profile = { ...profile, ...d, name: d.name.trim(), updatedAt: Date.now() }
      await db.profile.put(next)
      if (regen) await createPlan(next, { demo: settings.demo })
      toast(regen ? 'Perfil salvo e novo plano gerado' : 'Perfil salvo', 'success')
      nav(regen ? '/treinos' : '/perfil', { replace: true })
    } catch (e) {
      toast(`Erro: ${(e as Error).message}`, 'error')
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pb-36">
      <PageHeader
        title="Editar perfil"
        subtitle="Todas as informações podem ser alteradas a qualquer momento"
        back={
          <IconButton label="Voltar" onClick={() => nav(-1)} className="-ml-2">
            <ChevronLeft className="size-6" />
          </IconButton>
        }
      />
      <div className="space-y-4">
        {SECTIONS.map(({ title, C }) => (
          <Card key={title} className="p-5">
            <h2 className="mb-4 font-display text-xl font-semibold uppercase tracking-wide">{title}</h2>
            <C d={d} set={set} />
          </Card>
        ))}
      </div>

      <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-2xl flex-col gap-2 px-4 py-3 sm:flex-row">
          {planChanged && (
            <Button className="sm:flex-1" icon={<RefreshCw className="size-4" />} loading={busy === 'regen'} disabled={!!busy} onClick={() => save(true)}>
              Salvar e gerar novo plano
            </Button>
          )}
          <Button className="sm:flex-1" variant={planChanged ? 'secondary' : 'primary'} icon={<Save className="size-4" />} loading={busy === 'save'} disabled={!!busy} onClick={() => save(false)}>
            {planChanged ? 'Salvar sem alterar o plano' : 'Salvar'}
          </Button>
        </div>
        {planChanged && <p className="mx-auto max-w-2xl px-4 pb-2 text-center text-xs text-subtle">Você alterou dados usados pelo gerador. O plano atual só muda se você escolher gerar um novo.</p>}
      </div>
    </div>
  )
}
