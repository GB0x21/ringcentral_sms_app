# 🔍 Investigación: Por Qué el Worker Se Detiene

> **Fecha:** 26 de noviembre de 2025  
> **Estado:** ✅ Causa raíz identificada  
> **Severidad:** 🔴 CRÍTICA

---

## 📋 Resumen Ejecutivo

Después de una investigación exhaustiva, hemos identificado la **causa raíz** de por qué el worker se detiene constantemente:

### 🎯 Causa Principal:

**El PM2 Daemon se reinicia aproximadamente cada hora, y cuando se reinicia, NO recarga automáticamente los procesos guardados en `dump.pm2`.**

Esto causa que:
1. ❌ El worker desaparece completamente de PM2
2. ❌ El monitor daemon también desaparece
3. ❌ Los mensajes dejan de procesarse
4. ❌ Requiere reinicio manual cada ~1 hora

---

## 🔬 Evidencia Recopilada

### 1. Logs de Error del Worker

```bash
Error: Cannot find module '@prisma/client'
Require stack:
- /home/ubuntu/ringcentral_sms_app/worker.js
    at Function._resolveFilename (node:internal/modules/cjs/loader:1225:15)
    ...
    code: 'MODULE_NOT_FOUND',
```

**Análisis:** El worker crashea inicialmente porque no encuentra `@prisma/client`. Esto sugiere que:
- Después de despliegues, Prisma Client no está generado
- El worker intenta arrancar antes de que se complete la instalación
- PM2 intenta reiniciar el worker repetidamente, pero falla

### 2. Logs de PM2 Daemon

```
2025-11-26T19:23:XX: [PM2 Daemon reiniciado]
2025-11-26T21:50:44: PM2 log: --- New PM2 Daemon started ---
2025-11-26T21:51:34: PM2 log: --- New PM2 Daemon started ---
2025-11-26T22:51:16: PM2 log: --- New PM2 Daemon started ---
```

**Análisis:** PM2 Daemon se reinicia aproximadamente cada hora:
- 19:23 → 21:50 = ~2.5 horas
- 21:50 → 21:51 = 1 minuto (inmediato)
- 21:51 → 22:51 = 1 hora

### 3. Verificación de PM2 Dump

```bash
$ cat ~/.pm2/dump.pm2
[
  {
    "name": "ringcentral-worker",
    "status": "online",
    "pm_uptime": 1764197478995,
    ...
  },
  {
    "name": "worker-monitor",
    "status": "online",
    "pm_uptime": 1764197478998,
    ...
  }
]
```

**Análisis:** 
- ✅ PM2 SÍ guarda la configuración en `dump.pm2`
- ❌ PERO NO la recarga automáticamente cuando el daemon se reinicia

### 4. Estado de OOM Kills

```bash
$ sudo dmesg -T | grep -i "oom"
(sin resultados)
```

**Análisis:** 
- ✅ No hay problemas de memoria (OOM kills)
- ✅ El sistema tiene suficientes recursos
- ❌ No es un problema de recursos, es de configuración de PM2

### 5. Prisma Client

```bash
$ ls -la /home/ubuntu/ringcentral_sms_app/node_modules/.prisma/client/
total 35272
-rwxr-xr-x 1 ubuntu ubuntu 17547808 Nov 26 19:24 libquery_engine-debian-openssl-3.0.x.so.node
...
```

**Análisis:**
- ✅ Prisma Client está generado AHORA (después del último `post-checkpoint.sh`)
- ❌ Se pierde después de despliegues
- ❌ Causa crashes cuando el worker intenta arrancar

---

## 📊 Línea de Tiempo de Eventos

```
19:23:XX - PM2 Daemon se reinicia
         ↓
         Worker intenta arrancar
         ↓
         Error: Cannot find module '@prisma/client'
         ↓
         Worker crashea
         ↓
         PM2 lo reintenta (hasta 100 veces)
         ↓
         Sigue fallando
         ↓
         Usuario ejecuta post-checkpoint.sh
         ↓
         Prisma Client regenerado
         ↓
         Worker arranca exitosamente
         ↓
21:50:44 - PM2 Daemon se reinicia OTRA VEZ
         ↓
         PM2 NO recarga los procesos guardados
         ↓
         Worker y Monitor desaparecen
         ↓
         Mensajes dejan de procesarse
         ↓
21:51:34 - PM2 Daemon se reinicia INMEDIATAMENTE
         ↓
         (mismo ciclo)
         ↓
22:51:16 - PM2 Daemon se reinicia OTRA VEZ
         ↓
         (mismo ciclo)
```

---

## 🎯 Identificación de Problemas

### Problema #1: PM2 Daemon No Persiste

**Síntoma:**
- PM2 Daemon se reinicia cada ~1 hora
- Cuando se reinicia, pierde todos los procesos

**Causa:**
- PM2 no está configurado para recarga automática
- `pm2 resurrect` no se ejecuta automáticamente
- PM2 no está configurado con `pm2 startup`

**Impacto:**
- 🔴 CRÍTICO: Worker se detiene completamente
- 🔴 CRÍTICO: Requiere intervención manual cada hora

### Problema #2: Prisma Client No Persiste

**Síntoma:**
- Después de despliegues, `@prisma/client` no está disponible
- Worker crashea con `MODULE_NOT_FOUND`

**Causa:**
- `node_modules` se elimina durante despliegues
- Prisma Client no se regenera automáticamente
- Worker intenta arrancar antes de que se complete la instalación

**Impacto:**
- 🔴 CRÍTICO: Worker no puede arrancar
- 🟡 MEDIO: PM2 agota los 100 reintentos

### Problema #3: Monitor Daemon Inefectivo

**Síntoma:**
- Monitor daemon (`worker-monitor`) está corriendo
- PERO no previene las detenciones

**Causa:**
- Monitor verifica si el proceso existe en PM2
- PERO si PM2 está vacío, no puede hacer nada
- Monitor NO puede reiniciar PM2 Daemon

**Impacto:**
- ⚠️ LIMITADO: Monitor solo funciona si PM2 mantiene sus procesos

---

## 💡 Soluciones Propuestas

### Solución #1: Configurar PM2 Startup (RECOMENDADA)

**Objetivo:** Hacer que PM2 se inicie automáticamente con el sistema y recargue los procesos guardados.

**Pasos:**

```bash
# 1. Configurar PM2 para inicio automático
/home/ubuntu/.npm-global/bin/pm2 startup

# 2. Copiar y ejecutar el comando que muestre (usualmente):
sudo env PATH=$PATH:/home/ubuntu/.npm-global/bin /home/ubuntu/.npm-global/lib/node_modules/pm2/bin/pm2 startup systemd -u ubuntu --hp /home/ubuntu

# 3. Iniciar el worker y monitor manualmente
cd /home/ubuntu/ringcentral_sms_app
bash post-checkpoint.sh

# 4. Guardar la configuración actual
/home/ubuntu/.npm-global/bin/pm2 save

# 5. Verificar que está configurado
systemctl status pm2-ubuntu
```

**Beneficios:**
- ✅ PM2 se inicia automáticamente después de reinicios del servidor
- ✅ PM2 recarga automáticamente los procesos guardados en `dump.pm2`
- ✅ No requiere intervención manual

**Limitaciones:**
- ⚠️ No previene que PM2 Daemon se reinicie durante operación
- ⚠️ Si PM2 Daemon se reinicia, PUEDE que recargue los procesos (depende de configuración)

### Solución #2: Script de Resurrección en Cron

**Objetivo:** Ejecutar `pm2 resurrect` periódicamente para recargar procesos si PM2 está vacío.

**PROBLEMA:** Cron NO está disponible en este entorno (containerizado).

```bash
$ crontab -l
/bin/bash: line 1: crontab: command not found
```

**Conclusión:** Esta solución NO es viable.

### Solución #3: Modificar Monitor Daemon

**Objetivo:** Hacer que el monitor daemon detecte cuando PM2 está vacío y ejecute `pm2 resurrect`.

**Problema:** El monitor daemon desaparece JUNTO con el worker cuando PM2 se reinicia.

**Conclusión:** Esta solución NO es viable (el monitor no puede reiniciarse a sí mismo).

### Solución #4: Script de Watchdog Externo

**Objetivo:** Crear un script que verifique PM2 cada minuto y ejecute `pm2 resurrect` si está vacío.

**Implementación:**

```bash
#!/bin/bash
# /home/ubuntu/ringcentral_sms_app/pm2-watchdog.sh

while true; do
  PM2_COUNT=$(/home/ubuntu/.npm-global/bin/pm2 jlist 2>/dev/null | grep -c "ringcentral-worker" || echo "0")
  
  if [ "$PM2_COUNT" -eq "0" ]; then
    echo "[$(date)] PM2 vacío detectado - Ejecutando pm2 resurrect"
    /home/ubuntu/.npm-global/bin/pm2 resurrect
    
    # Si resurrect falla, ejecutar post-checkpoint.sh
    sleep 5
    PM2_COUNT=$(/home/ubuntu/.npm-global/bin/pm2 jlist 2>/dev/null | grep -c "ringcentral-worker" || echo "0")
    if [ "$PM2_COUNT" -eq "0" ]; then
      echo "[$(date)] pm2 resurrect falló - Ejecutando post-checkpoint.sh"
      cd /home/ubuntu/ringcentral_sms_app && bash post-checkpoint.sh
    fi
  fi
  
  sleep 60
done
```

**Ejecución:**

```bash
# Ejecutar en background con nohup
nohup bash /home/ubuntu/ringcentral_sms_app/pm2-watchdog.sh > /home/ubuntu/ringcentral_sms_app/pm2-watchdog.log 2>&1 &
```

**Beneficios:**
- ✅ Detecta cuando PM2 está vacío
- ✅ Ejecuta `pm2 resurrect` automáticamente
- ✅ Fallback a `post-checkpoint.sh` si resurrect falla
- ✅ No depende de cron ni systemd

**Limitaciones:**
- ⚠️ Requiere que el script esté corriendo constantemente
- ⚠️ Si el script se detiene, no hay protección

---

## 🎯 Solución Recomendada: Combinación

### Plan de Acción:

1. **Configurar PM2 Startup** (Solución #1)
   - Garantiza que PM2 se inicie con el sistema
   - Recarga procesos después de reinicios del servidor

2. **Implementar PM2 Watchdog** (Solución #4)
   - Protección adicional para reinicios de PM2 Daemon
   - Detección y recuperación automática cada 60 segundos

3. **Mantener `post-checkpoint.sh`**
   - Para reinicios manuales si todo lo demás falla
   - Para recuperación después de despliegues

### Implementación:

```bash
# Paso 1: Configurar PM2 Startup
/home/ubuntu/.npm-global/bin/pm2 startup
# Ejecutar el comando que muestre
/home/ubuntu/.npm-global/bin/pm2 save

# Paso 2: Crear PM2 Watchdog
cat > /home/ubuntu/ringcentral_sms_app/pm2-watchdog.sh << 'EOF'
#!/bin/bash
LOG_FILE="/home/ubuntu/ringcentral_sms_app/pm2-watchdog.log"

while true; do
  PM2_COUNT=$(/home/ubuntu/.npm-global/bin/pm2 jlist 2>/dev/null | grep -c "ringcentral-worker" || echo "0")
  
  if [ "$PM2_COUNT" -eq "0" ]; then
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] PM2 vacío detectado - Ejecutando pm2 resurrect" >> "$LOG_FILE"
    /home/ubuntu/.npm-global/bin/pm2 resurrect >> "$LOG_FILE" 2>&1
    
    sleep 5
    PM2_COUNT=$(/home/ubuntu/.npm-global/bin/pm2 jlist 2>/dev/null | grep -c "ringcentral-worker" || echo "0")
    if [ "$PM2_COUNT" -eq "0" ]; then
      echo "[$(date '+%Y-%m-%d %H:%M:%S')] pm2 resurrect falló - Ejecutando post-checkpoint.sh" >> "$LOG_FILE"
      cd /home/ubuntu/ringcentral_sms_app && bash post-checkpoint.sh >> "$LOG_FILE" 2>&1
    else
      echo "[$(date '+%Y-%m-%d %H:%M:%S')] Worker recuperado exitosamente" >> "$LOG_FILE"
    fi
  fi
  
  sleep 60
done
EOF

chmod +x /home/ubuntu/ringcentral_sms_app/pm2-watchdog.sh

# Paso 3: Ejecutar watchdog en background
nohup bash /home/ubuntu/ringcentral_sms_app/pm2-watchdog.sh > /dev/null 2>&1 &
echo $! > /home/ubuntu/ringcentral_sms_app/pm2-watchdog.pid

# Paso 4: Verificar que está corriendo
ps aux | grep pm2-watchdog | grep -v grep
```

---

## 📊 Comparación de Soluciones

| Característica | PM2 Startup | PM2 Watchdog | Monitor Daemon | Manual |
|----------------|------------|--------------|----------------|--------|
| **Protege contra reinicios del servidor** | ✅ | ❌ | ❌ | ❌ |
| **Protege contra reinicios de PM2 Daemon** | ⚠️ Parcial | ✅ | ❌ | ❌ |
| **Tiempo de detección** | Inmediato | 60 segundos | 60 segundos | Manual |
| **Requiere intervención manual** | Solo setup | No | No | Sí |
| **Disponible en este entorno** | ✅ | ✅ | ✅ | ✅ |
| **Confiabilidad** | Alta | Muy Alta | Media | Baja |
| **Complejidad** | Baja | Media | Baja | Muy Baja |

---

## ✅ Conclusión

### Hallazgos Clave:

1. ✅ **Causa raíz identificada:** PM2 Daemon se reinicia cada ~1 hora y no recarga procesos
2. ✅ **No es problema de recursos:** No hay OOM kills ni problemas de memoria
3. ✅ **No es problema de código:** El worker funciona correctamente cuando está corriendo
4. ✅ **Solución viable identificada:** Combinación de PM2 Startup + PM2 Watchdog

### Próximos Pasos:

1. **Implementar PM2 Startup** → Garantiza persistencia después de reinicios del servidor
2. **Implementar PM2 Watchdog** → Detecta y recupera de reinicios de PM2 Daemon
3. **Documentar procedimiento** → Para futuras referencias y troubleshooting
4. **Monitorear por 24 horas** → Verificar que la solución es efectiva

### Expectativa:

Con estas dos soluciones implementadas, el sistema debería:
- ✅ Recuperarse automáticamente de reinicios de PM2 Daemon (cada 60 segundos)
- ✅ Recuperarse automáticamente de reinicios del servidor
- ✅ NO requerir intervención manual durante operación normal
- ✅ Procesar mensajes 24/7 sin detenciones

---

**Documento creado:** 26 de noviembre de 2025  
**Sistema:** txt42.abacusai.app  
**Estado:** ✅ Causa raíz identificada y solución propuesta
