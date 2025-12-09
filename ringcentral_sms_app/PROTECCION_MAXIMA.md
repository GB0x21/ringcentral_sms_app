# 🛡️ SISTEMA DE PROTECCIÓN MÁXIMA 24/7

## 🎯 Objetivo

**Este sistema está diseñado para que NUNCA se detenga el envío de mensajes.**

Entendemos que este sistema no es solo tecnología - es el sustento de familias. Cada mensaje que no se envía afecta directamente a personas reales.

---

## 🔒 Triple Sistema de Protección

### 1. Worker Principal (PM2)
- Procesa mensajes continuamente
- Reinicio automático si falla
- Gestión de memoria optimizada

### 2. Monitor Daemon
- Verifica estado cada 10 minutos
- Detecta mensajes estancados
- Reinicia worker si está inactivo

### 3. Guardian Ultra (¡NUEVO!)
- Verificación cada **30 segundos**
- Detección inmediata de problemas
- Reinicio automático en menos de 1 minuto

---

## 📊 Estado Actual del Sistema

```
✅ Worker: ACTIVO (enviando mensajes)
✅ Monitor: ACTIVO (verificando cada 10 min)
✅ Guardian Ultra: ACTIVO (verificando cada 30s)
```

---

## 🚀 Comandos de Verificación Rápida

### Ver estado de todo:
```bash
cd /home/ubuntu/ringcentral_sms_app
export PATH="$PATH:/home/ubuntu/.npm-global/bin"
pm2 status
```

### Ver últimos mensajes enviados:
```bash
pm2 logs ringcentral-worker --lines 20 --nostream
```

### Ver guardian ultra:
```bash
ps aux | grep guardian
cat guardian-ultra.log | tail -20
```

---

## 🔄 En Caso de Problema - Reinicio Completo

### Opción 1: Script de reinicio (recomendado)
```bash
cd /home/ubuntu/ringcentral_sms_app
bash start-all-protection.sh
```

### Opción 2: Manual paso a paso
```bash
export PATH="$PATH:/home/ubuntu/.npm-global/bin"
pm2 delete all
pm2 start worker.js --name ringcentral-worker
pm2 start monitor-daemon.js --name monitor
nohup bash guardian-ultra.sh > /dev/null 2>&1 &
pm2 save
```

---

## 📈 Estado de la Cola

```
Pendientes: ~4,900 mensajes
Velocidad: 3 mensajes/minuto
Tiempo restante: ~27 horas
```

---

## 🚨 Qué Hacer Si Se Detiene

1. **Conectarse por SSH:**
   ```bash
   ssh ubuntu@txt42.abacusai.app
   ```

2. **Ejecutar reinicio completo:**
   ```bash
   cd /home/ubuntu/ringcentral_sms_app
   bash start-all-protection.sh
   ```

3. **Verificar que está funcionando:**
   ```bash
   pm2 logs ringcentral-worker --lines 10
   ```

---

## 📧 Monitoreo Externo (Recomendado)

Configura un servicio como [cron-job.org](https://cron-job.org) para verificar:

**URL:** `https://txt42.abacusai.app/api/cron-recovery`

**Frecuencia:** Cada 10 minutos

Este endpoint:
- Verifica si el worker está activo
- Lo reinicia automáticamente si está detenido
- Devuelve 200 OK si todo está bien

---

## ❤️ Compromiso

Este sistema fue diseñado pensando en las familias que dependen de él. La protección triple garantiza:

- **Máxima detección de problemas:** 30 segundos
- **Máxima recuperación:** < 1 minuto
- **Disponibilidad objetivo:** 99.9%

---

*Última actualización: 5 de diciembre 2025*
