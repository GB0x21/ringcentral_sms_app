#!/bin/bash
###############################################
# GUARDIAN SYSTEMD - PROTECCIÓN MÁXIMA
# Se ejecuta como servicio del sistema
# NUNCA SE DETIENE
###############################################

export PATH="$PATH:/home/ubuntu/.npm-global/bin:/usr/local/nvm/versions/node/v22.14.0/bin"
export HOME="/home/ubuntu"

WORKER_DIR="/home/ubuntu/ringcentral_sms_app"
NEXTJS_DIR="/home/ubuntu/ringcentral_sms_app/nextjs_space"
LOG_FILE="/home/ubuntu/ringcentral_sms_app/guardian-systemd.log"

# Cargar variables de entorno
set -a
source "$NEXTJS_DIR/.env" 2>/dev/null || true
set +a

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG_FILE"
}

ensure_pm2_running() {
    if ! pgrep -f "PM2" > /dev/null 2>&1; then
        log "🔴 PM2 daemon no está corriendo - iniciando..."
        pm2 resurrect 2>/dev/null || true
        sleep 2
    fi
}

restart_worker() {
    log "🔴 REINICIANDO WORKER..."
    
    cd "$WORKER_DIR"
    
    # Intentar resurrect primero
    pm2 resurrect 2>/dev/null
    
    # Verificar si el worker está ahora
    sleep 2
    local status=$(pm2 jlist 2>/dev/null | grep -o '"name":"ringcentral-worker".*"status":"[^"]*"' | grep -o '"status":"[^"]*"' | head -1)
    
    if [[ "$status" != *"online"* ]]; then
        log "⚠️ Resurrect falló, iniciando manualmente..."
        pm2 delete ringcentral-worker 2>/dev/null || true
        pm2 start worker.js --name ringcentral-worker
        pm2 save --force
    fi
    
    log "✅ Worker reiniciado"
}

check_worker() {
    ensure_pm2_running
    
    local status=$(pm2 jlist 2>/dev/null | grep -o '"name":"ringcentral-worker".*"status":"[^"]*"' | grep -o '"status":"[^"]*"' | head -1)
    
    if [[ -z "$status" ]] || [[ "$status" != *"online"* ]]; then
        return 1
    fi
    return 0
}

log "======================================="
log "🛡️ GUARDIAN SYSTEMD INICIADO"
log "   Verificación cada 20 segundos"
log "   Protección nivel sistema"
log "======================================="

FAIL_COUNT=0

while true; do
    if check_worker; then
        FAIL_COUNT=0
    else
        FAIL_COUNT=$((FAIL_COUNT + 1))
        log "⚠️ Worker offline ($FAIL_COUNT/2)"
        
        if [[ $FAIL_COUNT -ge 2 ]]; then
            restart_worker
            FAIL_COUNT=0
        fi
    fi
    
    sleep 20
done
