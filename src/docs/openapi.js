/*
 * Documentación OpenAPI de la API. Se sirve en /api/docs (Swagger UI) y en
 * /api/docs.json. Si cambias una ruta, actualiza aquí su descripción.
 */
import { MODULES } from '../middlewares/auth.js'

const bearer = [{ bearerAuth: [] }]
const json = (schema, example) => ({ 'application/json': { schema, ...(example ? { example } : {}) } })
const ref = (name) => ({ $ref: `#/components/schemas/${name}` })
const msg = (description) => ({ description, content: json(ref('Message')) })

// Respuestas de error comunes
const e400 = msg('Datos inválidos (el mensaje explica qué falta)')
const e401 = msg('Sin sesión, sesión vencida o cuenta desactivada')
const e403 = msg('Sin permiso para este módulo o acción')
const e404 = msg('No encontrado')

export default {
  openapi: '3.0.3',
  info: {
    title: 'Órdenes de producción · API',
    version: '1.0.0',
    description: [
      'API del sistema de órdenes de producción (Láminas & Dobleces).',
      '',
      '**Cómo autenticarse en esta página**',
      '1. Ejecuta `POST /api/auth/login` con tu correo (o usuario) y contraseña.',
      '2. Copia el `token` de la respuesta.',
      '3. Pulsa **Authorize** (arriba a la derecha) y pégalo. Desde ahí todas las rutas usan tu sesión.',
      '',
      '**Primer arranque:** si la base de datos no tiene usuarios, crea el primer administrador con `POST /api/auth/setup`.',
      '',
      '**Roles y alcance**',
      '- `admin`: todo, en todas las sedes.',
      '- `supervisor`: registra y ve las órdenes de **su sede**, y atiende las observaciones del admin.',
      '- `vendedor`: **no ingresa al sistema**; solo se registra para elegirlo en "Atendido por" al registrar una orden.',
      '',
      `**Módulos asignables:** ${MODULES.map(m => `\`${m}\``).join(', ')}. El admin los tiene todos.`,
    ].join('\n'),
  },
  servers: [{ url: '/', description: 'Este servidor' }],
  tags: [
    { name: 'Sistema', description: 'Estado del servicio' },
    { name: 'Autenticación', description: 'Ingreso, primer admin y cuenta propia' },
    { name: 'Usuarios', description: 'Requiere el módulo `usuarios`. Quien no es admin solo gestiona vendedores de su sede.' },
    { name: 'Sedes', description: 'Lectura para todos; crear/editar/eliminar requiere el módulo `sedes`.' },
    { name: 'Órdenes', description: 'Registro, consulta y revisión de órdenes de producción.' },
    { name: 'Observaciones', description: 'Retroalimentación del admin al supervisor que registró la orden.' },
    { name: 'Actividad', description: 'Registro de quién creó, editó o eliminó cada elemento (solo admin).' },
    { name: 'Respaldo', description: 'Copia completa de la base de datos. Requiere el módulo `respaldo`.' },
    { name: 'Tiempo real', description: 'Avisos instantáneos (Server-Sent Events).' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Token de `POST /api/auth/login`' },
    },
    schemas: {
      Message: { type: 'object', properties: { message: { type: 'string' } }, example: { message: 'Descripción del resultado o del error' } },
      Role: { type: 'string', enum: ['admin', 'supervisor', 'vendedor'] },
      Vendor: {
        type: 'object',
        properties: { id: { type: 'string' }, name: { type: 'string' }, sede: { type: 'string' }, active: { type: 'boolean' } },
      },
      Module: { type: 'string', enum: MODULES },
      SessionUser: {
        type: 'object',
        properties: {
          id: { type: 'string' }, username: { type: 'string' }, email: { type: 'string', nullable: true },
          name: { type: 'string' }, role: ref('Role'), sede: { type: 'string', nullable: true },
          permissions: { type: 'array', items: ref('Module') },
          mustChangePassword: { type: 'boolean', description: 'true = debe cambiar la contraseña temporal' },
        },
      },
      Session: {
        type: 'object',
        properties: { token: { type: 'string', description: 'JWT para el header Authorization: Bearer …' }, user: ref('SessionUser') },
      },
      User: {
        allOf: [ref('SessionUser'), {
          type: 'object',
          properties: {
            active: { type: 'boolean' },
            lastLoginAt: { type: 'string', format: 'date-time', nullable: true },
            createdAt: { type: 'string', format: 'date-time', nullable: true },
          },
        }],
      },
      Sede: {
        type: 'object',
        properties: {
          code: { type: 'string', example: 'SEDE-001', description: 'Se genera solo' },
          name: { type: 'string', example: 'Central mezclas' },
          city: { type: 'string', example: 'Bogotá' },
          manager: { type: 'string', example: 'Juan Pérez', description: 'Nombre del coordinador' },
          managerId: { type: 'string', nullable: true, description: 'Supervisor coordinador (null = sin coordinador o texto libre antiguo)' },
        },
      },
      Order: {
        type: 'object',
        properties: {
          id: { type: 'string' }, code: { type: 'string', example: '23643268' },
          product: { type: 'string', description: 'Cliente', example: 'Ferretería El Tornillo' },
          sede: { type: 'string', example: 'SEDE-001' }, operator: { type: 'string', description: 'Quien registró la orden' }, operatorId: { type: 'string', nullable: true },
          attendedBy: { type: 'string', description: 'Vendedor que atendió al cliente' }, attendedById: { type: 'string', nullable: true },
          photos: { type: 'array', items: { type: 'string', example: '/uploads/orders/1730000000-123.jpg' } },
          photoUrl: { type: 'string', nullable: true },
          status: { type: 'string' }, priority: { type: 'string' }, line: { type: 'string' }, batch: { type: 'string' },
          quantity: { type: 'number' }, completed: { type: 'number' },
          scheduledAt: { type: 'string', format: 'date-time', description: 'Fecha de la orden' },
          registeredAt: { type: 'string', format: 'date-time', description: 'Cuándo se ingresó (difiere de scheduledAt si se registró con fecha anterior)' },
          scannedAt: { type: 'string', format: 'date-time', nullable: true },
          updatedAt: { type: 'string', format: 'date-time' }, scanCount: { type: 'integer' },
          pendingReview: { type: 'boolean', description: 'true = el admin aún no la revisa' },
          edits: {
            type: 'array', description: 'Correcciones hechas a la orden (trazabilidad)',
            items: { type: 'object', properties: {
              at: { type: 'string', format: 'date-time' }, byName: { type: 'string' }, byRole: { type: 'string' },
              reason: { type: 'string' }, changes: { type: 'object', description: '{ campo: { from, to } }' },
            } },
          },
        },
      },
      Feedback: {
        type: 'object',
        properties: {
          id: { type: 'string' }, orderCode: { type: 'string' }, sede: { type: 'string' },
          authorName: { type: 'string' }, recipientName: { type: 'string' }, comment: { type: 'string' },
          evidences: { type: 'array', items: { type: 'string' } },
          seenAt: { type: 'string', format: 'date-time', nullable: true },
          resolvedAt: { type: 'string', format: 'date-time', nullable: true, description: 'Cuándo el supervisor la marcó como corregida' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
  paths: {
    /* ── Sistema ── */
    '/api/health': {
      get: { tags: ['Sistema'], summary: 'Estado del servicio', responses: { 200: { description: 'Funcionando', content: json({ type: 'object' }, { status: 'ok' }) } } },
    },

    /* ── Autenticación ── */
    '/api/auth/setup': {
      post: {
        tags: ['Autenticación'],
        summary: 'Crear el primer administrador',
        description: 'Solo funciona cuando **no existe ningún usuario**. Después queda bloqueada.',
        requestBody: {
          required: true,
          content: json({
            type: 'object', required: ['name', 'email', 'password'],
            properties: { name: { type: 'string' }, email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 8 } },
          }, { name: 'Daniel Fabra', email: 'admin@empresa.com', password: 'UnaClaveSegura123' }),
        },
        responses: {
          200: { description: 'Administrador creado', content: json({ type: 'object' }, { message: 'Admin creado correctamente', email: 'admin@empresa.com' }) },
          400: msg('Ya existe al menos un usuario, o faltan datos'),
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Autenticación'],
        summary: 'Iniciar sesión',
        description: 'Con el nombre de usuario o el correo en `username` (o `email`). Si el correo lo comparten varias cuentas, responde 401 pidiendo el usuario.',
        requestBody: {
          required: true,
          content: json({
            type: 'object', required: ['username', 'password'],
            properties: { username: { type: 'string', description: 'Correo o usuario' }, password: { type: 'string' } },
          }, { username: 'admin@empresa.com', password: 'UnaClaveSegura123' }),
        },
        responses: { 200: { description: 'Sesión iniciada', content: json(ref('Session')) }, 400: e400, 401: msg('Credenciales incorrectas o cuenta desactivada') },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Autenticación'], security: bearer,
        summary: 'Renovar la sesión',
        description: 'Entrega un token nuevo si el actual sigue vigente. El frontend lo usa mientras el usuario está activo.',
        responses: { 200: { description: 'Sesión renovada', content: json(ref('Session')) }, 401: e401 },
      },
    },
    '/api/auth/forgot-password': {
      post: {
        tags: ['Autenticación'],
        summary: 'Olvidé mi contraseña',
        description: 'Envía al correo un enlace (vence en 60 min) para crear una contraseña nueva. Responde lo mismo exista o no la cuenta. Requiere SMTP configurado; sin él, en desarrollo el enlace se muestra en la consola del servidor.',
        requestBody: { required: true, content: json({ type: 'object', required: ['email'], properties: { identifier: { type: 'string', description: 'Usuario o correo' } } }, { identifier: 'laura.norte' }) },
        responses: { 200: msg('Solicitud recibida'), 400: e400, 502: msg('No se pudo enviar el correo') },
      },
    },
    '/api/auth/reset-password': {
      post: {
        tags: ['Autenticación'],
        summary: 'Crear contraseña nueva con el enlace del correo',
        requestBody: { required: true, content: json({ type: 'object', required: ['token', 'newPassword'], properties: { token: { type: 'string' }, newPassword: { type: 'string', minLength: 8 } } }) },
        responses: { 200: msg('Contraseña actualizada'), 400: msg('Enlace vencido o contraseña no válida') },
      },
    },
    '/api/backup/info': {
      get: { tags: ['Respaldo'], security: bearer, summary: 'Contenido del respaldo y última descarga completa', responses: { 200: { description: 'Colecciones con su cantidad de registros, fotos y último respaldo' }, 401: e401, 403: e403 } },
    },
    '/api/backup': {
      get: {
        tags: ['Respaldo'], security: bearer,
        summary: 'Descargar la base de datos completa y las fotos',
        description: 'Archivo `.ndjson.gz` con todas las colecciones y las fotos de `uploads/`. Queda en el historial de actividad. Se restaura con `npm run restore-backup`.',
        responses: { 200: { description: 'Respaldo', content: { 'application/gzip': { schema: { type: 'string', format: 'binary' } } } }, 401: e401, 403: e403 },
      },
    },
    '/api/audit': {
      get: {
        tags: ['Actividad'], security: bearer,
        summary: 'Historial de actividad',
        parameters: ['entity', 'action', 'actorId', 'sede', 'q', 'from', 'to', 'page', 'limit'].map(name => ({ name, in: 'query', schema: { type: 'string' } })),
        responses: { 200: { description: 'Página de registros', content: json({ type: 'object' }) }, 401: e401, 403: e403 },
      },
    },
    '/api/events/ticket': {
      post: {
        tags: ['Tiempo real'], security: bearer,
        summary: 'Ticket para abrir la conexión de eventos',
        description: 'EventSource no envía el header Authorization: se pide este ticket (un solo uso, 30 s) y se conecta a `/api/events?ticket=…`.',
        responses: { 200: { description: 'Ticket', content: json({ type: 'object', properties: { ticket: { type: 'string' } } }) }, 401: e401 },
      },
    },
    '/api/events': {
      get: {
        tags: ['Tiempo real'],
        summary: 'Conexión de eventos (SSE)',
        description: 'Eventos: `order` (orden nueva por revisar, a los admin) y `feedback` (observación nueva, a quien la recibe).',
        parameters: [{ name: 'ticket', in: 'query', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'text/event-stream' }, 401: e401 },
      },
    },
    '/api/auth/change-password': {
      post: {
        tags: ['Autenticación'], security: bearer,
        summary: 'Cambiar mi contraseña',
        description: 'Si la contraseña es temporal (`mustChangePassword`), no se pide la actual. Devuelve un token nuevo.',
        requestBody: {
          required: true,
          content: json({
            type: 'object', required: ['newPassword'],
            properties: { currentPassword: { type: 'string' }, newPassword: { type: 'string', minLength: 8 } },
          }, { currentPassword: 'ClaveAnterior123', newPassword: 'ClaveNueva456' }),
        },
        responses: { 200: { description: 'Contraseña actualizada', content: json(ref('Session')) }, 400: e400, 401: e401 },
      },
    },
    '/api/auth/profile': {
      patch: {
        tags: ['Autenticación'], security: bearer,
        summary: 'Actualizar mi correo y/o contraseña',
        requestBody: {
          content: json({
            type: 'object',
            properties: { email: { type: 'string', format: 'email' }, currentPassword: { type: 'string' }, newPassword: { type: 'string', minLength: 8 } },
          }),
        },
        responses: { 200: { description: 'Perfil actualizado', content: json({ type: 'object', properties: { message: { type: 'string' }, user: ref('SessionUser') } }) }, 400: e400, 401: e401 },
      },
    },
    '/api/auth/modules': {
      get: { tags: ['Autenticación'], security: bearer, summary: 'Módulos asignables (solo admin)', responses: { 200: { description: 'Lista de claves', content: json({ type: 'array', items: ref('Module') }) }, 401: e401, 403: e403 } },
    },

    /* ── Usuarios ── */
    '/api/users': {
      get: { tags: ['Usuarios'], security: bearer, summary: 'Listar usuarios', responses: { 200: { description: 'Usuarios', content: json({ type: 'array', items: ref('User') }) }, 401: e401, 403: e403 } },
      post: {
        tags: ['Usuarios'], security: bearer,
        summary: 'Crear usuario',
        description: 'Se ingresa con `username` (único: 3–30 caracteres, letras, números, `.`, `-`, `_`). El correo es opcional para supervisores y puede ser el mismo para varios; el admin necesita uno propio. Sin `password` se genera una temporal y se devuelve **una sola vez** en `tempPassword`. Solo la temporal obliga a cambiarla al ingresar; la escrita por el admin queda definitiva. Supervisores y vendedores requieren `sede`. Un `vendedor` solo necesita `name` y `sede`: no tiene correo, contraseña ni módulos.',
        requestBody: {
          required: true,
          content: json({
            type: 'object', required: ['name', 'role'],
            properties: {
              name: { type: 'string' }, email: { type: 'string', format: 'email', description: 'Requerido salvo para vendedor' }, role: ref('Role'),
              sede: { type: 'string', description: 'Código de sede (supervisor/vendedor)' },
              permissions: { type: 'array', items: ref('Module') },
              password: { type: 'string', minLength: 8, description: 'Opcional' },
            },
          }, { name: 'Carlos Rojas', email: 'carlos.rojas@empresa.com', role: 'supervisor', sede: 'SEDE-001', permissions: ['inicio', 'scanner', 'ordenes', 'observaciones', 'historial'] }),
        },
        responses: {
          201: { description: 'Usuario creado', content: json({ allOf: [ref('User'), { type: 'object', properties: { tempPassword: { type: 'string', description: 'Solo si no se envió password' } } }] }) },
          400: e400, 401: e401, 403: e403,
        },
      },
    },
    '/api/users/vendedores': {
      get: {
        tags: ['Usuarios'], security: bearer,
        summary: 'Vendedores para "Atendido por"',
        description: 'Cualquier usuario con sesión. El supervisor solo recibe los de su sede; el admin puede filtrar con `sede`.',
        parameters: [
          { name: 'sede', in: 'query', schema: { type: 'string' }, description: 'Solo admin' },
          { name: 'all', in: 'query', schema: { type: 'boolean' }, description: 'true incluye los desactivados' },
        ],
        responses: { 200: { description: 'Vendedores', content: json({ type: 'array', items: ref('Vendor') }) }, 401: e401 },
      },
    },
    '/api/users/{id}': {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      patch: {
        tags: ['Usuarios'], security: bearer,
        summary: 'Editar usuario',
        description: 'Nombre, correo, rol, sede, módulos y estado (`active`). Nadie puede desactivarse a sí mismo.',
        requestBody: {
          content: json({
            type: 'object',
            properties: {
              name: { type: 'string' }, email: { type: 'string', format: 'email' }, role: ref('Role'), sede: { type: 'string' },
              permissions: { type: 'array', items: ref('Module') }, active: { type: 'boolean' },
            },
          }, { active: false }),
        },
        responses: { 200: { description: 'Usuario actualizado', content: json(ref('User')) }, 400: e400, 401: e401, 403: e403, 404: e404 },
      },
      delete: { tags: ['Usuarios'], security: bearer, summary: 'Eliminar usuario', responses: { 200: msg('Usuario eliminado'), 400: e400, 401: e401, 403: e403, 404: e404 } },
    },
    '/api/users/{id}/reset-password': {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      post: {
        tags: ['Usuarios'], security: bearer,
        summary: 'Restablecer contraseña',
        description: 'Genera una contraseña temporal nueva (en `tempPassword`); la anterior deja de funcionar.',
        responses: { 200: { description: 'Contraseña restablecida', content: json({ allOf: [ref('User'), { type: 'object', properties: { tempPassword: { type: 'string' } } }] }) }, 401: e401, 403: e403, 404: e404 },
      },
    },

    /* ── Sedes ── */
    '/api/sedes/coordinators': {
      get: { tags: ['Sedes'], security: bearer, summary: 'Supervisores que pueden ser coordinadores', responses: { 200: { description: 'Supervisores activos', content: json({ type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, email: { type: 'string' }, sede: { type: 'string' } } } }) }, 401: e401, 403: e403 } },
    },
    '/api/sedes': {
      get: { tags: ['Sedes'], security: bearer, summary: 'Listar sedes', responses: { 200: { description: 'Sedes', content: json({ type: 'array', items: ref('Sede') }) }, 401: e401 } },
      post: {
        tags: ['Sedes'], security: bearer, summary: 'Crear sede',
        description: 'El coordinador es opcional y debe ser un supervisor activo (`managerId`). Con `assignManagerToSede: true` el supervisor pasa a pertenecer a esta sede. `manager` (texto) se acepta por compatibilidad con la app móvil.',
        requestBody: { required: true, content: json({ type: 'object', required: ['name', 'city'], properties: { name: { type: 'string' }, city: { type: 'string' }, managerId: { type: 'string', nullable: true }, assignManagerToSede: { type: 'boolean' }, manager: { type: 'string', deprecated: true } } }, { name: 'Central mezclas', city: 'Bogotá', managerId: '665f1c2e9b1e8a0012345678', assignManagerToSede: true }) },
        responses: { 201: { description: 'Sede creada', content: json(ref('Sede')) }, 400: e400, 401: e401, 403: e403 },
      },
    },
    '/api/sedes/{code}': {
      parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string', example: 'SEDE-001' } }],
      patch: {
        tags: ['Sedes'], security: bearer, summary: 'Editar sede',
        requestBody: { content: json({ type: 'object', properties: { name: { type: 'string' }, city: { type: 'string' }, manager: { type: 'string' } } }) },
        responses: { 200: { description: 'Sede actualizada', content: json(ref('Sede')) }, 401: e401, 403: e403, 404: e404 },
      },
      delete: { tags: ['Sedes'], security: bearer, summary: 'Eliminar sede', responses: { 200: msg('Sede eliminada'), 401: e401, 403: e403, 404: e404 } },
    },

    /* ── Órdenes ── */
    '/api/orders': {
      get: {
        tags: ['Órdenes'], security: bearer,
        summary: 'Listar órdenes',
        description: 'Quien no es admin solo recibe las de su sede.',
        parameters: [
          { name: 'period', in: 'query', schema: { type: 'string', enum: ['today', 'history'] }, description: 'today = hoy (módulo ordenes) · history = días anteriores (módulo historial)' },
          { name: 'sede', in: 'query', schema: { type: 'string' }, description: 'Solo admin; `all` para todas' },
          { name: 'status', in: 'query', schema: { type: 'string' } },
          { name: 'priority', in: 'query', schema: { type: 'string' } },
          { name: 'attendedBy', in: 'query', schema: { type: 'string' }, description: 'Id del vendedor que atendió la orden' },
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Busca en código, cliente, lote, quien registró, vendedor y línea' },
        ],
        responses: { 200: { description: 'Órdenes', content: json({ type: 'array', items: ref('Order') }) }, 401: e401, 403: e403 },
      },
      post: {
        tags: ['Órdenes'], security: bearer,
        summary: 'Registrar orden (scanner)',
        description: 'Módulo `scanner`. Si el código ya existe responde **409** con `code: DUPLICATE` y los datos de la orden existente: un código no se puede registrar dos veces. Quien no es admin registra en su propia sede.',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object', required: ['code', 'product', 'attendedById', 'photos'],
                properties: {
                  code: { type: 'string', description: 'Código de la orden' },
                  product: { type: 'string', description: 'Cliente' },
                  sede: { type: 'string', description: 'Requerido solo para admin' },
                  operator: { type: 'string' },
                  attendedById: { type: 'string', description: 'Vendedor activo de la sede de la orden (`GET /api/users/vendedores`)' },
                  orderDate: { type: 'string', format: 'date-time', description: 'Fecha de la orden si se ingresa tarde (no futura). Se ve en las órdenes del día en que se ingresa y luego en el historial con esta fecha. Por defecto, ahora.' },
                  dateReason: { type: 'string', description: 'Obligatorio si orderDate no es de hoy: por qué se ingresa tarde. Queda en edits (trazabilidad) y en el historial de actividad.' },
                  photos: { type: 'array', items: { type: 'string', format: 'binary' }, description: 'Páginas escaneadas (hasta 10, 8 MB c/u)' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Orden registrada', content: json(ref('Order')) },
          400: e400, 401: e401, 403: e403,
          409: { description: 'Orden duplicada', content: json({ type: 'object', properties: { code: { type: 'string', example: 'DUPLICATE' }, message: { type: 'string' }, sameUser: { type: 'boolean' }, order: ref('Order') } }) },
        },
      },
    },
    '/api/orders/pending-review': {
      get: {
        tags: ['Órdenes'], security: bearer,
        summary: 'Órdenes pendientes de revisión',
        description: 'Solo admin. Devuelve el total y las 30 más recientes.',
        responses: { 200: { description: 'Pendientes', content: json({ type: 'object', properties: { total: { type: 'integer' }, orders: { type: 'array', items: ref('Order') } } }) }, 401: e401, 403: e403 },
      },
      patch: {
        tags: ['Órdenes'], security: bearer, summary: 'Marcar todas como revisadas',
        responses: { 200: { description: 'Cantidad actualizada', content: json({ type: 'object' }, { updated: 3 }) }, 401: e401, 403: e403 },
      },
    },
    '/api/orders/{code}': {
      parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string' } }],
      get: { tags: ['Órdenes'], security: bearer, summary: 'Detalle de una orden', responses: { 200: { description: 'Orden', content: json(ref('Order')) }, 401: e401, 403: e403, 404: e404 } },
      patch: {
        tags: ['Órdenes'], security: bearer, summary: 'Editar orden (solo admin)',
        requestBody: { content: json({ type: 'object', properties: { product: { type: 'string' }, sede: { type: 'string' }, operator: { type: 'string' }, attendedById: { type: 'string' }, status: { type: 'string' }, priority: { type: 'string' }, line: { type: 'string' }, batch: { type: 'string' }, quantity: { type: 'number' }, completed: { type: 'number' } } }) },
        responses: { 200: { description: 'Orden actualizada', content: json(ref('Order')) }, 401: e401, 403: e403, 404: e404 },
      },
      delete: {
        tags: ['Órdenes'], security: bearer, summary: 'Eliminar orden',
        description: 'Permiso `eliminar_ordenes` (el supervisor, solo en su sede). Requiere `reason`. En el historial de actividad queda una copia de los datos de la orden.',
        requestBody: { required: true, content: json({ type: 'object', required: ['reason'], properties: { reason: { type: 'string' } } }) },
        responses: { 200: msg('Orden eliminada'), 400: e400, 401: e401, 403: e403, 404: e404 },
      },
    },
    '/api/orders/{code}/correct': {
      parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string' } }],
      patch: {
        tags: ['Órdenes'], security: bearer,
        summary: 'Corregir una orden registrada',
        description: 'Permiso `editar_ordenes` (el supervisor, solo en su sede). Requiere `reason`. Queda en `edits` y en el historial de actividad. Si corrige un supervisor, la orden vuelve a quedar pendiente de revisión. Un código nuevo que ya exista responde **409** `DUPLICATE`.',
        requestBody: {
          required: true,
          content: { 'multipart/form-data': { schema: {
            type: 'object', required: ['reason'],
            properties: {
              code: { type: 'string' }, product: { type: 'string', description: 'Cliente' },
              attendedById: { type: 'string', description: 'Vendedor de la sede de la orden' },
              reason: { type: 'string', description: 'Motivo de la corrección' },
              keepPhotos: { type: 'string', description: 'JSON con las URLs de las fotos actuales que se conservan, en orden' },
              photos: { type: 'array', items: { type: 'string', format: 'binary' }, description: 'Fotos nuevas' },
            },
          } } },
        },
        responses: { 200: { description: 'Orden corregida', content: json(ref('Order')) }, 400: e400, 401: e401, 403: e403, 404: e404, 409: { description: 'El código nuevo ya existe' } },
      },
    },
    '/api/orders/{code}/review': {
      parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string' } }],
      patch: { tags: ['Órdenes'], security: bearer, summary: 'Marcar una orden como revisada', description: 'Solo admin.', responses: { 200: { description: 'Orden', content: json(ref('Order')) }, 401: e401, 403: e403, 404: e404 } },
    },
    '/api/orders/{code}/scan': {
      parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string' } }],
      patch: { tags: ['Órdenes'], security: bearer, summary: 'Registrar un escaneo', description: 'Módulo `scanner`. Suma 1 a `scanCount`.', responses: { 200: { description: 'Orden', content: json(ref('Order')) }, 401: e401, 403: e403, 404: e404 } },
    },

    /* ── Observaciones ── */
    '/api/orders/{code}/feedback': {
      parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string' } }],
      get: { tags: ['Observaciones'], security: bearer, summary: 'Observaciones de una orden', responses: { 200: { description: 'Observaciones', content: json({ type: 'array', items: ref('Feedback') }) }, 401: e401, 403: e403, 404: e404 } },
      post: {
        tags: ['Observaciones'], security: bearer,
        summary: 'Enviar observación a quien registró la orden',
        description: 'Solo admin. Marca la orden como revisada.',
        requestBody: {
          required: true,
          content: { 'multipart/form-data': { schema: { type: 'object', required: ['comment'], properties: { comment: { type: 'string' }, evidences: { type: 'array', items: { type: 'string', format: 'binary' }, description: 'Hasta 5 imágenes' } } } } },
        },
        responses: { 201: { description: 'Observación enviada', content: json({ allOf: [ref('Feedback'), { type: 'object', properties: { delivered: { type: 'boolean', description: 'false si no se encontró al supervisor destinatario' } } }] }) }, 400: e400, 401: e401, 403: e403, 404: e404 },
      },
    },
    '/api/feedback/mine': {
      get: {
        tags: ['Observaciones'], security: bearer,
        summary: 'Mis observaciones recibidas',
        description: 'Módulo `observaciones`. Incluye datos de la orden (`orderInfo`).',
        responses: { 200: { description: 'Observaciones', content: json({ type: 'object', properties: { unseen: { type: 'integer' }, items: { type: 'array', items: ref('Feedback') } } }) }, 401: e401, 403: e403 },
      },
    },
    '/api/feedback/{id}/seen': {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      patch: { tags: ['Observaciones'], security: bearer, summary: 'Marcar como vista', responses: { 200: { description: 'Observación', content: json(ref('Feedback')) }, 401: e401, 403: e403, 404: e404 } },
    },
    '/api/feedback/{id}/resolve': {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      patch: {
        tags: ['Observaciones'], security: bearer,
        summary: 'Marcar como corregida (o reabrir)',
        requestBody: { content: json({ type: 'object', properties: { resolved: { type: 'boolean', default: true } } }, { resolved: true }) },
        responses: { 200: { description: 'Observación', content: json(ref('Feedback')) }, 401: e401, 403: e403, 404: e404 },
      },
    },
  },
}
