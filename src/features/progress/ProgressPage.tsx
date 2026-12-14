import { useSearchParams } from 'react-router-dom'
import { Activity, Camera, CalendarDays, Dumbbell, Ruler } from 'lucide-react'
import { PageHeader, cx } from '../../components/ui'
import { useSettings } from '../../app/hooks'
import { BodyTab } from './BodyTab'
import { PhotosTab } from './PhotosTab'
import { StrengthTab } from './StrengthTab'
import { ConsistencyTab } from './ConsistencyTab'
import { HabitsTab } from './HabitsTab'

type Tab = 'corpo' | 'fotos' | 'forca' | 'consistencia' | 'habitos'

export default function ProgressPage() {
  const [params, setParams] = useSearchParams()
  const settings = useSettings()
  const tabs: { id: Tab; label: string; icon: typeof Ruler }[] = [
    { id: 'corpo', label: 'Corpo', icon: Ruler },
    { id: 'fotos', label: 'Fotos', icon: Camera },
    { id: 'forca', label: 'Força', icon: Dumbbell },
    { id: 'consistencia', label: 'Consistência', icon: CalendarDays },
    ...(settings.habits ? [{ id: 'habitos' as Tab, label: 'Hábitos', icon: Activity }] : []),
  ]
  const raw = params.get('tab') as Tab | null
  const tab: Tab = raw && tabs.some((t) => t.id === raw) ? raw : 'corpo'
  const go = (t: Tab) => setParams({ tab: t }, { replace: true })

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10">
      <PageHeader title="Evolução" subtitle="Acompanhe a tendência — não as oscilações de um dia" />
      <nav className="scrollbar-none -mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4" aria-label="Seções de evolução">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => go(t.id)}
            aria-current={tab === t.id ? 'page' : undefined}
            className={cx(
              'flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition',
              tab === t.id ? 'border-accent bg-accent-soft text-fg shadow-[0_0_14px_-4px_var(--em-accent)]' : 'border-line bg-surface text-muted hover:text-fg',
            )}
          >
            <t.icon className="size-4" /> {t.label}
          </button>
        ))}
      </nav>
      <div key={tab} className="animate-fade">
        {tab === 'corpo' && <BodyTab openNew={params.get('novo') === '1'} onCloseNew={() => go('corpo')} />}
        {tab === 'fotos' && <PhotosTab />}
        {tab === 'forca' && <StrengthTab initialExercise={params.get('ex') ?? undefined} />}
        {tab === 'consistencia' && <ConsistencyTab />}
        {tab === 'habitos' && <HabitsTab />}
      </div>
    </div>
  )
}
