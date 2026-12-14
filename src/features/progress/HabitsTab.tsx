import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { db } from '../../db/db'
import { HabitsFull } from '../habits/HabitsPanel'
import { BarChart, LineChart, type Point } from '../../components/Charts'
import { Card, IconButton, SectionTitle, Stat } from '../../components/ui'
import { addDays, formatDateBR, isoDate, parseIso } from '../../lib/dates'
import { fmtNumber } from '../../lib/format'
import { readinessFrom } from '../../engine/recovery'

export function HabitsTab() {
  const [date, setDate] = useState(isoDate())
  const since = isoDate(addDays(new Date(), -29))
  const list = useLiveQuery(() => db.habits.where('date').aboveOrEqual(since).toArray(), [since])
  const today = list?.find((h) => h.date === date)

  const stats = useMemo(() => {
    const l = list ?? []
    const avg = (f: (h: (typeof l)[number]) => number | undefined) => {
      const v = l.map(f).filter((x): x is number => typeof x === 'number' && x > 0)
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined
    }
    const sleep: Point[] = l.filter((h) => h.sleepHours).sort((a, b) => a.date.localeCompare(b.date)).map((h) => ({ x: parseIso(h.date).getTime(), y: h.sleepHours! }))
    const water: { label: string; value: number }[] = []
    for (let i = 13; i >= 0; i--) {
      const d = isoDate(addDays(new Date(), -i))
      water.push({ label: formatDateBR(d, { day: '2-digit' }), value: l.find((h) => h.date === d)?.waterMl ?? 0 })
    }
    return { sleepAvg: avg((h) => h.sleepHours), energyAvg: avg((h) => h.energy), waterAvg: avg((h) => h.waterMl), sleep, water, days: l.length }
  }, [list])

  const readiness = readinessFrom(today)
  const isToday = date === isoDate()

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="mb-4 flex items-center justify-between">
          <IconButton label="Dia anterior" onClick={() => setDate(isoDate(addDays(parseIso(date), -1)))}>
            <ChevronLeft className="size-5" />
          </IconButton>
          <p className="font-semibold">{isToday ? 'Hoje' : formatDateBR(date, { weekday: 'long', day: '2-digit', month: 'short' })}</p>
          <IconButton label="Próximo dia" onClick={() => setDate(isoDate(addDays(parseIso(date), 1)))} disabled={isToday} className="disabled:opacity-30">
            <ChevronRight className="size-5" />
          </IconButton>
        </div>
        <HabitsFull date={date} />
        {readiness.level !== 'sem_dados' && (
          <div className="mt-4 rounded-xl bg-surface-2 p-3 text-sm text-muted">
            <p>
              <b className="text-fg">Prontidão estimada: {readiness.level}</b>
              {readiness.score !== null && ` (${readiness.score}/100)`}
              {readiness.suggestLighter && ' — uma versão mais leve do treino pode ser uma boa ideia.'}
            </p>
            {readiness.tips.length > 0 && (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                {readiness.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            )}
            <p className="mt-1.5 text-xs text-subtle">Estimativa simples a partir do que você registrou; é apenas uma sugestão.</p>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-3 gap-2.5">
        <Card className="p-3.5">
          <Stat label="Sono médio" value={stats.sleepAvg ? fmtNumber(stats.sleepAvg) : '—'} unit="h" />
        </Card>
        <Card className="p-3.5">
          <Stat label="Energia média" value={stats.energyAvg ? fmtNumber(stats.energyAvg) : '—'} unit="/5" />
        </Card>
        <Card className="p-3.5">
          <Stat label="Água média" value={stats.waterAvg ? fmtNumber(stats.waterAvg / 1000) : '—'} unit="L" />
        </Card>
      </div>

      <section>
        <SectionTitle>Sono (30 dias)</SectionTitle>
        <Card className="p-4">
          {stats.sleep.length >= 2 ? (
            <LineChart data={stats.sleep} unit=" h" formatX={(x) => formatDateBR(isoDate(new Date(x)), { day: '2-digit', month: '2-digit' })} ariaLabel="Horas de sono nos últimos 30 dias" />
          ) : (
            <p className="py-6 text-center text-sm text-muted">Registre o sono por alguns dias para ver o gráfico.</p>
          )}
          <p className="mt-2 text-xs text-subtle">Adultos costumam precisar de 7 a 9 horas por noite. Sono curto prejudica a recuperação e o desempenho.</p>
        </Card>
      </section>

      <section>
        <SectionTitle>Água (14 dias)</SectionTitle>
        <Card className="p-4">
          <BarChart data={stats.water} unit=" ml" target={2500} highlightLast ariaLabel="Consumo de água diário nas últimas duas semanas" />
          <p className="mt-2 text-xs text-subtle">A linha marca 2,5 L como referência geral; a necessidade real varia com peso, clima e suor.</p>
        </Card>
      </section>
    </div>
  )
}
