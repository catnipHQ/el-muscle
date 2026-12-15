import { useMemo, useState } from 'react'
import { Search, Star, X } from 'lucide-react'
import { allExercises, hasEquipment, isContraindicated, searchExercises } from '../data/exercises'
import { MUSCLE_REGION, REGIONS } from '../data/muscles'
import type { Exercise, RegionId } from '../data/types'
import { useProfile, useSettings } from '../app/hooks'
import { Chip, Input, Sheet, cx } from './ui'
import { ExerciseThumb } from './ExerciseMedia'

export function ExercisePicker({
  open,
  onClose,
  onPick,
  title = 'Adicionar exercício',
  suggestions,
  exclude = [],
}: {
  open: boolean
  onClose: () => void
  onPick: (ex: Exercise) => void
  title?: string
  suggestions?: Exercise[]
  exclude?: string[]
}) {
  const profile = useProfile()
  const settings = useSettings()
  const [q, setQ] = useState('')
  const [region, setRegion] = useState<RegionId | 'fav' | 'all'>('all')
  const [onlyCompatible, setOnlyCompatible] = useState(true)
  const list = useMemo(() => {
    let l = allExercises().filter((e) => !exclude.includes(e.id) && !settings.hiddenExercises.includes(e.id))
    if (onlyCompatible && profile) l = l.filter((e) => hasEquipment(e, profile.equipment) && !isContraindicated(e, profile.limitations))
    if (region === 'fav') l = l.filter((e) => settings.favorites.includes(e.id))
    else if (region !== 'all') l = l.filter((e) => e.primary.some((m) => MUSCLE_REGION[m] === region) || (region === 'corpo_inteiro' && (e.type === 'cardio' || e.pattern === 'full_body')))
    return searchExercises(l, q)
  }, [q, region, onlyCompatible, profile, settings, exclude])

  // Função de render (e não componente) para as linhas não serem recriadas a cada tecla
  const row = (e: Exercise) => (
    <button
      key={e.id}
      type="button"
      onClick={() => {
        onPick(e)
        setQ('')
      }}
      className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-surface-2"
    >
      <ExerciseThumb exercise={e} className="size-12" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium">{e.namePt}</p>
        <p className="truncate text-xs text-subtle">{e.nameEn}</p>
      </div>
      {settings.favorites.includes(e.id) && <Star className="size-4 shrink-0 fill-accent text-accent" />}
    </button>
  )

  return (
    <Sheet open={open} onClose={onClose} title={title} size="lg">
      <div className="sticky top-0 z-10 -mx-5 space-y-3 bg-surface px-5 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            placeholder="Nome, músculo ou equipamento"
            className="pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden"
            autoFocus={!matchMedia('(pointer: coarse)').matches}
            aria-label="Buscar exercício"
          />
          {q && (
            <button type="button" aria-label="Limpar busca" onClick={() => setQ('')} className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-subtle">
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5">
          <Chip selected={region === 'all'} onClick={() => setRegion('all')}>
            Todos
          </Chip>
          <Chip selected={region === 'fav'} onClick={() => setRegion('fav')}>
            <Star className="size-3.5" /> Favoritos
          </Chip>
          {(Object.keys(REGIONS) as RegionId[]).map((r) => (
            <Chip key={r} selected={region === r} onClick={() => setRegion(r)}>
              {REGIONS[r].label}
            </Chip>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-muted">
          <input type="checkbox" checked={onlyCompatible} onChange={(e) => setOnlyCompatible(e.target.checked)} className="accent-[var(--em-accent)]" />
          Somente compatíveis com meus equipamentos e limitações
        </label>
      </div>
      {suggestions && suggestions.length > 0 && !q && region === 'all' && (
        <div className="mb-3">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-accent">Sugestões</p>
          {suggestions.map(row)}
          <p className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wider text-subtle">Todos</p>
        </div>
      )}
      <div className={cx('space-y-0.5')}>
        {list.map(row)}
        {list.length === 0 && <p className="py-10 text-center text-sm text-muted">Nenhum exercício encontrado.</p>}
      </div>
    </Sheet>
  )
}
