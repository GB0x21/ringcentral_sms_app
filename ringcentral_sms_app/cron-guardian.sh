#!/bin/bash
###############################################
# CRON GUARDIAN - Verificación cada minuto
###############################################

export PATH="$PATH:/home/ubuntu/.npm-global/bin:/usr/local/nvm/versions/node/v22.14.0/bin"
export HOME="/home/ubuntu"

WORKER_DIR="/home/ubuntu/ringcentral_sms_app"
NEXTJS_DIR="/home/ubuntu/ringcentral_sms_app/nextjs_space"
LOG_FILE="/home/ubuntu/ringcentral_sms_app/cron-guardian.log"
LOCK_FILE="/tmp/cron-guardian.lock"

# Evitar ejecuciones simultáneas
if [ -f "$LOCK_FILE" ]; then
    # Si el lock tiene más de 2 minutos, eliminarlo
    if [ $(find "$LOCK_FILE" -mmin +2 2>/dev/null | wc -l) -gt 0 ]; then
        rm -f "$LOCK_FILE"
    else
        exit 0
    fi
fi
touch "$LOCK_FILE"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG_FILE"
}

# Cargar variables de entorno
set -a
source "$NEXTJS_DIR/.env" 2>/dev/null || true
set +a

cd "$WORKER_DIR"

# Verificar si PM2 daemon está corriendo
if ! pgrep -f "PM2" > /dev/null 2>&1; then
    log "🔴 PM2 daemon no está corriendo - resucitando..."
    pm2 resurrect 2>/dev/null
    sleep 3
fi

# Verificar worker
WORKER_STATUS=$(pm2 jlist 2>/dev/null | grep -o '"name":"ringcentral-worker".*"status":"[^"]*"' | grep -o '"status":"[^"]*"' | head -1)

if [[ "$WORKER_STATUS" != *"online"* ]]; then
    log "🔴 Worker OFFLINE - Reiniciando..."
    
    pm2 delete ringcentral-worker 2>/dev/null || true
    pm2 start worker.js --name ringcentral-worker
    pm2 save --force
    
    log "✅ Worker reiniciado por cron-guardian"
else
    # Solo log cada 5 minutos para no llenar el archivo
    MIN=$(date +%M)
    if [ $((MIN % 5)) -eq 0 ]; then
        log "✅ Worker online - funcionando correctamente"
    fi
fi

rm -f "$LOCK_FILE"
