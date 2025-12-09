#!/bin/bash

# =============================================================================
# PM2 WATCHDOG - Auto-recuperación cuando PM2 está vacío
# =============================================================================
# Este script verifica cada 60 segundos si PM2 tiene procesos activos.
# Si PM2 está vacío, ejecuta 'pm2 resurrect' para recargar la configuración.
# Si resurrect falla, ejecuta 'post-checkpoint.sh' para recuperación completa.
# =============================================================================

LOG_FILE="/home/ubuntu/ringcentral_sms_app/pm2-watchdog.log"
PID_FILE="/home/ubuntu/ringcentral_sms_app/pm2-watchdog.pid"
PM2_BIN="/home/ubuntu/.npm-global/bin/pm2"
WORKER_DIR="/home/ubuntu/ringcentral_sms_app"

# Función de logging con timestamp
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG_FILE"
}

# Guardar PID del script
echo $$ > "$PID_FILE"

log "🚀 PM2 Watchdog iniciado (PID: $$)"
log "   • Intervalo de verificación: 60 segundos"
log "   • Log: $LOG_FILE"
log "   • Directorio: $WORKER_DIR"

# Loop infinito
while true; do
    # Verificar si PM2 tiene el worker
    PM2_COUNT=$($PM2_BIN jlist 2>/dev/null | grep -c "ringcentral-worker" || echo "0")
    
    if [ "$PM2_COUNT" -eq "0" ]; then
        log "⚠️  PM2 VACÍO DETECTADO - Worker no encontrado en PM2"
        
        # Intento 1: pm2 resurrect
        log "🔄 Intento 1: Ejecutando 'pm2 resurrect'..."
        RESURRECT_OUTPUT=$($PM2_BIN resurrect 2>&1)
        log "   Output: $RESURRECT_OUTPUT"
        
        # Esperar 5 segundos para que se inicien los procesos
        sleep 5
        
        # Verificar si resurrect funcionó
        PM2_COUNT=$($PM2_BIN jlist 2>/dev/null | grep -c "ringcentral-worker" || echo "0")
        
        if [ "$PM2_COUNT" -gt "0" ]; then
            log "✅ Worker recuperado exitosamente con 'pm2 resurrect'"
            log "   • Procesos activos: $PM2_COUNT"
        else
            # Intento 2: post-checkpoint.sh
            log "❌ 'pm2 resurrect' falló - Worker aún no está activo"
            log "🔄 Intento 2: Ejecutando 'post-checkpoint.sh'..."
            
            cd "$WORKER_DIR" || {
                log "❌ ERROR: No se pudo acceder al directorio $WORKER_DIR"
                sleep 60
                continue
            }
            
            # Ejecutar post-checkpoint.sh y capturar output
            if bash post-checkpoint.sh >> "$LOG_FILE" 2>&1; then
                log "✅ 'post-checkpoint.sh' ejecutado exitosamente"
                
                # Verificar resultado final
                sleep 5
                PM2_COUNT=$($PM2_BIN jlist 2>/dev/null | grep -c "ringcentral-worker" || echo "0")
                
                if [ "$PM2_COUNT" -gt "0" ]; then
                    log "✅ Worker recuperado exitosamente con 'post-checkpoint.sh'"
                    log "   • Procesos activos: $PM2_COUNT"
                else
                    log "❌ CRÍTICO: Worker NO se recuperó después de 'post-checkpoint.sh'"
                    log "   • Se requiere intervención manual"
                fi
            else
                log "❌ ERROR: Falló la ejecución de 'post-checkpoint.sh'"
                log "   • Se requiere intervención manual"
            fi
        fi
    else
        # Worker está activo - log cada 10 minutos para no llenar el archivo
        CURRENT_MINUTE=$(date +%M)
        if [ "$((10#$CURRENT_MINUTE % 10))" -eq "0" ]; then
            # Obtener información del worker
            WORKER_INFO=$($PM2_BIN jlist 2>/dev/null | grep -A 20 "ringcentral-worker" | head -25 || echo "info no disponible")
            log "✅ Sistema operativo - Worker activo (verificación periódica)"
        fi
    fi
    
    # Esperar 60 segundos antes de la próxima verificación
    sleep 60
done
