import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Plus, Ruler, Trash2, TrendingDown, TrendingUp, Minus } from 'lucide-react'
import { db } from '../../db/db'
import type { BodyEntry } from '../../db/models'
import { useProfile, useSettings } from '../../app/hooks'
import { useToast } from '../../app/toast'
import { LineChart, movingAverage, type Point } from '../../components/Charts'
import { Badge, Button, Card, Chip, ConfirmSheet, EmptyState, Field, Input, SectionTitle, Segmented, Sheet, Textarea, cx } from '../../components/ui'
import { addDays, formatDateBR, isoDate, parseIso } from '../../lib/dates'
import { fmtNumber } from '../../lib/format'
import { uid } from '../../lib/id'

type MetricKey = 'weightKg' | 'abdomenCm' | 'waistCm' | 'chestCm' | 'armCm' | 'forearmCm' | 'thighCm' | 'calfCm' | 'hipCm' | 'bodyFatPct'

export const METRICS: { key: MetricKey; label: string; unit: string; lowerIsBetter?: boolean }[] = [
  { key: 'weightKg', label: 'Peso', unit: 'kg' },
  { key: 'abdomenCm', label: 'Abdômen', unit: 'cm', lowerIsBetter: true },
  { key: 'waistCm', label: 'Cintura', unit: 'cm', lowerIsBetter: true },
  { key: 'chestCm', label: 'Peitoral', unit: 'cm' },
  { key: 'armCm', label: 'Braço', unit: 'cm' },
  { key: 'forearmCm', label: 'Antebraço', unit: 'cm' },
  { key: 'thighCm', label: 'Coxa', unit: 'cm' },
  { key: 'calfCm', label: 'Panturrilha', unit: 'cm' },
  { key: 'hipCm', label: 'Quadril', unit: 'cm' },
  { key: 'bodyFatPct', label: 'Gordura corporal', unit: '%', lowerIsBetter: true },
]

type Range = '30' | '90' | '365' | 'all'

export function BodyTab({ openNew, onCloseNew }: { openNew: boolean; onCloseNew: () => void }) {
  const entries = useLiveQuery(() => db.body.orderBy('date').toArray(), [])
  const profile = useProfile()
  const settings = useSettings()
  const [metric, setMetric] = useState<MetricKey>('weightKg')
  const [range, setRange] = useState<Range>('90')
  const [edit, setEdit] = useState<BodyEntry | null>(null)
  const [del, setDel] = useState<BodyEntry | null>(null)

  useEffect(() => {
    if (openNew && entries) {
      const today = isoDate()
      setEdit(entries.find((e) => e.date === today) ?? { id: '', date: today })
    }
  }, [openNew, entries])

  const m = METRICS.find((x) => x.key === metric)!
  const lossGoal = profile?.goals.primary === 'perder_gordura' || profile?.goals.primary === 'gordura_abdominal' || profile?.goals.primary === 'definicao'
  const lowerIsBetter = metric === 'weightKg' ? lossGoal || (profile?.targetWeightKg !== undefined && profile.targetWeightKg < profile.weightKg) : m.lowerIsBetter

  const { points, trend, all } = useMemo(() => {
    const all = (entries ?? []).filter((e) => typeof e[metric] === 'number').map<Point>((e) => ({ x: parseIso(e.date).getTime(), y: e[metric] as number }))
    const from = range === 'all' ? 0 : addDays(new Date(), -Number(range)).getTime()
    const trendAll = movingAverage(all, metric === 'weightKg' ? 7 : 21)
    return { all, points: all.filter((p) => p.x >= from), trend: trendAll.filter((p) => p.x >= from) }
  }, [entries, metric, range])

  if (!entries) return null

  const latest = all[all.length - 1]
  const first = points[0]
  const tFirst = trend[0]
  const tLast = trend[trend.length - 1]
  const delta = tFirst && tLast && trend.length > 1 ? tLast.y - tFirst.y : undefined
  const per = delta !== undefined && tFirst && tLast ? (delta / Math.max(1, (tLast.x - tFirst.x) / (7 * 86400000))) : undefined
  const counts = Object.fromEntries(METRICS.map((x) => [x.key, entries.filter((e) => typeof e[x.key] === 'number').length]))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{entries.length ? `${entries.length} registros` : 'Sem registros ainda'}</p>
        <Button icon={<Plus className="size-4" />} onClick={() => setEdit(entries.find((e) => e.date === isoDate()) ?? { id: '', date: isoDate() })}>
          Registrar medidas
        </Button>
      </div>

      {entries.length === 0 ? (
        <EmptyState
          icon={<Ruler className="size-6" />}
          title="Comece pelo peso de hoje"
          text="Pese-se de preferência pela manhã, em jejum e após ir ao banheiro. Meça a cintura na altura do umbigo, sem contrair o abdômen."
        />
      ) : (
        <>
          <div className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4">
            {METRICS.map((x) => (
              <Chip key={x.key} selected={metric === x.key} onClick={() => setMetric(x.key)} className="shrink-0">
                {x.label}
                {counts[x.key] ? <span className="ml-1 text-[11px] opacity-60">{counts[x.key]}</span> : null}
              </Chip>
            ))}
          </div>

          <Card className="p-4">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wider text-subtle">{m.label} · atual</p>
                <p className="tabular font-display text-4xl font-bold leading-none">
                  {latest ? fmtNumber(latest.y) : '—'} <span className="text-lg font-semibold text-muted">{m.unit}</span>
                </p>
                {latest && <p className="mt-1 text-xs text-subtle">em {formatDateBR(isoDate(new Date(latest.x)), { day: '2-digit', month: 'short', year: 'numeric' })}</p>}
              </div>
              <Segmented<Range>
                size="sm"
                value={range}
                onChange={setRange}
                options={[
                  { value: '30', label: 'Mês' },
                  { value: '90', label: '3 meses' },
                  { value: '365', label: 'Ano' },
                  { value: 'all', label: 'Tudo' },
                ]}
              />
            </div>
            {points.length >= 2 ? (
              <LineChart
                data={points}
                trend={trend}
                unit={` ${m.unit}`}
                formatX={(x) => formatDateBR(isoDate(new Date(x)), { day: '2-digit', month: '2-digit' })}
                ariaLabel={`Gráfico de ${m.label}`}
              />
            ) : (
              <p className="py-10 text-center text-sm text-muted">{points.length === 1 ? 'Registre mais uma medida para ver o gráfico.' : 'Sem registros neste período.'}</p>
            )}
            {delta !== undefined && (
              <TrendNote delta={delta} perWeek={per} unit={m.unit} lowerIsBetter={!!lowerIsBetter} firstValue={first?.y} />
            )}
          </Card>

          {metric === 'weightKg' && profile?.targetWeightKg && latest && (
            <Card className="p-4">
              <p className="text-sm text-muted">
                Peso alvo: <b className="text-fg">{fmtNumber(profile.targetWeightKg)} kg</b> · faltam{' '}
                <b className="text-fg">{fmtNumber(Math.abs(latest.y - profile.targetWeightKg))} kg</b>
              </p>
              <p className="mt-1.5 text-xs text-subtle">
                Um ritmo sustentável costuma ficar entre 0,25% e 1% do peso corporal por semana. Mudanças mais rápidas tendem a sacrificar massa muscular.
              </p>
            </Card>
          )}

          {(metric === 'abdomenCm' || metric === 'waistCm') && (
            <p className="rounded-2xl bg-surface-2 p-4 text-sm text-muted">
              A redução da gordura abdominal acontece junto com a perda de gordura do corpo todo, com déficit calórico, treino de força e cardio. Exercícios abdominais fortalecem o core, mas não queimam gordura localizada (Vispute et al., 2011).
            </p>
          )}

          <section>
            <SectionTitle>Registros</SectionTitle>
            <Card className="divide-y divide-line">
              {[...entries].reverse().slice(0, 40).map((e) => {
                const vals = METRICS.filter((x) => typeof e[x.key] === 'number')
                return (
                  <div key={e.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">
                        {formatDateBR(e.date, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                        {e.demo && <Badge className="ml-2">demo</Badge>}
                      </p>
                      <p className="tabular truncate text-sm text-muted">{vals.map((x) => `${x.label} ${fmtNumber(e[x.key] as number)}${x.unit === '%' ? '%' : ` ${x.unit}`}`).join(' · ') || e.notes || '—'}</p>
                    </div>
                    <button type="button" aria-label="Editar registro" onClick={() => setEdit(e)} className="rounded-lg p-2 text-subtle hover:bg-surface-2 hover:text-fg">
                      <Pencil className="size-4" />
                    </button>
                    <button type="button" aria-label="Excluir registro" onClick={() => setDel(e)} className="rounded-lg p-2 text-subtle hover:bg-surface-2 hover:text-danger">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                )
              })}
            </Card>
          </section>
        </>
      )}

      <EntrySheet
        entry={edit}
        abFocus={settings.abFocus}
        onClose={() => {
          setEdit(null)
          if (openNew) onCloseNew()
        }}
      />
      <ConfirmSheet open={!!del} onClose={() => setDel(null)} onConfirm={() => del && void db.body.delete(del.id)} title="Excluir registro?" message="As medidas desta data serão removidas." confirmLabel="Excluir" danger />
    </div>
  )
}

function TrendNote({ delta, perWeek, unit, lowerIsBetter, firstValue }: { delta: number; perWeek?: number; unit: string; lowerIsBetter: boolean; firstValue?: number }) {
  const flat = Math.abs(delta) < (unit === 'kg' ? 0.2 : unit === '%' ? 0.3 : 0.3)
  const good = !flat && (lowerIsBetter ? delta < 0 : delta > 0)
  const Icon = flat ? Minus : delta < 0 ? TrendingDown : TrendingUp
  return (
    <div className={cx('mt-3 flex items-start gap-2.5 rounded-xl p-3 text-sm', flat ? 'bg-surface-2 text-muted' : good ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning')}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <p>
        {flat ? 'Tendência estável no período.' : `Tendência de ${delta > 0 ? '+' : ''}${fmtNumber(delta)} ${unit} no período`}
        {!flat && perWeek !== undefined && Number.isFinite(perWeek) && ` (≈ ${perWeek > 0 ? '+' : ''}${fmtNumber(perWeek, 2)} ${unit}/semana)`}
        {!flat && firstValue ? '.' : ''}{' '}
        <span className="text-subtle">A linha de tendência (média móvel) suaviza as variações diárias de água e alimentação.</span>
      </p>
    </div>
  )
}

function EntrySheet({ entry, onClose, abFocus }: { entry: BodyEntry | null; onClose: () => void; abFocus: boolean }) {
  const [d, setD] = useState<BodyEntry | null>(entry)
  const [saving, setSaving] = useState(false)
  const toast = useToast()
  useEffect(() => setD(entry), [entry])
  if (!entry || !d) return null
  const num = (v: string) => (v === '' ? undefined : Number(v.replace(',', '.')))
  const field = (k: MetricKey) => {
    const meta = METRICS.find((x) => x.key === k)!
    return (
      <Field key={k} label={meta.label}>
        <Input type="number" inputMode="decimal" step="0.1" min={0} suffix={meta.unit} value={d[k] ?? ''} onChange={(e) => setD({ ...d, [k]: num(e.target.value) })} />
      </Field>
    )
  }
  const order: MetricKey[] = abFocus ? ['weightKg', 'abdomenCm', 'waistCm', 'bodyFatPct', 'hipCm', 'chestCm', 'armCm', 'forearmCm', 'thighCm', 'calfCm'] : METRICS.map((x) => x.key)
  const save = async () => {
    const values = METRICS.map((x) => d[x.key]).filter((v) => typeof v === 'number')
    if (values.some((v) => !Number.isFinite(v) || (v as number) <= 0 || (v as number) > 400)) {
      toast('Confira os valores: use números positivos.', 'error')
      return
    }
    if (!values.length && !d.notes) {
      toast('Preencha ao menos uma medida.', 'error')
      return
    }
    setSaving(true)
    const rec: BodyEntry = { ...d, id: d.id || uid('body') }
    await db.body.put(rec)
    // Atualiza o peso do perfil quando este é o registro mais recente
    if (rec.weightKg) {
      const newest = await db.body.orderBy('date').filter((b) => !!b.weightKg).last()
      if (newest?.id === rec.id) await db.profile.update('me', { weightKg: rec.weightKg, updatedAt: Date.now() })
    }
    setSaving(false)
    toast('Medidas salvas', 'success')
    onClose()
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={entry.id ? 'Editar medidas' : 'Novo registro'}
      footer={
        <Button block size="lg" onClick={save} loading={saving}>
          Salvar
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label="Data">
          <Input type="date" value={d.date} max={isoDate()} onChange={(e) => setD({ ...d, date: e.target.value || isoDate() })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">{order.map(field)}</div>
        <Field label="Observações">
          <Textarea rows={2} value={d.notes ?? ''} onChange={(e) => setD({ ...d, notes: e.target.value || undefined })} />
        </Field>
        <p className="text-xs text-subtle">Todos os campos são opcionais. Meça sempre nas mesmas condições (horário, local da fita, postura) para comparações confiáveis.</p>
      </div>
    </Sheet>
  )
}
