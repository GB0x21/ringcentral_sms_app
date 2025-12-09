#!/bin/bash

# =============================================================================
# AUTO-INICIO DE GUARDIAN
# Se ejecuta automáticamente al iniciar sesión bash
# =============================================================================

GUARDIAN_SCRIPT="/home/ubuntu/ringcentral_sms_app/guardian.sh"
GUARDIAN_PID_FILE="/home/ubuntu/ringcentral_sms_app/guardian.pid"
GUARDIAN_LOG="/home/ubuntu/ringcentral_sms_app/guardian.log"

# Verificar si Guardian ya está corriendo
if [ -f "$GUARDIAN_PID_FILE" ]; then
    GUARDIAN_PID=$(cat "$GUARDIAN_PID_FILE" 2>/dev/null)
    if [ -n "$GUARDIAN_PID" ] && ps -p $GUARDIAN_PID > /dev/null 2>&1; then
        # Guardian ya está corriendo
        exit 0
    fi
fi

# Si llegamos aquí, Guardian no está corriendo - iniciarlo
if [ -f "$GUARDIAN_SCRIPT" ]; then
    nohup bash "$GUARDIAN_SCRIPT" > /dev/null 2>&1 &
    GUARDIAN_PID=$!
    echo $GUARDIAN_PID > "$GUARDIAN_PID_FILE"
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] Guardian auto-iniciado desde .bashrc (PID: $GUARDIAN_PID)" >> "$GUARDIAN_LOG"
fi
