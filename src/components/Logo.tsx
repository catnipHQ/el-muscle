import { useId } from 'react'
import { cx } from './ui'

/** Marca do El Rise: um portal brilhante atravessado por uma lâmina que sobe. */
export function LogoMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={`${id}bg`} cx="50%" cy="42%" r="70%">
          <stop offset="0" stopColor="#1a1240" />
          <stop offset="0.55" stopColor="#0a0820" />
          <stop offset="1" stopColor="#030309" />
        </radialGradient>
        <linearGradient id={`${id}ring`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6FE3FF" />
          <stop offset="0.5" stopColor="#4B7BFF" />
          <stop offset="1" stopColor="#9B5CFF" />
        </linearGradient>
        <radialGradient id={`${id}core`} cx="50%" cy="55%" r="55%">
          <stop offset="0" stopColor="#7A5CFF" stopOpacity="0.55" />
          <stop offset="1" stopColor="#2A1A6B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}blade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.6" stopColor="#BFF1FF" />
          <stop offset="1" stopColor="#5FB8FF" />
        </linearGradient>
        <filter id={`${id}glow`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="10" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#${id}bg)`} />
      <ellipse cx="256" cy="262" rx="124" ry="168" fill={`url(#${id}core)`} />
      <ellipse cx="256" cy="262" rx="124" ry="168" fill="none" stroke={`url(#${id}ring)`} strokeWidth="20" filter={`url(#${id}glow)`} />
      <path d="M256 52 L316 186 L278 168 L278 410 L256 448 L234 410 L234 168 L196 186 Z" fill={`url(#${id}blade)`} filter={`url(#${id}glow)`} />
    </svg>
  )
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <div className={cx('flex items-center gap-2.5', className)}>
      <LogoMark className="size-10 shrink-0 rounded-[11px] shadow-[0_0_18px_-4px_var(--em-arcane)]" />
      {!compact && (
        <div className="leading-none">
          <div className="font-display text-[1.6rem] font-bold uppercase tracking-[0.12em]">
            El <span className="text-glow-xp text-xp">Rise</span>
          </div>
          <div className="mt-0.5 text-[10px] uppercase tracking-[0.22em] text-arcane/90">Sistema do Jogador</div>
        </div>
      )}
    </div>
  )
}
