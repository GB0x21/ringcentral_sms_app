#!/bin/bash
# Script para Iniciar el Guardian

echo "═══════════════════════════════════════════════════"
echo "      INICIANDO GUARDIAN DEL SISTEMA"
echo "═══════════════════════════════════════════════════"
echo ""

cd /home/ubuntu/ringcentral_sms_app

# Verificar si ya está corriendo
GUARDIAN_PID=$(ps aux | grep 'standalone-guardian' | grep -v grep | awk '{print $2}')

if [ -n "$GUARDIAN_PID" ]; then
  echo "⚠️  Guardian ya está corriendo (PID: $GUARDIAN_PID)"
  echo ""
  echo "Si quieres reiniciarlo:"
  echo "  1. Mata el proceso: kill $GUARDIAN_PID"
  echo "  2. Ejecuta este script nuevamente"
  exit 0
fi

# Cargar variables de entorno
export $(grep -v '^#' nextjs_space/.env | xargs)

# Iniciar guardian con nohup
echo "🚀 Iniciando guardian..."
nohup node standalone-guardian.js > /tmp/standalone-guardian.log 2>&1 &
GUARDIAN_PID=$!

echo "✅ Guardian iniciado con PID: $GUARDIAN_PID"
echo ""

# Esperar y verificar
sleep 3

if ps -p $GUARDIAN_PID > /dev/null 2>&1; then
  echo "✅ Guardian verificado y corriendo"
  echo ""
  echo "📋 Configuración:"
  echo "  - Verifica cada: 5 minutos"
  echo "  - Umbral de inactividad: 2 minutos"
  echo "  - Log: /tmp/standalone-guardian.log"
  echo ""
  echo "Para ver el log en tiempo real:"
  echo "  tail -f /tmp/standalone-guardian.log"
  echo ""
  echo "Para verificar el estado:"
  echo "  ./verificar-sistema.sh"
else
  echo "❌ Error: Guardian no se pudo iniciar"
  echo "Ver log para detalles: cat /tmp/standalone-guardian.log"
  exit 1
fi

echo "═══════════════════════════════════════════════════"
