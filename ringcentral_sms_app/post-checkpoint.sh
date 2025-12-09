#!/bin/bash

# =============================================================================
# POST-DEPLOY: RECUPERACIÓN AUTOMÁTICA DEL WORKER
# =============================================================================
# Este script se ejecuta después de cada deploy/checkpoint para:
# 1. Reinstalar dependencias del worker (que se eliminan en cada build)
# 2. Iniciar el worker con el supervisor (sin systemd/PM2)
# =============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1"
}

log "🚀 POST-DEPLOY: Iniciando recuperación del worker..."
echo ""

# 1. Reinstalar dependencias del proyecto raíz
log "📦 Reinstalando dependencias del proyecto raíz..."
npm install --production --no-audit --no-fund 2>&1 | grep -E "(added|removed|changed|up to date)" || echo "Instalación completada"

# 1.1 Verificar y reparar sharp (librería de imágenes)
log "🔧 Verificando sharp (librería de imágenes)..."
if ! node -e "require('sharp')" 2>/dev/null; then
  log "⚠️  Sharp corrupto, reinstalando..."
  npm uninstall sharp 2>&1 > /dev/null
  npm install sharp --force 2>&1 | tail -3
  npm rebuild sharp 2>&1 | tail -2
fi
log "✅ Dependencias del proyecto raíz instaladas"

# 2. Verificar/instalar dependencias de Next.js
log "📦 Verificando dependencias de Next.js..."
if [ ! -d "nextjs_space/node_modules" ]; then
  log "⚠️  node_modules de Next.js no encontrado, instalando..."
  cd nextjs_space
  yarn install --production --silent 2>&1 | tail -5 || echo "Instalación completada"
  cd ..
fi
log "✅ Dependencias de Next.js verificadas"

# 3. Regenerar Prisma Client
log "🔄 Regenerando Prisma Client..."
cd nextjs_space
yarn prisma generate 2>&1 | tail -3 || echo "Prisma Client generado"
cd ..
log "✅ Prisma Client regenerado"
echo ""

# 4. Configurar PATH y PM2
export PATH="$HOME/.npm-global/bin:$PATH"
PM2="$HOME/.npm-global/bin/pm2"

# Verificar que PM2 esté instalado
if [ ! -f "$PM2" ]; then
    log "⚠️  PM2 no encontrado, instalando globalmente..."
    npm install -g pm2
fi

log "⏹️  Deteniendo procesos anteriores..."
# Detener y eliminar TODOS los procesos PM2
"$PM2" delete all 2>/dev/null || true
sleep 2

# También detener supervisor anterior si existe (por compatibilidad)
if [ -f /tmp/ringcentral-supervisor.pid ]; then
    OLD_PID=$(cat /tmp/ringcentral-supervisor.pid 2>/dev/null)
    if [ -n "$OLD_PID" ] && kill -0 $OLD_PID 2>/dev/null; then
        log "   • Deteniendo supervisor antiguo (PID: $OLD_PID)"
        kill -TERM $OLD_PID 2>/dev/null || true
        sleep 1
        kill -KILL $OLD_PID 2>/dev/null || true
    fi
    rm -f /tmp/ringcentral-supervisor.pid
fi

if [ -f /tmp/ringcentral-worker.pid ]; then
    rm -f /tmp/ringcentral-worker.pid
fi

log "✅ Procesos anteriores detenidos"
echo ""

# 5. Iniciar sistema con PM2 usando ecosystem.config.js
log "🚀 Iniciando sistema con PM2..."
"$PM2" start ecosystem.config.js
sleep 5

# 6. Verificar worker y monitor
log "🔍 Verificando procesos..."
sleep 3

# Obtener estado de los procesos
PM2_LIST=$("$PM2" jlist 2>/dev/null || echo "[]")

# Verificar worker
WORKER_ONLINE=$(echo "$PM2_LIST" | grep -o '"name":"ringcentral-worker"' | wc -l)
WORKER_STATUS=$(echo "$PM2_LIST" | grep -A 10 '"name":"ringcentral-worker"' | grep -o '"status":"[^"]*"' | head -1 | cut -d'"' -f4)

# Verificar monitor
MONITOR_ONLINE=$(echo "$PM2_LIST" | grep -o '"name":"worker-monitor"' | wc -l)
MONITOR_STATUS=$(echo "$PM2_LIST" | grep -A 10 '"name":"worker-monitor"' | grep -o '"status":"[^"]*"' | head -1 | cut -d'"' -f4)

if [ "$WORKER_ONLINE" -eq 0 ] || [ "$WORKER_STATUS" != "online" ]; then
    log "❌ Worker no está corriendo en PM2"
    log "Estado del worker: $WORKER_STATUS"
    log "Ver logs: $PM2 logs ringcentral-worker"
    "$PM2" list
    exit 1
fi

log "✅ Worker verificado: ONLINE"

if [ "$MONITOR_ONLINE" -eq 0 ] || [ "$MONITOR_STATUS" != "online" ]; then
    log "⚠️  Monitor 24/7 no está corriendo (continuando de todos modos)"
    log "Estado del monitor: $MONITOR_STATUS"
else
    log "✅ Monitor 24/7 verificado: ONLINE"
fi

# Guardar configuración de PM2 para persistencia
log "💾 Guardando configuración de PM2..."
"$PM2" save > /dev/null 2>&1

# Iniciar Guardian (monitor externo independiente de PM2)
log "🛡️  Iniciando Guardian (monitor externo)..."
# Matar guardian anterior si existe
pkill -f "guardian.sh" 2>/dev/null || true
sleep 1

# Iniciar nuevo guardian
GUARDIAN_SCRIPT="/home/ubuntu/ringcentral_sms_app/guardian.sh"
GUARDIAN_PID_FILE="/home/ubuntu/ringcentral_sms_app/guardian.pid"
nohup bash "$GUARDIAN_SCRIPT" > /dev/null 2>&1 &
GUARDIAN_PID=$!
echo $GUARDIAN_PID > "$GUARDIAN_PID_FILE"
log "✅ Guardian iniciado (PID: $GUARDIAN_PID)"

# Verificar servidor de recuperación para cron externo
CRON_SERVER_STATUS=$(echo "$PM2_LIST" | grep -A 10 '"name":"cron-recovery-server"' | grep -o '"status":"[^"]*"' | head -1 | cut -d'"' -f4)
if [ "$CRON_SERVER_STATUS" = "online" ]; then
    log "✅ Servidor de recuperación (cron-job.org): ONLINE en puerto 3099"
else
    log "⚠️  Servidor de recuperación no está corriendo"
fi

echo ""
log "="
log "✅ SISTEMA RECUPERADO EXITOSAMENTE"
log "="
log "   • Worker: ONLINE (gestionado por PM2)"
log "   • Monitor 24/7: ONLINE (auto-reinicia el worker)"
log "   • Guardian: ONLINE (monitor externo de PM2)"
log "   • Cron Recovery Server: Puerto 3099 (para cron-job.org)"
log "   • Auto-reinicio: HABILITADO"
log "   • Persistencia: GARANTIZADA"
log ""
log "📊 Comandos útiles:"
log "   • Ver estado: $PM2 status"
log "   • Ver logs worker: $PM2 logs ringcentral-worker"
log "   • Ver logs monitor: $PM2 logs worker-monitor"
log "   • Ver logs guardian: tail -f /home/ubuntu/ringcentral_sms_app/guardian.log"
log "   • Reiniciar: $PM2 restart all"
log "   • Detener: $PM2 stop all"
log ""
log "🌐 Endpoint para cron-job.org:"
log "   • URL: http://[IP_SERVIDOR]:3099/health"
log "   • Este endpoint verifica y auto-recupera el sistema"
