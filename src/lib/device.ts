/** Recursos nativos do navegador com alternativas quando não suportados. */
import { Capacitor } from '@capacitor/core'

let ctx: AudioContext | null = null
function audio(): AudioContext | null {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx ??= new AC()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

/** Desbloqueia o áudio após um gesto do usuário (exigência do iOS/Safari). */
export function unlockAudio(): void {
  const a = audio()
  if (!a) return
  const o = a.createOscillator()
  const g = a.createGain()
  g.gain.value = 0
  o.connect(g).connect(a.destination)
  o.start()
  o.stop(a.currentTime + 0.01)
}

export function beep(pattern: 'end' | 'tick' | 'start' = 'end'): void {
  const a = audio()
  if (!a) return
  const tones = pattern === 'end' ? [880, 880, 1320] : pattern === 'start' ? [660, 990] : [740]
  tones.forEach((f, i) => {
    const o = a.createOscillator()
    const g = a.createGain()
    o.type = 'sine'
    o.frequency.value = f
    const t = a.currentTime + i * 0.18
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15)
    o.connect(g).connect(a.destination)
    o.start(t)
    o.stop(t + 0.16)
  })
}

export function vibrate(pattern: number | number[]): boolean {
  try {
    return typeof navigator.vibrate === 'function' ? navigator.vibrate(pattern) : false
  } catch {
    return false
  }
}

let wakeLock: WakeLockSentinel | null = null
export const wakeLockSupported = () => typeof navigator !== 'undefined' && 'wakeLock' in navigator

export async function keepScreenOn(on: boolean): Promise<boolean> {
  try {
    if (!wakeLockSupported()) return false
    if (on) {
      if (wakeLock && !wakeLock.released) return true
      wakeLock = await navigator.wakeLock.request('screen')
      return true
    }
    await wakeLock?.release()
    wakeLock = null
    return true
  } catch {
    return false
  }
}

export async function notify(title: string, body: string): Promise<void> {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || document.visibilityState === 'visible') return
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) await reg.showNotification(title, { body, icon: 'pwa-192x192.png', tag: 'rest-timer' })
    else new Notification(title, { body })
  } catch {
    /* ignore */
  }
}

export function isStandalone(): boolean {
  if (Capacitor.isNativePlatform()) return true
  return matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
}

export function platform(): 'ios' | 'android' | 'desktop' {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  if (/Android/i.test(ua)) return 'android'
  return 'desktop'
}

// ---------------------------------------------------------------- Instalação (Android/desktop Chromium)
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
let deferredInstall: BeforeInstallPromptEvent | null = null
const installListeners = new Set<() => void>()

/** Registra cedo (em main.tsx) para não perder o evento disparado pelo navegador. */
export function captureInstallPrompt(): void {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredInstall = e as BeforeInstallPromptEvent
    installListeners.forEach((l) => l())
  })
  window.addEventListener('appinstalled', () => {
    deferredInstall = null
    installListeners.forEach((l) => l())
  })
}

export function canPromptInstall(): boolean {
  return !!deferredInstall
}

export function onInstallAvailability(fn: () => void): () => void {
  installListeners.add(fn)
  return () => installListeners.delete(fn)
}

export async function promptInstall(): Promise<boolean> {
  if (!deferredInstall) return false
  await deferredInstall.prompt()
  const { outcome } = await deferredInstall.userChoice
  deferredInstall = null
  installListeners.forEach((l) => l())
  return outcome === 'accepted'
}
