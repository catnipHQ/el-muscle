import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Activity, Dumbbell, Home, Smartphone, User, Monitor, Play, FlaskConical, Swords, Footprints, ListChecks } from 'lucide-react'
import { useState } from 'react'
import { Logo } from './Logo'
import { cx } from './ui'
import { useActiveSession, useNow, useSettings } from '../app/hooks'
import { activeMs } from '../services/sessions'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { RUN_LABEL, fmtKm, liveElapsedMs, totalMeters } from '../services/run'
import { fmtDuration } from '../lib/format'

export const NAV = [
  { to: '/', label: 'Início', icon: Home, end: true },
  { to: '/treinos', label: 'Treino', icon: Swords },
  { to: '/corrida', label: 'Corrida', icon: Footprints },
  { to: '/habitos', label: 'Hábitos', icon: ListChecks },
  { to: '/evolucao', label: 'Evolução', icon: Activity },
]

/** Itens extras da barra lateral (no celular ficam dentro das outras telas). */
const SIDE_EXTRA = [
  { to: '/exercicios', label: 'Exercícios', icon: Dumbbell, end: false },
  { to: '/perfil', label: 'Perfil', icon: User, end: false },
]

/** Partículas de mana subindo no fundo (decorativo). */
function ManaParticles() {
  const dots = Array.from({ length: 16 }, (_, i) => ({
    left: (i * 37 + 11) % 100,
    dur: 14 + ((i * 7) % 11),
    delay: -((i * 5.3) % 20),
    size: 2 + (i % 3),
  }))
  return (
    <div aria-hidden className="mana-particles">
      {dots.map((d, i) => (
        <span key={i} style={{ left: `${d.left}%`, animationDuration: `${d.dur}s`, animationDelay: `${d.delay}s`, width: d.size, height: d.size }} />
      ))}
    </div>
  )
}

export const IN_FRAME = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('frame')

function RunBanner() {
  const run = useLiveQuery(() => db.liveRun.get('live'), [])
  const now = useNow(1000, !!run && !run.paused)
  const nav = useNavigate()
  const loc = useLocation()
  if (!run || loc.pathname === '/corrida') return null
  return (
    <button type="button" onClick={() => nav('/corrida')} className="glow-xp animate-fade-up mb-2 flex w-full items-center gap-3 rounded-xl border border-xp/40 bg-xp-soft px-4 py-3 text-left">
      <Footprints className="size-5 shrink-0 text-xp" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold">{RUN_LABEL[run.kind]} {run.paused ? 'pausada' : 'em andamento'} · {fmtKm(totalMeters(run.segments))} km</div>
        <div className="text-xs text-muted">Toque para ver o mapa</div>
      </div>
      <span className="tabular font-display text-xl font-bold text-xp">{fmtDuration(liveElapsedMs(run, now) / 1000)}</span>
    </button>
  )
}

function ActiveBanner() {
  const session = useActiveSession()
  const now = useNow(1000, !!session)
  const nav = useNavigate()
  const loc = useLocation()
  if (!session || loc.pathname === '/treino-ativo') return null
  return (
    <button
      type="button"
      onClick={() => nav('/treino-ativo')}
      className="glow-accent animate-fade-up flex w-full items-center gap-3 rounded-xl bg-accent bg-gradient-to-b from-white/14 to-transparent px-4 py-3 text-left text-on-accent"
    >
      <Play className="size-5 shrink-0 fill-current" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold">{session.paused ? 'Treino pausado' : 'Treino em andamento'} · {session.title}</div>
        <div className="text-xs opacity-80">Toque para continuar</div>
      </div>
      <span className="tabular font-display text-xl font-bold">{fmtDuration(activeMs(session, now) / 1000)}</span>
    </button>
  )
}

export function AppShell() {
  const settings = useSettings()
  const [preview, setPreview] = useState(false)
  const loc = useLocation()

  if (preview && !IN_FRAME) {
    const src = `${window.location.pathname}?frame=1${window.location.hash || '#' + loc.pathname}`
    return (
      <div className="flex min-h-full flex-col items-center gap-4 bg-bg px-4 py-6">
        <div className="flex items-center gap-3">
          <Logo />
          <button type="button" onClick={() => setPreview(false)} className="ml-4 inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm text-muted hover:text-fg">
            <Monitor className="size-4" /> Voltar à versão desktop
          </button>
        </div>
        <p className="max-w-md text-center text-xs text-subtle">Prévia de celular (390 × 844). Os dados são os mesmos da versão desktop — tudo é salvo localmente.</p>
        <div className="rounded-[3rem] border-[10px] border-[#0c1528] bg-black p-1 shadow-2xl ring-1 ring-line">
          <iframe title="Prévia de celular do El Rise" src={src} className="rounded-[2.3rem] bg-bg" style={{ width: 390, height: 844 }} />
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-full">
      <ManaParticles />
      {/* Barra lateral (desktop) */}
      <aside className="sticky top-0 z-10 hidden h-dvh w-64 shrink-0 flex-col border-r border-arcane/20 bg-surface/70 px-4 py-6 backdrop-blur-xl lg:flex">
        <Logo className="px-2" />
        <nav className="mt-8 flex flex-col gap-1" aria-label="Navegação principal">
          {[...NAV, ...SIDE_EXTRA].map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cx('relative flex h-11 items-center gap-3 rounded-lg px-3 font-display text-[1.05rem] font-semibold uppercase tracking-[0.1em] transition', isActive ? 'bg-accent-soft text-fg shadow-[inset_3px_0_0_var(--em-accent)] [&_svg]:text-accent [&_svg]:drop-shadow-[0_0_6px_var(--em-accent)]' : 'text-muted hover:bg-surface-2 hover:text-fg')
              }
            >
              <Icon className="size-5" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-2">
          {settings.demo && (
            <div className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
              <FlaskConical className="size-4" /> Dados de demonstração
            </div>
          )}
          {!IN_FRAME && (
            <button type="button" onClick={() => setPreview(true)} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-muted transition hover:bg-surface-2 hover:text-fg">
              <Smartphone className="size-5" /> Prévia de celular
            </button>
          )}
        </div>
      </aside>

      <div className="relative z-[1] flex min-w-0 flex-1 flex-col">
        {settings.demo && (
          <div className="pt-safe bg-warning/15 text-warning lg:hidden">
            <div className="flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium">
              <FlaskConical className="size-3.5" /> Modo demonstração · dados fictícios
            </div>
          </div>
        )}
        <main className={cx('mx-auto w-full max-w-5xl flex-1 px-4 pb-32 sm:px-6 lg:px-10 lg:pb-12', settings.demo ? 'pt-4' : 'pt-[max(env(safe-area-inset-top),1rem)]', 'lg:pt-8')}>
          <div className="mb-4 empty:hidden">
            <RunBanner />
            <ActiveBanner />
          </div>
          <Outlet />
        </main>
      </div>

      {/* Navegação inferior (celular) */}
      <nav aria-label="Navegação principal" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-arcane/25 bg-bg/88 shadow-[0_-12px_30px_-18px_var(--em-arcane)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => cx('relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition', isActive ? 'text-accent [text-shadow:0_0_10px_var(--em-accent)]' : 'text-subtle')}
            >
              {({ isActive }) => (
                <>
                  {isActive && <span aria-hidden className="absolute inset-x-5 top-0 h-[2px] rounded-full bg-accent shadow-[0_0_10px_var(--em-accent)]" />}
                  <Icon className={cx('size-[22px] transition', isActive && 'scale-110 drop-shadow-[0_0_6px_var(--em-accent)]')} strokeWidth={isActive ? 2.4 : 2} />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
