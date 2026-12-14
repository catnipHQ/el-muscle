import { useMemo, useRef, useState } from 'react'
import { cx } from './ui'
import { fmtNumber } from '../lib/format'

export interface Point {
  x: number // timestamp ou índice
  y: number
  label?: string
}

function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) {
    const pad = Math.abs(min) * 0.05 || 1
    min -= pad
    max += pad
  }
  const span = max - min
  const step0 = span / count
  const mag = 10 ** Math.floor(Math.log10(step0))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) ?? step0
  const start = Math.floor(min / step) * step
  const ticks: number[] = []
  for (let v = start; v <= max + step * 0.5; v += step) ticks.push(Math.round(v * 1000) / 1000)
  return ticks
}

/** Média móvel simples — destaca a tendência e reduz o peso de oscilações diárias. */
export function movingAverage(points: Point[], window = 7): Point[] {
  return points.map((p, i) => {
    const from = points.filter((q) => q.x <= p.x && q.x > p.x - window * 86400000)
    const pts = from.length ? from : points.slice(Math.max(0, i - 2), i + 1)
    return { x: p.x, y: pts.reduce((s, q) => s + q.y, 0) / pts.length }
  })
}

export function LineChart({
  data,
  trend,
  height = 180,
  unit = '',
  formatX,
  className,
  digits = 1,
  ariaLabel,
}: {
  data: Point[]
  trend?: Point[]
  height?: number
  unit?: string
  formatX?: (x: number) => string
  className?: string
  digits?: number
  ariaLabel: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const ref = useRef<SVGSVGElement>(null)
  const W = 600
  const H = height
  const pad = { l: 40, r: 12, t: 12, b: 24 }
  const all = [...data, ...(trend ?? [])]
  const { xs, ticks, xMin, xMax } = useMemo(() => {
    const ys = all.map((p) => p.y)
    const t = niceTicks(Math.min(...ys), Math.max(...ys))
    return { xs: all.map((p) => p.x), ticks: t, xMin: Math.min(...all.map((p) => p.x)), xMax: Math.max(...all.map((p) => p.x)) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, trend])
  void xs
  if (!data.length) return null
  const yMin = ticks[0]
  const yMax = ticks[ticks.length - 1]
  const sx = (x: number) => pad.l + (xMax === xMin ? (W - pad.l - pad.r) / 2 : ((x - xMin) / (xMax - xMin)) * (W - pad.l - pad.r))
  const sy = (y: number) => pad.t + (1 - (y - yMin) / (yMax - yMin || 1)) * (H - pad.t - pad.b)
  const path = (pts: Point[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ')
  const main = trend ?? data
  const area = `${path(main)} L${sx(main[main.length - 1].x)},${H - pad.b} L${sx(main[0].x)},${H - pad.b} Z`
  const onMove = (e: React.PointerEvent) => {
    const rect = ref.current!.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * W
    let best = 0
    data.forEach((p, i) => {
      if (Math.abs(sx(p.x) - x) < Math.abs(sx(data[best].x) - x)) best = i
    })
    setHover(best)
  }
  const h = hover !== null ? data[hover] : null
  const xLabels = [data[0], data[Math.floor(data.length / 2)], data[data.length - 1]].filter((p, i, a) => a.indexOf(p) === i)
  return (
    <div className={cx('relative', className)}>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        style={{ height }}
        preserveAspectRatio="none"
        role="img"
        aria-label={ariaLabel}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="em-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--em-accent)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--em-accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} stroke="var(--em-border)" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
            <text x={pad.l - 8} y={sy(t) + 4} textAnchor="end" fontSize="11" fill="var(--em-subtle)">
              {fmtNumber(t, 1)}
            </text>
          </g>
        ))}
        <path d={area} fill="url(#em-area)" />
        {trend && <path d={path(data)} fill="none" stroke="var(--em-subtle)" strokeWidth="1.2" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />}
        <path d={path(main)} fill="none" stroke="var(--em-accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {data.length <= 40 && data.map((p, i) => <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={hover === i ? 5 : 3} fill={trend ? 'var(--em-surface-3)' : 'var(--em-accent)'} stroke="var(--em-surface)" strokeWidth="1.5" />)}
        {h && <line x1={sx(h.x)} x2={sx(h.x)} y1={pad.t} y2={H - pad.b} stroke="var(--em-muted)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        {formatX &&
          xLabels.map((p, i) => (
            <text key={i} x={sx(p.x)} y={H - 6} fontSize="11" fill="var(--em-subtle)" textAnchor={i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle'}>
              {formatX(p.x)}
            </text>
          ))}
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-0 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs shadow-lg" style={{ left: `clamp(0px, calc(${(sx(h.x) / W) * 100}% - 50px), calc(100% - 110px))` }}>
          <div className="tabular font-semibold text-fg">
            {fmtNumber(h.y, digits)} {unit}
          </div>
          <div className="text-subtle">{h.label ?? formatX?.(h.x)}</div>
        </div>
      )}
    </div>
  )
}

export function BarChart({
  data,
  height = 160,
  unit = '',
  highlightLast,
  className,
  ariaLabel,
  target,
}: {
  data: { label: string; value: number; sub?: string }[]
  height?: number
  unit?: string
  highlightLast?: boolean
  className?: string
  ariaLabel: string
  target?: number
}) {
  const max = Math.max(1, target ?? 0, ...data.map((d) => d.value))
  return (
    <div className={cx('w-full', className)} role="img" aria-label={ariaLabel}>
      <div className="relative flex items-end gap-1.5" style={{ height }}>
        {target !== undefined && (
          <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-muted/50" style={{ bottom: `${(target / max) * 100}%` }}>
            <span className="absolute -top-4 right-0 text-[10px] text-subtle">meta {fmtNumber(target, 0)}</span>
          </div>
        )}
        {data.map((d, i) => (
          <div key={i} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${d.label}: ${fmtNumber(d.value)} ${unit}`}>
            <span className="tabular mb-1 text-[10px] text-subtle opacity-0 transition group-hover:opacity-100">{fmtNumber(d.value, 0)}</span>
            <div
              className={cx('w-full max-w-9 rounded-t-md transition-[height] duration-500', highlightLast && i === data.length - 1 ? 'bg-accent' : 'bg-accent/45')}
              style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value > 0 ? 3 : 0 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {data.map((d, i) => (
          <div key={i} className="min-w-0 flex-1 truncate text-center text-[10px] text-subtle">
            {d.label}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Barras horizontais (ex.: séries por grupo muscular). */
export function HBars({ data, max, unit = '', className }: { data: { label: string; value: number; target?: number; tone?: 'ok' | 'low' | 'high' }[]; max?: number; unit?: string; className?: string }) {
  const m = max ?? Math.max(1, ...data.map((d) => Math.max(d.value, d.target ?? 0)))
  return (
    <div className={cx('space-y-2.5', className)}>
      {data.map((d) => (
        <div key={d.label}>
          <div className="mb-1 flex justify-between text-xs">
            <span className="text-muted">{d.label}</span>
            <span className="tabular font-medium text-fg">
              {fmtNumber(d.value)} {unit}
              {d.target !== undefined && <span className="font-normal text-subtle"> / {fmtNumber(d.target)}</span>}
            </span>
          </div>
          <div className="relative h-2 rounded-full bg-surface-3">
            <div
              className={cx('h-full rounded-full', d.tone === 'low' ? 'bg-warning' : d.tone === 'high' ? 'bg-danger' : 'bg-accent')}
              style={{ width: `${Math.min(100, (d.value / m) * 100)}%` }}
            />
            {d.target !== undefined && <div className="absolute -top-0.5 h-3 w-0.5 rounded bg-fg/60" style={{ left: `${Math.min(100, (d.target / m) * 100)}%` }} />}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Calendário de consistência (estilo mapa de calor) das últimas N semanas. */
export function ActivityHeatmap({ days, weeks = 16, className }: { days: Map<string, number>; weeks?: number; className?: string }) {
  const today = new Date()
  const start = new Date(today)
  start.setDate(start.getDate() - ((today.getDay() + 6) % 7) - (weeks - 1) * 7)
  const cols: { iso: string; v: number; future: boolean }[][] = []
  for (let w = 0; w < weeks; w++) {
    const col = []
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start)
      dt.setDate(start.getDate() + w * 7 + d)
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
      col.push({ iso, v: days.get(iso) ?? 0, future: dt > today })
    }
    cols.push(col)
  }
  return (
    <div className={cx('flex gap-[3px] overflow-x-auto', className)} role="img" aria-label="Calendário de atividades">
      {cols.map((c, i) => (
        <div key={i} className="flex flex-col gap-[3px]">
          {c.map((d) => (
            <div
              key={d.iso}
              title={`${d.iso.split('-').reverse().join('/')}: ${d.v ? `${d.v} atividade(s)` : 'sem registro'}`}
              className={cx('size-3.5 rounded-[3px]', d.future ? 'bg-transparent' : d.v === 0 ? 'bg-surface-3' : d.v === 1 ? 'bg-accent/55' : 'bg-accent')}
            />
          ))}
        </div>
      ))}
    </div>
  )
}
