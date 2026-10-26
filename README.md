# scannerBack

## Órdenes con fecha anterior

`POST /api/orders` acepta `orderDate` (ISO, no futura) y `dateReason` (obligatorio si la fecha no es de hoy).
La orden se ve en las órdenes del día en que se ingresa (`registeredAt`) y luego en el historial con la fecha elegida (`scheduledAt`).
