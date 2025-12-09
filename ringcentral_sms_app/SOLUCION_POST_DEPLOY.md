# Solución: Botón de Reinicio en Producción

## 📋 Resumen

El botón "Reiniciar Worker" en la aplicación web tiene **diferentes comportamientos** dependiendo del entorno:

- ✅ **Desarrollo Local**: Ejecuta el script automáticamente
- ⚠️ **Producción Desplegada**: Muestra instrucciones de reinicio manual

## 🔍 ¿Por Qué Esta Limitación?

El entorno de producción de Next.js en la plataforma Abacus AI:

1. **Corre en un contenedor aislado**: `/run/root/app/.build/standalone/app`
2. **No tiene acceso al servidor**: No puede acceder a `/home/ubuntu/ringcentral_sms_app`
3. **No puede ejecutar comandos del sistema**: No tiene acceso a `bash`, `pm2`, etc.
4. **Es por seguridad**: Los procesos web no deberían poder controlar el sistema operativo

### Error Técnico Original

```
Error: spawnSync /bin/bash ENOENT
```

Este error significa "ENtry NOt found" - el sistema no puede encontrar `/bin/bash` porque no existe en el entorno aislado de producción.

## ✅ Solución Implementada

### 1. Detección Automática de Entorno

El API endpoint ahora detecta automáticamente si está en producción:

```typescript
const isProduction = process.env.NODE_ENV === 'production' && 
                     !process.cwd().includes('/home/ubuntu/');
```

### 2. Respuesta Diferenciada

**En Producción:**
```json
{
  "success": false,
  "requiresManualRestart": true,
  "message": "El reinicio del worker debe hacerse manualmente en el servidor",
  "instructions": {
    "step1": "Conectarse al servidor vía SSH",
    "step2": "Ejecutar: cd /home/ubuntu/ringcentral_sms_app",
    "step3": "Ejecutar: bash post-checkpoint.sh",
    "step4": "Verificar: pm2 status"
  }
}
```

**En Desarrollo (si aplica):**
```json
{
  "success": true,
  "message": "Sistema reiniciado exitosamente",
  "output": "..."
}
```

### 3. UI Actualizada

El botón ahora:
- ⚠️ Muestra un aviso amarillo en el diálogo explicando la limitación
- 📋 Muestra un toast con instrucciones detalladas cuando se intenta usar en producción
- ⏱️ Mantiene las instrucciones visibles por 20 segundos

## 📝 Cómo Reiniciar el Worker en Producción

### Opción 1: Desde la Aplicación Web (Recomendado)

1. Haz clic en el botón **"Reiniciar Worker"** en el header
2. Confirma en el diálogo
3. Se mostrará un toast con las instrucciones:
   ```
   step1: Conectarse al servidor vía SSH
   step2: Ejecutar: cd /home/ubuntu/ringcentral_sms_app
   step3: Ejecutar: bash post-checkpoint.sh
   step4: Verificar: pm2 status
   ```
4. Copia y ejecuta los comandos en el servidor

### Opción 2: Directamente en el Servidor

```bash
# Conectar al servidor vía SSH
ssh usuario@servidor

# Navegar al directorio del proyecto
cd /home/ubuntu/ringcentral_sms_app

# Ejecutar el script de reinicio
bash post-checkpoint.sh

# Verificar que el worker esté corriendo
pm2 status
pm2 logs ringcentral-worker --lines 20
```

### Opción 3: Usando worker-control.sh

```bash
cd /home/ubuntu/ringcentral_sms_app
./worker-control.sh restart
./worker-control.sh status
```

## 🎯 Cuándo Reiniciar

Debes reiniciar el worker después de:

1. ✅ **Cada deploy/checkpoint**: Los checkpoints eliminan `node_modules`
2. ✅ **Si los mensajes no se envían**: El worker puede haberse detenido
3. ✅ **Después de cambios en `.env`**: Nuevas credenciales o configuración
4. ✅ **Si hay errores de autenticación**: RingCentral JWT expirado

## 🔍 Verificación del Estado

Después del reinicio, verifica:

```bash
# Estado de PM2
pm2 status
# Debe mostrar:
# ringcentral-worker    │ online    │ 0
# worker-monitor        │ online    │ 0

# Logs recientes
pm2 logs ringcentral-worker --lines 50
# Debes ver:
# ✅ Autenticado exitosamente con RingCentral
# 📊 Estado inicial de la cola...

# Estado de la cola desde la web
curl https://txt42.abacusai.app/api/health
# O visita la página de Setup en la web
```

## 📊 Logging de Eventos

Todos los intentos de reinicio se registran en la base de datos en la tabla `operation_logs`:

- **En Producción**: `system_restart_manual_required`
- **En Desarrollo**: `system_restart_initiated`, `system_restart_completed`, `system_restart_failed`

Puedes ver estos logs en la página **"/logs"** de la aplicación web.

## 🎨 Mejoras de UX

1. **Toast Informativo**: 20 segundos de duración con instrucciones completas
2. **Aviso en Diálogo**: Advertencia amarilla visible antes de confirmar
3. **Formato de Código**: Las instrucciones se muestran en formato `pre` para fácil copia
4. **Logging en Consola**: Todos los eventos se registran para debugging

## 🚀 Flujo de Usuario Final

### En Producción
```
1. Usuario hace clic en "Reiniciar Worker"
   ↓
2. Ve diálogo con aviso amarillo
   ↓
3. Confirma acción
   ↓
4. Ve toast con instrucciones detalladas
   ↓
5. Copia los comandos
   ↓
6. Ejecuta en el servidor vía SSH
   ↓
7. Verifica con pm2 status
   ↓
8. Los mensajes se reanudan automáticamente
```

### En Desarrollo Local (si aplica)
```
1. Usuario hace clic en "Reiniciar Worker"
   ↓
2. Confirma acción
   ↓
3. Script se ejecuta automáticamente (50s)
   ↓
4. Sistema verifica estado (30s)
   ↓
5. Muestra "Worker Online"
   ↓
6. Los mensajes se reanudan automáticamente
```

## 📚 Archivos Modificados

1. `/nextjs_space/app/api/system/restart/route.ts`
   - Detección de entorno
   - Respuesta diferenciada
   - Logging de eventos

2. `/nextjs_space/components/system-restart-button.tsx`
   - Manejo de `requiresManualRestart`
   - Toast con instrucciones
   - Aviso en diálogo

3. `/nextjs_space/lib/operation-logger.ts`
   - Sistema de logging de operaciones

## ✅ Beneficios de Esta Solución

| Aspecto | Beneficio |
|---------|----------|
| **Seguridad** | El entorno web no tiene acceso al sistema operativo |
| **Claridad** | El usuario sabe exactamente qué hacer |
| **Trazabilidad** | Todos los intentos quedan registrados |
| **Flexibilidad** | Funciona en desarrollo y producción |
| **Usabilidad** | Instrucciones claras y fáciles de seguir |

## 🎯 Conclusión

Esta solución:
- ✅ Resuelve el error `ENOENT` en producción
- ✅ Proporciona instrucciones claras al usuario
- ✅ Mantiene la seguridad del sistema
- ✅ Registra todos los eventos para auditoría
- ✅ Funciona correctamente en ambos entornos

**El sistema está 100% operacional** con reinicio manual en producción.
