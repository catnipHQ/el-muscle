import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Award, Calendar, Camera, Dumbbell, Flame, HeartPulse, Lock, Moon, Mountain, Ruler, Trophy, Zap } from 'lucide-react'
import { db } from '../../db/db'
import { useActivePlan, useSettings } from '../../app/hooks'
import { ActivityHeatmap, BarChart } from '../../components/Charts'
import { Card, SectionTitle, Stat, cx } from '../../components/ui'
import { ACHIEVEMENTS, computeStats, weeklyConsistency, type AchievementDef } from '../../services/gamification'
import { levelInfo, loadLedger, rankOf, titleOf } from '../../services/xp'
import { RankBadge, XpBar } from '../../components/Level'
import { addDays, formatDateBR, isoDate, startOfWeek } from '../../lib/dates'
import { fmtNumber } from '../../lib/format'

const ICONS: Record<AchievementDef['icon'], typeof Award> = {
  dumbbell: Dumbbell,
  flame: Flame,
  trophy: Trophy,
  heart: HeartPulse,
  ruler: Ruler,
  camera: Camera,
  calendar: Calendar,
  moon: Moon,
  zap: Zap,
  mountain: Mountain,
}

export function ConsistencyTab() {
  const settings = useSettings()
  const plan = useActivePlan()
  const goal = settings.weeklyGoalSessions ?? plan?.days.filter((d) => d.kind === 'strength').length ?? 3
  const data = useLiveQuery(async () => {
    const [sessions, cardio, unlocked, stats, ledger] = await Promise.all([
      db.sessions.where('status').equals('completed').toArray(),
      db.cardio.toArray(),
      db.achievements.toArray(),
      computeStats(goal),
      loadLedger(),
    ])
    return { sessions, cardio, unlocked, stats, ledger }
  }, [goal])

  const derived = useMemo(() => {
    if (!data) return null
    const days = new Map<string, number>()
    for (const s of data.sessions) days.set(s.date, (days.get(s.date) ?? 0) + 1)
    for (const c of data.cardio) if (!c.sessionId) days.set(c.date, (days.get(c.date) ?? 0) + 1)
    const cons = weeklyConsistency(data.sessions, goal)
    const weeks: { label: string; value: number }[] = []
    const start = startOfWeek()
    for (let i = 11; i >= 0; i--) {
      const ws = isoDate(addDays(start, -7 * i))
      weeks.push({ label: i === 0 ? 'Atual' : formatDateBR(ws, { day: '2-digit', month: '2-digit' }), value: cons.byWeek.get(ws) ?? 0 })
    }
    const month = isoDate(addDays(new Date(), -29))
    const activeDays30 = [...days.keys()].filter((d) => d >= month).length
    return { days, cons, weeks, activeDays30 }
  }, [data, goal])

  if (!data || !derived) return null
  const lvl = levelInfo(data.ledger.total)
  const unlocked = new Map(data.unlocked.map((u) => [u.id, u]))

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-2.5">
        <Card className="p-3.5">
          <Stat label="Sequência atual" value={derived.cons.current} unit={derived.cons.current === 1 ? 'semana' : 'semanas'} />
        </Card>
        <Card className="p-3.5">
          <Stat label="Melhor sequência" value={derived.cons.best} unit="sem." />
        </Card>
        <Card className="p-3.5">
          <Stat label="Dias ativos" value={derived.activeDays30} hint="últimos 30 dias" />
        </Card>
      </div>

      <section>
        <SectionTitle>Calendário de atividades</SectionTitle>
        <Card className="p-4">
          <ActivityHeatmap days={derived.days} weeks={20} />
          <p className="mt-3 text-xs text-subtle">Cada quadrado é um dia (treinos e cardio). Dias de descanso fazem parte do plano e nunca quebram sua sequência.</p>
        </Card>
      </section>

      <section>
        <SectionTitle>Treinos por semana</SectionTitle>
        <Card className="p-4">
          <BarChart data={derived.weeks} target={goal} highlightLast ariaLabel={`Treinos concluídos por semana; meta de ${goal}`} />
          <p className="mt-2 text-xs text-subtle">Meta semanal: {goal} treinos (ajuste em Perfil → Preferências).</p>
        </Card>
      </section>

      {settings.gamification && (
        <>
          <section>
            <SectionTitle>Nível</SectionTitle>
            <Card className="p-4">
              <div className="flex items-center gap-4">
                <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-xp/50 bg-xp-soft font-display text-3xl font-bold text-xp">{lvl.level}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-semibold">{titleOf(lvl.level)}</p>
                    <RankBadge rank={rankOf(lvl.level)} />
                  </div>
                  <XpBar value={lvl.progress} className="mt-2" />
                  <p className="tabular mt-1 text-xs text-subtle">
                    {fmtNumber(lvl.into, 0)} / {fmtNumber(lvl.need, 0)} XP · {fmtNumber(lvl.total, 0)} XP no total
                  </p>
                </div>
              </div>
            </Card>
          </section>
          <section>
            <SectionTitle>
              Conquistas · {unlocked.size}/{ACHIEVEMENTS.length}
            </SectionTitle>
            <div className="grid gap-2 sm:grid-cols-2">
              {ACHIEVEMENTS.map((a) => {
                const u = unlocked.get(a.id)
                const Icon = u ? ICONS[a.icon] : Lock
                return (
                  <div key={a.id} className={cx('flex items-center gap-3 rounded-2xl border p-3', u ? 'border-accent/30 bg-surface' : 'border-line bg-surface/50 opacity-70')}>
                    <div className={cx('flex size-10 shrink-0 items-center justify-center rounded-xl', u ? 'bg-accent-soft text-accent' : 'bg-surface-3 text-subtle')}>
                      <Icon className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{a.title}</p>
                      <p className="text-xs text-muted">{a.description}</p>
                      {u && <p className="mt-0.5 text-[11px] text-subtle">desbloqueada em {formatDateBR(isoDate(new Date(u.unlockedAt)), { day: '2-digit', month: 'short', year: 'numeric' })}</p>}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
