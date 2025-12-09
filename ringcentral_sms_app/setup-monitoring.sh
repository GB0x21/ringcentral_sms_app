
#!/bin/bash

# =============================================================================
# CONFIGURADOR DE MONITOREO AUTOMÁTICO
# =============================================================================
# Este script configura el monitoreo automático del worker usando cron
# =============================================================================

echo "🔧 Configurando monitoreo automático del worker..."
echo ""

# Hacer ejecutable el script de monitoreo
chmod +x /home/ubuntu/ringcentral_sms_app/monitor-worker.sh

# Crear archivo de log si no existe
touch /home/ubuntu/ringcentral_sms_app/monitor.log

# Verificar si ya existe la entrada en cron
CRON_EXISTS=$(crontab -l 2>/dev/null | grep -c "monitor-worker.sh")

if [ "$CRON_EXISTS" -gt "0" ]; then
    echo "⚠️  Ya existe una entrada de monitoreo en cron"
    echo ""
    echo "Entrada actual:"
    crontab -l | grep "monitor-worker.sh"
    echo ""
    read -p "¿Deseas reemplazarla? (s/n): " REPLACE
    
    if [ "$REPLACE" != "s" ] && [ "$REPLACE" != "S" ]; then
        echo "❌ Cancelado por el usuario"
        exit 0
    fi
    
    # Eliminar entrada anterior
    crontab -l | grep -v "monitor-worker.sh" | crontab -
    echo "🗑️  Entrada anterior eliminada"
fi

# Agregar nueva entrada a cron (ejecutar cada minuto)
(crontab -l 2>/dev/null; echo "* * * * * /home/ubuntu/ringcentral_sms_app/monitor-worker.sh >> /home/ubuntu/ringcentral_sms_app/monitor-cron.log 2>&1") | crontab -

echo "✅ Monitoreo automático configurado exitosamente"
echo ""
echo "📋 Detalles de la configuración:"
echo "   • Frecuencia: Cada 1 minuto"
echo "   • Script: /home/ubuntu/ringcentral_sms_app/monitor-worker.sh"
echo "   • Log monitor: /home/ubuntu/ringcentral_sms_app/monitor.log"
echo "   • Log cron: /home/ubuntu/ringcentral_sms_app/monitor-cron.log"
echo ""
echo "🔍 Ver configuración actual de cron:"
echo "   crontab -l"
echo ""
echo "📊 Ver logs de monitoreo:"
echo "   tail -f /home/ubuntu/ringcentral_sms_app/monitor.log"
echo ""
echo "🛑 Desactivar monitoreo:"
echo "   crontab -l | grep -v 'monitor-worker.sh' | crontab -"
echo ""
echo "✅ ¡Listo! El worker ahora se reiniciará automáticamente si se detiene."
