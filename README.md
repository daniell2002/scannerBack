# scannerBack

## Órdenes con fecha anterior

`POST /api/orders` acepta `orderDate` (ISO, no futura) y `dateReason` (obligatorio si la fecha no es de hoy).
La orden se ve en las órdenes del día en que se ingresa (`registeredAt`) y luego en el historial con la fecha elegida (`scheduledAt`).

## Respaldo de la base de datos

Desde **Administración → Respaldo** se descarga la base completa con las fotos (`.ndjson.gz`). Lo ve el
administrador y quien tenga el módulo `respaldo`. Cada descarga queda en Actividad.

El archivo contiene datos personales y contraseñas cifradas de los usuarios: guárdalo en un
lugar privado. Al restaurar, las fotos se copian a la carpeta `uploads/` de donde se ejecuta el
comando; no se borra ninguna que ya exista.

```bash
# Verificar el archivo y ver el destino, sin cambiar nada
npm run restore-backup -- respaldo.ndjson.gz

# Restaurar en la base local de desarrollo
node --env-file=.env.development src/scripts/restore-backup.js respaldo.ndjson.gz --aplicar

# Reemplazar los datos actuales de una base (detén antes el backend)
npm run restore-backup -- respaldo.ndjson.gz --aplicar --reemplazar=NOMBRE_BASE
```

`npm run restore-backup` usa el `MONGO_URI` de `.env`, es decir, producción.
