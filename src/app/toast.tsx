import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertTriangle, Info, Trophy } from 'lucide-react'
import { cx } from '../components/ui'

type Tone = 'success' | 'error' | 'info' | 'pr'
interface Toast {
  id: number
  text: string
  tone: Tone
}

const Ctx = createContext<(text: string, tone?: Tone) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const push = useCallback((text: string, tone: Tone = 'success') => {
    const id = Date.now() + Math.random()
    setItems((l) => [...l.slice(-2), { id, text, tone }])
    window.setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), tone === 'pr' ? 4200 : 2800)
  }, [])
  const icon = { success: CheckCircle2, error: AlertTriangle, info: Info, pr: Trophy }
  return (
    <Ctx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),12px)]">
        {items.map((t) => {
          const Icon = icon[t.tone]
          return (
            <div
              key={t.id}
              className={cx(
                'animate-fade-up flex max-w-md items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-xl',
                t.tone === 'pr' ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface-2 text-fg',
              )}
            >
              <Icon className={cx('size-4 shrink-0', t.tone === 'error' && 'text-danger', t.tone === 'success' && 'text-success', t.tone === 'info' && 'text-info')} />
              {t.text}
            </div>
          )
        })}
      </div>
    </Ctx.Provider>
  )
}

export const useToast = () => useContext(Ctx)
