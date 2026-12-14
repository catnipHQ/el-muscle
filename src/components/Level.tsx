import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Flame } from 'lucide-react'
import { Sheet, cx } from './ui'
import { loadLedger, levelInfo, rankOf, RANKS, titleOf, TITLES, XP_RULES, type RankId } from '../services/xp'
import { fmtNumber } from '../lib/format'

export function useLedger() {
  return useLiveQuery(() => loadLedger(), [])
}

export function XpBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cx('h-2 overflow-hidden rounded-full bg-surface-3', className)} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div
        className="h-full rounded-full bg-xp shadow-[0_0_12px_var(--em-xp)] transition-[width] duration-700 ease-out"
        style={{ width: `${Math.max(0.02, Math.min(1, value)) * 100}%` }}
      />
    </div>
  )
}

export function RankBadge({ rank, className }: { rank: RankId; className?: string }) {
  return (
    <span className={cx('inline-flex items-center rounded-md border border-xp/40 bg-xp-soft px-1.5 font-display text-sm font-bold leading-5 tracking-wider text-xp', className)}>
      RANK {rank}
    </span>
  )
}

/** Cartão de status do jogador: nível, título, rank, XP e sequência. */
export function PlayerCard({ name }: { name: string }) {
  const ledger = useLedger()
  const [open, setOpen] = useState(false)
  if (!ledger) return <div className="h-[104px] rounded-[var(--radius-card)] border border-line bg-surface" />
  const lvl = levelInfo(ledger.total)
  const rank = rankOf(lvl.level)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="glow-xp relative w-full overflow-hidden rounded-[var(--radius-card)] bg-surface p-4 text-left transition active:scale-[0.99]"
      >
        <div className="pointer-events-none absolute -right-10 -top-14 size-40 rounded-full bg-xp/10 blur-2xl" />
        <div className="relative flex items-center gap-3.5">
          <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl border border-xp/50 bg-xp-soft">
            <span className="text-[10px] font-semibold uppercase leading-none tracking-widest text-xp/80">Nível</span>
            <span className="tabular text-glow-xp font-display text-[1.9rem] font-bold leading-none text-xp">{lvl.level}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate font-display text-xl font-bold uppercase leading-tight tracking-wide">{name}</p>
              {ledger.streak > 0 && (
                <span className="inline-flex shrink-0 items-center gap-0.5 text-sm font-semibold text-accent" aria-label={`${ledger.streak} dias seguidos`}>
                  <Flame className="size-4 fill-current" />
                  {ledger.streak}
                </span>
              )}
            </div>
            <p className="truncate text-sm text-muted">{titleOf(lvl.level)}</p>
          </div>
        </div>
        <div className="relative mt-3.5 flex items-center gap-2.5">
          <RankBadge rank={rank} />
          <XpBar value={lvl.progress} className="flex-1" />
          <span className="tabular shrink-0 text-xs text-subtle">
            {fmtNumber(lvl.into, 0)}/{fmtNumber(lvl.need, 0)} XP
          </span>
        </div>
      </button>
      <StatusSheet open={open} onClose={() => setOpen(false)} total={ledger.total} streak={ledger.streak} />
    </>
  )
}

function StatusSheet({ open, onClose, total, streak }: { open: boolean; onClose: () => void; total: number; streak: number }) {
  const lvl = levelInfo(total)
  const rank = rankOf(lvl.level)
  const nextTitle = TITLES.find((t) => t.from > lvl.level)
  const nextRank = RANKS.find((r) => r.from > lvl.level)
  return (
    <Sheet open={open} onClose={onClose} title="Status">
      <div className="grid grid-cols-3 gap-2 text-center">
        <Box label="Nível" value={lvl.level} />
        <Box label="Rank" value={rank} />
        <Box label="Sequência" value={`${streak}d`} />
      </div>
      <p className="mt-3 text-center text-sm text-muted">
        {fmtNumber(total, 0)} XP no total · faltam <b className="text-fg">{fmtNumber(lvl.need - lvl.into, 0)} XP</b> para o nível {lvl.level + 1}
      </p>

      <h4 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wider text-subtle">Como ganhar XP</h4>
      <ul className="divide-y divide-line rounded-2xl border border-line text-sm">
        <Row label="Concluir um treino" xp={`+${XP_RULES.workout}`} />
        <Row label="Cada série concluída" xp={`+${XP_RULES.perSet}`} />
        <Row label="Recorde pessoal" xp={`+${XP_RULES.pr}`} />
        <Row label="Cardio (por minuto)" xp={`+${XP_RULES.cardioPerMin}`} />
        <Row label="Missão diária cumprida" xp={`+${XP_RULES.questBonus}`} />
      </ul>

      <h4 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wider text-subtle">Próximas recompensas</h4>
      <ul className="space-y-2 text-sm">
        {nextTitle && (
          <li className="flex items-center gap-2">
            <ChevronRight className="size-4 text-xp" /> Nível {nextTitle.from}: título <b>“{nextTitle.title}”</b>
          </li>
        )}
        {nextRank && (
          <li className="flex items-center gap-2">
            <ChevronRight className="size-4 text-xp" /> Nível {nextRank.from}: <b>Rank {nextRank.id}</b>
          </li>
        )}
      </ul>
      <p className="mt-5 text-xs text-subtle">Dias de descanso planejados não quebram a sequência.</p>
    </Sheet>
  )
}

function Box({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-line bg-surface-2 py-3">
      <div className="tabular font-display text-3xl font-bold leading-none text-xp">{value}</div>
      <div className="mt-1 text-xs text-subtle">{label}</div>
    </div>
  )
}

function Row({ label, xp }: { label: string; xp: string }) {
  return (
    <li className="flex items-center justify-between px-3.5 py-2.5">
      <span className="text-muted">{label}</span>
      <span className="tabular font-semibold text-xp">{xp} XP</span>
    </li>
  )
}
