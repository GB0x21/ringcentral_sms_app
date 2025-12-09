
#!/bin/bash

# =============================================================================
# MONITOR DE WORKER 24/7 - Auto-reinicio Automático
# =============================================================================
# Este script detecta cuando el worker se detiene y lo reinicia automáticamente
# Se ejecuta cada minuto vía cron
# =============================================================================

# Configuración
LOG_FILE="/home/ubuntu/ringcentral_sms_app/monitor.log"
WORKER_DIR="/home/ubuntu/ringcentral_sms_app"
MAX_LOG_LINES=1000

# Función de logging con timestamp
log_event() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG_FILE"
}

# Función para limpiar logs antiguos (mantener últimas 1000 líneas)
cleanup_logs() {
    if [ -f "$LOG_FILE" ]; then
        LINE_COUNT=$(wc -l < "$LOG_FILE")
        if [ "$LINE_COUNT" -gt "$MAX_LOG_LINES" ]; then
            tail -n "$MAX_LOG_LINES" "$LOG_FILE" > "${LOG_FILE}.tmp"
            mv "${LOG_FILE}.tmp" "$LOG_FILE"
            log_event "🧹 Logs limpiados (mantenidas últimas $MAX_LOG_LINES líneas)"
        fi
    fi
}

# Agregar PATH para PM2
export PATH=$PATH:/home/ubuntu/.npm-global/bin

# Cambiar al directorio del worker
cd "$WORKER_DIR" || {
    log_event "❌ ERROR: No se pudo acceder al directorio $WORKER_DIR"
    exit 1
}

# Verificar si PM2 está disponible
if ! command -v pm2 &> /dev/null; then
    log_event "❌ ERROR: PM2 no está instalado o no está en el PATH"
    exit 1
fi

# Verificar estado del worker
WORKER_STATUS=$(pm2 jlist 2>/dev/null | grep -c "ringcentral-worker" || echo "0")

if [ "$WORKER_STATUS" -eq "0" ]; then
    # Worker NO está corriendo - REINICIAR
    log_event "⚠️  WORKER DETENIDO DETECTADO - Iniciando reinicio automático..."
    
    # Intentar reiniciar
    if ./worker-control.sh start >> "$LOG_FILE" 2>&1; then
        log_event "✅ Worker reiniciado exitosamente por el monitor"
        
        # Verificar que realmente está corriendo
        sleep 3
        VERIFY_STATUS=$(pm2 jlist 2>/dev/null | grep -c "ringcentral-worker" || echo "0")
        
        if [ "$VERIFY_STATUS" -gt "0" ]; then
            log_event "✅ Verificación OK - Worker online y procesando"
        else
            log_event "❌ ADVERTENCIA: Worker reiniciado pero verificación falló"
        fi
    else
        log_event "❌ ERROR: Falló el reinicio del worker"
    fi
else
    # Worker está corriendo - Todo OK
    # Solo registrar cada 10 minutos para no llenar el log
    CURRENT_MINUTE=$(date +%M)
    if [ "$((10#$CURRENT_MINUTE % 10))" -eq "0" ]; then
        log_event "✅ Worker monitoreado - Estado: ONLINE"
    fi
fi

# Limpiar logs antiguos
cleanup_logs

exit 0
