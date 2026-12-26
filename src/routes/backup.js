import { Router } from 'express'
import mongoose from 'mongoose'
import { Readable } from 'stream'
import { pipeline } from 'stream/promises'
import { createGzip } from 'zlib'
import AuditLog from '../models/AuditLog.js'
import { requireAuth, requireModule } from '../middlewares/auth.js'
import { ok } from '../helpers/response.js'
import { audit } from '../helpers/audit.js'
import { backupLines, listDataCollections, listPhotos } from '../helpers/backup.js'

const router = Router()

// GET /api/backup/info — qué incluye el respaldo y cuándo se descargó el último completo
router.get('/info', requireAuth, requireModule('respaldo'), async (_req, res, next) => {
  try {
    const { db } = mongoose.connection
    const names = await listDataCollections(db)
    const [counts, photos, last] = await Promise.all([
      Promise.all(names.map(n => db.collection(n).countDocuments())),
      listPhotos(),
      AuditLog.findOne({ entity: 'respaldo', entityId: 'completo' }).sort({ createdAt: -1 }).lean(),
    ])
    ok(res, {
      collections: names.map((name, i) => ({ name, count: counts[i] })),
      photos: { count: photos.length, bytes: photos.reduce((sum, p) => sum + p.size, 0) },
      last: last ? { at: last.createdAt, by: last.actorName } : null,
    })
  } catch (err) { next(err) }
})

// GET /api/backup — descarga la base completa y las fotos. Todo intento queda en Actividad.
router.get('/', requireAuth, requireModule('respaldo'), async (req, res, next) => {
  const stats = { counts: {}, files: 0, bytes: 0 }
  try {
    const { db } = mongoose.connection
    const names = await listDataCollections(db)
    res.set({
      'Content-Type': 'application/gzip',
      'Content-Disposition': 'attachment; filename="respaldo.ndjson.gz"',
      'Cache-Control': 'no-store',
    })
    // Nivel 1: las fotos ya vienen comprimidas y casi todo el peso es de ellas
    await pipeline(Readable.from(backupLines(db, names, stats)), createGzip({ level: 1 }), res)
  } catch (err) {
    console.error('Respaldo interrumpido:', err.message)
    await audit(req.user, 'descargar', 'respaldo', { id: 'incompleto', label: 'Descarga interrumpida', sede: null })
    // Con la descarga ya iniciada la conexión se corta y el navegador la marca como fallida
    if (!res.headersSent && !res.destroyed) next(err)
    return
  }
  const total = Object.values(stats.counts).reduce((a, b) => a + b, 0)
  await audit(req.user, 'descargar', 'respaldo', { id: 'completo', label: `Base completa · ${total} registros y ${stats.files} fotos`, sede: null })
})

export default router
