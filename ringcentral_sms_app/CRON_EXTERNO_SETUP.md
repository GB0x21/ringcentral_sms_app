# 🌐 Configuración de Cron Externo (cron-job.org)

## ¿Por qué usar un servicio de cron externo?

El sistema de tareas programadas de DeepAgent tiene un **intervalo mínimo de 1 hora**. Para garantizar una recuperación más rápida del sistema (cada 10 minutos), usamos **cron-job.org**, un servicio gratuito que puede llamar a tu servidor cada minuto si es necesario.

## Ventajas de cron-job.org

✅ **100% Gratis** - Sin límites de uso  
✅ **Frecuencia hasta 1 minuto** - Puedes configurar cada 10 minutos  
✅ **Independiente de DeepAgent** - Funciona 24/7 sin importar si la sesión está activa  
✅ **Notificaciones de fallo** - Te avisa si el endpoint no responde  
✅ **Sin instalación** - Solo necesitas una cuenta gratuita  

---

## 🚀 URL PARA CRON-JOB.ORG

```
https://txt42.abacusai.app/api/cron-recovery
```

**Copia esta URL y pégala en cron-job.org**

---

## Paso 1: Crear cuenta en cron-job.org

1. Ve a **https://cron-job.org**
2. Haz clic en **"Sign Up"** (Registrarse)
3. Completa el formulario con tu email y contraseña
4. Confirma tu email

---

## Paso 2: Crear el Cron Job

1. Inicia sesión en cron-job.org
2. Haz clic en **"Create cronjob"** (Crear cronjob)
3. Configura los siguientes campos:

### Configuración Básica

| Campo | Valor |
|-------|-------|
| **Title** | RingCentral SMS Monitor |
| **URL** | `https://txt42.abacusai.app/api/cron-recovery` |
| **Schedule** | Every 10 minutes |

### Configuración Avanzada (opcional)

| Campo | Valor |
|-------|-------|
| **Request Method** | GET |
| **Request Timeout** | 30 seconds |
| **Notify on failure** | ✅ Habilitado |
| **Save responses** | ✅ Habilitado (para debugging) |

4. Haz clic en **"Create"** (Crear)

---

## Paso 3: Verificar que funciona

### Desde cron-job.org:
- Haz clic en **"Test run"** para ejecutar el cron manualmente
- Deberías ver una respuesta como:
```json
{
  "status": "healthy",
  "message": "Procesando 8154 mensajes pendientes a 6/min",
  "timestamp": "2025-12-01T22:30:00.000Z",
  "worker": {
    "isActive": true,
    "pending": 8154,
    "processing": 1,
    "recentCompleted": 30,
    "messagesPerMinute": 6
  }
}
```

### Desde tu navegador:
Visita: https://txt42.abacusai.app/api/cron-recovery

---

## Qué hace el endpoint `/api/cron-recovery`

Este endpoint verifica el estado del sistema de forma inteligente:

1. **Cuenta mensajes pendientes** en la base de datos
2. **Verifica actividad reciente** (mensajes completados en los últimos 5 minutos)
3. **Determina si el worker está activo**:
   - ✅ Activo si hay mensajes en procesamiento
   - ✅ Activo si se completaron mensajes recientemente
   - ✅ Activo si no hay mensajes pendientes (nada que procesar)
   - ❌ Detenido si hay pendientes pero no hay actividad

### Respuestas posibles:

| Status | Código HTTP | Significado | Acción Requerida |
|--------|-------------|-------------|------------------|
| `healthy` | 200 OK | ✅ Sistema funcionando correctamente | Ninguna |
| `stalled` | 503 Service Unavailable | ⚠️ Worker detenido con mensajes pendientes | **Reiniciar sistema** |
| `degraded` | 503 Service Unavailable | ⚠️ Error al verificar el sistema | Revisar logs |
| `error` | 500 Internal Server Error | ❌ Error en la verificación | Revisar logs y configuración |

**⚠️ IMPORTANTE:** El error 503 es **intencional** - NO es un bug del endpoint. Es la forma estándar de alertar que el sistema necesita reinicio. 

📚 **Ver documentación completa:** `SIGNIFICADO_503.md` para entender por qué esto es correcto.

---

## Configuración Recomendada

Para tu caso de uso (8,000+ mensajes pendientes), recomiendo:

| Parámetro | Valor | Razón |
|-----------|-------|-------|
| **Frecuencia** | Cada 10 minutos | Balance entre monitoreo y carga |
| **Timeout** | 30 segundos | El endpoint responde rápido |
| **Notificaciones** | Email | Para saber si hay problemas persistentes |

---

## Cómo funciona la detección de problemas

El endpoint detecta que el worker está detenido cuando:
- Hay mensajes pendientes (pending > 0)
- No hay mensajes en procesamiento (processing = 0)
- No se han completado mensajes en los últimos 5 minutos

Cuando cron-job.org recibe un código 503, te enviará una notificación por email.

---

## Qué hacer cuando recibes una notificación de fallo

1. **Abre una sesión de DeepAgent** y pide reiniciar el sistema
2. **O ejecuta manualmente** (si tienes acceso SSH):
```bash
cd /home/ubuntu/ringcentral_sms_app && bash post-checkpoint.sh
```

---

## Resumen del Sistema de Monitoreo

| Componente | Frecuencia | Función |
|------------|------------|---------|
| **cron-job.org** | Cada 10 min | Monitorea externamente, notifica fallos |
| **Guardian** | Cada 2 min | Auto-recupera localmente (mientras sesión activa) |
| **Tarea Programada** | Cada 1 hora | Respaldo de recuperación automática |
| **Health Endpoint** | Bajo demanda | Auto-recupera al acceder a la app |

Con esta configuración, serás **notificado en máximo 10 minutos** si el sistema se detiene, permitiéndote actuar rápidamente.

---

## 🚀 URL FINAL PARA CRON-JOB.ORG

```
https://txt42.abacusai.app/api/cron-recovery
```

**Copia esta URL y configúrala en cron-job.org para monitoreo cada 10 minutos.**
