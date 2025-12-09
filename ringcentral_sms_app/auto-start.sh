#!/bin/bash
# AUTO-START: Inicia y mantiene el worker corriendo

LOG="/home/ubuntu/ringcentral_sms_app/auto-start.log"
PROJECT_DIR="/home/ubuntu/ringcentral_sms_app"
PM2_BIN="/home/ubuntu/.npm-global/bin/pm2"
LOCK_FILE="/tmp/auto-start.lock"

# Evitar múltiples ejecuciones
if [ -f "$LOCK_FILE" ]; then
    pid=$(cat "$LOCK_FILE")
    if ps -p "$pid" > /dev/null 2>&1; then
        exit 0
    fi
fi
echo $$ > "$LOCK_FILE"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG"
}

cd "$PROJECT_DIR" || exit 1

# Cargar variables de entorno
if [ -f "$PROJECT_DIR/nextjs_space/.env" ]; then
    export $(grep -v '^#' "$PROJECT_DIR/nextjs_space/.env" | xargs)
fi

log "=== AUTO-START INICIADO ==="

# Verificar si PM2 está corriendo
if ! $PM2_BIN ping > /dev/null 2>&1; then
    log "PM2 no está corriendo, iniciando..."
fi

# Verificar procesos
worker_running=$($PM2_BIN jlist 2>/dev/null | grep -c '"name":"ringcentral-worker"' || echo 0)

if [ "$worker_running" = "0" ]; then
    log "Worker no está corriendo, iniciando procesos..."
    
    # Intentar resurrect primero
    $PM2_BIN resurrect 2>/dev/null
    sleep 2
    
    # Si todavía no está corriendo, iniciarlo manualmente
    worker_running=$($PM2_BIN jlist 2>/dev/null | grep -c '"name":"ringcentral-worker"' || echo 0)
    if [ "$worker_running" = "0" ]; then
        log "Resurrect no funcionó, iniciando manualmente..."
        $PM2_BIN delete all 2>/dev/null
        $PM2_BIN start worker.js --name ringcentral-worker
        $PM2_BIN start monitor-daemon.js --name monitor  
        $PM2_BIN start guardian-pm2.js --name guardian-pm2
        $PM2_BIN save --force
        log "Procesos iniciados manualmente"
    else
        log "Resurrect exitoso"
    fi
else
    log "Worker ya está corriendo"
fi

# Mantener el script corriendo y verificar periódicamente
while true; do
    sleep 60
    
    # Verificar cada minuto
    worker_status=$($PM2_BIN jlist 2>/dev/null | grep -o '"name":"ringcentral-worker".*"status":"[^"]*"' | grep -o '"status":"[^"]*"' | cut -d'"' -f4 || echo "unknown")
    
    if [ "$worker_status" != "online" ]; then
        log "Worker detenido ($worker_status), reiniciando..."
        $PM2_BIN resurrect 2>/dev/null || $PM2_BIN start worker.js --name ringcentral-worker
        $PM2_BIN save --force
    fi
done
