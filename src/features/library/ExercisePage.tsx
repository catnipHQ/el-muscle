import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ArrowLeft, Eye, EyeOff, Pencil, ShieldCheck, Star, Video, Wind, ExternalLink, Trash2 } from 'lucide-react'
import { db, updateSettings } from '../../db/db'
import { getExercise } from '../../data/exercises'
import { MUSCLES, LIMITATIONS, PATTERN_LABEL } from '../../data/muscles'
import { LEVEL_LABEL, LEVEL3_LABEL, TYPE_LABEL, equipmentLabel } from '../../data/labels'
import { useSettings } from '../../app/hooks'
import { useToast } from '../../app/toast'
import { Badge, Button, Card, ConfirmSheet, EmptyState, IconButton, Input, Sheet, cx } from '../../components/ui'
import { ExerciseMedia, ExerciseThumb, embedUrl } from '../../components/ExerciseMedia'
import { MuscleMap } from '../../components/MuscleMap'
import { LineChart } from '../../components/Charts'
import { historyFromSessions } from '../../services/history'
import { bestE1rm } from '../../engine/progression'
import { parseIso, formatDateBR } from '../../lib/dates'
import { fmtNumber } from '../../lib/format'

export default function ExercisePage() {
  const { id } = useParams()
  const nav = useNavigate()
  const settings = useSettings()
  const toast = useToast()
  const ex = id ? getExercise(id) : undefined
  const [videoSheet, setVideoSheet] = useState(false)
  const [delOpen, setDelOpen] = useState(false)
  const custom = useLiveQuery(() => (id ? db.customExercises.get(id) : undefined), [id])
  const data = useLiveQuery(async () => {
    if (!id) return null
    const sessions = await db.sessions.where('status').equals('completed').toArray()
    const recs = await db.records.where('exerciseId').equals(id).toArray()
    return { hist: historyFromSessions(sessions, id, 50), recs }
  }, [id])
  const savedVideo = id ? settings.videos[id] : undefined

  if (!ex) return <EmptyState title="Exercício não encontrado" action={<Button onClick={() => nav('/exercicios')}>Voltar à biblioteca</Button>} />
  const fav = settings.favorites.includes(ex.id)
  const hidden = settings.hiddenExercises.includes(ex.id)
  const toggleFav = () => updateSettings({ favorites: fav ? settings.favorites.filter((x) => x !== ex.id) : [...settings.favorites, ex.id] })
  const toggleHidden = async () => {
    await updateSettings({ hiddenExercises: hidden ? settings.hiddenExercises.filter((x) => x !== ex.id) : [...settings.hiddenExercises, ex.id] })
    toast(hidden ? 'Exercício volta a ser sugerido' : 'Exercício não será mais sugerido pelo gerador')
  }
  const unit = ex.loadType === 'time' ? (ex.type === 'cardio' ? 'min' : 's') : 'repetições'
  const chart = (data?.hist ?? [])
    .slice()
    .reverse()
    .map((h) => ({ x: parseIso(h.date).getTime(), y: ex.loadType === 'weight' ? Math.round(bestE1rm(h.sets) * 10) / 10 : Math.max(...h.sets.map((s) => s.reps)) }))
  const rec = (k: string) => data?.recs.find((r) => r.kind === k)

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <IconButton label="Voltar" onClick={() => nav(-1)} className="-ml-2">
          <ArrowLeft className="size-5" />
        </IconButton>
        <div className="flex">
          {custom && (
            <IconButton label="Editar exercício" onClick={() => nav(`/exercicios/${ex.id}/editar`)}>
              <Pencil className="size-5" />
            </IconButton>
          )}
          <IconButton label={hidden ? 'Mostrar nas sugestões' : 'Não sugerir este exercício'} onClick={toggleHidden}>
            {hidden ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </IconButton>
          <IconButton label={fav ? 'Remover dos favoritos' : 'Favoritar'} onClick={toggleFav}>
            <Star className={cx('size-5', fav && 'fill-accent text-accent')} />
          </IconButton>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div className="space-y-4">
          <ExerciseMedia exercise={ex} videoUrl={savedVideo} />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-subtle">
            {ex.media?.freeExerciseDbId ? (
              <span>
                Imagens: free-exercise-db (domínio público) ·{' '}
                <a className="underline" href={`https://github.com/yuhonas/free-exercise-db/tree/main/exercises/${ex.media.freeExerciseDbId}`} target="_blank" rel="noreferrer">
                  fonte
                </a>
              </span>
            ) : (
              <span>Sem mídia verificada — instruções em texto abaixo.</span>
            )}
            <button type="button" onClick={() => setVideoSheet(true)} className="inline-flex items-center gap-1 text-accent">
              <Video className="size-3.5" /> {savedVideo ? 'Alterar vídeo' : 'Adicionar vídeo'}
            </button>
          </div>
        </div>

        <div>
          <h1 className="font-display text-[2.1rem] font-bold uppercase leading-none tracking-wide">{ex.namePt}</h1>
          <p className="mt-1 text-sm text-subtle">{ex.nameEn}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badge tone="accent">{TYPE_LABEL[ex.type]}</Badge>
            <Badge>{LEVEL_LABEL[ex.difficulty]}</Badge>
            <Badge>{equipmentLabel(ex.equipment)}</Badge>
            <Badge>{PATTERN_LABEL[ex.pattern]}</Badge>
            {ex.unilateral && <Badge>Unilateral</Badge>}
            {ex.custom && <Badge tone="info">Personalizado</Badge>}
          </div>

          <Card className="mt-5 grid grid-cols-3 divide-x divide-line">
            <div className="p-3 text-center">
              <p className="text-[11px] uppercase tracking-wider text-subtle">Séries</p>
              <p className="tabular mt-0.5 text-lg font-semibold">{ex.defaultSets}</p>
            </div>
            <div className="p-3 text-center">
              <p className="text-[11px] uppercase tracking-wider text-subtle">{ex.loadType === 'time' ? (ex.type === 'cardio' ? 'Minutos' : 'Segundos') : 'Repetições'}</p>
              <p className="tabular mt-0.5 text-lg font-semibold">
                {ex.repRange[0]}–{ex.repRange[1]}
              </p>
            </div>
            <div className="p-3 text-center">
              <p className="text-[11px] uppercase tracking-wider text-subtle">Descanso</p>
              <p className="tabular mt-0.5 text-lg font-semibold">{ex.restSec ? `${ex.restSec}s` : '—'}</p>
            </div>
          </Card>

          <div className="mt-5 grid grid-cols-[1fr_120px] gap-4">
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-subtle">Principais</p>
                <p className="mt-1 text-fg">{ex.primary.map((m) => MUSCLES[m].label).join(', ')}</p>
              </div>
              {ex.secondary.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-subtle">Secundários</p>
                  <p className="mt-1 text-muted">{ex.secondary.map((m) => MUSCLES[m].label).join(', ')}</p>
                </div>
              )}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-subtle">Complexidade · recuperação</p>
                <p className="mt-1 text-muted">
                  {LEVEL3_LABEL[ex.complexity]} · {LEVEL3_LABEL[ex.recoveryDemand]}
                </p>
              </div>
            </div>
            <MuscleMap primary={ex.primary} secondary={ex.secondary} className="h-44" />
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 font-display text-xl font-semibold uppercase tracking-wide">Execução</h2>
          <ol className="space-y-3">
            {ex.steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-sm font-bold text-accent">{i + 1}</span>
                <p className="pt-0.5 text-[15px] leading-relaxed text-fg">{s}</p>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex gap-3 rounded-2xl border border-line bg-surface p-4">
            <Wind className="size-5 shrink-0 text-info" />
            <div>
              <p className="text-sm font-semibold">Respiração</p>
              <p className="mt-0.5 text-sm text-muted">{ex.breathing}</p>
            </div>
          </div>
        </section>
        <section className="space-y-5">
          <div>
            <h2 className="mb-3 font-display text-xl font-semibold uppercase tracking-wide">Erros comuns</h2>
            <ul className="space-y-2">
              {ex.mistakes.map((m, i) => (
                <li key={i} className="flex gap-2.5 text-[15px] text-muted">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                  {m}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="mb-3 font-display text-xl font-semibold uppercase tracking-wide">Cuidados</h2>
            <ul className="space-y-2">
              {ex.cautions.map((m, i) => (
                <li key={i} className="flex gap-2.5 text-[15px] text-muted">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
                  {m}
                </li>
              ))}
            </ul>
            {ex.contraindications.length > 0 && (
              <p className="mt-3 rounded-xl bg-surface-2 p-3 text-xs text-muted">
                Evitado automaticamente para quem informou limitação em: {ex.contraindications.map((c) => LIMITATIONS[c].toLowerCase()).join(', ')}
                {ex.impact && ' · exercício de impacto'}.
              </p>
            )}
          </div>
        </section>
      </div>

      {ex.alternatives.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 font-display text-xl font-semibold uppercase tracking-wide">Alternativas</h2>
          <div className="scrollbar-none -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1">
            {ex.alternatives.map((aid) => {
              const a = getExercise(aid)
              if (!a) return null
              return (
                <Link key={aid} to={`/exercicios/${aid}`} className="w-36 shrink-0 rounded-2xl border border-line bg-surface p-2 transition hover:border-subtle">
                  <ExerciseThumb exercise={a} className="aspect-square w-full" />
                  <p className="mt-2 line-clamp-2 text-sm font-medium leading-tight">{a.namePt}</p>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-3 font-display text-xl font-semibold uppercase tracking-wide">Seu histórico</h2>
        {!data?.hist.length ? (
          <p className="text-sm text-muted">Você ainda não registrou este exercício.</p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
            <Card className="p-4">
              <p className="mb-2 text-xs text-subtle">{ex.loadType === 'weight' ? '1RM estimado (Epley) por sessão' : `Melhor marca por sessão (${unit})`}</p>
              <LineChart data={chart} unit={ex.loadType === 'weight' ? 'kg' : unit} formatX={(x) => new Date(x).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} ariaLabel={`Evolução em ${ex.namePt}`} />
            </Card>
            <Card className="divide-y divide-line">
              {ex.loadType === 'weight' ? (
                <>
                  <RecordRow label="Maior carga" value={rec('weight') ? `${fmtNumber(rec('weight')!.value)} kg × ${rec('weight')!.reps}` : '—'} />
                  <RecordRow label="1RM estimado" value={rec('e1rm') ? `${fmtNumber(rec('e1rm')!.value)} kg` : '—'} />
                  <RecordRow label="Maior volume na sessão" value={rec('volume') ? `${fmtNumber(rec('volume')!.value, 0)} kg` : '—'} />
                </>
              ) : (
                <RecordRow label="Melhor marca" value={rec('reps') ? `${rec('reps')!.value} ${unit}` : '—'} />
              )}
              <div className="p-3">
                <p className="mb-1.5 text-xs text-subtle">Últimas sessões</p>
                {data.hist.slice(0, 4).map((h) => (
                  <p key={h.sessionId} className="tabular flex justify-between gap-2 py-0.5 text-sm">
                    <span className="text-muted">{formatDateBR(h.date)}</span>
                    <span className="truncate">{h.sets.map((s) => (ex.loadType === 'weight' ? `${fmtNumber(s.weightKg)}×${s.reps}` : s.reps)).join(' · ')}</span>
                  </p>
                ))}
              </div>
            </Card>
          </div>
        )}
      </section>

      {custom && (
        <div className="mt-8">
          <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setDelOpen(true)}>
            Excluir exercício personalizado
          </Button>
        </div>
      )}

      <VideoSheet
        open={videoSheet}
        onClose={() => setVideoSheet(false)}
        current={savedVideo}
        onSave={async (url) => {
          const videos = { ...settings.videos }
          if (url) videos[ex.id] = url
          else delete videos[ex.id]
          await updateSettings({ videos })
          if (custom) await db.customExercises.update(ex.id, { media: { ...(ex.media ?? {}), videoUrl: url || undefined } })
          toast(url ? 'Vídeo salvo' : 'Vídeo removido')
        }}
      />
      <ConfirmSheet
        open={delOpen}
        onClose={() => setDelOpen(false)}
        title="Excluir exercício?"
        message="O exercício será removido da biblioteca. Registros antigos permanecem no histórico, mas sem as instruções."
        confirmLabel="Excluir"
        danger
        onConfirm={async () => {
          await db.customExercises.delete(ex.id)
          nav('/exercicios', { replace: true })
        }}
      />
    </div>
  )
}

function RecordRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 p-3 text-sm">
      <span className="text-muted">{label}</span>
      <span className="tabular font-semibold">{value}</span>
    </div>
  )
}

function VideoSheet({ open, onClose, current, onSave }: { open: boolean; onClose: () => void; current?: string; onSave: (url: string) => void }) {
  const [url, setUrl] = useState(current ?? '')
  const valid = !url || !!embedUrl(url)
  return (
    <Sheet open={open} onClose={onClose} title="Vídeo do exercício">
      <p className="text-sm text-muted">
        Cole um link do YouTube ou Vimeo de uma fonte confiável (por exemplo, o canal oficial de uma instituição ou profissional). O vídeo é incorporado pelo player oficial e só carrega com internet.
      </p>
      <Input className="mt-4" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" aria-label="Link do vídeo" />
      {!valid && <p className="mt-2 text-xs text-danger">Link não reconhecido. Use YouTube ou Vimeo.</p>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            onSave('')
            setUrl('')
            onClose()
          }}
        >
          Remover
        </Button>
        <Button
          disabled={!valid || !url}
          onClick={() => {
            onSave(url.trim())
            onClose()
          }}
        >
          Salvar
        </Button>
      </div>
      <a className="mt-4 inline-flex items-center gap-1 text-xs text-subtle underline" href="https://support.google.com/youtube/answer/171780" target="_blank" rel="noreferrer">
        Sobre incorporação de vídeos do YouTube <ExternalLink className="size-3" />
      </a>
    </Sheet>
  )
}
