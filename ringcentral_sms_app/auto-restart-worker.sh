
#!/bin/bash

# Script para auto-reiniciar el worker después de builds/checkpoints
# Este script se ejecuta automáticamente después de cada build

echo "🔄 Auto-restart worker iniciado..."

# Esperar 3 segundos para que PM2 se estabilice
sleep 3

# Definir PATH para PM2
export PATH=$PATH:/home/ubuntu/.npm-global/bin

# Ir al directorio del proyecto
cd /home/ubuntu/ringcentral_sms_app

# Verificar si el worker está corriendo
WORKER_STATUS=$(pm2 jlist | grep -c "ringcentral-worker")

if [ "$WORKER_STATUS" -eq "0" ]; then
    echo "⚠️  Worker no está corriendo, iniciando..."
    ./worker-control.sh start
    echo "✅ Worker reiniciado exitosamente"
else
    echo "✅ Worker ya está corriendo"
fi

# Guardar estado de PM2
pm2 save

echo "✅ Auto-restart completado"
