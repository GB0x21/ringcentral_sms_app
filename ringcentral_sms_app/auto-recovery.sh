#!/bin/bash

# =============================================================================
# AUTO-RECOVERY SCRIPT - Verificación y Recuperación Automática del Worker
# =============================================================================
# Este script verifica si el worker está corriendo.
# Si NO está corriendo, ejecuta post-checkpoint.sh automáticamente.
# Diseñado para ejecutarse via CRON cada 5 minutos.
# =============================================================================

LOG_FILE="/home/ubuntu/ringcentral_sms_app/auto-recovery.log"
PM2_BIN="/home/ubuntu/.npm-global/bin/pm2"
WORKER_DIR="/home/ubuntu/ringcentral_sms_app"
RECOVERY_SCRIPT="$WORKER_DIR/post-checkpoint.sh"

# Función de logging con timestamp
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG_FILE"
}

# Función para verificar si el worker está corriendo
check_worker() {
    # Verificar si PM2 tiene el proceso ringcentral-worker
    if $PM2_BIN jlist 2>/dev/null | grep -q '"name":"ringcentral-worker"'; then
        # Verificar que el proceso esté realmente online
        if $PM2_BIN jlist 2>/dev/null | grep -A 10 '"name":"ringcentral-worker"' | grep -q '"status":"online"'; then
            return 0  # Worker está corriendo
        fi
    fi
    return 1  # Worker NO está corriendo
}

# Función para ejecutar recuperación
execute_recovery() {
    log "=================================================================="
    log "⚠️  WORKER NO DETECTADO - Iniciando recuperación automática..."
    log "=================================================================="
    
    # Ejecutar post-checkpoint.sh
    cd "$WORKER_DIR" || {
        log "❌ ERROR: No se pudo acceder al directorio $WORKER_DIR"
        return 1
    }
    
    log "🔄 Ejecutando: bash $RECOVERY_SCRIPT"
    
    # Ejecutar el script y capturar el resultado
    if bash "$RECOVERY_SCRIPT" >> "$LOG_FILE" 2>&1; then
        log "✅ Recuperación completada exitosamente"
        
        # Esperar 5 segundos y verificar
        sleep 5
        
        if check_worker; then
            log "✅ VERIFICADO: Worker está corriendo correctamente"
            log "=================================================================="
            return 0
        else
            log "❌ ADVERTENCIA: Worker no se detectó después de la recuperación"
            log "   Se intentará nuevamente en la próxima ejecución de CRON"
            log "=================================================================="
            return 1
        fi
    else
        log "❌ ERROR: Fallo en la ejecución de $RECOVERY_SCRIPT"
        log "=================================================================="
        return 1
    fi
}

# =============================================================================
# FLUJO PRINCIPAL
# =============================================================================

# Verificar si el worker está corriendo
if check_worker; then
    # Worker está corriendo - Todo OK
    # Log cada 30 minutos para no llenar el archivo (6 ejecuciones de cron)
    CURRENT_MINUTE=$(date +%M)
    if [ "$((10#$CURRENT_MINUTE % 30))" -eq "0" ]; then
        WORKER_INFO=$($PM2_BIN jlist 2>/dev/null | grep -A 20 '"name":"ringcentral-worker"' | head -25)
        log "✅ Sistema operativo - Worker activo"
    fi
    exit 0
else
    # Worker NO está corriendo - Ejecutar recuperación
    execute_recovery
    exit $?
fi
