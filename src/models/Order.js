import { Schema, model } from 'mongoose'

const orderSchema = new Schema({
  // TEMPORAL: códigos repetidos permitidos (hay 2 iguales en sedes). Restaurar unique: true
  // code:        { type: String, required: true, unique: true, uppercase: true },
  code:        { type: String, required: true, index: true, uppercase: true },
  product:     { type: String, required: true },
  line:        { type: String, default: '' },
  batch:       { type: String, required: true },
  status:      { type: String, enum: ['Pendiente', 'En proceso', 'Completada', 'Bloqueada'], default: 'Pendiente' },
  priority:    { type: String, enum: ['Alta', 'Media', 'Baja'], default: 'Media' },
  sede:        { type: String, required: true },
  quantity:    { type: Number, default: 0 },
  completed:   { type: Number, default: 0 },
  operator:    { type: String, default: 'Sin asignar' },
  operatorId:  { type: Schema.Types.ObjectId, ref: 'User', default: null },
  // Vendedor que atendió al cliente; lo elige quien registra la orden
  attendedBy:   { type: String, default: '' },
  attendedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  photoUrl:   { type: String, default: null }, // primera foto (compatibilidad)
  photos:      { type: [String], default: [] },  // todas las fotos de la orden
  scheduledAt: { type: Date, required: true },
  // Cuándo se ingresó realmente. Difiere de scheduledAt si se registró con una
  // fecha anterior (orden olvidada): ese día se ve en "órdenes del día".
  registeredAt: { type: Date, default: null },
  updatedAt:   { type: Date, default: Date.now },
  scannedAt:   { type: Date, default: null },
  scanCount:   { type: Number, default: 0 },
  // true cuando un supervisor registra/re-escanea la orden y el admin aún no la revisa
  pendingReview: { type: Boolean, default: false },
  // Trazabilidad de las correcciones: quién, cuándo, por qué y qué cambió.
  // Las fotos quitadas no se borran del disco: quedan en changes.photos.from.
  edits: {
    type: [{
      _id:       false,
      at:        { type: Date, default: Date.now },
      byId:      { type: Schema.Types.ObjectId, ref: 'User', default: null },
      byName:    { type: String, default: '' },
      byRole:    { type: String, default: '' },
      reason:    { type: String, default: '' },
      changes:   { type: Schema.Types.Mixed, default: null }, // { campo: { from, to } }
    }],
    default: [],
  },
}, { versionKey: false })

orderSchema.index({ attendedById: 1 })

// Helper para dar forma al JSON que espera el frontend
orderSchema.methods.toAPI = function () {
  return {
    id:          this._id,
    code:        this.code,
    product:     this.product,
    line:        this.line,
    batch:       this.batch,
    status:      this.status,
    priority:    this.priority,
    sede:        this.sede,
    quantity:    this.quantity,
    completed:   this.completed,
    operator:    this.operator,
    operatorId:  this.operatorId,
    attendedBy:   this.attendedBy || '',
    attendedById: this.attendedById,
    photoUrl:    this.photos?.[0] || this.photoUrl,
    // Órdenes antiguas solo tienen photoUrl
    photos:      this.photos?.length ? this.photos : (this.photoUrl ? [this.photoUrl] : []),
    scheduledAt: this.scheduledAt,
    registeredAt: this.registeredAt || this.scheduledAt,
    updatedAt:   this.updatedAt,
    scannedAt:   this.scannedAt,
    scanCount:   this.scanCount,
    pendingReview: this.pendingReview,
    edits:       this.edits || [],
  }
}

export default model('Order', orderSchema)
