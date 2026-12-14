import { memo } from 'react'
import type { MuscleId } from '../data/types'
import { MUSCLES } from '../data/muscles'
import { cx } from './ui'

/**
 * Mapa anatômico interativo em SVG (frente e costas), desenhado para o El Muscle.
 * Cada músculo é um caminho do lado esquerdo espelhado para o direito.
 */

const SILHOUETTE = [
  'M91,52 L109,52 L111,64 L89,64 Z',
  'M70,66 Q100,60 130,66 L136,74 Q140,110 132,140 Q128,170 126,186 L74,186 Q72,170 68,140 Q60,110 64,74 Z',
  'M74,184 L126,184 Q130,200 124,212 L100,222 L76,212 Q70,200 74,184 Z',
]
const SIDE_SILHOUETTE = [
  'M64,72 Q52,74 50,92 L46,140 Q50,146 58,144 L66,100 Z',
  'M46,142 Q40,170 40,196 L50,198 Q58,170 58,146 Z',
  'M76,206 Q68,240 72,284 L95,286 Q99,250 99,220 Z',
  'M72,288 Q66,330 72,372 L86,372 Q90,330 92,290 Z',
  'M70,372 L88,372 L90,386 L64,386 Z',
]

const FRONT: Partial<Record<MuscleId, string[]>> = {
  traps: ['M91,60 Q80,64 70,68 L90,70 Z'],
  front_delts: ['M72,68 Q58,70 54,84 Q56,96 62,100 Q66,84 78,76 Z'],
  side_delts: ['M56,72 Q46,78 47,94 Q49,100 53,100 Q52,86 60,74 Z'],
  chest: ['M98,74 L80,74 Q68,78 66,94 Q68,108 82,112 Q94,114 98,108 Z'],
  biceps: ['M62,102 Q54,112 52,132 Q55,142 60,140 Q66,124 66,106 Z'],
  forearms: ['M50,146 Q44,166 43,190 L50,192 Q56,170 58,148 Z'],
  abs: ['M98,116 L87,116 Q85,145 87,176 Q92,184 98,184 Z'],
  obliques: ['M85,116 Q74,120 71,132 Q72,154 77,172 L85,176 Q83,146 85,116 Z'],
  quads: ['M86,208 Q74,214 72,236 Q71,262 77,280 Q85,286 93,280 Q97,256 95,232 Q93,214 86,208 Z'],
  adductors: ['M97,214 Q91,216 90,226 Q91,244 96,256 L98,256 Z'],
  calves: ['M74,296 Q68,318 71,344 L78,346 Q82,320 82,298 Z'],
}

const BACK: Partial<Record<MuscleId, string[]>> = {
  traps: ['M100,54 L92,58 Q80,64 70,70 Q84,76 92,90 L100,108 Z'],
  rear_delts: ['M70,70 Q56,72 52,86 Q58,94 66,92 Q70,80 78,76 Z'],
  side_delts: ['M54,76 Q46,82 47,96 L52,100 Q52,88 58,80 Z'],
  upper_back: ['M98,92 L90,90 Q80,94 78,104 Q86,114 98,116 Z'],
  lats: ['M78,106 Q70,108 68,120 Q71,140 84,152 L96,154 Q96,138 92,126 Q86,116 78,106 Z'],
  lower_back: ['M98,134 Q92,138 91,152 Q93,168 98,176 Z'],
  triceps: ['M62,96 Q54,108 52,130 Q56,140 61,138 Q66,120 66,100 Z'],
  forearms: ['M50,146 Q44,166 43,190 L50,192 Q56,170 58,148 Z'],
  glutes: ['M98,186 Q84,184 77,194 Q73,210 80,220 Q92,226 98,220 Z'],
  abductors: ['M77,186 Q71,192 71,204 L76,206 Q77,194 84,186 Z'],
  hamstrings: ['M80,226 Q72,244 73,268 Q79,282 88,280 Q95,258 95,236 Q93,226 80,226 Z'],
  calves: ['M75,292 Q67,308 70,332 Q76,344 83,338 Q88,316 85,294 Z'],
}

export interface MuscleMapProps {
  /** Intensidade 0–1 por músculo (volume relativo, trabalho no treino...) */
  values?: Partial<Record<MuscleId, number>>
  primary?: MuscleId[]
  secondary?: MuscleId[]
  selected?: MuscleId | null
  onSelect?: (m: MuscleId) => void
  view?: 'front' | 'back' | 'both'
  className?: string
  /** Cor do destaque: accent (padrão) ou escala de recuperação */
  palette?: 'accent' | 'recovery'
  showLabels?: boolean
}

function fillFor(m: MuscleId, p: MuscleMapProps): { fill: string; opacity: number } {
  if (p.primary?.includes(m)) return { fill: 'var(--em-accent)', opacity: 1 }
  if (p.secondary?.includes(m)) return { fill: 'var(--em-accent)', opacity: 0.42 }
  const v = p.values?.[m]
  if (v !== undefined && v > 0) {
    if (p.palette === 'recovery') {
      // v = fadiga (0 recuperado, 1 recém-treinado)
      return { fill: v > 0.66 ? 'var(--em-danger)' : v > 0.33 ? 'var(--em-warning)' : 'var(--em-success)', opacity: 0.35 + 0.6 * v }
    }
    return { fill: 'var(--em-accent)', opacity: 0.18 + 0.82 * Math.min(1, v) }
  }
  return { fill: 'var(--em-muscle-idle)', opacity: 1 }
}

function Body({ side, props }: { side: 'front' | 'back'; props: MuscleMapProps }) {
  const map = side === 'front' ? FRONT : BACK
  const interactive = !!props.onSelect
  return (
    <svg viewBox="30 10 140 382" className="h-full w-auto max-w-full" role="img" aria-label={side === 'front' ? 'Vista frontal' : 'Vista posterior'}>
      <g fill="var(--em-surface-3)" opacity="0.55">
        <ellipse cx="100" cy="34" rx="17" ry="21" />
        {SILHOUETTE.map((d) => (
          <path key={d} d={d} />
        ))}
        {SIDE_SILHOUETTE.map((d) => (
          <g key={d}>
            <path d={d} />
            <path d={d} transform="translate(200,0) scale(-1,1)" />
          </g>
        ))}
        <ellipse cx="44" cy="208" rx="6" ry="11" />
        <ellipse cx="156" cy="208" rx="6" ry="11" />
      </g>
      {(Object.keys(map) as MuscleId[]).map((m) => {
        const { fill, opacity } = fillFor(m, props)
        const isSel = props.selected === m
        return (
          <g
            key={m}
            className={cx(interactive && 'cursor-pointer outline-none [&:hover>path]:brightness-125')}
            onClick={interactive ? () => props.onSelect!(m) : undefined}
            role={interactive ? 'button' : undefined}
            tabIndex={interactive ? 0 : undefined}
            aria-label={interactive ? MUSCLES[m].label : undefined}
            onKeyDown={interactive ? (e) => (e.key === 'Enter' || e.key === ' ') && props.onSelect!(m) : undefined}
          >
            <title>{MUSCLES[m].label}</title>
            {map[m]!.map((d) => (
              <g key={d}>
                {[false, true].map((mirror) => (
                  <path
                    key={String(mirror)}
                    d={d}
                    transform={mirror ? 'translate(200,0) scale(-1,1)' : undefined}
                    fill={fill}
                    fillOpacity={opacity}
                    stroke={isSel ? 'var(--em-text)' : 'var(--em-muscle-stroke)'}
                    strokeWidth={isSel ? 1.6 : 0.6}
                    strokeLinejoin="round"
                    style={{ transition: 'fill-opacity .3s, fill .3s' }}
                  />
                ))}
              </g>
            ))}
          </g>
        )
      })}
    </svg>
  )
}

export const MuscleMap = memo(function MuscleMap(props: MuscleMapProps) {
  const view = props.view ?? 'both'
  return (
    <div className={cx('flex items-stretch justify-center gap-2', props.className)}>
      {(view === 'front' || view === 'both') && (
        <figure className="flex h-full min-h-0 flex-col items-center">
          <div className="min-h-0 flex-1">
            <Body side="front" props={props} />
          </div>
          {props.showLabels !== false && view === 'both' && <figcaption className="mt-1 text-[10px] uppercase tracking-widest text-subtle">Frente</figcaption>}
        </figure>
      )}
      {(view === 'back' || view === 'both') && (
        <figure className="flex h-full min-h-0 flex-col items-center">
          <div className="min-h-0 flex-1">
            <Body side="back" props={props} />
          </div>
          {props.showLabels !== false && view === 'both' && <figcaption className="mt-1 text-[10px] uppercase tracking-widest text-subtle">Costas</figcaption>}
        </figure>
      )}
    </div>
  )
})

export function HeatLegend({ low = 'Pouco', high = 'Muito' }: { low?: string; high?: string }) {
  return (
    <div className="flex items-center gap-2 text-[11px] text-subtle">
      <span>{low}</span>
      <div className="h-1.5 w-24 rounded-full" style={{ background: 'linear-gradient(90deg, color-mix(in srgb, var(--em-accent) 18%, transparent), var(--em-accent))' }} />
      <span>{high}</span>
    </div>
  )
}
