
# Arquitectura del Sistema de Envío 24/7

## 🎯 Capacidades del Sistema

El sistema está diseñado para operar 24/7 con las siguientes capacidades:

- ✅ **Envío de hasta 100,000+ mensajes por campaña**
- ✅ **Procesamiento continuo 24/7**
- ✅ **Auto-recuperación ante errores**
- ✅ **Memoria optimizada para grandes volúmenes**
- ✅ **Persistencia completa del estado**
- ✅ **Continuación desde punto de falla**

## 📊 Especificaciones Técnicas

### Rate Limiting
- **10 mensajes MMS por minuto** (6 segundos entre mensajes)
- Cumplimiento con límites de RingCentral API
- Procesamiento secuencial controlado

### Gestión de Memoria
- **Inserción por lotes**: 500 mensajes por lote
- **Garbage collection automática** después de cada mensaje
- **Liberación agresiva de memoria** entre lotes
- Sin límite práctico en número de contactos

### Persistencia y Recuperación
- **Base de datos PostgreSQL** como fuente de verdad
- **Estado persistente** de todas las campañas
- **Reintentos automáticos** con backoff exponencial
- **Checkpoint automático** después de cada mensaje

## 🔄 Flujo de Procesamiento

```
1. Crear Campaña
   ↓
2. Insertar Mensajes en Lotes (500 por lote)
   ↓
3. Iniciar Campaña (status: 'sending')
   ↓
4. Worker 24/7 Procesa Mensajes
   ├─ Obtener siguiente mensaje pending
   ├─ Marcar como processing
   ├─ Enviar SMS/MMS
   ├─ Guardar resultado
   ├─ Liberar memoria
   └─ Esperar 20 segundos → Repetir
   ↓
5. Campaña Completa (status: 'completed')
```

## 🛡️ Resiliencia y Auto-recuperación

### Manejo de Errores
1. **Errores temporales**: Reintento automático (máx. 3 intentos)
2. **Errores críticos**: Mensaje marcado para reintento en 5 minutos
3. **Errores permanentes**: Mensaje marcado como fallido después de 3 intentos

### Auto-recuperación
- **Health check cada 5 minutos**: Verifica que el worker esté activo
- **Reinicio automático**: Si el worker se detiene, se reinicia automáticamente
- **Continuación desde falla**: Campañas se reanudan desde el último mensaje exitoso

### Continuidad ante Reinicios
- **Estado en base de datos**: Todo el estado está en PostgreSQL
- **Sin pérdida de datos**: Los mensajes pendientes sobreviven reinicios del servidor
- **Reanudación automática**: Al reiniciar, el worker continúa procesando mensajes pendientes

## 📈 Optimizaciones para Grandes Volúmenes

### Inserción de Mensajes
```typescript
// Para 100,000 mensajes:
// - 200 lotes de 500 mensajes cada uno
// - ~30-40 segundos de inserción total
// - Memoria constante (no crece con el volumen)
```

### Procesamiento de Mensajes
```typescript
// Rate: 10 mensajes MMS/minuto
// 100,000 mensajes = ~167 horas = ~7 días
// Procesamiento continuo 24/7 sin intervención
```

### Uso de Memoria
- **Memoria por mensaje**: ~2-5 KB
- **Memoria en procesamiento**: ~10-20 MB (constante)
- **Liberación automática**: Después de cada mensaje
- **No hay acumulación**: Garbage collection agresivo

## 🔍 Monitoreo

### Endpoint de Health Check
```
GET /api/health

Respuesta:
{
  "status": "healthy",
  "worker": {
    "running": true,
    "paused": false,
    "rateLimit": "10 mensajes MMS/minuto (6s entre mensajes)"
  },
  "queue": {
    "pending": 95000,
    "processing": 1,
    "completed": 5000,
    "failed": 0,
    "estimatedTimeMinutes": 9500
  },
  "campaigns": {
    "active": 1
  },
  "metrics": {
    "last24Hours": {
      "totalMessages": 4320,
      "successful": 4315,
      "failed": 5,
      "successRate": "99.88%"
    }
  }
}
```

### Estadísticas por Campaña
```
GET /api/campaigns/[id]/stats

Respuesta:
{
  "campaign": {
    "id": "...",
    "name": "Mi Campaña",
    "status": "sending"
  },
  "stats": {
    "total": 100000,
    "sent": 5000,
    "pending": 95000,
    "progress": "5.00%",
    "successRate": "99.90%",
    "messagesPerHour": 600
  },
  "estimates": {
    "remaining": 95000,
    "estimatedTime": "158h 20m"
  }
}
```

## 🚀 Uso

### Crear Campaña con 100k Contactos

```javascript
// 1. Crear la campaña
POST /api/campaigns
{
  "name": "Campaña Masiva 2024",
  "content": "Tu mensaje aquí",
  "type": "sms",
  // Opción 1: Todos los contactos
  // (sin especificar contactIds ni groupIds)
  
  // Opción 2: Por grupo
  "groupIds": ["grupo1", "grupo2"]
  
  // Opción 3: Contactos específicos
  "contactIds": ["id1", "id2", ...]
}

// 2. Iniciar la campaña
PUT /api/campaigns/[id]/start

// 3. Monitorear progreso
GET /api/campaigns/[id]/stats

// 4. Pausar si es necesario
PUT /api/campaigns/[id]/pause

// 5. Reanudar
PUT /api/campaigns/[id]/resume
```

### Operaciones de Control

```javascript
// Pausar el worker globalmente
POST /api/queue/control
{ "action": "pause" }

// Reanudar el worker
POST /api/queue/control
{ "action": "resume" }

// Ver estado de la cola
GET /api/queue/status
```

## ⚡ Rendimiento Esperado

### Tiempos de Respuesta
- **Crear campaña (100k mensajes)**: 30-40 segundos
- **Iniciar campaña**: < 1 segundo
- **Procesamiento por mensaje**: 6 segundos (rate limit)
- **Pausar/Reanudar**: < 1 segundo

### Capacidad
- **Mensajes simultáneos**: Sin límite práctico
- **Campañas concurrentes**: Sin límite
- **Contactos en base de datos**: Millones
- **Memoria del servidor**: Uso constante (~50-100 MB)

## 🔒 Garantías

✅ **No se pierden mensajes**: Todo está en base de datos
✅ **Campañas continúan después de reinicio**: Estado persistente
✅ **Auto-recuperación ante errores**: Reintentos automáticos
✅ **Procesamiento en orden**: Secuencia garantizada por campaña
✅ **Rate limiting estricto**: Cumplimiento con límites de API
✅ **Uso eficiente de memoria**: Optimizado para grandes volúmenes

## 📝 Logs y Debugging

El sistema genera logs detallados:

```
🚀 Iniciando worker de cola 24/7...
   📊 Rate limit: 10 mensajes MMS/minuto (6 segundos entre mensajes)
   🔄 Auto-recuperación: ACTIVADA
   💾 Persistencia: Base de datos PostgreSQL
   ♻️ Gestión de memoria: OPTIMIZADA

📦 Creando campaña "Mi Campaña" con 100,000 mensajes...
   📊 Estrategia: 200 lotes de 500 mensajes
   💾 Tiempo estimado: ~34 segundos
   ✅ Lote 1/200 (0.5%) - 500 mensajes insertados
   ✅ Lote 2/200 (1.0%) - 500 mensajes insertados
   ...
✅ Campaña creada exitosamente: 100,000 mensajes en 36.24s
   📈 Velocidad: 2760 mensajes/segundo

🔄 Procesando mensaje de cola...
📱 Enviando SMS a +1234567890
✅ Mensaje enviado exitosamente
   🗑️ Memoria liberada (GC ejecutado)
⏱️ Esperando 6 segundos antes del siguiente mensaje...

💓 Health check: Worker activo y procesando
```

## 🎯 Casos de Uso

### 1. Campaña Masiva Única
- 100,000 mensajes
- ~7 días de procesamiento continuo
- Sin intervención necesaria

### 2. Múltiples Campañas Pequeñas
- Varias campañas de 1,000-5,000 mensajes
- Procesamiento secuencial automático
- Priorización por fecha de creación

### 3. Envíos Programados
- Crear campaña con `scheduledFor`
- Worker procesa automáticamente a la hora indicada
- Múltiples campañas programadas simultáneamente

### 4. Recuperación ante Falla
- Servidor se reinicia durante campaña
- Worker reanuda automáticamente
- Continúa desde último mensaje procesado
- Sin pérdida de datos

## 🐕 Sistema Watchdog (Auto-Recuperación)

### Funcionamiento
El sistema incluye un **watchdog agresivo** que monitorea el worker cada **30 segundos** para garantizar operación continua 24/7.

### Verificaciones del Watchdog
1. **Estado del worker**: Verifica que el worker esté marcado como activo
2. **Mensajes pendientes**: Cuenta mensajes en cola listos para procesar
3. **Actividad reciente**: Verifica que el último procesamiento fue hace menos de 60 segundos
4. **Auto-reinicio**: Si detecta congelamiento, reinicia el worker automáticamente

### Escenarios de Recuperación

**Caso 1: Worker detenido**
```
🐕 Watchdog: Worker marcado como DETENIDO - Reiniciando...
🚀 Iniciando worker de cola 24/7...
```

**Caso 2: Worker congelado**
```
🐕 Watchdog: Worker CONGELADO - Sin actividad por más de 60s
   📊 Mensajes pendientes: 15,000
   ⏱️ Último procesamiento: 85s atrás
   🔄 Forzando reinicio del worker...
```

**Caso 3: Worker saludable**
```
💓 Health check: Worker activo (último proceso hace 4s)
```

### Ventajas del Sistema Watchdog
- ✅ **Detección rápida**: Identifica problemas en 30-60 segundos
- ✅ **Auto-recuperación**: No requiere intervención manual
- ✅ **Sin pérdida de datos**: Continúa desde donde se quedó
- ✅ **Resistente a reinicios**: Se recupera automáticamente
- ✅ **Monitoreo constante**: Verifica estado cada 30 segundos

### API Endpoint - Estado del Watchdog

```bash
GET /api/health
```

Respuesta incluye información del watchdog:
```json
{
  "worker": {
    "running": true,
    "paused": false,
    "lastProcessedSecondsAgo": 4,
    "watchdogActive": true
  }
}
```

**Interpretación de `lastProcessedSecondsAgo`:**
- `< 10s`: Worker procesando activamente
- `10-60s`: Worker esperando entre mensajes (normal)
- `> 60s`: Worker posiblemente congelado (watchdog intervendrá)
- `null`: Worker nunca ha procesado mensajes

