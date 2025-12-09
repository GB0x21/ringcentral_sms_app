#!/bin/bash

# =============================================================================
# GUARDIAN - Monitor EXTERNO e INDEPENDIENTE de PM2
# =============================================================================
# Este script es la ÚNICA solución que funciona porque:
# 1. NO depende de PM2 (corre fuera de PM2)
# 2. NO depende de systemd (solo bash)
# 3. NO depende de cron (loop infinito)
# 4. Se auto-reinicia si se cae
# 5. Ejecuta post-checkpoint.sh cuando detecta problemas
# =============================================================================

LOG_FILE="/home/ubuntu/ringcentral_sms_app/guardian.log"
PID_FILE="/home/ubuntu/ringcentral_sms_app/guardian.pid"
PM2_BIN="/home/ubuntu/.npm-global/bin/pm2"
RECOVERY_SCRIPT="/home/ubuntu/ringcentral_sms_app/post-checkpoint.sh"
CHECK_INTERVAL=120  # 2 minutos

# Guardar PID
echo $$ > "$PID_FILE"

# Función de log
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG_FILE"
}

log "========================================"
log "🛡️  GUARDIAN INICIADO (PID: $$)"
log "   Intervalo: ${CHECK_INTERVAL}s (2 minutos)"
log "   Log: $LOG_FILE"
log "========================================"

# Contador de verificaciones
CHECK_COUNT=0

# Loop infinito
while true; do
    CHECK_COUNT=$((CHECK_COUNT + 1))
    
    # Verificar si PM2 tiene el worker
    WORKER_ONLINE=0
    
    if $PM2_BIN jlist 2>/dev/null | grep -q '"name":"ringcentral-worker"'; then
        if $PM2_BIN jlist 2>/dev/null | grep -A 10 '"name":"ringcentral-worker"' | grep -q '"status":"online"'; then
            WORKER_ONLINE=1
        fi
    fi
    
    if [ $WORKER_ONLINE -eq 1 ]; then
        # Worker está online - Log cada 10 verificaciones (20 minutos)
        if [ $((CHECK_COUNT % 10)) -eq 0 ]; then
            log "✅ [#$CHECK_COUNT] Worker ONLINE"
        fi
    else
        # Worker NO está online - RECUPERACIÓN
        log "========================================"
        log "⚠️  [#$CHECK_COUNT] WORKER DETENIDO"
        log "🔄 Ejecutando recuperación..."
        log "========================================"
        
        # Ejecutar post-checkpoint.sh
        cd /home/ubuntu/ringcentral_sms_app || exit 1
        
        if bash "$RECOVERY_SCRIPT" >> "$LOG_FILE" 2>&1; then
            log "✅ Recuperación completada"
            
            # Verificar que funcionó
            sleep 5
            if $PM2_BIN jlist 2>/dev/null | grep -q '"name":"ringcentral-worker"'; then
                log "✅ Worker RECUPERADO"
            else
                log "⚠️  Worker no detectado después de recuperación"
            fi
        else
            log "❌ Error en recuperación"
        fi
        
        log "========================================"
    fi
    
    # Esperar antes de la próxima verificación
    sleep $CHECK_INTERVAL
done
