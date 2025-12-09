
#!/bin/bash

# =============================================================================
# VERIFICADOR DE ESTADO DE MONITOREO
# =============================================================================
# Muestra el estado actual del sistema de monitoreo
# =============================================================================

echo "🔍 ESTADO DEL SISTEMA DE MONITOREO"
echo "=================================="
echo ""

# Verificar si existe el cron job
CRON_EXISTS=$(crontab -l 2>/dev/null | grep -c "monitor-worker.sh")

if [ "$CRON_EXISTS" -gt "0" ]; then
    echo "✅ Monitoreo automático: ACTIVO"
    echo ""
    echo "📋 Configuración de cron:"
    crontab -l | grep "monitor-worker.sh"
else
    echo "❌ Monitoreo automático: NO CONFIGURADO"
    echo ""
    echo "Para activarlo, ejecuta:"
    echo "   ./setup-monitoring.sh"
fi

echo ""
echo "=================================="
echo ""

# Verificar estado del worker
export PATH=$PATH:/home/ubuntu/.npm-global/bin
cd /home/ubuntu/ringcentral_sms_app

echo "🔧 ESTADO DEL WORKER"
echo "=================================="
pm2 status
echo ""

# Mostrar últimas líneas del log de monitoreo
if [ -f "/home/ubuntu/ringcentral_sms_app/monitor.log" ]; then
    echo "📊 ÚLTIMOS EVENTOS DE MONITOREO"
    echo "=================================="
    tail -15 /home/ubuntu/ringcentral_sms_app/monitor.log
else
    echo "⚠️  No hay logs de monitoreo disponibles todavía"
fi

echo ""
echo "=================================="
echo ""

# Mostrar estadísticas de reinicios
if [ -f "/home/ubuntu/ringcentral_sms_app/monitor.log" ]; then
    REINICIO_COUNT=$(grep -c "WORKER DETENIDO DETECTADO" /home/ubuntu/ringcentral_sms_app/monitor.log 2>/dev/null || echo "0")
    SUCCESS_COUNT=$(grep -c "Worker reiniciado exitosamente" /home/ubuntu/ringcentral_sms_app/monitor.log 2>/dev/null || echo "0")
    
    echo "📈 ESTADÍSTICAS DE REINICIOS AUTOMÁTICOS"
    echo "=================================="
    echo "   Total de detecciones: $REINICIO_COUNT"
    echo "   Reinicios exitosos: $SUCCESS_COUNT"
    echo ""
fi

echo "=================================="
echo ""
echo "🔍 Comandos útiles:"
echo "   • Ver logs en vivo: tail -f /home/ubuntu/ringcentral_sms_app/monitor.log"
echo "   • Ver cron activo: crontab -l"
echo "   • Desactivar: crontab -l | grep -v 'monitor-worker.sh' | crontab -"
echo "   • Reactivar: ./setup-monitoring.sh"
