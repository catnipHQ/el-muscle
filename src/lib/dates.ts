import type { Weekday } from '../db/models'

export const WEEKDAYS: { short: string; long: string; letter: string }[] = [
  { short: 'Seg', long: 'Segunda-feira', letter: 'S' },
  { short: 'Ter', long: 'Terça-feira', letter: 'T' },
  { short: 'Qua', long: 'Quarta-feira', letter: 'Q' },
  { short: 'Qui', long: 'Quinta-feira', letter: 'Q' },
  { short: 'Sex', long: 'Sexta-feira', letter: 'S' },
  { short: 'Sáb', long: 'Sábado', letter: 'S' },
  { short: 'Dom', long: 'Domingo', letter: 'D' },
]

const pad = (n: number) => String(n).padStart(2, '0')

/** Data local no formato YYYY-MM-DD (sem conversão para UTC). */
export function isoDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** 0 = segunda ... 6 = domingo */
export function weekdayOf(d: Date = new Date()): Weekday {
  return ((d.getDay() + 6) % 7) as Weekday
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

export function startOfWeek(d: Date = new Date()): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  return addDays(r, -weekdayOf(r))
}

export function daysBetween(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((ub - ua) / 86400000)
}

export function formatDateBR(iso: string, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' }): string {
  return parseIso(iso).toLocaleDateString('pt-BR', opts).replace('.', '')
}

export function weekDates(ref: Date = new Date()): string[] {
  const s = startOfWeek(ref)
  return Array.from({ length: 7 }, (_, i) => isoDate(addDays(s, i)))
}
