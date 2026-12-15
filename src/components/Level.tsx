import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Flame, User } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Sheet, cx } from './ui'
import { loadLedger, levelInfo, rankOf, RANKS, titleOf, TITLES, XP_RULES, type Attributes, type RankId } from '../services/xp'
import { PERFECT_DAY_XP } from '../services/habits'
import { fmtNumber } from '../lib/format'

export function useLedger() {
  return useLiveQuery(() => loadLedger(), [])
}

export function XpBar({ value, className }: { value: number; className?: string }) {
  return (
    <div
      className={cx('relative h-2 overflow-hidden rounded-[2px] border border-xp/25 bg-xp-soft', className)}
      role="progressbar"
      aria-valuenow={Math.round(value * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full bg-gradient-to-r from-accent to-xp shadow-[0_0_12px_var(--em-xp)] transition-[width] duration-700 ease-out"
        style={{ width: `${Math.max(0.02, Math.min(1, value)) * 100}%` }}
      />
      {/* marcas de 10% para o visual de medidor */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0,transparent_calc(10%-1px),var(--em-bg)_calc(10%-1px),var(--em-bg)_10%)] opacity-60" />
    </div>
  )
}

const HIGH_RANKS: RankId[] = ['A', 'S']

export function RankBadge({ rank, className }: { rank: RankId; className?: string }) {
  const high = HIGH_RANKS.includes(rank)
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-[3px] border px-1.5 font-display text-sm font-bold leading-5 tracking-[0.14em]',
        high ? 'border-arcane/60 bg-arcane/15 text-arcane [text-shadow:0_0_10px_var(--em-arcane)]' : 'border-xp/40 bg-xp-soft text-xp',
        className,
      )}
    >
      RANK {rank}
    </span>
  )
}

/** Janela de status do jogador: nível, título, rank, XP e sequência. */
export function PlayerCard({ name }: { name: string }) {
  const ledger = useLedger()
  const [open, setOpen] = useState(false)
  if (!ledger) return <div className="sys-window h-[150px] rounded-[var(--radius-card)]" />
  const lvl = levelInfo(ledger.total)
  const rank = rankOf(lvl.level)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="sys-window relative w-full overflow-hidden rounded-[var(--radius-card)] text-left transition active:scale-[0.99]">
        <div className="flex items-center justify-between border-b border-xp/20 px-4 py-2">
          <span className="sys-label sys-bracket text-[13px]">Status</span>
          <RankBadge rank={rank} />
        </div>
        <div className="flex items-center gap-4 px-4 pb-4 pt-3">
          <div className="flex w-[4.5rem] shrink-0 flex-col items-center">
            <span className="tabular text-glow-xp font-display text-[3.4rem] font-bold leading-[0.9] text-xp">{lvl.level}</span>
            <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-xp/80">Nível</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate font-display text-[1.4rem] font-bold uppercase leading-tight tracking-[0.06em]">{name}</p>
              {ledger.streak > 0 && (
                <span className="inline-flex shrink-0 items-center gap-0.5 text-sm font-semibold text-warning [text-shadow:0_0_10px_var(--em-warning)]" aria-label={`${ledger.streak} dias seguidos`}>
                  <Flame className="size-4 fill-current" />
                  {ledger.streak}
                </span>
              )}
            </div>
            <p className="truncate text-[13px] text-muted">
              <span className="text-subtle">Título:</span> {titleOf(lvl.level)}
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <span className="font-display text-xs font-bold tracking-widest text-xp">XP</span>
              <XpBar value={lvl.progress} className="flex-1" />
              <span className="tabular shrink-0 text-[11px] text-subtle">
                {fmtNumber(lvl.into, 0)}/{fmtNumber(lvl.need, 0)}
              </span>
            </div>
          </div>
        </div>
        <AttrRow attrs={ledger.attributes} />
      </button>
      <StatusSheet open={open} onClose={() => setOpen(false)} total={ledger.total} streak={ledger.streak} attrs={ledger.attributes} runKm={ledger.runKm} />
    </>
  )
}

export const ATTR_META: { key: keyof Attributes; short: string; label: string; hint: string }[] = [
  { key: 'str', short: 'FOR', label: 'Força', hint: '+1 a cada 40 séries e a cada 4 recordes' },
  { key: 'agi', short: 'AGI', label: 'Agilidade', hint: '+1 a cada 3 km corridos e 60 min de cardio' },
  { key: 'vit', short: 'VIT', label: 'Vitalidade', hint: 'Sobe com hábitos bons, cai com os ruins' },
  { key: 'dis', short: 'DIS', label: 'Disciplina', hint: '+1 a cada 2 missões e 7 dias de sequência' },
]

function AttrRow({ attrs }: { attrs: Attributes }) {
  return (
    <div className="grid grid-cols-4 border-t border-xp/15 bg-bg/30">
      {ATTR_META.map((a) => (
        <div key={a.key} className="flex flex-col items-center py-2">
          <span className="font-display text-[10px] font-bold tracking-[0.25em] text-arcane">{a.short}</span>
          <span className="tabular font-display text-lg font-bold leading-none text-fg">{attrs[a.key]}</span>
        </div>
      ))}
    </div>
  )
}

/** Botão de perfil (no celular o Perfil não fica na barra inferior). */
export function ProfileButton() {
  return (
    <Link to="/perfil" aria-label="Perfil e ajustes" className="flex size-10 items-center justify-center rounded-lg border border-xp/30 bg-xp-soft text-xp transition hover:shadow-[0_0_14px_-4px_var(--em-xp)] lg:hidden">
      <User className="size-5" />
    </Link>
  )
}

function StatusSheet({ open, onClose, total, streak, attrs, runKm }: { open: boolean; onClose: () => void; total: number; streak: number; attrs: Attributes; runKm: number }) {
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

      <h4 className="sys-label mb-2 mt-6 text-xs">Atributos</h4>
      <ul className="sys-panel divide-y divide-line rounded-lg text-sm">
        {ATTR_META.map((a) => (
          <li key={a.key} className="flex items-center gap-3 px-3.5 py-2.5">
            <span className="w-9 font-display font-bold tracking-[0.2em] text-arcane">{a.short}</span>
            <div className="min-w-0 flex-1">
              <p className="font-medium text-fg">{a.label}</p>
              <p className="text-xs text-subtle">{a.hint}</p>
            </div>
            <span className="tabular font-display text-2xl font-bold text-fg">{attrs[a.key]}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-subtle">{fmtNumber(runKm, 1)} km percorridos com GPS.</p>

      <h4 className="sys-label mb-2 mt-6 text-xs">Como ganhar XP</h4>
      <ul className="sys-panel divide-y divide-line rounded-lg text-sm">
        <Row label="Concluir um treino" xp={`+${XP_RULES.workout}`} />
        <Row label="Cada série concluída" xp={`+${XP_RULES.perSet}`} />
        <Row label="Recorde pessoal" xp={`+${XP_RULES.pr}`} />
        <Row label="Cardio (por minuto)" xp={`+${XP_RULES.cardioPerMin}`} />
        <Row label="Corrida/caminhada com GPS (por km)" xp={`+${XP_RULES.perKm}`} />
        <Row label="Missão diária cumprida" xp={`+${XP_RULES.questBonus}`} />
        <Row label="Hábito bom" xp="+ (você define)" />
        <Row label="Todos os hábitos bons do dia" xp={`+${PERFECT_DAY_XP}`} />
        <Row label="Hábito ruim (refri, fast food...)" xp="− (você define)" danger />
      </ul>

      <h4 className="sys-label mb-2 mt-6 text-xs">Próximas recompensas</h4>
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
    <div className="sys-panel rounded-lg py-3">
      <div className="tabular text-glow-xp font-display text-3xl font-bold leading-none text-xp">{value}</div>
      <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-subtle">{label}</div>
    </div>
  )
}

function Row({ label, xp, danger }: { label: string; xp: string; danger?: boolean }) {
  return (
    <li className="flex items-center justify-between gap-3 px-3.5 py-2.5">
      <span className="text-muted">{label}</span>
      <span className={cx('tabular shrink-0 font-semibold', danger ? 'text-danger' : 'text-xp')}>{xp} XP</span>
    </li>
  )
}
