import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, Columns2, ImagePlus, Lock, Trash2, X } from 'lucide-react'
import { db } from '../../db/db'
import type { PhotoPose, ProgressPhoto } from '../../db/models'
import { useToast } from '../../app/toast'
import { Badge, Button, Card, ConfirmSheet, EmptyState, Field, Input, Segmented, Sheet, Select, cx } from '../../components/ui'
import { formatDateBR, isoDate, parseIso, daysBetween } from '../../lib/dates'
import { fmtNumber } from '../../lib/format'
import { uid } from '../../lib/id'

const POSES: { value: PhotoPose; label: string }[] = [
  { value: 'frente', label: 'Frente' },
  { value: 'lado', label: 'Lado' },
  { value: 'costas', label: 'Costas' },
]

/** Redimensiona e comprime a imagem no próprio aparelho (nada é enviado para servidores). */
async function compress(file: Blob, maxSide: number, quality: number): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null)
  let w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  if (bmp) {
    w = bmp.width
    h = bmp.height
    draw = (ctx, cw, ch) => ctx.drawImage(bmp, 0, 0, cw, ch)
  } else {
    const url = URL.createObjectURL(file)
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = () => rej(new Error('Não foi possível ler a imagem.'))
      i.src = url
    })
    URL.revokeObjectURL(url)
    w = img.naturalWidth
    h = img.naturalHeight
    draw = (ctx, cw, ch) => ctx.drawImage(img, 0, 0, cw, ch)
  }
  const scale = Math.min(1, maxSide / Math.max(w, h))
  const cw = Math.round(w * scale)
  const ch = Math.round(h * scale)
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponível')
  draw(ctx, cw, ch)
  bmp?.close()
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Falha ao comprimir'))), 'image/jpeg', quality))
}

export function useObjectUrl(blob?: Blob): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

function PhotoImg({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) {
  const url = useObjectUrl(blob)
  return url ? <img src={url} alt={alt} className={className} draggable={false} /> : <div className={cx('animate-pulse bg-surface-3', className)} />
}

export function PhotosTab() {
  const photos = useLiveQuery(() => db.photos.orderBy('date').reverse().toArray(), [])
  const body = useLiveQuery(() => db.body.orderBy('date').toArray(), [])
  const toast = useToast()
  const [pose, setPose] = useState<PhotoPose | 'all'>('all')
  const [view, setView] = useState<ProgressPhoto | null>(null)
  const [del, setDel] = useState<ProgressPhoto | null>(null)
  const [compare, setCompare] = useState(false)
  const [pending, setPending] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const list = useMemo(() => (photos ?? []).filter((p) => pose === 'all' || p.pose === pose), [photos, pose])
  if (!photos) return null

  return (
    <div className="space-y-5">
      <div className="flex gap-3 rounded-2xl border border-line bg-surface p-3.5 text-sm text-muted">
        <Lock className="size-5 shrink-0 text-success" />
        <p>As fotos ficam guardadas apenas neste aparelho e nunca são enviadas para a internet. Elas entram no backup somente se você escolher incluí-las.</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<PhotoPose | 'all'> size="sm" value={pose} onChange={setPose} options={[{ value: 'all', label: 'Todas' }, ...POSES]} />
        <div className="flex gap-2">
          <Button variant="secondary" icon={<Columns2 className="size-4" />} disabled={photos.length < 2} onClick={() => setCompare(true)}>
            Comparar
          </Button>
          <Button icon={<ImagePlus className="size-4" />} onClick={() => fileRef.current?.click()}>
            Adicionar
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) setPending(f)
            e.target.value = ''
          }}
        />
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={<Camera className="size-6" />}
          title="Nenhuma foto ainda"
          text="Tire fotos com a mesma luz, distância e roupa a cada 2–4 semanas. Comparar fotos costuma mostrar mudanças que a balança não mostra."
          action={
            <Button icon={<ImagePlus className="size-4" />} onClick={() => fileRef.current?.click()}>
              Adicionar foto
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {list.map((p) => (
            <button key={p.id} type="button" onClick={() => setView(p)} className="group relative aspect-[3/4] overflow-hidden rounded-xl bg-surface-2">
              <PhotoImg blob={p.thumb} alt={`Foto de ${p.pose} em ${p.date}`} className="size-full object-cover transition group-hover:scale-[1.02]" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-1.5 pt-6 text-left text-[11px] text-white">
                {formatDateBR(p.date, { day: '2-digit', month: 'short', year: '2-digit' })} · {p.pose}
              </div>
              {p.demo && <span className="absolute left-1.5 top-1.5 rounded bg-black/60 px-1.5 text-[10px] text-white">demo</span>}
            </button>
          ))}
        </div>
      )}

      <AddPhotoSheet
        file={pending}
        onClose={() => setPending(null)}
        onSave={async (f, d, ps) => {
          try {
            const [blob, thumb] = await Promise.all([compress(f, 1600, 0.85), compress(f, 360, 0.75)])
            await db.photos.put({ id: uid('ph'), date: d, pose: ps, blob, thumb })
            toast('Foto salva neste aparelho', 'success')
            setPending(null)
          } catch (e) {
            toast((e as Error).message || 'Não foi possível salvar a foto', 'error')
          }
        }}
      />

      {view && (
        <Sheet open onClose={() => setView(null)} title={`${formatDateBR(view.date, { day: '2-digit', month: 'long', year: 'numeric' })} · ${view.pose}`} size="lg">
          <PhotoImg blob={view.blob} alt="Foto de progresso" className="mx-auto max-h-[65dvh] w-auto rounded-xl object-contain" />
          {view.notes && <p className="mt-3 text-sm text-muted">{view.notes}</p>}
          <Button variant="danger" className="mt-4" icon={<Trash2 className="size-4" />} onClick={() => setDel(view)}>
            Excluir foto
          </Button>
        </Sheet>
      )}

      {compare && <CompareSheet photos={photos} body={body ?? []} onClose={() => setCompare(false)} />}

      <ConfirmSheet
        open={!!del}
        onClose={() => setDel(null)}
        onConfirm={() => {
          if (del) void db.photos.delete(del.id)
          setView(null)
        }}
        title="Excluir foto?"
        message="A foto será apagada deste aparelho. Se não estiver em um backup, não poderá ser recuperada."
        confirmLabel="Excluir"
        danger
      />
    </div>
  )
}

function AddPhotoSheet({ file, onClose, onSave }: { file: File | null; onClose: () => void; onSave: (f: File, date: string, pose: PhotoPose) => Promise<void> }) {
  const [date, setDate] = useState(isoDate())
  const [pose, setPose] = useState<PhotoPose>('frente')
  const [saving, setSaving] = useState(false)
  const url = useObjectUrl(file ?? undefined)
  if (!file) return null
  return (
    <Sheet
      open
      onClose={onClose}
      title="Nova foto"
      footer={
        <Button
          block
          size="lg"
          loading={saving}
          onClick={async () => {
            setSaving(true)
            await onSave(file, date, pose)
            setSaving(false)
          }}
        >
          Salvar foto
        </Button>
      }
    >
      {url && <img src={url} alt="Pré-visualização" className="mx-auto max-h-72 rounded-xl object-contain" />}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label="Ângulo">
          <Segmented value={pose} onChange={setPose} options={POSES} />
        </Field>
        <Field label="Data">
          <Input type="date" value={date} max={isoDate()} onChange={(e) => setDate(e.target.value || isoDate())} />
        </Field>
      </div>
    </Sheet>
  )
}

function CompareSheet({ photos, body, onClose }: { photos: ProgressPhoto[]; body: { date: string; weightKg?: number; waistCm?: number }[]; onClose: () => void }) {
  const sorted = [...photos].sort((a, b) => a.date.localeCompare(b.date))
  const [a, setA] = useState(sorted[0].id)
  const [b, setB] = useState(sorted[sorted.length - 1].id)
  const pa = sorted.find((p) => p.id === a)!
  const pb = sorted.find((p) => p.id === b)!
  const near = (date: string) => {
    const t = parseIso(date).getTime()
    let best: (typeof body)[number] | undefined
    for (const e of body) if (e.weightKg && Math.abs(parseIso(e.date).getTime() - t) <= 7 * 86400000 && (!best || Math.abs(parseIso(e.date).getTime() - t) < Math.abs(parseIso(best.date).getTime() - t))) best = e
    return best
  }
  const wa = near(pa.date)
  const wb = near(pb.date)
  const opt = (p: ProgressPhoto) => `${formatDateBR(p.date, { day: '2-digit', month: 'short', year: 'numeric' })} · ${p.pose}`
  return (
    <Sheet open onClose={onClose} title="Comparar fotos" size="full">
      <div className="grid grid-cols-2 gap-3">
        {[
          { v: a, set: setA, p: pa, w: wa, label: 'Antes' },
          { v: b, set: setB, p: pb, w: wb, label: 'Depois' },
        ].map((col) => (
          <div key={col.label} className="min-w-0">
            <Select value={col.v} onChange={(e) => col.set(e.target.value)} aria-label={`Foto ${col.label}`}>
              {sorted.map((p) => (
                <option key={p.id} value={p.id}>
                  {opt(p)}
                </option>
              ))}
            </Select>
            <div className="mt-2 overflow-hidden rounded-xl bg-surface-2">
              <PhotoImg blob={col.p.blob} alt={`${col.label}: ${opt(col.p)}`} className="aspect-[3/4] w-full object-cover" />
            </div>
            <p className="mt-1.5 text-center text-sm">
              <b>{col.label}</b> <span className="text-muted">{col.w?.weightKg ? `· ${fmtNumber(col.w.weightKg)} kg` : ''}</span>
            </p>
          </div>
        ))}
      </div>
      <Card className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 p-3 text-sm">
        <span>
          Intervalo: <b>{Math.abs(daysBetween(parseIso(pa.date), parseIso(pb.date)))} dias</b>
        </span>
        {wa?.weightKg && wb?.weightKg && (
          <span>
            Peso: <b>{wb.weightKg - wa.weightKg > 0 ? '+' : ''}{fmtNumber(wb.weightKg - wa.weightKg)} kg</b>
          </span>
        )}
        {pa.pose !== pb.pose && <Badge tone="warning">ângulos diferentes</Badge>}
      </Card>
      <button type="button" onClick={onClose} className="sr-only">
        <X /> Fechar
      </button>
    </Sheet>
  )
}
