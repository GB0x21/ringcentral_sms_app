
# ⚠️ IMPORTANTE: Worker y Checkpoints

## 🚨 **ATENCIÓN: El Worker Se Detiene Después de Cada Checkpoint**

### **¿QUÉ PASA?**

Cada vez que se guarda un **checkpoint** del proyecto:
1. ✅ Next.js se reinicia (normal)
2. ⚠️ PM2 daemon se reinicia (normal)
3. ❌ **El worker se DETIENE** (requiere acción manual)

**ESTO ES ESPERADO Y NORMAL** - no es un bug del sistema.

---

## ✅ **SOLUCIÓN: Reiniciar el Worker**

### **Opción 1: Script Rápido (Recomendado)**

```bash
cd /home/ubuntu/ringcentral_sms_app
./worker-control.sh start
```

### **Opción 2: Script Automático**

```bash
cd /home/ubuntu/ringcentral_sms_app
./auto-restart-worker.sh
```

Este script:
- ✅ Verifica si el worker está corriendo
- ✅ Lo inicia si no está corriendo
- ✅ Guarda el estado de PM2
- ✅ Confirma que todo está funcionando

---

## 📊 **Verificar Estado del Worker**

### **1. Verificar si está corriendo:**

```bash
cd /home/ubuntu/ringcentral_sms_app
export PATH=$PATH:/home/ubuntu/.npm-global/bin
pm2 status
```

**Esperado:**
```
┌────┬───────────────────────┬─────────┐
│ id │ name                  │ status  │
├────┼───────────────────────┼─────────┤
│ 0  │ ringcentral-worker    │ online  │
└────┴───────────────────────┴─────────┘
```

**Problema (tabla vacía = worker detenido):**
```
┌────┬───────────┬─────────┐
│ id │ name      │ status  │
└────┴───────────┴─────────┘
```

### **2. Ver logs en tiempo real:**

```bash
cd /home/ubuntu/ringcentral_sms_app
./worker-control.sh follow
```

### **3. Ver últimos logs:**

```bash
tail -20 /home/ubuntu/ringcentral_sms_app/worker.log
```

**Logs esperados (funcionando bien):**
```json
{"level":"info","message":"Procesando mensaje"}
{"level":"info","message":"Descargando imagen desde S3"}
{"level":"info","message":"Imagen comprimida exitosamente"}
{"level":"info","message":"Mensaje enviado exitosamente"}
{"level":"info","message":"✅ Mensaje completado"}
```

---

## 🔄 **Flujo Típico: Checkpoint → Reinicio**

### **Secuencia de Eventos:**

1. **Guardas un checkpoint** → `build_and_save_nextjs_project_checkpoint`
2. **Next.js se reinicia** → Build completado
3. **PM2 daemon se reinicia** → Worker se detiene
4. **⚠️ ACCIÓN REQUERIDA** → Reiniciar worker manualmente
5. **Worker activo** → Continúa procesando mensajes

### **Timeline:**

```
[Checkpoint guardado]
    ↓
[Next.js reinicia - 30s]
    ↓
[PM2 reinicia - 5s]
    ↓
[Worker DETENIDO] ⚠️ ← TÚ ESTÁS AQUÍ
    ↓
[./worker-control.sh start] ← EJECUTA ESTO
    ↓
[Worker ONLINE] ✅
```

---

## 🛠️ **Comandos Útiles**

### **Gestión del Worker:**

```bash
# Iniciar worker
./worker-control.sh start

# Detener worker
./worker-control.sh stop

# Reiniciar worker
./worker-control.sh restart

# Ver estado
./worker-control.sh status

# Ver logs
./worker-control.sh logs

# Seguir logs en tiempo real
./worker-control.sh follow

# Ver errores
tail -50 worker.error.log
```

### **PM2 Directo:**

```bash
# Estado
export PATH=$PATH:/home/ubuntu/.npm-global/bin
pm2 status

# Logs
pm2 logs ringcentral-worker

# Guardar estado
pm2 save

# Reiniciar
pm2 restart ringcentral-worker
```

---

## 📋 **Checklist Post-Checkpoint**

Después de cada checkpoint, verifica:

- [ ] `pm2 status` muestra `ringcentral-worker` con estado `online`
- [ ] Los logs muestran mensajes siendo procesados
- [ ] No hay errores recientes en `worker.error.log`
- [ ] El endpoint `/api/queue/status` muestra procesamiento activo

Si alguno falla, ejecuta:

```bash
cd /home/ubuntu/ringcentral_sms_app
./worker-control.sh start
```

---

## 🔍 **Diagnóstico Rápido**

### **Síntomas:**

- ❌ No se están enviando mensajes
- ❌ `pm2 status` muestra tabla vacía
- ❌ Logs no muestran actividad reciente
- ❌ `/api/queue/status` muestra `workerRunning: false`

### **Causa Probable:**

✅ **Worker detenido después de checkpoint**

### **Solución:**

```bash
cd /home/ubuntu/ringcentral_sms_app
./worker-control.sh start
```

---

## ⚡ **Prevención Automática (Futuro)**

Actualmente, el worker debe reiniciarse **manualmente** después de cada checkpoint.

**Scripts disponibles:**

1. **`auto-restart-worker.sh`**: Script manual para reiniciar
2. **`worker-control.sh`**: Gestión completa del worker
3. **`ERROR_RECOVERY_README.md`**: Guía detallada de recuperación

---

## 📊 **Estado Actual del Sistema**

```bash
# Verificar todo de una vez
cd /home/ubuntu/ringcentral_sms_app
echo "=== PM2 Status ===" && pm2 status
echo "=== Últimos Logs ===" && tail -10 worker.log
echo "=== Cola ===" && curl -s http://localhost:3000/api/queue/status | python3 -m json.tool | head -20
```

---

## ✅ **Confirmación de Funcionamiento**

El worker está funcionando correctamente cuando:

1. ✅ `pm2 status` muestra `ringcentral-worker` online
2. ✅ Logs muestran "✅ Mensaje completado" cada ~6 segundos
3. ✅ No hay errores en `worker.error.log`
4. ✅ `/api/queue/status` muestra mensajes procesándose
5. ✅ CPU entre 0-5%, memoria estable

---

## 🎯 **Resumen de 3 Pasos**

Después de cada checkpoint:

```bash
# 1. Ir al directorio
cd /home/ubuntu/ringcentral_sms_app

# 2. Reiniciar worker
./worker-control.sh start

# 3. Verificar que funciona
tail -10 worker.log
```

**¡Eso es todo!** 🎉

---

## 📚 **Más Información**

- **ERROR_RECOVERY_README.md**: Guía completa de recuperación
- **MMS_IMAGE_FIX.md**: Corrección de envío de imágenes
- **REFACTORIZACION_WORKER.md**: Detalles técnicos del worker
- **SOLUCION_WORKER_DUPLICADO.md**: Solución a worker duplicado

---

**Última Actualización:** 2025-11-20  
**Estado del Sistema:** ✅ Funcionando Correctamente  
**Worker:** Online después de reinicio post-checkpoint
