#!/bin/bash

# Script de control para el worker de RingCentral con monitoreo automático
# Uso: ./worker-control.sh [start|stop|restart|status|logs|follow|errors|monit|monitor]

# Agregar PATH para PM2
export PATH=$PATH:/home/ubuntu/.npm-global/bin

case "$1" in
  start)
    echo "🚀 Iniciando worker 24/7 con PM2..."
    pm2 start ecosystem.config.js --only ringcentral-worker
    pm2 save
    echo "✅ Worker iniciado"
    echo "📋 Ver logs: ./worker-control.sh logs"
    echo "📊 Ver estado: ./worker-control.sh status"
    ;;
  
  stop)
    echo "🛑 Deteniendo worker..."
    pm2 stop ringcentral-worker
    echo "✅ Worker detenido"
    ;;
  
  restart)
    echo "🔄 Reiniciando worker..."
    pm2 restart ringcentral-worker
    echo "✅ Worker reiniciado"
    ;;
  
  status)
    echo "📊 Estado del sistema:"
    pm2 status
    ;;
  
  logs)
    echo "📋 Últimos logs del worker:"
    pm2 logs ringcentral-worker --lines 50 --nostream
    ;;
  
  follow)
    echo "📋 Siguiendo logs en tiempo real (Ctrl+C para salir):"
    pm2 logs ringcentral-worker
    ;;
  
  errors)
    echo "❌ Últimos errores del worker:"
    tail -100 worker.error.log
    ;;
  
  monit)
    echo "📊 Monitor en tiempo real del sistema:"
    pm2 monit
    ;;
  
  monitor)
    case "$2" in
      start)
        echo "🔍 Iniciando monitor automático..."
        pm2 start ecosystem.config.js --only worker-monitor
        pm2 save
        echo "✅ Monitor automático iniciado"
        echo "   • El monitor verificará el worker cada 60 segundos"
        echo "   • Si detecta que está detenido, lo reiniciará automáticamente"
        echo "   • Ver logs del monitor: ./worker-control.sh monitor logs"
        ;;
      
      stop)
        echo "🛑 Deteniendo monitor automático..."
        pm2 stop worker-monitor
        echo "✅ Monitor detenido"
        ;;
      
      restart)
        echo "🔄 Reiniciando monitor..."
        pm2 restart worker-monitor
        echo "✅ Monitor reiniciado"
        ;;
      
      status)
        echo "📊 Estado del monitor:"
        pm2 status worker-monitor
        ;;
      
      logs)
        echo "📋 Logs del monitor:"
        pm2 logs worker-monitor --lines 50 --nostream
        ;;
      
      follow)
        echo "📋 Siguiendo logs del monitor en tiempo real (Ctrl+C para salir):"
        pm2 logs worker-monitor
        ;;
      
      stats)
        if [ -f "monitor.log" ]; then
          echo "📈 Estadísticas del monitor:"
          echo "   • Detecciones de worker detenido: $(grep -c 'WORKER DETENIDO DETECTADO' monitor.log)"
          echo "   • Reinicios exitosos: $(grep -c 'Worker reiniciado exitosamente' monitor.log)"
          echo "   • Verificaciones OK: $(grep -c 'Verificación OK' monitor.log)"
          echo ""
          echo "📋 Últimos eventos:"
          tail -15 monitor.log
        else
          echo "⚠️  No hay logs del monitor disponibles"
        fi
        ;;
      
      *)
        echo "Uso: ./worker-control.sh monitor [comando]"
        echo ""
        echo "Comandos del monitor:"
        echo "  start   - Iniciar monitor automático"
        echo "  stop    - Detener monitor"
        echo "  restart - Reiniciar monitor"
        echo "  status  - Ver estado del monitor"
        echo "  logs    - Ver logs del monitor"
        echo "  follow  - Seguir logs en tiempo real"
        echo "  stats   - Ver estadísticas de reinicios"
        exit 1
        ;;
    esac
    ;;
  
  startup)
    echo "⚙️  Configurando inicio automático del sistema completo..."
    pm2 startup
    pm2 save
    ;;
  
  save)
    echo "💾 Guardando configuración actual..."
    pm2 save
    echo "✅ Configuración guardada"
    ;;
  
  full-start)
    echo "🚀 Iniciando sistema completo (Worker + Monitor)..."
    pm2 start ecosystem.config.js
    pm2 save
    echo "✅ Sistema completo iniciado"
    echo "   • Worker: ringcentral-worker"
    echo "   • Monitor: worker-monitor"
    echo ""
    echo "📊 Ver estado: ./worker-control.sh status"
    ;;
  
  full-stop)
    echo "🛑 Deteniendo sistema completo..."
    pm2 stop all
    echo "✅ Sistema detenido"
    ;;
  
  full-restart)
    echo "🔄 Reiniciando sistema completo..."
    pm2 restart all
    echo "✅ Sistema reiniciado"
    ;;
  
  *)
    echo "🔧 Sistema de Control del Worker RingCentral"
    echo "============================================="
    echo ""
    echo "Uso: ./worker-control.sh [comando]"
    echo ""
    echo "📦 Comandos del Worker:"
    echo "  start         - Iniciar el worker"
    echo "  stop          - Detener el worker"
    echo "  restart       - Reiniciar el worker"
    echo "  status        - Ver estado del sistema"
    echo "  logs          - Ver últimos logs"
    echo "  follow        - Seguir logs en tiempo real"
    echo "  errors        - Ver errores recientes"
    echo "  monit         - Monitor en tiempo real"
    echo ""
    echo "🔍 Comandos del Monitor Automático:"
    echo "  monitor start   - Iniciar monitor de auto-reinicio"
    echo "  monitor stop    - Detener monitor"
    echo "  monitor status  - Ver estado del monitor"
    echo "  monitor logs    - Ver logs del monitor"
    echo "  monitor stats   - Ver estadísticas de reinicios"
    echo ""
    echo "🎯 Comandos del Sistema Completo:"
    echo "  full-start    - Iniciar worker + monitor"
    echo "  full-stop     - Detener todo"
    echo "  full-restart  - Reiniciar todo"
    echo ""
    echo "⚙️  Otros:"
    echo "  startup       - Configurar inicio automático"
    echo "  save          - Guardar configuración PM2"
    echo ""
    echo "💡 Tip: Usa 'full-start' para iniciar el sistema completo con auto-reinicio"
    exit 1
    ;;
esac
