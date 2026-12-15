import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { RunPoint } from '../../db/models'
import { cx } from '../../components/ui'

// Mapa do OpenStreetMap (gratuito, sem chave). No tema escuro os blocos são invertidos via CSS (.run-map-dark).
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIB = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

function dot(color: string, ring = false) {
  return L.divIcon({
    className: '',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    html: `<span style="position:relative;display:block;width:18px;height:18px">${
      ring ? `<span class="animate-pulse-ring" style="position:absolute;inset:0;border-radius:9999px;background:${color};opacity:.5"></span>` : ''
    }<span style="position:absolute;inset:3px;border-radius:9999px;background:${color};border:2px solid #fff;box-shadow:0 0 12px ${color}"></span></span>`,
  })
}

/**
 * Mapa do trajeto. `follow` mantém a posição atual no centro (durante a corrida);
 * sem `follow`, o mapa enquadra o trajeto inteiro.
 */
export function RunMap({
  segments,
  current,
  follow,
  className,
  interactive = true,
}: {
  segments: RunPoint[][]
  current?: { lat: number; lng: number; acc?: number } | null
  follow?: boolean
  className?: string
  interactive?: boolean
}) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layers = useRef<{ glow: L.Polyline[]; line: L.Polyline[]; start?: L.Marker; end?: L.Marker; me?: L.Marker; acc?: L.Circle }>({ glow: [], line: [] })
  const fitted = useRef(false)

  // Cria o mapa uma vez
  useEffect(() => {
    if (!el.current || map.current) return
    const light = document.documentElement.classList.contains('light')
    const m = L.map(el.current, {
      zoomControl: interactive,
      attributionControl: true,
      dragging: interactive,
      scrollWheelZoom: interactive,
      touchZoom: interactive,
      doubleClickZoom: interactive,
      boxZoom: false,
      keyboard: false,
    }).setView([-15.78, -47.93], 4)
    L.tileLayer(TILES, { attribution: ATTRIB, maxZoom: 19 }).addTo(m)
    if (!light) el.current.classList.add('run-map-dark')
    map.current = m
    // O contêiner pode mudar de tamanho depois de montar (sheets/animações)
    const ro = new ResizeObserver(() => m.invalidateSize())
    ro.observe(el.current)
    return () => {
      ro.disconnect()
      m.remove()
      map.current = null
      layers.current = { glow: [], line: [] }
      fitted.current = false
    }
  }, [interactive])

  // Desenha o trajeto
  useEffect(() => {
    const m = map.current
    if (!m) return
    const ly = layers.current
    ly.glow.forEach((p) => p.remove())
    ly.line.forEach((p) => p.remove())
    ly.start?.remove()
    ly.end?.remove()
    ly.glow = []
    ly.line = []
    const segs = segments.filter((s) => s.length > 0).map((s) => s.map((p) => [p[0], p[1]] as L.LatLngTuple))
    for (const s of segs) {
      ly.glow.push(L.polyline(s, { color: '#9d63ff', weight: 11, opacity: 0.35, lineCap: 'round', lineJoin: 'round' }).addTo(m))
      ly.line.push(L.polyline(s, { color: '#4fd6ff', weight: 4.5, opacity: 1, lineCap: 'round', lineJoin: 'round' }).addTo(m))
    }
    const all = segs.flat()
    if (all.length) {
      ly.start = L.marker(all[0], { icon: dot('#2ee6a0'), interactive: false }).addTo(m)
      if (!follow && all.length > 1) ly.end = L.marker(all[all.length - 1], { icon: dot('#ff4d6a'), interactive: false }).addTo(m)
      if (!follow && !fitted.current) {
        m.fitBounds(L.latLngBounds(all), { padding: [28, 28], maxZoom: 17 })
        fitted.current = true
      }
    }
  }, [segments, follow])

  // Posição atual
  useEffect(() => {
    const m = map.current
    if (!m) return
    const ly = layers.current
    if (!current) {
      ly.me?.remove()
      ly.acc?.remove()
      ly.me = undefined
      ly.acc = undefined
      return
    }
    const ll: L.LatLngTuple = [current.lat, current.lng]
    if (!ly.me) ly.me = L.marker(ll, { icon: dot('#4fd6ff', true), interactive: false, zIndexOffset: 1000 }).addTo(m)
    else ly.me.setLatLng(ll)
    if (current.acc) {
      if (!ly.acc) ly.acc = L.circle(ll, { radius: current.acc, color: '#4fd6ff', weight: 1, opacity: 0.4, fillOpacity: 0.08 }).addTo(m)
      else ly.acc.setLatLng(ll).setRadius(current.acc)
    }
    if (follow) {
      if (!fitted.current) {
        m.setView(ll, 17)
        fitted.current = true
      } else m.panTo(ll, { animate: true })
    }
  }, [current?.lat, current?.lng, current?.acc, follow, current])

  return <div ref={el} className={cx('isolate z-0 overflow-hidden', className)} />
}
