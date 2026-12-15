import mongoose from 'mongoose'

// Oculta usuario y contraseña de la URI para no exponerlos en los logs
export const maskUri = (uri = '') => uri.replace(/\/\/[^@/]+@/, '//***:***@')

export async function connectDB() {
  await mongoose.connect(process.env.MONGO_URI)
  console.log('  MongoDB conectado:', maskUri(process.env.MONGO_URI))

  // TEMPORAL: quita el índice único de orders.code para permitir códigos repetidos
  // y lo recrea sin unique. Borrar este bloque al restaurar la validación.
  try {
    const orders = mongoose.connection.collection('orders')
    const idx = (await orders.indexes()).find(i => i.name === 'code_1')
    if (idx?.unique) {
      await orders.dropIndex('code_1')
      await orders.createIndex({ code: 1 }, { name: 'code_1' })
      console.log('  Índice único de orders.code reemplazado por uno no único (temporal)')
    }
  } catch (err) {
    console.error('  No se pudo ajustar el índice de orders.code:', err.message)
  }
}
