# 🔧 Reinicio Manual del Worker en Producción

## ⚠️ IMPORTANTE: Detección Automática

A partir de ahora, **el sistema detecta automáticamente** cuando está en producción y:

1. ✅ **Bloquea la ejecución automática** del script desde el botón web
2. ✅ **Muestra instrucciones paso a paso** para reinicio manual
3. ✅ **Previene errores** al intentar ejecutar scripts en un entorno aislado

**¿Cómo detecta producción?**
- Si el directorio actual incluye `.build/standalone` → Es producción
- Si el directorio actual incluye `/run/root/app` → Es producción

Cuando presionas el botón de reinicio en **txt42.abacusai.app**, verás un mensaje amarillo con las instrucciones completas.

---

## 📋 Instrucciones para Reinicio Manual

### 1️⃣ Conectarse al Servidor vía SSH

```bash
ssh ubuntu@txt42.abacusai.app
```

### 2️⃣ Navegar al Directorio del Proyecto

```bash
cd /home/ubuntu/ringcentral_sms_app
```

### 3️⃣ Ejecutar el Script de Reinicio

```bash
bash post-checkpoint.sh
```

O de forma más directa (desde cualquier ubicación):

```bash
bash /home/ubuntu/ringcentral_sms_app/post-checkpoint.sh
```

### 4️⃣ Verificar el Estado

```bash
pm2 status
```

Deberías ver algo como:

```
┌─────┬───────────────────────┬─────────┬─────────┐
│ id  │ name                  │ status  │ restart │
├─────┼───────────────────────┼─────────┼─────────┤
│ 0   │ ringcentral-worker    │ online  │ 0       │
│ 1   │ worker-monitor        │ online  │ 0       │
└─────┴───────────────────────┴─────────┴─────────┘
```

---

## 🎯 ¿Qué Hace Este Script?

El script `post-checkpoint.sh` ejecuta las siguientes operaciones (toma ~15-20 segundos):

1. ✅ **Detiene todos los procesos PM2** anteriores (`pm2 delete all`)
2. ✅ **Reinstala dependencias raíz** (`npm install --production`)
3. ✅ **Verifica/instala dependencias Next.js** (`yarn install --production`)
4. ✅ **Regenera Prisma Client** (`yarn prisma generate`)
5. ✅ **Inicia el worker y monitor** (`pm2 start ecosystem.config.js`)
6. ✅ **Guarda la configuración PM2** (`pm2 save`)

---

## 🔍 Verificar que Funcionó

### Verificación Rápida

```bash
pm2 status
```

Ambos procesos deben mostrar `online`.

### Verificación Detallada

```bash
# Ver logs del worker en tiempo real
pm2 logs ringcentral-worker --lines 20

# Ver logs del monitor
pm2 logs worker-monitor --lines 10

# Deberías ver mensajes como:
# {"timestamp":"...","level":"info","message":"Mensaje enviado exitosamente",...}

# Ver logs estáticos del worker
cat worker-0.log | tail -20

# Verificar que los mensajes se están procesando
pm2 logs ringcentral-worker | grep "Mensaje enviado"
```

---

## ⏰ ¿Cuándo Ejecutar Este Script?

### **SIEMPRE** después de:

1. ✅ **Cada checkpoint/deploy** - El checkpoint elimina `node_modules`
2. ✅ **Si el worker se detuvo** - Para reiniciar el sistema
3. ✅ **Si ves errores** - Para hacer un "reset" completo
4. ✅ **Si presionaste el botón de reinicio en la UI y falló** - Ejecución manual garantizada

### **NO es necesario** si:

- ❌ El sistema ya está funcionando correctamente
- ❌ Los mensajes se están enviando (verifica con los comandos de arriba)

---

## 🚨 Si el Script Falla

Si al ejecutar el script obtienes un error, verifica:

### 1. Permisos de Ejecución

```bash
chmod +x /home/ubuntu/ringcentral_sms_app/post-checkpoint.sh
```

### 2. Dependencias Faltantes

```bash
# Verificar que npm/yarn/node estén instalados
which npm
which yarn
which node

# Ver versiones
node --version
npm --version
yarn --version
```

### 3. Ver Logs Detallados

```bash
# Ejecutar el script con salida completa
cd /home/ubuntu/ringcentral_sms_app
bash -x post-checkpoint.sh 2>&1 | tee /tmp/script-debug.log

# Ver el log completo
cat /tmp/script-debug.log
```

### 4. Verificar Variables de Entorno

```bash
# Verificar que las variables necesarias estén configuradas
echo $HOME
echo $PATH

# Ver el archivo .env
cat /home/ubuntu/ringcentral_sms_app/nextjs_space/.env
```

---

## 📊 Ejemplo Completo de Uso

```bash
# 1. Navegar al directorio del proyecto
cd /home/ubuntu/ringcentral_sms_app

# 2. Ejecutar el script
bash post-checkpoint.sh

# Salida esperada:
# [2025-11-25 21:45:18] 🚀 POST-DEPLOY: Iniciando recuperación del worker...
# [2025-11-25 21:45:18] 🛑 Deteniendo procesos existentes...
# [2025-11-25 21:45:18] 📦 Reinstalando dependencias del proyecto raíz...
# ...
# [2025-11-25 21:45:24] ✅ SISTEMA RECUPERADO EXITOSAMENTE

# 3. Verificar que el worker está corriendo
ps aux | grep worker.js | grep -v grep

# 4. Ver mensajes enviándose en tiempo real
tail -f /tmp/supervisor.log | grep "Mensaje enviado"
```

---

## 💡 Tips Rápidos

### Ver Estado del Sistema

```bash
# Todo en uno: ejecutar script y ver logs
cd /home/ubuntu/ringcentral_sms_app && \
bash post-checkpoint.sh && \
echo "" && \
echo "=== LOGS DEL WORKER (últimas 10 líneas) ===" && \
tail -10 /tmp/supervisor.log
```

### Detener el Sistema

```bash
# Detener supervisor (automáticamente detiene el worker)
kill $(cat /tmp/ringcentral-supervisor.pid)

# O de forma más agresiva si no responde
killall -9 node
```

### Reiniciar Solo el Worker (sin reinstalar dependencias)

```bash
# Detener
kill $(cat /tmp/ringcentral-supervisor.pid)

# Esperar 2 segundos
sleep 2

# Iniciar solo el supervisor (que iniciará el worker)
cd /home/ubuntu/ringcentral_sms_app
nohup node supervisor.js > /tmp/supervisor.log 2>&1 &
echo $! > /tmp/ringcentral-supervisor.pid
```

---

## 🔧 Solución de Problemas Comunes

### Problema: "command not found: bash"

**Solución:** Usa `sh` en lugar de `bash`:

```bash
sh /home/ubuntu/ringcentral_sms_app/post-checkpoint.sh
```

### Problema: "Permission denied"

**Solución:** Agrega permisos de ejecución:

```bash
chmod +x /home/ubuntu/ringcentral_sms_app/post-checkpoint.sh
bash /home/ubuntu/ringcentral_sms_app/post-checkpoint.sh
```

### Problema: "Cannot find module 'dotenv'"

**Solución:** Instala dependencias manualmente:

```bash
cd /home/ubuntu/ringcentral_sms_app
npm install --production
cd nextjs_space
yarn install --production
yarn prisma generate
```

### Problema: El worker se inicia pero no envía mensajes

**Solución:** Verifica las credenciales de RingCentral:

```bash
cat /home/ubuntu/ringcentral_sms_app/nextjs_space/.env | grep RINGCENTRAL
```

Asegúrate de que:
- `RINGCENTRAL_CLIENT_ID` esté configurado
- `RINGCENTRAL_CLIENT_SECRET` esté configurado
- `RINGCENTRAL_JWT_TOKEN` esté configurado y no haya expirado
- `RINGCENTRAL_PHONE_NUMBER` sea válido

---

## ✅ Resumen de Comandos

| Acción | Comando |
|--------|----------|
| **Ejecutar script** | `bash /home/ubuntu/ringcentral_sms_app/post-checkpoint.sh` |
| **Ver procesos** | `ps aux \| grep -E "supervisor\|worker.js" \| grep -v grep` |
| **Ver logs** | `tail -f /tmp/supervisor.log` |
| **Verificar envío** | `tail -f /tmp/supervisor.log \| grep "Mensaje enviado"` |
| **Detener sistema** | `kill $(cat /tmp/ringcentral-supervisor.pid)` |
| **Ver PIDs** | `cat /tmp/ringcentral-supervisor.pid` |
| **Ver estado completo** | `ps aux \| grep node` |

---

## 📞 Contacto y Soporte

Si después de seguir estos pasos el sistema aún no funciona:

1. **Revisa los logs completos:**
   ```bash
   tail -100 /tmp/supervisor.log
   ```

2. **Verifica el estado de la base de datos:**
   ```bash
   cd /home/ubuntu/ringcentral_sms_app/nextjs_space
   yarn prisma studio
   ```

3. **Consulta la documentación adicional:**
   - `SOLUCION_SUPERVISOR.md` - Detalles sobre el sistema supervisor
   - `BOTON_REINICIO.md` - Cómo usar el botón de reinicio en la UI
   - `ERROR_RECOVERY_README.md` - Recuperación de errores

---

**⚡ El script toma ~10-15 segundos en ejecutarse y reinicia el sistema completo de forma confiable.**
