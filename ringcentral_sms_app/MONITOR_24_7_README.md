# 🤖 Sistema de Monitoreo Inteligente 24/7

## 📋 Descripción General

Este sistema monitorea automáticamente el worker de envío de mensajes RingCentral **cada hora** y **soluciona problemas automáticamente** sin intervención humana. Solo envía alertas críticas si después de 3 intentos de auto-recuperación el sistema sigue fallando.

---

## ✨ Características Principales

### 1. **Detección Automática de Problemas**
- ✅ Verifica que `supervisor.js` esté corriendo
- ✅ Verifica que `worker.js` esté corriendo
- ✅ Detecta mensajes stuck en "processing" por más de 5 minutos
- ✅ Detecta inactividad del worker (sin mensajes completados en 15 minutos con pending)

### 2. **Auto-Recuperación Inteligente**
- 🔧 Ejecuta automáticamente `post-checkpoint.sh` cuando detecta problemas
- ⏱️ Espera 30 segundos para que el sistema se estabilice
- ✅ Verifica que la recuperación fue exitosa
- 🚫 Limita a 1 reinicio por hora para evitar loops infinitos

### 3. **Alertas Críticas Solo Cuando Es Necesario**
- 🚨 Solo alerta si el sistema falla **3 veces consecutivas** (3 horas)
- 📧 Registra alertas en la base de datos (tabla `operation_logs`)
- 📝 Logs detallados de cada verificación y acción

### 4. **Reportes Diarios Automáticos**
- 📊 Genera reportes diarios con estadísticas de las últimas 24 horas
- 📈 Incluye: mensajes completados, tasa de éxito, mensajes/hora, reinicios
- 💾 Guardados en `/home/ubuntu/ringcentral_sms_app/monitor-reports/`

---

## 📁 Archivos del Sistema

```
/home/ubuntu/ringcentral_sms_app/
├── health-monitor.js           # Script principal de monitoreo
├── post-checkpoint.sh          # Script de recuperación
├── monitor-state.json          # Estado persistente del monitor
├── monitor-24-7.log           # Log detallado de todas las verificaciones
└── monitor-reports/           # Reportes diarios
    └── daily-2025-11-26.json  # Ejemplo de reporte
```

---

## 🔍 Cómo Funciona

### Flujo de Verificación (Cada Hora)

```
1. VERIFICAR PROCESOS
   ├─ ¿Supervisor corriendo? ✅/❌
   └─ ¿Worker corriendo? ✅/❌

2. VERIFICAR COLA
   ├─ Contar mensajes: pending, processing, completed, failed
   ├─ Detectar mensajes stuck (>5 min en processing)
   └─ Verificar actividad reciente (completados en últimos 15 min)

3. DETECTAR PROBLEMAS
   ├─ Supervisor detenido → CRÍTICO
   ├─ Worker detenido → CRÍTICO
   ├─ Mensajes stuck → ALTO
   └─ Worker inactivo con pending → ALTO

4. AUTO-RECUPERACIÓN (si hay problemas)
   ├─ Ejecutar post-checkpoint.sh
   ├─ Esperar 30 segundos
   ├─ Verificar si se solucionó
   └─ Actualizar estado

5. ALERTAS CRÍTICAS (si falla 3 veces)
   └─ Registrar en base de datos con nivel 'error'

6. REPORTE DIARIO
   └─ Generar si no existe el reporte de hoy
```

---

## 📊 Ejemplo de Logs

### ✅ Sistema Saludable
```
[2025-11-26T01:00:00.000Z] [INFO] 🔍 Starting health check
[2025-11-26T01:00:00.100Z] [INFO] Process check completed {"supervisorRunning":true,"workerRunning":true}
[2025-11-26T01:00:00.200Z] [INFO] Queue check completed {"pending":10801,"processing":0,"completed":10727}
[2025-11-26T01:00:00.300Z] [INFO] ✅ System healthy - No problems detected
```

### ⚠️ Problemas Detectados + Auto-Recuperación
```
[2025-11-26T01:00:00.000Z] [INFO] 🔍 Starting health check
[2025-11-26T01:00:00.100Z] [INFO] Process check completed {"supervisorRunning":false,"workerRunning":false}
[2025-11-26T01:00:00.200Z] [WARN] ⚠️ Problems detected: 2 {"problems":[...]}
[2025-11-26T01:00:00.300Z] [INFO] Executing recovery script
[2025-11-26T01:00:08.000Z] [INFO] Recovery script completed successfully
[2025-11-26T01:00:38.000Z] [INFO] ✅ Auto-recovery successful - System restored
```

### 🚨 Alerta Crítica (3 Fallos Consecutivos)
```
[2025-11-26T03:00:00.000Z] [CRITICAL] 🚨 ALERTA CRÍTICA: Sistema falló 3 veces consecutivas
```

---

## 📈 Ejemplo de Reporte Diario

```json
{
  "date": "2025-11-26",
  "generatedAt": "2025-11-26T00:00:00.000Z",
  "period": "24 hours",
  "statistics": {
    "messagesCompleted": 2880,
    "messagesFailed": 12,
    "messagesPending": 10801,
    "messagesProcessing": 0,
    "successRate": "99.59%",
    "messagesPerHour": "120.00"
  },
  "monitoring": {
    "totalChecks": 24,
    "totalRestarts": 1,
    "consecutiveFailures": 0,
    "lastSuccessfulCheck": 1732579200000,
    "lastRestartTime": 1732575600000
  }
}
```

---

## 🛠️ Configuración

### Parámetros Principales (en `health-monitor.js`)

```javascript
const CONFIG = {
  CHECK_INTERVAL_HOURS: 1,              // Verificar cada 1 hora
  STUCK_MESSAGE_THRESHOLD_MINUTES: 5,   // Mensaje stuck si >5 min en processing
  INACTIVITY_THRESHOLD_MINUTES: 15,     // Inactivo si no completa en 15 min
  MAX_CONSECUTIVE_FAILURES: 3,          // Alertar después de 3 fallos
  MAX_RESTARTS_PER_HOUR: 1,            // Máximo 1 reinicio por hora
  LOG_FILE: '/home/ubuntu/ringcentral_sms_app/monitor-24-7.log',
  STATE_FILE: '/home/ubuntu/ringcentral_sms_app/monitor-state.json',
  REPORTS_DIR: '/home/ubuntu/ringcentral_sms_app/monitor-reports',
  RECOVERY_SCRIPT: '/home/ubuntu/ringcentral_sms_app/post-checkpoint.sh'
};
```

---

## 🧪 Pruebas Manuales

### 1. Ejecutar Verificación Manual
```bash
cd /home/ubuntu/ringcentral_sms_app
node health-monitor.js
```

### 2. Ver Logs en Tiempo Real
```bash
tail -f /home/ubuntu/ringcentral_sms_app/monitor-24-7.log
```

### 3. Ver Estado Actual
```bash
cat /home/ubuntu/ringcentral_sms_app/monitor-state.json
```

### 4. Ver Último Reporte Diario
```bash
ls -lt /home/ubuntu/ringcentral_sms_app/monitor-reports/ | head -5
cat /home/ubuntu/ringcentral_sms_app/monitor-reports/daily-$(date +%Y-%m-%d).json
```

### 5. Ver Alertas en Base de Datos
```bash
cd /home/ubuntu/ringcentral_sms_app/nextjs_space
npx prisma studio
# Navegar a: operation_logs → Filtrar por category='system_monitor'
```

---

## 🔧 Solución de Problemas

### Problema: El monitor no detecta el worker
**Causa**: El worker está corriendo pero con un nombre de proceso diferente

**Solución**:
```bash
# Verificar procesos manualmente
ps aux | grep -E 'supervisor|worker' | grep -v grep

# Si el worker está corriendo, el monitor lo detectará en la próxima verificación
```

### Problema: Demasiados reinicios
**Causa**: El sistema tiene un problema persistente que no se soluciona con reinicio

**Solución**:
1. Revisar logs del worker: `tail -100 /home/ubuntu/ringcentral_sms_app/worker.log`
2. Verificar credenciales de RingCentral en `.env`
3. Verificar conexión a base de datos
4. Contactar soporte de RingCentral si es error de autenticación

### Problema: No se generan reportes diarios
**Causa**: Error al acceder a la base de datos

**Solución**:
```bash
# Verificar conexión a base de datos
cd /home/ubuntu/ringcentral_sms_app/nextjs_space
npx prisma db pull

# Regenerar Prisma Client
yarn prisma generate
```

---

## 📧 Configuración de Alertas por Email (Futuro)

Actualmente, las alertas críticas se registran en:
1. ✅ Archivo de log: `/home/ubuntu/ringcentral_sms_app/monitor-24-7.log`
2. ✅ Base de datos: Tabla `operation_logs` con nivel 'error'

Para agregar alertas por email en el futuro:
1. Configurar servicio de email (Gmail, SendGrid, AWS SES)
2. Actualizar función `sendCriticalAlert()` en `health-monitor.js`
3. Agregar credenciales de email a `.env`

---

## 📊 Métricas de Éxito

### Indicadores de que el Sistema Funciona Correctamente

✅ **Verificaciones exitosas**: `consecutiveFailures = 0` en `monitor-state.json`
✅ **Worker activo**: Mensajes completados en últimos 15 minutos
✅ **Sin mensajes stuck**: 0 mensajes en processing por >5 minutos
✅ **Reinicios mínimos**: `totalRestarts` bajo (idealmente 0-2 por día)
✅ **Tasa de éxito alta**: >99% en reportes diarios

---

## 🎯 Resumen Ejecutivo

| Característica | Valor |
|---------------|-------|
| **Frecuencia de verificación** | Cada 1 hora |
| **Detección automática** | ✅ Procesos, mensajes stuck, inactividad |
| **Auto-recuperación** | ✅ Ejecuta `post-checkpoint.sh` automáticamente |
| **Límite de reinicios** | 1 por hora |
| **Alertas críticas** | Después de 3 fallos consecutivos (3 horas) |
| **Reportes diarios** | ✅ Automáticos con estadísticas completas |
| **Logs detallados** | ✅ Archivo + Base de datos |

---

## 🚀 Estado Actual

✅ **Sistema Activo**: Monitoreo programado cada hora
✅ **Auto-recuperación**: Funcionando correctamente
✅ **Logs**: Registrando todas las verificaciones
✅ **Reportes**: Generándose automáticamente

**Próxima verificación**: Cada hora en punto (00:00, 01:00, 02:00, etc.)

---

## 📞 Soporte

Si el sistema falla 3 veces consecutivas:
1. Revisar `/home/ubuntu/ringcentral_sms_app/monitor-24-7.log`
2. Revisar tabla `operation_logs` en la base de datos
3. Ejecutar verificación manual: `node health-monitor.js`
4. Si persiste, revisar credenciales de RingCentral y conexión a DB

---

**Última actualización**: 2025-11-26
**Versión**: 1.0.0
**Estado**: ✅ ACTIVO Y FUNCIONANDO
