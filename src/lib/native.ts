/**
 * Recursos do app nativo (Android, via Capacitor). No navegador tudo aqui cai no modo web:
 * `isNative()` é falso e as funções nativas nunca são chamadas.
 */
import { Capacitor, registerPlugin } from '@capacitor/core'
import type { BackgroundGeolocationPlugin, Location } from '@capacitor-community/background-geolocation'

export const isNative = (): boolean => Capacitor.isNativePlatform()

// ---------------------------------------------------------------- Contador de passos do celular
interface StepCounterPlugin {
  isAvailable(): Promise<{ available: boolean }>
  ensurePermissions(): Promise<{ activity: boolean; notifications: boolean }>
  start(): Promise<void>
  /** Valor cumulativo do sensor desde que o celular ligou (null antes da primeira leitura). */
  getCount(): Promise<{ count: number | null }>
  stop(): Promise<void>
}
const StepCounter = registerPlugin<StepCounterPlugin>('StepCounter')

/**
 * Pede as permissões do app nativo (atividade física e notificação) e diz se dá para
 * usar o contador de passos do próprio celular.
 */
export async function prepareNativeSteps(): Promise<boolean> {
  try {
    const { available } = await StepCounter.isAvailable()
    const perms = await StepCounter.ensurePermissions()
    return available && perms.activity
  } catch {
    return false
  }
}

export async function startNativeSteps(): Promise<boolean> {
  try {
    await StepCounter.start()
    return true
  } catch {
    return false
  }
}

export async function readNativeSteps(): Promise<number | null> {
  try {
    return (await StepCounter.getCount()).count
  } catch {
    return null
  }
}

export async function stopNativeSteps(): Promise<void> {
  try {
    await StepCounter.stop()
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------- GPS (também em segundo plano)
const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation')

export interface NativeWatchOpts {
  /** true durante a atividade: mantém o GPS com a tela bloqueada (mostra uma notificação). */
  background: boolean
  onLocation: (l: Location) => void
  onError: (code: string | undefined, message: string) => void
}

/** Liga o GPS nativo. Devolve a função que desliga. */
export function watchNativeLocation(o: NativeWatchOpts): () => void {
  let id: string | null = null
  let stopped = false
  void BackgroundGeolocation.addWatcher(
    {
      ...(o.background
        ? { backgroundTitle: 'El Rise · atividade em andamento', backgroundMessage: 'Gravando o trajeto e os passos. Toque para voltar ao app.' }
        : {}),
      requestPermissions: true,
      stale: false,
      distanceFilter: 0,
    },
    (loc, err) => {
      if (stopped) return
      if (err) return o.onError(err.code, err.message)
      if (loc) o.onLocation(loc)
    },
  )
    .then((w) => {
      id = w
      if (stopped) void BackgroundGeolocation.removeWatcher({ id: w })
    })
    .catch((e: unknown) => o.onError(undefined, String(e)))
  return () => {
    stopped = true
    if (id) void BackgroundGeolocation.removeWatcher({ id })
  }
}

export async function openAppSettings(): Promise<void> {
  try {
    await BackgroundGeolocation.openSettings()
  } catch {
    /* ignore */
  }
}
