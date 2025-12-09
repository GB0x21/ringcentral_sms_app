#!/bin/bash
###############################################
# GUARDIAN ULTRA - PROTECCIÓN MÁXIMA 24/7
# Este script NUNCA debe detenerse
# Verifica el worker cada 30 segundos
###############################################

LOG_FILE="/home/ubuntu/ringcentral_sms_app/guardian-ultra.log"
WORKER_DIR="/home/ubuntu/ringcentral_sms_app"
NEXTJS_DIR="/home/ubuntu/ringcentral_sms_app/nextjs_space"
export PATH="$PATH:/home/ubuntu/.npm-global/bin"

# Cargar variables de entorno
set -a
source "$NEXTJS_DIR/.env"
set +a

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG_FILE"
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1"
}

restart_worker() {
    log "🔴 ALERTA: Worker detenido - Reiniciando inmediatamente..."
    
    # Matar cualquier proceso zombie
    pm2 delete ringcentral-worker 2>/dev/null || true
    
    # Esperar 2 segundos
    sleep 2
    
    # Reiniciar
    cd "$WORKER_DIR"
    pm2 start worker.js --name ringcentral-worker
    pm2 save
    
    log "✅ Worker reiniciado"
}

check_worker() {
    # Verificar si PM2 está corriendo el worker
    local status=$(pm2 jlist 2>/dev/null | grep -o '"name":"ringcentral-worker".*"status":"[^"]*"' | grep -o '"status":"[^"]*"' | head -1)
    
    if [[ -z "$status" ]]; then
        log "⚠️ Worker no encontrado en PM2"
        return 1
    fi
    
    if [[ "$status" == *"online"* ]]; then
        return 0
    else
        log "⚠️ Worker status: $status"
        return 1
    fi
}

check_queue_progress() {
    # Verificar si hay mensajes pendientes y si se están procesando
    local pending=$(cd "$NEXTJS_DIR" && node -e "
        const { PrismaClient } = require('@prisma/client');
        const prisma = new PrismaClient();
        prisma.queuedMessage.count({ where: { status: 'pending' } })
            .then(c => { console.log(c); prisma.\$disconnect(); })
            .catch(() => { console.log('error'); process.exit(1); });
    " 2>/dev/null)
    
    echo "$pending"
}

log "======================================="
log "🛡️ GUARDIAN ULTRA INICIADO"
log "   Verificación cada 30 segundos"
log "   Protección máxima 24/7"
log "======================================="

# Contador de verificaciones consecutivas fallidas
FAIL_COUNT=0
MAX_FAILS=2

while true; do
    if check_worker; then
        # Worker está online
        FAIL_COUNT=0
        
        # Verificar actividad (cada 5 ciclos = 2.5 minutos)
        if (( RANDOM % 5 == 0 )); then
            pending=$(check_queue_progress)
            if [[ "$pending" != "error" && "$pending" -gt 0 ]]; then
                log "📊 Cola: $pending mensajes pendientes - Worker activo"
            fi
        fi
    else
        FAIL_COUNT=$((FAIL_COUNT + 1))
        log "⚠️ Verificación fallida ($FAIL_COUNT/$MAX_FAILS)"
        
        if [[ $FAIL_COUNT -ge $MAX_FAILS ]]; then
            restart_worker
            FAIL_COUNT=0
            sleep 5  # Dar tiempo al worker para iniciar
        fi
    fi
    
    sleep 30
done
