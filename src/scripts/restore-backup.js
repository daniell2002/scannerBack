// Restaura un respaldo descargado desde el módulo "Respaldo".
//
//   npm run restore-backup -- respaldo.ndjson.gz                         → solo verifica el archivo y muestra el destino
//   npm run restore-backup -- respaldo.ndjson.gz --aplicar               → restaura en una base vacía
//   npm run restore-backup -- respaldo.ndjson.gz --aplicar --reemplazar=NOMBRE_BASE
//                                                                        → reemplaza los datos actuales de esa base
//
// Las fotos se copian a la carpeta uploads/ de donde se ejecuta; no se borra ninguna existente.
//
// Destino: MONGO_URI de .env (producción). Para restaurar en la base local:
//   node --env-file=.env.development src/scripts/restore-backup.js respaldo.ndjson.gz --aplicar
import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import { createGunzip } from 'zlib'
import mongoose from 'mongoose'
import { maskUri } from '../db.js'
import { BACKUP_FORMAT, UPLOADS_ROOT, isPhotoPath, listDataCollections } from '../helpers/backup.js'

const { EJSON } = mongoose.mongo.BSON
const BATCH = 500
const TMP = 'restore_tmp_'

const args    = process.argv.slice(2)
const file    = args.find(a => !a.startsWith('--'))
const apply   = args.includes('--aplicar')
const replace = args.find(a => a.startsWith('--reemplazar='))?.split('=')[1]

async function* readBackup(path) {
  const stream = fs.createReadStream(path).pipe(createGunzip()).setEncoding('utf8')
  let parts = [] // trozos de la línea en curso (una foto ocupa varios)
  for await (const chunk of stream) {
    const lines = chunk.split('\n')
    parts.push(lines[0])
    for (const next of lines.slice(1)) {
      yield EJSON.parse(parts.join(''), { relaxed: false })
      parts = [next]
    }
  }
  if (parts.join('')) throw new Error('El archivo está incompleto')
}

/** Lee todo el archivo antes de tocar la base: encabezado, cierre y cantidades. */
async function verify(path) {
  let header = null, footer = null
  const counts = {}
  let files = 0, bytes = 0
  for await (const item of readBackup(path)) {
    if (!header) {
      if (item.type !== 'header' || item.format !== BACKUP_FORMAT) throw new Error('El archivo no es un respaldo de este sistema')
      header = item
    } else if (item.type === 'collection') counts[item.name] = 0
    else if (item.type === 'doc') counts[item.c]++
    else if (item.type === 'file') {
      if (!isPhotoPath(item.path)) throw new Error(`Ruta de foto no válida: ${item.path}`)
      files++
      bytes += Buffer.byteLength(item.data, 'base64')
    } else if (item.type === 'footer') footer = item
  }
  if (!footer) throw new Error('El respaldo está incompleto: descárgalo de nuevo')
  for (const [name, n] of Object.entries(footer.counts))
    if (Number(n) !== counts[name]) throw new Error(`"${name}" no tiene todos sus registros`)
  if (Number(footer.files) !== files || Number(footer.bytes) !== bytes) throw new Error('Faltan fotos en el respaldo')
  return { header, counts, files, bytes }
}

/** Carga en colecciones temporales y las intercambia al final: si algo falla, los datos actuales siguen intactos. */
async function restore(db, source, names) {
  let batch = [], current = null
  const flush = async () => {
    if (batch.length) await db.collection(TMP + current).insertMany(batch)
    batch = []
  }
  try {
    for await (const item of readBackup(source)) {
      if (item.type === 'collection') {
        await flush()
        current = item.name
        await db.dropCollection(TMP + current).catch(() => {})
        await db.createCollection(TMP + current)
        for (const { key, v, ns, ...options } of item.indexes)
          if (options.name !== '_id_') await db.collection(TMP + current).createIndex(key, options)
      } else if (item.type === 'doc') {
        batch.push(item.d)
        if (batch.length >= BATCH) await flush()
      } else if (item.type === 'file') {
        const dest = path.join(UPLOADS_ROOT, item.path)
        await fs.promises.mkdir(path.dirname(dest), { recursive: true })
        await fs.promises.writeFile(`${dest}.tmp`, item.data, 'base64')
        await fs.promises.rename(`${dest}.tmp`, dest)
      }
    }
    await flush()
  } catch (err) {
    for (const n of names) await db.dropCollection(TMP + n).catch(() => {})
    throw err
  }
  for (const n of names) await db.renameCollection(TMP + n, n, { dropTarget: true })
}

try {
  if (!file || !fs.existsSync(file)) throw new Error('Uso: npm run restore-backup -- archivo.ndjson.gz [--aplicar] [--reemplazar=NOMBRE_BASE]')

  const { header, counts, files, bytes } = await verify(file)
  console.log(`\nRespaldo válido de "${header.db}", creado el ${header.createdAt.toISOString()}`)
  console.table(counts)
  console.log(`Fotos: ${files} (${(bytes / 1024 / 1024).toFixed(1)} MB) → ${UPLOADS_ROOT}`)

  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false })
  const { db } = mongoose.connection
  console.log(`Destino: ${maskUri(process.env.MONGO_URI)}`)

  let existing = 0
  for (const n of await listDataCollections(db)) if (!n.startsWith(TMP)) existing += await db.collection(n).countDocuments()

  if (!apply) {
    console.log(`La base "${db.databaseName}" tiene ${existing} registros. No se cambió nada; agrega --aplicar para restaurar.\n`)
  } else if (existing && replace !== db.databaseName) {
    throw new Error(`La base "${db.databaseName}" ya tiene ${existing} registros. Para reemplazarlos agrega --reemplazar=${db.databaseName}`)
  } else {
    await restore(db, file, Object.keys(counts))
    console.log('Restauración terminada.\n')
  }
} catch (err) {
  console.error(`\n${err.message}\n`)
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
