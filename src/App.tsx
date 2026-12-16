import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, requestPersistentStorage } from './db/db'
import { registerCustomExercises } from './data/exercises'
import { ToastProvider, useToast } from './app/toast'
import { useProfile, useSettings } from './app/hooks'
import { AppShell } from './components/Layout'
import { Spinner, Button } from './components/ui'
import { ErrorBoundary } from './components/ErrorBoundary'
import { HomePage } from './features/home/HomePage'
import { RunTracker } from './features/run/tracker'
import { ensureHabitDefs } from './services/habits'
import { isNative } from './lib/native'

const Onboarding = lazy(() => import('./features/onboarding/Onboarding'))
const PlanPage = lazy(() => import('./features/plan/PlanPage'))
const DayPage = lazy(() => import('./features/plan/DayPage'))
const CardioPage = lazy(() => import('./features/cardio/CardioPage'))
const LibraryPage = lazy(() => import('./features/library/LibraryPage'))
const ExercisePage = lazy(() => import('./features/library/ExercisePage'))
const CustomExercisePage = lazy(() => import('./features/library/CustomExercisePage'))
const ProgressPage = lazy(() => import('./features/progress/ProgressPage'))
const ProfilePage = lazy(() => import('./features/profile/ProfilePage'))
const EditProfilePage = lazy(() => import('./features/profile/EditProfilePage'))
const WorkoutPage = lazy(() => import('./features/workout/WorkoutPage'))
const SummaryPage = lazy(() => import('./features/workout/SummaryPage'))
const EditSessionPage = lazy(() => import('./features/workout/EditSessionPage'))
const BuilderPage = lazy(() => import('./features/plan/BuilderPage'))
const HabitsPage = lazy(() => import('./features/habits/HabitsPage'))
const RunPage = lazy(() => import('./features/run/RunPage'))
const RunDetailPage = lazy(() => import('./features/run/RunDetailPage'))

function ThemeSync() {
  const { theme } = useSettings()
  useEffect(() => {
    const apply = () => {
      const t = theme === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : theme
      document.documentElement.classList.toggle('dark', t === 'dark')
      document.documentElement.classList.toggle('light', t === 'light')
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#05040D' : '#EEF3FB')
      try {
        localStorage.setItem('elm-theme', theme)
      } catch {
        /* ignore */
      }
    }
    apply()
    if (theme !== 'system') return
    const mq = matchMedia('(prefers-color-scheme: light)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
  return null
}

function CustomExercisesSync({ children }: { children: ReactNode }) {
  const custom = useLiveQuery(() => db.customExercises.toArray(), [])
  if (custom) registerCustomExercises(custom)
  if (!custom) return <Spinner />
  return <>{children}</>
}

function UpdatePrompt() {
  const toast = useToast()
  const [update, setUpdate] = useState<null | (() => void)>(null)
  useEffect(() => {
    // No app nativo os arquivos já vêm dentro do APK: não há service worker para atualizar
    if (import.meta.env.DEV || isNative() || new URLSearchParams(location.search).has('frame')) return
    import('virtual:pwa-register')
      .then(({ registerSW }) => {
        const updateSW = registerSW({
          onNeedRefresh: () => setUpdate(() => () => updateSW(true)),
          onOfflineReady: () => toast('Pronto para uso offline', 'info'),
        })
      })
      .catch(() => {})
  }, [toast])
  if (!update) return null
  return (
    <div className="fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-surface-2 p-3 shadow-xl lg:bottom-6">
      <p className="flex-1 text-sm">Nova versão do El Rise disponível.</p>
      <Button size="sm" onClick={update}>
        Atualizar
      </Button>
    </div>
  )
}

function Gate() {
  const profile = useProfile()
  if (profile === undefined) return <Spinner />
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        {!profile ? (
          <>
            <Route path="/boas-vindas" element={<Onboarding />} />
            <Route path="*" element={<Navigate to="/boas-vindas" replace />} />
          </>
        ) : (
          <>
            <Route path="/treino-ativo" element={<WorkoutPage />} />
            <Route path="/resumo/:id" element={<SummaryPage />} />
            <Route path="/editar-treino/:id" element={<EditSessionPage />} />
            <Route element={<AppShell />}>
              <Route index element={<HomePage />} />
              <Route path="/treinos" element={<PlanPage />} />
              <Route path="/treinos/dia/:wd" element={<DayPage />} />
              <Route path="/treinos/montar" element={<BuilderPage />} />
              <Route path="/treinos/montar/:id" element={<BuilderPage />} />
              <Route path="/corrida" element={<RunPage />} />
              <Route path="/corrida/:id" element={<RunDetailPage />} />
              <Route path="/habitos" element={<HabitsPage />} />
              <Route path="/cardio" element={<CardioPage />} />
              <Route path="/exercicios" element={<LibraryPage />} />
              <Route path="/exercicios/novo" element={<CustomExercisePage />} />
              <Route path="/exercicios/:id" element={<ExercisePage />} />
              <Route path="/exercicios/:id/editar" element={<CustomExercisePage />} />
              <Route path="/evolucao" element={<ProgressPage />} />
              <Route path="/perfil" element={<ProfilePage />} />
              <Route path="/perfil/editar" element={<EditProfilePage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        )}
      </Routes>
      {profile && <RunTracker />}
    </Suspense>
  )
}

export function App() {
  useEffect(() => {
    void requestPersistentStorage()
    void ensureHabitDefs()
  }, [])
  return (
    <ErrorBoundary>
      <ToastProvider>
        <ThemeSync />
        <HashRouter>
          <CustomExercisesSync>
            <Gate />
          </CustomExercisesSync>
        </HashRouter>
        <UpdatePrompt />
      </ToastProvider>
    </ErrorBoundary>
  )
}
