#!/bin/bash
# Auto-Recovery Script - Ejecutado por cron cada 5 minutos

export PATH=$PATH:/home/ubuntu/.npm-global/bin
export HOME=/home/ubuntu

cd /home/ubuntu/ringcentral_sms_app

# Cargar variables de entorno
export $(grep -v '^#' nextjs_space/.env | xargs)

# Verificar si hay mensajes pendientes
PENDING=$(node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function check() {
  const count = await prisma.queuedMessage.count({ where: { status: 'pending' } });
  console.log(count);
  await prisma.\$disconnect();
}
check().catch(() => { console.log(0); process.exit(0); });
" 2>/dev/null)

if [ -z "$PENDING" ] || [ "$PENDING" -eq 0 ]; then
  echo "[$(date)] No hay mensajes pendientes, nada que hacer" >> /tmp/auto-recovery.log
  exit 0
fi

# Verificar último mensaje completado
LAST_COMPLETED=$(node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function check() {
  const last = await prisma.queuedMessage.findFirst({
    where: { status: 'completed' },
    orderBy: { processedAt: 'desc' },
    select: { processedAt: true }
  });
  if (last) {
    const diff = Math.floor((Date.now() - new Date(last.processedAt)) / 60000);
    console.log(diff);
  } else {
    console.log(999);
  }
  await prisma.\$disconnect();
}
check().catch(() => { console.log(999); process.exit(0); });
" 2>/dev/null)

# Si pasaron más de 2 minutos sin enviar, reiniciar
if [ "$LAST_COMPLETED" -gt 2 ]; then
  echo "[$(date)] Worker detenido (${LAST_COMPLETED}min). Reiniciando..." >> /tmp/auto-recovery.log
  
  /home/ubuntu/.npm-global/bin/pm2 delete all 2>/dev/null
  /home/ubuntu/.npm-global/bin/pm2 start worker.js --name ringcentral-worker --time
  /home/ubuntu/.npm-global/bin/pm2 save
  
  echo "[$(date)] Worker reiniciado. Pendientes: ${PENDING}" >> /tmp/auto-recovery.log
else
  echo "[$(date)] Worker activo (último: ${LAST_COMPLETED}min). Pendientes: ${PENDING}" >> /tmp/auto-recovery.log
fi
