#!/bin/bash
# Script de Verificación Rápida del Sistema

echo "═══════════════════════════════════════════════════"
echo "      VERIFICACIÓN DEL SISTEMA SMS"
echo "═══════════════════════════════════════════════════"
echo ""

# Verificar Guardian
echo "[1/3] Verificando Guardian..."
GUARDIAN_PID=$(ps aux | grep 'standalone-guardian' | grep -v grep | awk '{print $2}')

if [ -z "$GUARDIAN_PID" ]; then
  echo "  ❌ Guardian NO está corriendo"
  echo "  💡 Ejecuta: ./iniciar-guardian.sh"
  GUARDIAN_OK=false
else
  echo "  ✅ Guardian activo (PID: $GUARDIAN_PID)"
  GUARDIAN_OK=true
fi

echo ""

# Verificar Worker
echo "[2/3] Verificando Worker..."
export PATH=$PATH:/home/ubuntu/.npm-global/bin
WORKER_STATUS=$(/home/ubuntu/.npm-global/bin/pm2 jlist 2>/dev/null | grep -o '"status":"[^"]*"' | head -1 | cut -d'"' -f4)

if [ "$WORKER_STATUS" = "online" ]; then
  echo "  ✅ Worker activo y procesando"
  WORKER_OK=true
elif [ -n "$WORKER_STATUS" ]; then
  echo "  ⚠️  Worker en estado: $WORKER_STATUS"
  WORKER_OK=false
else
  echo "  ❌ Worker NO encontrado"
  WORKER_OK=false
fi

echo ""

# Verificar actividad reciente
echo "[3/3] Verificando actividad de mensajes..."
cd /home/ubuntu/ringcentral_sms_app/nextjs_space
export $(grep -v '^#' .env | xargs)

ACTIVITY=$(node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function check() {
  const last = await prisma.queuedMessage.findFirst({
    where: { status: 'completed' },
    orderBy: { processedAt: 'desc' },
    select: { processedAt: true }
  });
  const pending = await prisma.queuedMessage.count({ where: { status: 'pending' } });
  if (last) {
    const min = Math.floor((Date.now() - new Date(last.processedAt)) / 60000);
    console.log(min + '|' + pending);
  } else {
    console.log('999|' + pending);
  }
  await prisma.\$disconnect();
}
check().catch(() => console.log('error|0'));
" 2>/dev/null)

MINUTES=$(echo $ACTIVITY | cut -d'|' -f1)
PENDING=$(echo $ACTIVITY | cut -d'|' -f2)

if [ "$MINUTES" = "error" ]; then
  echo "  ❌ Error consultando base de datos"
  ACTIVITY_OK=false
elif [ "$MINUTES" -lt 3 ]; then
  echo "  ✅ Último mensaje enviado hace $MINUTES minutos"
  echo "  📊 Mensajes pendientes: $PENDING"
  ACTIVITY_OK=true
else
  echo "  ⚠️  Último mensaje hace $MINUTES minutos"
  echo "  📊 Mensajes pendientes: $PENDING"
  if [ "$PENDING" -gt 0 ]; then
    echo "  💡 El guardian reiniciará el worker en el próximo check"
  fi
  ACTIVITY_OK=false
fi

echo ""
echo "═══════════════════════════════════════════════════"

# Resumen final
if [ "$GUARDIAN_OK" = true ] && [ "$WORKER_OK" = true ] && [ "$ACTIVITY_OK" = true ]; then
  echo "  ✅ SISTEMA COMPLETAMENTE OPERATIVO"
elif [ "$GUARDIAN_OK" = true ]; then
  echo "  ⚠️  Sistema en recuperación automática"
  echo "  💡 El guardian se encargará de reiniciar el worker"
else
  echo "  ❌ ACCIÓN REQUERIDA: Guardian no está corriendo"
  echo "  💡 Ejecuta: ./iniciar-guardian.sh"
fi

echo "═══════════════════════════════════════════════════"
echo ""

# Logs recientes
if [ "$GUARDIAN_OK" = true ]; then
  echo "📋 Últimos eventos del Guardian:"
  tail -5 /tmp/standalone-guardian.log
fi
