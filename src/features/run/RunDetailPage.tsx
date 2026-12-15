import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, Trash2 } from 'lucide-react'
import { db } from '../../db/db'
import type { RunKind } from '../../db/models'
import { useToast } from '../../app/toast'
import { ConfirmSheet, IconButton, PageHeader, SectionTitle, Spinner, cx } from '../../components/ui'
import { formatDateBR } from '../../lib/dates'
import { fmtDuration, fmtNumber } from '../../lib/format'
import { cardioXp } from '../../services/xp'
import { RUN_LABEL, fmtPace } from '../../services/run'
import { RunMap } from './RunMap'

export default function RunDetailPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const r = useLiveQuery(async () => (id ? ((await db.cardio.get(id)) ?? null) : null), [id])
  const [del, setDel] = useState(false)
  if (r === undefined) return <Spinner />
  if (r === null)
    return (
      <div>
        <PageHeader title="Atividade não encontrada" />
      </div>
    )

  const moving = r.movingSec ?? r.minutes * 60
  const pace = r.distanceKm ? moving / r.distanceKm : null
  const splits = r.splits ?? []
  const best = splits.length ? Math.min(...splits) : 0
  const worst = splits.length ? Math.max(...splits) : 0
  const start = new Date(r.startedAt)

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={r.title ?? RUN_LABEL[r.kind as RunKind] ?? 'Atividade'}
        subtitle={`${formatDateBR(r.date, { weekday: 'long', day: '2-digit', month: 'long' })} · ${start.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`}
        back={
          <IconButton label="Voltar" onClick={() => nav(-1)} className="-ml-2">
            <ChevronLeft className="size-6" />
          </IconButton>
        }
        action={
          <IconButton label="Excluir atividade" onClick={() => setDel(true)} className="hover:text-danger">
            <Trash2 className="size-5" />
          </IconButton>
        }
      />

      {r.route && r.route.some((s) => s.length > 1) ? (
        <section className="sys-window mb-4 overflow-hidden rounded-[var(--radius-card)]">
          <RunMap segments={r.route} className="h-72 sm:h-96" />
        </section>
      ) : (
        <p className="mb-4 rounded-[var(--radius-card)] border border-dashed border-line px-6 py-6 text-center text-sm text-muted">Sem trajeto gravado nesta atividade.</p>
      )}

      <section className="sys-window mb-5 rounded-[var(--radius-card)] p-4">
        <div className="flex items-end justify-between gap-3 border-b border-xp/15 pb-3">
          <div>
            <p className="tabular text-glow-xp font-display text-6xl font-bold leading-[0.85] text-xp">{fmtNumber(r.distanceKm ?? 0, 2)}</p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-[0.3em] text-subtle">Quilômetros</p>
          </div>
          <span className="rounded-md border border-xp/40 bg-xp-soft px-2 py-1 font-display text-lg font-bold text-xp">+{cardioXp(r)} XP</span>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <Item label="Tempo em movimento" value={fmtDuration(moving)} />
          <Item label="Ritmo médio" value={`${fmtPace(pace)} /km`} />
          <Item label="Velocidade média" value={`${fmtNumber(r.speedKmh ?? 0, 1)} km/h`} />
          <Item label="Tempo total" value={fmtDuration(r.minutes * 60)} />
          <Item label="Passos" value={r.steps ? fmtNumber(r.steps, 0) : '—'} />
          <Item label="Ganho de elevação" value={r.elevGainM != null ? `${r.elevGainM} m` : '—'} />
          <Item label="Calorias (est.)" value={`${fmtNumber(r.kcalEstimate, 0)} kcal`} />
          <Item label="Intensidade" value={r.intensity[0].toUpperCase() + r.intensity.slice(1)} />
        </dl>
        {r.notes && <p className="mt-4 border-t border-xp/15 pt-3 text-sm text-muted">{r.notes}</p>}
      </section>

      {splits.length > 0 && (
        <section>
          <SectionTitle>Parciais</SectionTitle>
          <div className="sys-panel overflow-hidden rounded-[var(--radius-card)]">
            <div className="grid grid-cols-[3rem_4.5rem_1fr] gap-3 border-b border-line px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-subtle">
              <span>Km</span>
              <span>Ritmo</span>
              <span />
            </div>
            {splits.map((s, i) => (
              <div key={i} className="grid grid-cols-[3rem_4.5rem_1fr] items-center gap-3 px-4 py-2 text-sm">
                <span className="tabular text-muted">{i + 1}</span>
                <span className={cx('tabular font-semibold', s === best && splits.length > 1 && 'text-success')}>{fmtPace(s)}</span>
                <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                  {/* Barra maior = km mais rápido */}
                  <div className={cx('h-full rounded-full', s === best ? 'bg-success shadow-[0_0_8px_var(--em-success)]' : 'bg-gradient-to-r from-accent to-xp')} style={{ width: `${worst === best ? 100 : 35 + ((worst - s) / (worst - best)) * 65}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <ConfirmSheet
        open={del}
        onClose={() => setDel(false)}
        onConfirm={async () => {
          await db.cardio.delete(r.id)
          toast('Atividade excluída')
          nav('/corrida', { replace: true })
        }}
        title="Excluir atividade?"
        message="O trajeto e os dados desta atividade serão apagados, e o XP dela sai do seu total."
        confirmLabel="Excluir"
        danger
      />
    </div>
  )
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-[11px] uppercase tracking-wider text-subtle">{label}</dt>
      <dd className="tabular mt-0.5 truncate font-display text-xl font-bold normal-case">{value}</dd>
    </div>
  )
}
