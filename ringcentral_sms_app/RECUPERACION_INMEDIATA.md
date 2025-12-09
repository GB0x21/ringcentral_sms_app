# 🚨 RECUPERACIÓN INMEDIATA DEL SISTEMA

## ⚡ Comando Único de Recuperación

Si el sistema se detiene, ejecuta SOLO ESTE COMANDO:

```bash
ssh ubuntu@txt42.abacusai.app "export PATH=\$PATH:/home/ubuntu/.npm-global/bin && pm2 resurrect && pm2 save"
```

**Eso es todo.** Este comando:
1. Conecta al servidor
2. Resucita todos los procesos guardados
3. Guarda la configuración

---

## 🛡️ Sistema de Protección Cuádruple

El sistema ahora tiene **4 capas de protección**:

| Capa | Nombre | Verificación | Acción |
|------|--------|--------------|--------|
| 1 | **Worker** | - | Procesa mensajes |
| 2 | **Monitor** | 10 min | Reinicia worker si está inactivo |
| 3 | **Guardian PM2** | 15 seg | Reinicia worker inmediatamente |
| 4 | **Immortal Guardian** | 15 seg | Backup de Guardian PM2 |

---

## 📊 Verificar Estado

### Desde tu computadora:
```bash
ssh ubuntu@txt42.abacusai.app "export PATH=\$PATH:/home/ubuntu/.npm-global/bin && pm2 status"
```

### Esperado:
```
│ ringcentral-worker │ online │
│ monitor            │ online │
│ guardian-pm2       │ online │
```

---

## 🔄 Reinicio Completo (si todo falla)

```bash
ssh ubuntu@txt42.abacusai.app << 'EOF'
export PATH=$PATH:/home/ubuntu/.npm-global/bin
cd /home/ubuntu/ringcentral_sms_app
pm2 delete all
pm2 start worker.js --name ringcentral-worker
pm2 start monitor-daemon.js --name monitor
pm2 start guardian-pm2.js --name guardian-pm2
pm2 save
pm2 status
EOF
```

---

## 📱 URLs de Monitoreo

- **App:** https://txt42.abacusai.app
- **Health Check:** https://txt42.abacusai.app/api/health
- **Cron Recovery:** https://txt42.abacusai.app/api/cron-recovery

Configura cron-job.org para llamar `/api/cron-recovery` cada 10 minutos como backup adicional.

---

*Última actualización: 5 de diciembre 2025*
