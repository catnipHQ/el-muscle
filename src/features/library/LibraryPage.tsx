import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, Search, SlidersHorizontal, Star, EyeOff, X } from 'lucide-react'
import { allExercises, hasEquipment, searchExercises } from '../../data/exercises'
import { EQUIPMENT, MUSCLES, MUSCLE_REGION, REGIONS } from '../../data/muscles'
import type { Equipment, ExerciseType, MuscleId, RegionId } from '../../data/types'
import { useProfile, useSettings } from '../../app/hooks'
import { Badge, Button, Chip, Input, PageHeader, Segmented, Sheet, EmptyState, cx } from '../../components/ui'
import { ExerciseThumb } from '../../components/ExerciseMedia'
import { LEVEL_LABEL, TYPE_LABEL } from '../../data/labels'
import { MuscleMap } from '../../components/MuscleMap'


export default function LibraryPage() {
  const profile = useProfile()
  const settings = useSettings()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<'lista' | 'mapa'>((params.get('tab') as 'mapa') ?? 'lista')
  const [region, setRegion] = useState<RegionId | 'all'>('all')
  const [muscle, setMuscle] = useState<MuscleId | null>((params.get('m') as MuscleId) ?? null)
  const [filters, setFilters] = useState(false)
  const [equip, setEquip] = useState<Equipment | 'all' | 'mine'>('all')
  const [type, setType] = useState<ExerciseType | 'all'>('all')
  const [level, setLevel] = useState<number>(0)
  const [favOnly, setFavOnly] = useState(false)
  const [showHidden, setShowHidden] = useState(false)

  const list = useMemo(() => {
    let l = allExercises()
    if (!showHidden) l = l.filter((e) => !settings.hiddenExercises.includes(e.id))
    else l = l.filter((e) => settings.hiddenExercises.includes(e.id))
    if (favOnly) l = l.filter((e) => settings.favorites.includes(e.id))
    if (region !== 'all') l = l.filter((e) => e.primary.some((m) => MUSCLE_REGION[m] === region))
    if (muscle) l = l.filter((e) => e.primary.includes(muscle) || e.secondary.includes(muscle)).sort((a, b) => Number(b.primary.includes(muscle)) - Number(a.primary.includes(muscle)))
    if (equip === 'mine' && profile) l = l.filter((e) => hasEquipment(e, profile.equipment))
    else if (equip !== 'all' && equip !== 'mine') { const eq = equip; l = l.filter((e) => e.equipment.includes(eq)) }
    if (type !== 'all') l = l.filter((e) => e.type === type)
    if (level) l = l.filter((e) => e.difficulty === level)
    l = searchExercises(l, q)
    return muscle ? l : [...l].sort((a, b) => a.namePt.localeCompare(b.namePt, 'pt-BR'))
  }, [q, region, muscle, equip, type, level, favOnly, showHidden, settings, profile])

  const activeFilters = [equip !== 'all', type !== 'all', level > 0, favOnly, showHidden].filter(Boolean).length

  return (
    <div>
      <PageHeader
        title="Exercícios"
        subtitle={`${allExercises().length} exercícios · instruções disponíveis offline`}
        action={
          <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => nav('/exercicios/novo')}>
            Criar
          </Button>
        }
      />
      <Segmented
        value={tab}
        onChange={(t) => {
          setTab(t)
          setParams(t === 'mapa' ? { tab: 'mapa' } : {}, { replace: true })
        }}
        options={[
          { value: 'lista', label: 'Lista' },
          { value: 'mapa', label: 'Mapa muscular' },
        ]}
        className="mb-4 max-w-xs"
      />

      {tab === 'mapa' && (
        <div className="mb-5 rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <p className="mb-3 text-center text-sm text-muted">Toque em um músculo para ver os exercícios correspondentes.</p>
          <MuscleMap selected={muscle} primary={muscle ? [muscle] : []} onSelect={(m) => setMuscle((cur) => (cur === m ? null : m))} className="h-80" />
        </div>
      )}

      <div className="sticky top-0 z-20 -mx-4 bg-bg/95 px-4 pb-3 pt-1 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome (português ou inglês)" className="pl-10" aria-label="Buscar exercícios" />
          </div>
          <button type="button" onClick={() => setFilters(true)} className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-surface-2 text-muted" aria-label="Filtros">
            <SlidersHorizontal className="size-5" />
            {activeFilters > 0 && <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-on-accent">{activeFilters}</span>}
          </button>
        </div>
        {tab === 'lista' && (
          <div className="scrollbar-none -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
            <Chip selected={region === 'all'} onClick={() => setRegion('all')}>
              Todos
            </Chip>
            {(Object.keys(REGIONS) as RegionId[])
              .filter((r) => r !== 'corpo_inteiro')
              .map((r) => (
                <Chip key={r} selected={region === r} onClick={() => setRegion(region === r ? 'all' : r)}>
                  {REGIONS[r].label}
                </Chip>
              ))}
          </div>
        )}
        {muscle && (
          <div className="mt-3 flex items-center gap-2 text-sm">
            <span className="text-muted">Músculo:</span>
            <button type="button" onClick={() => setMuscle(null)} className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-3 py-1 font-medium text-accent">
              {MUSCLES[muscle].label} <X className="size-3.5" />
            </button>
          </div>
        )}
      </div>

      {list.length === 0 ? (
        <EmptyState icon={<Search className="size-5" />} title="Nenhum exercício encontrado" text="Ajuste a busca ou os filtros." className="mt-4" />
      ) : (
        <ul className="mt-2 grid gap-2 md:grid-cols-2">
          {list.map((e) => (
            <li key={e.id}>
              <Link to={`/exercicios/${e.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-2.5 pr-4 transition hover:border-subtle">
                <ExerciseThumb exercise={e} className="size-16" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate font-medium">{e.namePt}</p>
                    {settings.favorites.includes(e.id) && <Star className="size-3.5 shrink-0 fill-accent text-accent" />}
                    {settings.hiddenExercises.includes(e.id) && <EyeOff className="size-3.5 shrink-0 text-subtle" />}
                  </div>
                  <p className="truncate text-xs text-subtle">{e.nameEn}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <Badge>{MUSCLES[e.primary[0]].label}</Badge>
                    <Badge className={cx(e.type === 'compound' && 'text-accent')}>{TYPE_LABEL[e.type]}</Badge>
                    {e.custom && <Badge tone="info">Meu</Badge>}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={filters} onClose={() => setFilters(false)} title="Filtros">
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-sm font-medium">Equipamento</p>
            <div className="flex flex-wrap gap-2">
              <Chip selected={equip === 'all'} onClick={() => setEquip('all')}>
                Todos
              </Chip>
              <Chip selected={equip === 'mine'} onClick={() => setEquip('mine')}>
                Disponíveis para mim
              </Chip>
              {(Object.keys(EQUIPMENT) as Equipment[]).map((k) => (
                <Chip key={k} selected={equip === k} onClick={() => setEquip(k)}>
                  {EQUIPMENT[k].label}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Tipo</p>
            <div className="flex flex-wrap gap-2">
              <Chip selected={type === 'all'} onClick={() => setType('all')}>
                Todos
              </Chip>
              {(Object.keys(TYPE_LABEL) as ExerciseType[]).map((t) => (
                <Chip key={t} selected={type === t} onClick={() => setType(t)}>
                  {TYPE_LABEL[t]}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Nível</p>
            <div className="flex flex-wrap gap-2">
              {[0, 1, 2, 3].map((l) => (
                <Chip key={l} selected={level === l} onClick={() => setLevel(l)}>
                  {l === 0 ? 'Todos' : LEVEL_LABEL[l]}
                </Chip>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Chip selected={favOnly} onClick={() => setFavOnly(!favOnly)}>
              <Star className="size-3.5" /> Somente favoritos
            </Chip>
            <Chip selected={showHidden} onClick={() => setShowHidden(!showHidden)}>
              <EyeOff className="size-3.5" /> Exercícios ocultos
            </Chip>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => {
                setEquip('all')
                setType('all')
                setLevel(0)
                setFavOnly(false)
                setShowHidden(false)
              }}
            >
              Limpar
            </Button>
            <Button onClick={() => setFilters(false)}>Ver {list.length}</Button>
          </div>
        </div>
      </Sheet>
    </div>
  )
}

