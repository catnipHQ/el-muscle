import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  BookOpen,
  ChevronRight,
  Download,
  Eye,
  FlaskConical,
  HardDrive,
  Info,
  Pencil,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Volume2,
  Vibrate,
  Timer,
  CloudDownload,
} from 'lucide-react'
import { db, updateSettings, requestPersistentStorage } from '../../db/db'
import type { ThemeMode } from '../../db/models'
import { useActivePlan, useProfile, useSettings } from '../../app/hooks'
import { useToast } from '../../app/toast'
import { Badge, Button, Card, ConfirmSheet, PageHeader, ProgressBar, SectionTitle, Segmented, Sheet, Stepper, Toggle } from '../../components/ui'
import { GOALS, EXPERIENCE, SPLITS } from '../../engine/goals'
import { PROGRESSION_GLOSSARY } from '../../engine/progression'
import { allExercises, exerciseImages, getExercise } from '../../data/exercises'
import { REFERENCES, CREDITS } from '../../data/references'
import { downloadBackup, importBackup, parseBackup, wipeAll, type BackupFile } from '../../services/backup'
import { clearDemo, simulateWorkout } from '../../services/demo'
import { createPlan } from '../../services/plans'
import { startSessionFromDay } from '../../services/sessions'
import { beep, canPromptInstall, isStandalone, onInstallAvailability, platform, promptInstall, unlockAudio, vibrate } from '../../lib/device'
import { formatDateBR, isoDate, weekdayOf } from '../../lib/dates'
import { fmtNumber } from '../../lib/format'

const APP_VERSION = '1.0.0'

export default function ProfilePage() {
  const profile = useProfile()
  const settings = useSettings()
  const plan = useActivePlan()
  const toast = useToast()
  const nav = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [pendingImport, setPendingImport] = useState<BackupFile | null>(null)
  const [wipe, setWipe] = useState(false)
  const [refs, setRefs] = useState(false)
  const [glossary, setGlossary] = useState(false)
  const [install, setInstall] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [includePhotos, setIncludePhotos] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [prefetch, setPrefetch] = useState<{ done: number; total: number } | null>(null)
  const [storage, setStorage] = useState<{ persisted: boolean; usage?: number; quota?: number } | null>(null)
  const [installable, setInstallable] = useState(canPromptInstall())
  const [timerTest, setTimerTest] = useState<number | null>(null)

  const counts = useLiveQuery(async () => ({
    sessions: await db.sessions.where('status').equals('completed').count(),
    body: await db.body.count(),
    photos: await db.photos.count(),
    cardio: await db.cardio.count(),
  }))

  useEffect(() => onInstallAvailability(() => setInstallable(canPromptInstall())), [])
  useEffect(() => {
    void (async () => {
      const persisted = (await navigator.storage?.persisted?.()) ?? false
      const est = await navigator.storage?.estimate?.().catch(() => undefined)
      setStorage({ persisted, usage: est?.usage, quota: est?.quota })
    })()
  }, [])
  useEffect(() => {
    if (timerTest === null) return
    const t = window.setTimeout(() => {
      if (settings.sound) beep('end')
      if (settings.vibration) vibrate([200, 100, 200])
      toast('Teste de cronômetro: 5 segundos concluídos', 'info')
      setTimerTest(null)
    }, 5000)
    return () => window.clearTimeout(t)
  }, [timerTest, settings.sound, settings.vibration, toast])

  if (!profile) return null
  const daysSinceBackup = settings.lastBackupAt ? Math.floor((Date.now() - settings.lastBackupAt) / 86400000) : undefined
  const set = (patch: Parameters<typeof updateSettings>[0]) => void updateSettings(patch)

  const doPrefetch = async () => {
    if (!('caches' in window)) {
      toast('Seu navegador não permite guardar mídia offline.', 'error')
      return
    }
    const urls = allExercises().flatMap((e) => exerciseImages(e))
    const cache = await caches.open('exercise-media')
    setPrefetch({ done: 0, total: urls.length })
    let done = 0
    let failed = 0
    const queue = [...urls]
    const worker = async () => {
      while (queue.length) {
        const u = queue.shift()!
        try {
          if (!(await cache.match(u))) {
            const r = await fetch(u, { mode: 'cors' })
            if (r.ok) await cache.put(u, r)
            else failed++
          }
        } catch {
          failed++
        }
        done++
        setPrefetch({ done, total: urls.length })
      }
    }
    await Promise.all(Array.from({ length: 6 }, worker))
    setPrefetch(null)
    toast(failed ? `${urls.length - failed} imagens salvas; ${failed} falharam (verifique a conexão).` : 'Imagens dos exercícios disponíveis offline', failed ? 'error' : 'success')
  }

  const simulate = async () => {
    if (!plan) return
    setBusy('sim')
    try {
      const wd = weekdayOf()
      const target = plan.days[wd].kind === 'strength' ? wd : plan.days.find((d) => d.kind === 'strength')?.weekday
      if (target === undefined) throw new Error('O plano não tem dias de musculação.')
      const s = await startSessionFromDay(plan, target)
      await simulateWorkout(s.id)
      toast('Treino simulado registrado (demonstração)', 'success')
      nav(`/resumo/${s.id}`)
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10">
      <PageHeader title="Perfil" subtitle="Seus dados, preferências e backups" />

      {/* Resumo */}
      <Card className="p-5">
        <div className="flex items-start gap-4">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-accent-soft font-display text-2xl font-bold uppercase text-accent">{profile.name.slice(0, 1)}</div>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-lg font-semibold">
              {profile.name} {settings.demo && <Badge tone="warning">demonstração</Badge>}
            </p>
            <p className="text-sm text-muted">
              {profile.age} anos · {profile.heightCm} cm · {fmtNumber(profile.weightKg)} kg{profile.targetWeightKg ? ` → ${fmtNumber(profile.targetWeightKg)} kg` : ''}
            </p>
            <p className="mt-1 text-sm text-muted">
              {EXPERIENCE[profile.experience].label} · {profile.trainingDays.length}× por semana · {profile.sessionMinutes} min · {profile.location === 'casa' ? 'em casa' : 'academia'}
            </p>
          </div>
          <Link to="/perfil/editar" aria-label="Editar perfil" className="rounded-xl p-2.5 text-muted hover:bg-surface-2 hover:text-fg">
            <Pencil className="size-5" />
          </Link>
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          <Badge tone="accent">{GOALS[profile.goals.primary].short}</Badge>
          {profile.goals.secondary.map((g) => (
            <Badge key={g}>{GOALS[g].short}</Badge>
          ))}
          {plan && <Badge tone="info">{plan.split === 'custom' ? 'Personalizada' : SPLITS[plan.split as keyof typeof SPLITS]?.label ?? plan.splitLabel}</Badge>}
        </div>
        <p className="mt-3 text-xs text-subtle">Alterações no perfil podem ser aplicadas gerando um novo plano.</p>
      </Card>

      {/* Preferências */}
      <section className="mt-6">
        <SectionTitle>Aparência</SectionTitle>
        <Card className="p-4">
          <Segmented<ThemeMode>
            value={settings.theme}
            onChange={(v) => set({ theme: v })}
            options={[
              { value: 'dark', label: 'Escuro' },
              { value: 'light', label: 'Claro' },
              { value: 'system', label: 'Sistema' },
            ]}
          />
        </Card>
      </section>

      <section className="mt-6">
        <SectionTitle>Treino</SectionTitle>
        <Card className="divide-y divide-line px-4">
          <Toggle checked={settings.autoRest} onChange={(v) => set({ autoRest: v })} label="Descanso automático" description="Inicia o cronômetro de descanso ao concluir uma série." />
          <Toggle checked={settings.sound} onChange={(v) => set({ sound: v })} label="Sons" description="Aviso sonoro no fim do descanso e nas trocas de intervalo." />
          <Toggle checked={settings.vibration} onChange={(v) => set({ vibration: v })} label="Vibração" description="Disponível em celulares Android. O iPhone não permite vibração por sites/PWAs." />
          <Toggle checked={settings.keepAwake} onChange={(v) => set({ keepAwake: v })} label="Manter tela ligada" description="Evita que a tela apague durante o treino (quando o navegador permite)." />
          <Toggle checked={settings.showRir} onChange={(v) => set({ showRir: v })} label="Mostrar RIR" description="Exibe o alvo de repetições em reserva de cada exercício." />
          <Toggle checked={settings.abFocus} onChange={(v) => set({ abFocus: v })} label="Modo foco abdominal / recomposição" description="Mais trabalho de core e destaque para cintura e abdômen. Não promete perda de gordura localizada." />
          <div className="py-3.5">
            <p className="font-medium">Meta semanal de treinos</p>
            <p className="mb-2 text-sm text-muted">Usada na consistência. Padrão: dias de musculação do plano ({plan?.days.filter((d) => d.kind === 'strength').length ?? '—'}).</p>
            <div className="max-w-48">
              <Stepper value={settings.weeklyGoalSessions ?? plan?.days.filter((d) => d.kind === 'strength').length ?? 3} onChange={(v) => set({ weeklyGoalSessions: Math.max(1, Math.min(7, v)) })} min={1} max={7} label="treinos por semana" decimals={0} />
            </div>
          </div>
        </Card>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" icon={<Volume2 className="size-4" />} onClick={() => (unlockAudio(), beep('end'))}>
            Testar som
          </Button>
          <Button size="sm" variant="ghost" icon={<Vibrate className="size-4" />} onClick={() => toast(vibrate([200, 100, 200]) ? 'Vibração enviada' : 'Este aparelho/navegador não suporta vibração', 'info')}>
            Testar vibração
          </Button>
          <Button size="sm" variant="ghost" icon={<Timer className="size-4" />} disabled={timerTest !== null} onClick={() => (unlockAudio(), setTimerTest(Date.now()))}>
            {timerTest !== null ? 'Aguarde 5 s…' : 'Testar cronômetro (5 s)'}
          </Button>
        </div>
      </section>

      <section className="mt-6">
        <SectionTitle>Recursos opcionais</SectionTitle>
        <Card className="divide-y divide-line px-4">
          <Toggle checked={settings.habits} onChange={(v) => set({ habits: v })} label="Painel de hábitos" description="Água, sono, energia, dor muscular e prontidão para sugerir ajustes de intensidade." />
          <Toggle checked={settings.gamification} onChange={(v) => set({ gamification: v })} label="Conquistas e níveis" description="Elementos discretos de motivação. Dias de descanso nunca são penalizados." />
          <button type="button" onClick={() => setHidden(true)} className="flex w-full items-center justify-between py-3.5 text-left">
            <span>
              <span className="block font-medium">Exercícios ocultos</span>
              <span className="text-sm text-muted">{settings.hiddenExercises.length ? `${settings.hiddenExercises.length} oculto(s) do gerador e das sugestões` : 'Nenhum'}</span>
            </span>
            <ChevronRight className="size-5 text-subtle" />
          </button>
        </Card>
      </section>

      {/* Dados */}
      <section className="mt-6">
        <SectionTitle>Seus dados</SectionTitle>
        <Card className="p-4">
          <div className="flex gap-3">
            <ShieldCheck className="size-5 shrink-0 text-success" />
            <div className="text-sm text-muted">
              <p className="font-medium text-fg">Tudo fica neste aparelho.</p>
              <p className="mt-0.5">Não há conta, servidor, anúncios nem rastreadores. Limpar os dados do navegador, desinstalar o app ou usar navegação anônima pode apagar seus registros — faça backups regularmente.</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-center text-sm sm:grid-cols-4">
            {[
              ['Treinos', counts?.sessions],
              ['Medidas', counts?.body],
              ['Fotos', counts?.photos],
              ['Cardio', counts?.cardio],
            ].map(([l, v]) => (
              <div key={l as string} className="rounded-xl bg-surface-2 p-2.5">
                <p className="tabular text-lg font-semibold">{v ?? '—'}</p>
                <p className="text-xs text-subtle">{l}</p>
              </div>
            ))}
          </div>
          {storage && (
            <p className="mt-3 flex items-center gap-2 text-xs text-subtle">
              <HardDrive className="size-3.5" />
              {storage.usage !== undefined && `${(storage.usage / 1048576).toFixed(1)} MB usados · `}
              {storage.persisted ? 'armazenamento persistente ativo' : (
                <button
                  type="button"
                  className="text-accent underline"
                  onClick={async () => {
                    const ok = await requestPersistentStorage()
                    setStorage((s) => (s ? { ...s, persisted: ok } : s))
                    toast(ok ? 'Armazenamento persistente ativado' : 'O navegador não concedeu armazenamento persistente (instalar o app costuma ajudar).', ok ? 'success' : 'info')
                  }}
                >
                  pedir armazenamento persistente
                </button>
              )}
            </p>
          )}
        </Card>

        <Card className="mt-3 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium">Backup</p>
              <p className="text-sm text-muted">
                {settings.lastBackupAt ? `Último: ${formatDateBR(isoDate(new Date(settings.lastBackupAt)), { day: '2-digit', month: 'short', year: 'numeric' })}` : 'Nenhum backup feito ainda'}
              </p>
            </div>
            {(daysSinceBackup === undefined || daysSinceBackup > 14) && (counts?.sessions ?? 0) > 0 && <Badge tone="warning">recomendado</Badge>}
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={includePhotos} onChange={(e) => setIncludePhotos(e.target.checked)} className="size-4 accent-[var(--em-accent)]" />
            Incluir fotos de progresso (arquivo maior)
          </label>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Button
              icon={<Download className="size-4" />}
              loading={busy === 'export'}
              onClick={async () => {
                setBusy('export')
                try {
                  const name = await downloadBackup(includePhotos)
                  toast(`Backup salvo: ${name}`, 'success')
                } catch (e) {
                  toast(`Falha ao exportar: ${(e as Error).message}`, 'error')
                } finally {
                  setBusy(null)
                }
              }}
            >
              Exportar backup (JSON)
            </Button>
            <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => fileRef.current?.click()}>
              Importar backup
            </Button>
          </div>
          <p className="mt-2 text-xs text-subtle">Use o arquivo para transferir seus dados para outro aparelho ou navegador. Guarde-o em local seguro: ele contém suas medidas e (opcionalmente) fotos.</p>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                setPendingImport(parseBackup(await f.text()))
              } catch (err) {
                toast((err as Error).message, 'error')
              }
            }}
          />
        </Card>

        <Card className="mt-3 p-4">
          <p className="font-medium">Imagens dos exercícios offline</p>
          <p className="text-sm text-muted">As imagens são carregadas da internet na primeira visualização e ficam em cache. Baixe todas agora para usar a biblioteca sem conexão (~25 MB).</p>
          {prefetch ? (
            <div className="mt-3">
              <ProgressBar value={prefetch.done / prefetch.total} />
              <p className="tabular mt-1 text-xs text-subtle">
                {prefetch.done}/{prefetch.total}
              </p>
            </div>
          ) : (
            <Button className="mt-3" variant="secondary" icon={<CloudDownload className="size-4" />} onClick={doPrefetch}>
              Baixar imagens
            </Button>
          )}
        </Card>
      </section>

      {/* Instalação */}
      <section className="mt-6">
        <SectionTitle>Aplicativo</SectionTitle>
        <Card className="divide-y divide-line">
          <button type="button" onClick={() => setInstall(true)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
            <Smartphone className="size-5 text-muted" />
            <span className="flex-1">
              <span className="block font-medium">Instalar no celular</span>
              <span className="text-sm text-muted">{isStandalone() ? 'Você já está usando o app instalado' : 'Android, iPhone e computador'}</span>
            </span>
            <ChevronRight className="size-5 text-subtle" />
          </button>
          <button type="button" onClick={() => setGlossary(true)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
            <BookOpen className="size-5 text-muted" />
            <span className="flex-1 font-medium">Glossário de treino (RIR, RPE, deload…)</span>
            <ChevronRight className="size-5 text-subtle" />
          </button>
          <button type="button" onClick={() => setRefs(true)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
            <Info className="size-5 text-muted" />
            <span className="flex-1">
              <span className="block font-medium">Referências científicas e licenças</span>
              <span className="text-sm text-muted">Versão {APP_VERSION}</span>
            </span>
            <ChevronRight className="size-5 text-subtle" />
          </button>
        </Card>
      </section>

      {/* Demonstração / testes */}
      <section className="mt-6">
        <SectionTitle>Modo demonstração e testes</SectionTitle>
        <Card className="p-4">
          {settings.demo ? (
            <>
              <div className="flex gap-3">
                <FlaskConical className="size-5 shrink-0 text-warning" />
                <p className="text-sm text-muted">Você está usando dados fictícios de demonstração. Todos os registros marcados como “demo” podem ser removidos a qualquer momento.</p>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Button variant="secondary" loading={busy === 'sim'} onClick={simulate} disabled={!plan}>
                  Simular um treino completo
                </Button>
                <Button
                  variant="secondary"
                  loading={busy === 'regen'}
                  onClick={async () => {
                    setBusy('regen')
                    await createPlan(profile, { demo: true })
                    setBusy(null)
                    toast('Nova rotina gerada', 'success')
                    nav('/treinos')
                  }}
                >
                  Testar geração de rotina
                </Button>
                <Button
                  variant="danger"
                  className="sm:col-span-2"
                  icon={<Trash2 className="size-4" />}
                  loading={busy === 'demo'}
                  onClick={async () => {
                    setBusy('demo')
                    await clearDemo()
                    setBusy(null)
                    toast('Dados de demonstração apagados', 'success')
                  }}
                >
                  Apagar dados de demonstração
                </Button>
              </div>
            </>
          ) : (
            <p className="flex gap-3 text-sm text-muted">
              <Eye className="size-5 shrink-0" />
              O modo demonstração cria um perfil fictício com 8 semanas de treinos, medidas e gráficos de exemplo. Para não misturar com seus dados reais, ele só pode ser iniciado na tela de boas-vindas (sem perfil). No computador, use “Prévia de celular” na barra lateral para ver o layout mobile.
            </p>
          )}
        </Card>
      </section>

      <section className="mt-6">
        <Button variant="danger" block icon={<Trash2 className="size-4" />} onClick={() => setWipe(true)}>
          Apagar todos os dados
        </Button>
      </section>

      {/* Sheets */}
      <ConfirmSheet
        open={!!pendingImport}
        onClose={() => setPendingImport(null)}
        title="Importar backup?"
        message={
          pendingImport && (
            <>
              <p>
                Backup de <b>{formatDateBR(pendingImport.exportedAt.slice(0, 10), { day: '2-digit', month: 'long', year: 'numeric' })}</b> com{' '}
                {(pendingImport.tables.sessions ?? []).length} treinos, {(pendingImport.tables.body ?? []).length} medidas e {(pendingImport.tables.photos ?? []).length} fotos.
              </p>
              <p className="mt-2 text-danger">Os dados atuais deste aparelho serão substituídos. Exporte um backup antes, se necessário.</p>
            </>
          )
        }
        confirmLabel="Substituir e importar"
        danger
        onConfirm={async () => {
          if (!pendingImport) return
          try {
            await importBackup(pendingImport)
            toast('Backup importado', 'success')
            setTimeout(() => location.reload(), 600)
          } catch (e) {
            toast(`Falha ao importar: ${(e as Error).message}`, 'error')
          }
        }}
      />
      <ConfirmSheet
        open={wipe}
        onClose={() => setWipe(false)}
        title="Apagar todos os dados?"
        message="Perfil, plano, treinos, medidas, fotos e configurações serão removidos deste aparelho. Esta ação não pode ser desfeita. Se quiser guardar seus dados, exporte um backup antes."
        confirmLabel="Apagar tudo"
        danger
        onConfirm={async () => {
          await wipeAll()
          location.hash = '#/'
          location.reload()
        }}
      />

      <Sheet open={hidden} onClose={() => setHidden(false)} title="Exercícios ocultos">
        {settings.hiddenExercises.length === 0 ? (
          <p className="text-sm text-muted">Nenhum exercício oculto. Você pode ocultar exercícios na página de detalhes de cada um.</p>
        ) : (
          <ul className="divide-y divide-line">
            {settings.hiddenExercises.map((id) => (
              <li key={id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="truncate">{getExercise(id)?.namePt ?? id}</span>
                <Button size="sm" variant="secondary" onClick={() => set({ hiddenExercises: settings.hiddenExercises.filter((x) => x !== id) })}>
                  Mostrar
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>

      <Sheet open={install} onClose={() => setInstall(false)} title="Instalar o El Rise">
        <InstallGuide installable={installable} />
      </Sheet>

      <Sheet open={glossary} onClose={() => setGlossary(false)} title="Glossário">
        <dl className="space-y-4">
          {PROGRESSION_GLOSSARY.map((g) => (
            <div key={g.term}>
              <dt className="font-semibold">{g.term}</dt>
              <dd className="mt-0.5 text-sm text-muted">{g.text}</dd>
            </div>
          ))}
        </dl>
      </Sheet>

      <Sheet open={refs} onClose={() => setRefs(false)} title="Referências e licenças" size="lg">
        <p className="text-sm text-muted">
          As regras do gerador seguem recomendações de entidades e revisões sistemáticas. O app não substitui avaliação médica ou de um profissional de educação física; procure orientação em caso de dor, lesão ou condição de saúde.
        </p>
        <ol className="mt-4 space-y-3">
          {REFERENCES.map((r) => (
            <li key={r.id} className="text-sm">
              <p>{r.citation}</p>
              {r.doi && (
                <a href={`https://doi.org/${r.doi}`} target="_blank" rel="noreferrer noopener" className="text-accent">
                  doi:{r.doi}
                </a>
              )}
              <p className="text-xs text-subtle">Uso no app: {r.usedFor}</p>
            </li>
          ))}
        </ol>
        <p className="mb-2 mt-6 font-semibold">Mídia e software</p>
        <ul className="space-y-2.5 text-sm">
          {CREDITS.map((c) => (
            <li key={c.name}>
              <a href={c.url} target="_blank" rel="noreferrer noopener" className="font-medium text-accent">
                {c.name}
              </a>{' '}
              — {c.license}
              <p className="text-xs text-subtle">{c.usedFor}</p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-subtle">Exercícios sem imagem licenciada mostram o mapa muscular no lugar. Vídeos só aparecem quando você adiciona um link (YouTube ou Vimeo) na página do exercício.</p>
      </Sheet>
    </div>
  )
}

/** APK publicado pelo workflow "Android APK" do GitHub (release "android"). */
const ANDROID_APK_URL = 'https://github.com/catnipHQ/el-muscle/releases/download/android/el-rise.apk'

function InstallGuide({ installable }: { installable: boolean }) {
  const p = platform()
  const toast = useToast()
  if (isStandalone()) return <p className="text-sm text-muted">O El Rise já está instalado e rodando como aplicativo neste aparelho.</p>
  return (
    <div className="space-y-5 text-sm">
      {installable && (
        <Button
          block
          size="lg"
          icon={<Download className="size-5" />}
          onClick={async () => {
            const ok = await promptInstall()
            toast(ok ? 'App instalado!' : 'Instalação cancelada', ok ? 'success' : 'info')
          }}
        >
          Instalar agora
        </Button>
      )}
      <div className={p === 'android' ? '' : 'opacity-80'}>
        <p className="font-semibold">Android — app completo (recomendado)</p>
        <p className="mt-1 text-muted">
          Conta os passos e grava o GPS da corrida/caminhada mesmo com a tela bloqueada.{' '}
          <a href={ANDROID_APK_URL} className="font-semibold text-accent underline">
            Baixar o APK
          </a>
          , abra o arquivo e permita “instalar apps desta fonte”.
        </p>
        <p className="mt-1.5 text-xs text-subtle">
          O app Android guarda os dados separados do navegador: no navegador, use “Exportar backup” em Perfil → Seus dados e depois importe o arquivo no app.
        </p>
      </div>
      <div className={p === 'android' ? '' : 'opacity-80'}>
        <p className="font-semibold">Android (Chrome, sem segundo plano)</p>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted">
          <li>Abra o El Rise no Chrome.</li>
          <li>Toque no menu ⋮ (canto superior direito).</li>
          <li>Escolha “Instalar app” ou “Adicionar à tela inicial”.</li>
          <li>Confirme. O ícone aparece junto aos outros apps.</li>
        </ol>
      </div>
      <div className={p === 'ios' ? '' : 'opacity-80'}>
        <p className="font-semibold">iPhone / iPad (Safari)</p>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted">
          <li>Abra o El Rise no Safari.</li>
          <li>Toque em Compartilhar (quadrado com seta para cima).</li>
          <li>Role e toque em “Adicionar à Tela de Início”.</li>
          <li>Toque em “Adicionar”.</li>
        </ol>
        <p className="mt-1.5 text-xs text-subtle">No iPhone, vibração não está disponível para apps web, e os sons dependem de o volume estar ligado.</p>
      </div>
      <div className={p === 'desktop' ? '' : 'opacity-80'}>
        <p className="font-semibold">Computador (Chrome/Edge)</p>
        <p className="mt-1 text-muted">Clique no ícone de instalação na barra de endereço ou no menu → “Instalar El Rise”.</p>
      </div>
      <p className="text-xs text-subtle">Depois de instalado, o app funciona offline. Os dados continuam apenas neste aparelho.</p>
    </div>
  )
}
