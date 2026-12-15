import { clsx } from 'clsx'
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { Loader2, Minus, Plus, X } from 'lucide-react'

export const cx = clsx

// ---------------------------------------------------------------- Button
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
type Size = 'sm' | 'md' | 'lg' | 'xl' | 'icon'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  icon?: ReactNode
  block?: boolean
}

const variants: Record<Variant, string> = {
  primary: 'glow-accent bg-accent bg-gradient-to-b from-white/14 to-transparent text-on-accent hover:bg-accent-strong active:brightness-95 font-semibold',
  secondary: 'bg-surface-2/80 text-fg hover:bg-surface-3 border border-line hover:border-xp/40',
  ghost: 'text-fg hover:bg-surface-2',
  danger: 'bg-danger/12 text-danger hover:bg-danger/20 border border-danger/30',
  outline: 'border border-xp/30 text-fg hover:bg-xp-soft',
}
const sizes: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5 rounded-xl',
  md: 'h-11 px-4 text-[15px] gap-2 rounded-xl',
  lg: 'h-13 px-5 font-display text-[1.15rem] uppercase tracking-[0.12em] gap-2 rounded-xl',
  xl: 'h-16 px-6 font-display text-[1.35rem] uppercase tracking-[0.12em] gap-2.5 rounded-xl',
  icon: 'h-11 w-11 rounded-xl',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, block, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex select-none items-center justify-center whitespace-nowrap transition-[background,border-color,transform,opacity] duration-150 active:scale-[0.98] disabled:opacity-45 disabled:active:scale-100',
        variants[variant],
        sizes[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  )
})

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx('inline-flex size-11 items-center justify-center rounded-xl text-muted transition hover:bg-surface-2 hover:text-fg active:scale-95', className)}
      {...rest}
    >
      {children}
    </button>
  )
}

// ---------------------------------------------------------------- Card
export function Card({ className, children, as: As = 'div', ...rest }: { className?: string; children: ReactNode; as?: 'div' | 'section' | 'article' } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <As className={cx('sys-panel rounded-[var(--radius-card)]', className)} {...rest}>
      {children}
    </As>
  )
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('mb-3 flex items-end justify-between gap-3', className)}>
      <h2 className="flex items-center gap-2 font-display text-[1.3rem] font-semibold uppercase leading-none tracking-[0.08em] text-fg">
        <span aria-hidden className="h-4 w-[3px] rounded-full bg-xp shadow-[0_0_8px_var(--em-xp)]" />
        {children}
      </h2>
      {action}
    </div>
  )
}

export function PageHeader({ title, subtitle, action, back }: { title: string; subtitle?: ReactNode; action?: ReactNode; back?: ReactNode }) {
  return (
    <header className="mb-5 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-2">
        {back}
        <div className="min-w-0">
          <h1 className="font-display text-[2rem] font-bold uppercase leading-[0.95] tracking-[0.06em] [text-shadow:0_0_22px_color-mix(in_srgb,var(--em-accent)_45%,transparent)]">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="flex shrink-0 items-center gap-1">{action}</div>}
    </header>
  )
}

// ---------------------------------------------------------------- Badge / Chip
export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'; className?: string }) {
  const tones = {
    neutral: 'bg-surface-3 text-muted',
    accent: 'bg-accent-soft text-accent',
    success: 'bg-success/12 text-success',
    warning: 'bg-warning/14 text-warning',
    danger: 'bg-danger/12 text-danger',
    info: 'bg-info/12 text-info',
  }
  return <span className={cx('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium', tones[tone], className)}>{children}</span>
}

export function Chip({ selected, onClick, children, className, disabled }: { selected?: boolean; onClick?: () => void; children: ReactNode; className?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm transition active:scale-[0.97] disabled:opacity-40',
        selected ? 'border-accent bg-accent-soft text-fg' : 'border-line bg-surface text-muted hover:text-fg',
        className,
      )}
    >
      {children}
    </button>
  )
}

// ---------------------------------------------------------------- Segmented
export function Segmented<T extends string>({ value, onChange, options, className, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string; size?: 'sm' | 'md' }) {
  return (
    <div role="tablist" className={cx('flex rounded-xl border border-line bg-surface-2 p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'min-w-0 flex-1 truncate rounded-lg px-2 font-medium transition sm:px-3',
            size === 'sm' ? 'h-8 text-xs' : 'h-9 text-sm',
            value === o.value ? 'bg-accent-soft text-fg shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--em-accent)_55%,transparent)]' : 'text-muted hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- Form fields
export function Field({ label, hint, children, error }: { label: ReactNode; hint?: ReactNode; children: ReactNode; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-fg">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-subtle">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  )
}

const inputCls =
  'h-12 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-[15px] text-fg placeholder:text-subtle outline-none transition focus:border-accent focus:bg-surface focus:shadow-[0_0_0_3px_var(--em-accent-soft)]'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { suffix?: string }>(function Input({ className, suffix, ...rest }, ref) {
  if (!suffix) return <input ref={ref} className={cx(inputCls, className)} {...rest} />
  return (
    <div className="relative">
      <input ref={ref} className={cx(inputCls, 'pr-12', className)} {...rest} />
      <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-subtle">{suffix}</span>
    </div>
  )
})

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(inputCls, 'appearance-none bg-[length:16px] pr-9', className)} {...rest}>
      {children}
    </select>
  )
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(inputCls, 'h-auto min-h-24 py-3', className)} {...rest} />
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode }) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-[15px] text-fg">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-subtle">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-accent shadow-[0_0_14px_-3px_var(--em-accent)]' : 'bg-surface-3')}
      >
        <span className={cx('absolute top-1 size-5 rounded-full bg-white shadow transition-all', checked ? 'left-6' : 'left-1')} />
      </button>
    </div>
  )
}

/** Campo numérico com botões grandes de − e + (uso com uma mão durante o treino). */
export function Stepper({
  value,
  onChange,
  step = 1,
  min = 0,
  max = 9999,
  suffix,
  label,
  size = 'md',
  decimals = 2,
}: {
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  max?: number
  suffix?: string
  label?: string
  /** 'auto' = compacto no celular e grande a partir de 640px */
  size?: 'md' | 'lg' | 'auto'
  decimals?: number
}) {
  const fix = (n: number) => Math.min(max, Math.max(min, Math.round(n * 10 ** decimals) / 10 ** decimals))
  const btn = cx(
    'flex shrink-0 items-center justify-center bg-surface-3 text-fg transition active:scale-95 active:bg-accent-soft',
    size === 'lg' ? 'size-12 rounded-xl' : size === 'auto' ? 'h-12 w-8 rounded-lg sm:w-12 sm:rounded-xl' : 'size-10 rounded-xl',
  )
  return (
    <div className={cx("flex items-center", size === "auto" ? "gap-0.5 sm:gap-1.5" : "gap-1.5")}>
      <button type="button" aria-label={`Diminuir ${label ?? ''}`} className={btn} onClick={() => onChange(fix(value - step))}>
        <Minus className="size-4" />
      </button>
      <div className="relative min-w-0 flex-1">
        <input
          type="number"
          inputMode="decimal"
          aria-label={label}
          value={Number.isFinite(value) ? value : ''}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onChange(fix(Number(e.target.value.replace(',', '.')) || 0))}
          className={cx(
            'tabular w-full rounded-xl border border-line bg-surface-2 text-center font-semibold text-fg outline-none focus:border-accent',
            size === 'lg' ? 'h-12 text-xl' : size === 'auto' ? 'h-12 px-0 text-lg sm:text-xl' : 'h-10 text-base',
          )}
        />
        {suffix && <span className="pointer-events-none absolute -bottom-4 left-0 right-0 text-center text-[10px] uppercase tracking-wider text-subtle">{suffix}</span>}
      </div>
      <button type="button" aria-label={`Aumentar ${label ?? ''}`} className={btn} onClick={() => onChange(fix(value + step))}>
        <Plus className="size-4" />
      </button>
    </div>
  )
}

/** Escala de 1 a 5 com botões grandes. */
export function Scale5({ value, onChange, labels, ariaLabel }: { value?: number; onChange: (v: number | undefined) => void; labels?: [string, string]; ariaLabel: string }) {
  return (
    <div>
      <div role="radiogroup" aria-label={ariaLabel} className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            onClick={() => onChange(value === n ? undefined : n)}
            className={cx('h-11 rounded-xl border text-sm font-semibold transition', value === n ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface-2 text-muted')}
          >
            {n}
          </button>
        ))}
      </div>
      {labels && (
        <div className="mt-1 flex justify-between text-[11px] text-subtle">
          <span>{labels[0]}</span>
          <span>{labels[1]}</span>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Sheet / Modal
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'md' | 'lg' | 'full'
}) {
  const panel = useRef<HTMLDivElement>(null)
  // onClose costuma ser uma função nova a cada render: guardada em ref para o efeito
  // abaixo rodar só ao abrir/fechar. Antes ele rodava de novo a cada render do pai e
  // devolvia o foco ao painel, fechando o teclado de quem digitava num campo do sheet.
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Não rouba o foco de um campo com autoFocus dentro do sheet
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="animate-fade absolute inset-0 bg-[#01030a]/75 backdrop-blur-[3px]" onClick={onClose} />
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className={cx(
          'sys-window animate-sheet-in sm:animate-pop relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl outline-none sm:rounded-2xl',
          size === 'md' && 'sm:max-w-lg',
          size === 'lg' && 'sm:max-w-2xl',
          size === 'full' && 'sm:max-w-4xl',
        )}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-surface-3 sm:hidden" />
        {title && (
          <div className="mx-5 flex items-center justify-between gap-3 border-b border-xp/20 pb-2 pt-3">
            <h3 className="sys-label text-lg">{title}</h3>
            <IconButton label="Fechar" onClick={onClose} className="-mr-2">
              <X className="size-5" />
            </IconButton>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-3">{children}</div>
        {footer && <div className="pb-safe border-t border-xp/20 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export function ConfirmSheet({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirmar',
  danger,
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  message: ReactNode
  confirmLabel?: string
  danger?: boolean
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="text-[15px] text-muted">{message}</div>
      <div className="mt-6 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          variant={danger ? 'danger' : 'primary'}
          onClick={() => {
            onConfirm()
            onClose()
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------- States
export function EmptyState({ icon, title, text, action, className }: { icon?: ReactNode; title: string; text?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line px-6 py-10 text-center', className)}>
      {icon && <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-surface-2 text-muted">{icon}</div>}
      <p className="font-semibold text-fg">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Spinner({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
      <Loader2 className="size-5 animate-spin text-accent" />
      {label}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-xl bg-surface-2', className)} />
}

export function ProgressBar({ value, className, tone = 'accent' }: { value: number; className?: string; tone?: 'accent' | 'success' }) {
  return (
    <div className={cx('h-1.5 overflow-hidden rounded-full bg-surface-3', className)} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', tone === 'accent' ? 'bg-accent shadow-[0_0_10px_var(--em-accent)]' : 'bg-success shadow-[0_0_10px_var(--em-success)]')} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  )
}

export function Ring({ value, size = 56, stroke = 6, children }: { value: number; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--em-surface-3)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--em-accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))}
          style={{ transition: 'stroke-dashoffset .6s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  )
}

export function Stat({ label, value, unit, hint }: { label: string; value: ReactNode; unit?: string; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-subtle">{label}</div>
      <div className="tabular mt-0.5 truncate text-xl font-semibold text-fg">
        {value}
        {unit && <span className="ml-0.5 text-sm font-normal text-muted">{unit}</span>}
      </div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  )
}
