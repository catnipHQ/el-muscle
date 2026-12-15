import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertTriangle, Info, Trophy, Sparkles, Skull } from 'lucide-react'
import { cx } from '../components/ui'

type Tone = 'success' | 'error' | 'info' | 'pr' | 'xp' | 'penalty'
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
    window.setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), tone === 'pr' || tone === 'penalty' ? 4200 : 2800)
  }, [])
  const icon = { success: CheckCircle2, error: AlertTriangle, info: Info, pr: Trophy, xp: Sparkles, penalty: Skull }
  const head = { success: 'Sistema', error: 'Alerta', info: 'Sistema', pr: 'Recorde', xp: 'Recompensa', penalty: 'Penalidade' }
  return (
    <Ctx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),12px)]">
        {items.map((t) => {
          const Icon = icon[t.tone]
          return (
            <div
              key={t.id}
              role="status"
              className={cx(
                'animate-pop w-full max-w-sm overflow-hidden rounded-lg text-sm backdrop-blur-xl',
                t.tone === 'error' || t.tone === 'penalty' ? 'sys-window-danger' : 'sys-window',
              )}
            >
              <div className={cx('flex items-center gap-1.5 border-b px-3 py-1 font-display text-[11px] font-bold uppercase tracking-[0.28em]', t.tone === 'error' || t.tone === 'penalty' ? 'border-danger/30 text-danger' : 'border-xp/20 text-xp')}>
                <Icon className="size-3.5" />
                <span className="sys-bracket">{head[t.tone]}</span>
              </div>
              <p className="px-3 py-2.5 font-medium text-fg">{t.text}</p>
            </div>
          )
        })}
      </div>
    </Ctx.Provider>
  )
}

export const useToast = () => useContext(Ctx)
