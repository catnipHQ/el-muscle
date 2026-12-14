import { useEffect, useState } from 'react'
import { ImageOff, Pause, Play, Video } from 'lucide-react'
import type { Exercise } from '../data/types'
import { exerciseImages, MEDIA_CDN, MEDIA_FALLBACK } from '../data/exercises'
import { MuscleMap } from './MuscleMap'
import { cx } from './ui'

function useImage(src: string | undefined) {
  const [state, setState] = useState<{ src?: string; status: 'loading' | 'ok' | 'error' }>({ src, status: src ? 'loading' : 'error' })
  useEffect(() => {
    if (!src) return setState({ status: 'error' })
    let alive = true
    const tryLoad = (url: string, fallback?: string) => {
      const img = new Image()
      img.onload = () => alive && setState({ src: url, status: 'ok' })
      img.onerror = () => {
        if (fallback) tryLoad(fallback)
        else if (alive) setState({ status: 'error' })
      }
      img.src = url
    }
    setState({ src, status: 'loading' })
    tryLoad(src, src.replace(MEDIA_CDN, MEDIA_FALLBACK))
    return () => {
      alive = false
    }
  }, [src])
  return state
}

/** Converte links do YouTube em URL de incorporação oficial (youtube-nocookie). */
export function embedUrl(url?: string): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    if (u.hostname.includes('youtu.be')) return `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}`
    if (u.hostname.includes('youtube.com')) {
      const id = u.searchParams.get('v') ?? u.pathname.split('/').pop()
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null
    }
    if (u.hostname.includes('vimeo.com')) return `https://player.vimeo.com/video/${u.pathname.split('/').pop()}`
  } catch {
    return null
  }
  return null
}

/**
 * Demonstração do exercício: alterna as fotos de posição inicial e final (animação de 2 quadros)
 * do dataset aberto free-exercise-db. Sem mídia verificada, mostra o mapa muscular — nunca uma imagem genérica.
 */
export function ExerciseMedia({ exercise, className, compact, videoUrl }: { exercise: Exercise; className?: string; compact?: boolean; videoUrl?: string }) {
  const [a, b] = exerciseImages(exercise)
  const img0 = useImage(a)
  const img1 = useImage(b)
  const [playing, setPlaying] = useState(true)
  const [frame, setFrame] = useState(0)
  const [showVideo, setShowVideo] = useState(false)
  const embed = embedUrl(videoUrl ?? exercise.media?.videoUrl)

  useEffect(() => {
    if (!playing || img0.status !== 'ok' || img1.status !== 'ok') return
    const id = window.setInterval(() => setFrame((f) => 1 - f), 1400)
    return () => window.clearInterval(id)
  }, [playing, img0.status, img1.status])

  if (showVideo && embed) {
    return (
      <div className={cx('relative overflow-hidden rounded-2xl bg-black', className)}>
        <iframe
          src={embed}
          title={`Vídeo: ${exercise.namePt}`}
          className="aspect-video w-full"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          loading="lazy"
        />
        <button type="button" onClick={() => setShowVideo(false)} className="absolute right-2 top-2 rounded-lg bg-black/70 px-2.5 py-1 text-xs text-white">
          Ver imagens
        </button>
      </div>
    )
  }

  const hasImages = !!a
  const failed = hasImages && img0.status === 'error'
  if (!hasImages || failed) {
    return (
      <div className={cx('relative flex items-center justify-center overflow-hidden rounded-2xl border border-line bg-surface-2', compact ? 'h-full' : 'aspect-[4/3]', className)}>
        <MuscleMap primary={exercise.primary} secondary={exercise.secondary} className={compact ? 'h-[85%]' : 'h-[82%]'} showLabels={false} />
        {!compact && (
          <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-xl bg-bg/85 px-3 py-2 text-xs text-muted backdrop-blur">
            <ImageOff className="size-4 shrink-0" />
            {failed ? 'Imagem indisponível sem conexão. As instruções abaixo funcionam offline.' : 'Sem imagem ou vídeo verificado para este exercício. Siga as instruções em texto.'}
          </div>
        )}
        {embed && !compact && (
          <button type="button" onClick={() => setShowVideo(true)} className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/70 px-2.5 py-1.5 text-xs text-white">
            <Video className="size-3.5" /> Vídeo
          </button>
        )}
      </div>
    )
  }

  return (
    <div className={cx('relative overflow-hidden rounded-2xl bg-white', compact ? 'h-full' : 'aspect-[4/3]', className)}>
      {img0.status === 'loading' && <div className="absolute inset-0 animate-pulse bg-surface-2" />}
      {img0.src && <img src={img0.src} alt={`${exercise.namePt} — posição inicial`} loading="lazy" decoding="async" className={cx('absolute inset-0 size-full object-contain transition-opacity duration-500', frame === 0 ? 'opacity-100' : 'opacity-0')} />}
      {img1.src && <img src={img1.src} alt={`${exercise.namePt} — posição final`} loading="lazy" decoding="async" className={cx('absolute inset-0 size-full object-contain transition-opacity duration-500', frame === 1 ? 'opacity-100' : 'opacity-0')} />}
      {!compact && (
        <>
          <div className="absolute left-3 top-3 rounded-md bg-black/70 px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-white">
            {frame === 0 ? 'Posição inicial' : 'Posição final'}
          </div>
          <div className="absolute bottom-3 right-3 flex gap-1.5">
            {embed && (
              <button type="button" onClick={() => setShowVideo(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-black/70 px-2.5 py-1.5 text-xs text-white">
                <Video className="size-3.5" /> Vídeo
              </button>
            )}
            <button
              type="button"
              aria-label={playing ? 'Pausar animação' : 'Reproduzir animação'}
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex size-8 items-center justify-center rounded-lg bg-black/70 text-white"
            >
              {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            </button>
          </div>
          <div className="absolute bottom-3 left-3 flex gap-1">
            {[0, 1].map((i) => (
              <button key={i} type="button" aria-label={i === 0 ? 'Mostrar posição inicial' : 'Mostrar posição final'} onClick={() => { setPlaying(false); setFrame(i) }} className={cx('h-1.5 w-6 rounded-full', frame === i ? 'bg-accent' : 'bg-black/30')} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export function ExerciseThumb({ exercise, className }: { exercise: Exercise; className?: string }) {
  const [a] = exerciseImages(exercise)
  const img = useImage(a)
  if (a && img.status !== 'error') {
    return (
      <div className={cx('relative shrink-0 overflow-hidden rounded-xl bg-white', className)}>
        {img.status === 'loading' && <div className="absolute inset-0 animate-pulse bg-surface-2" />}
        {img.src && <img src={img.src} alt="" loading="lazy" decoding="async" className="size-full object-cover" />}
      </div>
    )
  }
  return (
    <div className={cx('flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-2', className)}>
      <MuscleMap primary={exercise.primary} secondary={exercise.secondary} view={exercise.primary.some((m) => ['lats', 'upper_back', 'traps', 'lower_back', 'glutes', 'hamstrings', 'triceps', 'rear_delts', 'abductors'].includes(m)) ? 'back' : 'front'} className="h-[88%]" showLabels={false} />
    </div>
  )
}
