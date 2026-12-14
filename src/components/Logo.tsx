import { cx } from './ui'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="em-logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF7A2E" />
          <stop offset="1" stopColor="#E5341A" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill="#0E0E10" />
      <path d="M140 352V170l116 116 116-116v182" fill="none" stroke="url(#em-logo-g)" strokeWidth="54" strokeLinejoin="miter" />
      <rect x="84" y="372" width="344" height="18" rx="9" fill="#F4F4F5" />
      <rect x="64" y="338" width="30" height="86" rx="10" fill="#F4F4F5" />
      <rect x="418" y="338" width="30" height="86" rx="10" fill="#F4F4F5" />
    </svg>
  )
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <div className={cx('flex items-center gap-2.5', className)}>
      <LogoMark className="size-9 shrink-0 rounded-[10px]" />
      {!compact && (
        <div className="leading-none">
          <div className="font-display text-[1.45rem] font-bold uppercase tracking-wide">
            El <span className="text-accent">Muscle</span>
          </div>
          <div className="mt-0.5 text-[10px] uppercase tracking-[0.18em] text-subtle">Evolua a cada repetição</div>
        </div>
      )}
    </div>
  )
}
