import fs from 'fs'
import path from 'path'
import mongoose from 'mongoose'

const { EJSON } = mongoose.mongo.BSON

/*
 * Formato del respaldo (.ndjson.gz): un objeto EJSON canónico por línea, que
 * conserva los tipos de MongoDB (ObjectId, fechas, enteros…).
 *   1. { type: 'header', format, db, createdAt }
 *   2. { type: 'collection', name, indexes }  y luego sus { type: 'doc', c, d }
 *   3. { type: 'file', path, data }  fotos de uploads/, en base64
 *   4. { type: 'footer', counts, files, bytes }  → si falta, el archivo está incompleto
 */
export const BACKUP_FORMAT = 'scanner-backup/1'
export const UPLOADS_ROOT  = path.resolve('uploads')
const PHOTO_DIRS = ['orders', 'feedback']

/** Solo "orders/archivo" o "feedback/archivo": evita escribir fuera de uploads/ al restaurar. */
export const isPhotoPath = (p) =>
  typeof p === 'string' && new RegExp(`^(${PHOTO_DIRS.join('|')})/[^./\\\\][^/\\\\]*$`).test(p)

/** Fotos guardadas en el servidor: [{ path, size }]. */
export async function listPhotos() {
  const out = []
  for (const dir of PHOTO_DIRS) {
    const entries = await fs.promises.readdir(path.join(UPLOADS_ROOT, dir), { withFileTypes: true })
      .catch(err => { if (err.code === 'ENOENT') return []; throw err })
    for (const e of entries) {
      const rel = `${dir}/${e.name}`
      if (!e.isFile() || !isPhotoPath(rel)) continue
      const stat = await fs.promises.stat(path.join(UPLOADS_ROOT, rel)).catch(() => null)
      if (stat) out.push({ path: rel, size: stat.size })
    }
  }
  return out
}

const line = (obj) => `${EJSON.stringify(obj, { relaxed: false })}\n`

/** Colecciones de datos, sin vistas ni colecciones internas. */
export async function listDataCollections(db) {
  const all = await db.listCollections({}, { nameOnly: true }).toArray()
  return all
    .filter(c => (c.type || 'collection') === 'collection' && !c.name.startsWith('system.'))
    .map(c => c.name)
    .sort()
}

/** Genera el respaldo línea a línea, sin cargarlo en memoria. `stats` se va llenando. */
export async function* backupLines(db, names, stats) {
  const { counts } = stats
  yield line({ type: 'header', format: BACKUP_FORMAT, db: db.databaseName, createdAt: new Date() })
  for (const name of names) {
    const col = db.collection(name)
    counts[name] = 0
    yield line({ type: 'collection', name, indexes: await col.indexes() })
    // promoteValues: false conserva la diferencia entre enteros y decimales
    for await (const doc of col.find({}, { promoteValues: false })) {
      counts[name]++
      yield line({ type: 'doc', c: name, d: doc })
    }
  }
  // Después de los datos: así toda orden incluida ya tiene sus fotos en disco
  for (const photo of await listPhotos()) {
    let data
    try {
      data = await fs.promises.readFile(path.join(UPLOADS_ROOT, photo.path))
    } catch (err) {
      if (err.code === 'ENOENT') continue // se eliminó mientras se generaba el respaldo
      throw err
    }
    stats.files++
    stats.bytes += data.length
    yield line({ type: 'file', path: photo.path, data: data.toString('base64') })
  }
  yield line({ type: 'footer', ...stats })
}
