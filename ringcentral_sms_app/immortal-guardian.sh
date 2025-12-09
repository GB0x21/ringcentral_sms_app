#!/bin/bash
###############################################
# IMMORTAL GUARDIAN - NUNCA MUERE
# Si se detiene, se reinicia a sí mismo
###############################################

export PATH="$PATH:/home/ubuntu/.npm-global/bin:/usr/local/nvm/versions/node/v22.14.0/bin"
export HOME="/home/ubuntu"

WORKER_DIR="/home/ubuntu/ringcentral_sms_app"
NEXTJS_DIR="/home/ubuntu/ringcentral_sms_app/nextjs_space"
LOG_FILE="/home/ubuntu/ringcentral_sms_app/immortal-guardian.log"
PID_FILE="/home/ubuntu/ringcentral_sms_app/immortal-guardian.pid"

# Guardar PID
echo $$ > "$PID_FILE"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG_FILE"
}

cleanup() {
    log "⚠️ Guardian recibió señal de terminación - REINICIANDO..."
    rm -f "$PID_FILE"
    # Reiniciarse a sí mismo
    nohup bash "$0" > /dev/null 2>&1 &
    exit 0
}

trap cleanup SIGTERM SIGINT SIGHUP

# Cargar variables de entorno
set -a
source "$NEXTJS_DIR/.env" 2>/dev/null || true
set +a

ensure_pm2() {
    if ! pgrep -f "PM2" > /dev/null 2>&1; then
        log "🔴 PM2 no está corriendo - iniciando..."
        cd "$WORKER_DIR"
        pm2 resurrect 2>/dev/null || true
        sleep 2
    fi
}

restart_worker() {
    log "🔴 REINICIANDO WORKER..."
    cd "$WORKER_DIR"
    
    pm2 resurrect 2>/dev/null
    sleep 2
    
    local status=$(pm2 jlist 2>/dev/null | grep -o '"name":"ringcentral-worker".*"status":"[^"]*"' | grep -o '"status":"[^"]*"' | head -1)
    
    if [[ "$status" != *"online"* ]]; then
        pm2 delete ringcentral-worker 2>/dev/null || true
        pm2 start worker.js --name ringcentral-worker
        pm2 save --force
    fi
    
    log "✅ Worker reiniciado"
}

check_worker() {
    ensure_pm2
    local status=$(pm2 jlist 2>/dev/null | grep -o '"name":"ringcentral-worker".*"status":"[^"]*"' | grep -o '"status":"[^"]*"' | head -1)
    
    if [[ -z "$status" ]] || [[ "$status" != *"online"* ]]; then
        return 1
    fi
    return 0
}

log "======================================="
log "🛡️ IMMORTAL GUARDIAN INICIADO (PID: $$)"
log "   Verificación cada 15 segundos"
log "   Auto-reinicio si se detiene"
log "======================================="

FAIL_COUNT=0
CHECK_COUNT=0

while true; do
    CHECK_COUNT=$((CHECK_COUNT + 1))
    
    if check_worker; then
        FAIL_COUNT=0
        # Log cada 20 verificaciones (5 minutos)
        if [[ $((CHECK_COUNT % 20)) -eq 0 ]]; then
            log "✅ Sistema operando normalmente"
        fi
    else
        FAIL_COUNT=$((FAIL_COUNT + 1))
        log "⚠️ Worker offline (fallo $FAIL_COUNT/2)"
        
        if [[ $FAIL_COUNT -ge 2 ]]; then
            restart_worker
            FAIL_COUNT=0
        fi
    fi
    
    sleep 15
done
