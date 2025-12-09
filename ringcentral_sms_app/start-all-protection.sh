#!/bin/bash
###############################################
# INICIO DE PROTECCIÓN COMPLETA
# Ejecutar después de cada deployment o reinicio
###############################################

WORKER_DIR="/home/ubuntu/ringcentral_sms_app"
NEXTJS_DIR="/home/ubuntu/ringcentral_sms_app/nextjs_space"
export PATH="$PATH:/home/ubuntu/.npm-global/bin"

# Cargar variables de entorno
set -a
source "$NEXTJS_DIR/.env"
set +a

echo "========================================"
echo "🚀 INICIANDO SISTEMA DE PROTECCIÓN"
echo "========================================"

# 1. Detener procesos anteriores
echo "[1/5] Limpiando procesos anteriores..."
pm2 delete all 2>/dev/null || true
pkill -f guardian-ultra.sh 2>/dev/null || true
sleep 2

# 2. Iniciar worker principal
echo "[2/5] Iniciando worker principal..."
cd "$WORKER_DIR"
pm2 start worker.js --name ringcentral-worker

# 3. Iniciar monitor
echo "[3/5] Iniciando monitor..."
pm2 start monitor-daemon.js --name monitor

# 4. Iniciar guardian ultra en background
echo "[4/5] Iniciando guardian ultra..."
nohup bash guardian-ultra.sh > /dev/null 2>&1 &
echo "   Guardian PID: $!"

# 5. Guardar configuración PM2
echo "[5/5] Guardando configuración..."
pm2 save

echo ""
echo "========================================"
echo "✅ SISTEMA DE PROTECCIÓN ACTIVO"
echo "========================================"
pm2 status

echo ""
echo "📋 Procesos de protección:"
ps aux | grep -E "(pm2|guardian-ultra|worker|monitor)" | grep -v grep | head -10

echo ""
echo "🔒 El sistema ahora tiene triple protección:"
echo "   1. Worker principal (PM2)"
echo "   2. Monitor daemon (PM2)"
echo "   3. Guardian Ultra (verificación cada 30s)"
echo ""
echo "Para verificar estado: pm2 status"
echo "Para ver logs: pm2 logs ringcentral-worker"
