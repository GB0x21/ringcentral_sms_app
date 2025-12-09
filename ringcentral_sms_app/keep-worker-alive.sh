#!/bin/bash

# Script para mantener el worker siempre vivo
# Se ejecuta cada minuto via cron

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Configurar PATH para PM2
export PATH="$HOME/.npm-global/bin:$PATH"

# Verificar si PM2 está instalado
if ! command -v pm2 &> /dev/null; then
    echo "[$(date)] ERROR: PM2 no está instalado" >> /tmp/keep-worker-alive.log
    exit 1
fi

# Verificar si los procesos están corriendo
WORKER_STATUS=$(pm2 jlist 2>/dev/null | jq -r '.[] | select(.name=="ringcentral-worker") | .pm2_env.status' || echo "")
MONITOR_STATUS=$(pm2 jlist 2>/dev/null | jq -r '.[] | select(.name=="worker-monitor") | .pm2_env.status' || echo "")

# Si el worker NO está online, iniciarlo
if [ "$WORKER_STATUS" != "online" ]; then
    echo "[$(date)] ⚠️  Worker no está online (status: $WORKER_STATUS). Iniciando..." >> /tmp/keep-worker-alive.log
    pm2 start ecosystem.config.js 2>&1 >> /tmp/keep-worker-alive.log
    pm2 save >> /tmp/keep-worker-alive.log 2>&1
    echo "[$(date)] ✅ Worker iniciado" >> /tmp/keep-worker-alive.log
fi

# Si el monitor NO está online, iniciarlo
if [ "$MONITOR_STATUS" != "online" ]; then
    echo "[$(date)] ⚠️  Monitor no está online (status: $MONITOR_STATUS). Iniciando..." >> /tmp/keep-worker-alive.log
    pm2 start ecosystem.config.js 2>&1 >> /tmp/keep-worker-alive.log
    pm2 save >> /tmp/keep-worker-alive.log 2>&1
    echo "[$(date)] ✅ Monitor iniciado" >> /tmp/keep-worker-alive.log
fi

# Log cada hora (solo el minuto 0)
MINUTE=$(date +%M)
if [ "$MINUTE" = "00" ]; then
    echo "[$(date)] ✅ Worker y Monitor están online" >> /tmp/keep-worker-alive.log
fi
