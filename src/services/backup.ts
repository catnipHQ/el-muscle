import { db, ALL_TABLES, SCHEMA_VERSION, updateSettings, type TableName } from '../db/db'

export const BACKUP_APP_ID = 'el-muscle'

export interface BackupFile {
  app: typeof BACKUP_APP_ID
  schema: number
  exportedAt: string
  tables: Partial<Record<TableName, unknown[]>>
}

async function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(b)
  })
}

function dataUrlToBlob(url: string): Blob {
  const [head, data] = url.split(',')
  const mime = /data:(.*?);base64/.exec(head)?.[1] ?? 'application/octet-stream'
  const bin = atob(data)
  const arr = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
  return new Blob([arr], { type: mime })
}

export async function exportBackup(opts: { includePhotos?: boolean } = {}): Promise<BackupFile> {
  const tables: BackupFile['tables'] = {}
  for (const t of ALL_TABLES) {
    if (t === 'photos') {
      if (opts.includePhotos === false) continue
      const photos = await db.photos.toArray()
      tables.photos = await Promise.all(photos.map(async (p) => ({ ...p, blob: await blobToDataUrl(p.blob), thumb: await blobToDataUrl(p.thumb) })))
    } else {
      tables[t] = await db.table(t).toArray()
    }
  }
  return { app: BACKUP_APP_ID, schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(), tables }
}

export async function downloadBackup(includePhotos = true): Promise<string> {
  const data = await exportBackup({ includePhotos })
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
  const name = `el-rise-backup-${data.exportedAt.slice(0, 10)}.json`
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  await updateSettings({ lastBackupAt: Date.now() })
  return name
}

export function parseBackup(text: string): BackupFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('O arquivo não é um JSON válido.')
  }
  const b = data as BackupFile
  if (!b || b.app !== BACKUP_APP_ID || typeof b.schema !== 'number' || typeof b.tables !== 'object') throw new Error('Este arquivo não é um backup do El Rise.')
  if (b.schema > SCHEMA_VERSION) throw new Error('Backup criado por uma versão mais nova do app. Atualize o El Rise antes de importar.')
  return b
}

/** Substitui todos os dados locais pelo conteúdo do backup (operação atômica). */
export async function importBackup(b: BackupFile): Promise<{ counts: Record<string, number> }> {
  const counts: Record<string, number> = {}
  await db.transaction('rw', ALL_TABLES.map((t) => db.table(t)), async () => {
    for (const t of ALL_TABLES) await db.table(t).clear()
    for (const t of ALL_TABLES) {
      let rows = (b.tables[t] ?? []) as Record<string, unknown>[]
      if (t === 'photos')
        rows = rows.map((p) => ({ ...p, blob: dataUrlToBlob(String(p.blob)), thumb: dataUrlToBlob(String(p.thumb ?? p.blob)) }))
      if (rows.length) await db.table(t).bulkPut(rows)
      counts[t] = rows.length
    }
  })
  return { counts }
}

export async function wipeAll(): Promise<void> {
  await db.transaction('rw', ALL_TABLES.map((t) => db.table(t)), async () => {
    for (const t of ALL_TABLES) await db.table(t).clear()
  })
  await db.liveRun.clear()
  try {
    localStorage.removeItem('elm-theme')
  } catch {
    /* ignore */
  }
}
