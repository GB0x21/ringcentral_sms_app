
module.exports = {
  apps: [
    {
      name: 'ringcentral-worker',
      script: './worker.js',
      instances: 1,
      exec_mode: 'fork',
      node_args: '--expose-gc', // 🚀 NUEVO: Habilitar garbage collection manual para mejor memory management
      max_memory_restart: '750M', // 🚀 AUMENTADO: Más memoria para batch processing de 100k+ mensajes
      env: {
        NODE_ENV: 'production',
        PATH: process.env.PATH + ':/home/ubuntu/.npm-global/bin',
        DATABASE_URL: process.env.DATABASE_URL,
        RINGCENTRAL_CLIENT_ID: process.env.RINGCENTRAL_CLIENT_ID,
        RINGCENTRAL_CLIENT_SECRET: process.env.RINGCENTRAL_CLIENT_SECRET,
        RINGCENTRAL_JWT_TOKEN: process.env.RINGCENTRAL_JWT_TOKEN,
        RINGCENTRAL_PHONE_NUMBER: process.env.RINGCENTRAL_PHONE_NUMBER,
        AWS_BUCKET_NAME: process.env.AWS_BUCKET_NAME,
        AWS_FOLDER_PREFIX: process.env.AWS_FOLDER_PREFIX
      },
      error_file: './worker.error.log',
      out_file: './worker.log',
      time: true,
      // 🔥 AUTO-REINICIO AGRESIVO - Garantiza que el worker SIEMPRE se reinicie
      autorestart: true,
      max_restarts: 100, // ✅ Aumentado a 100 (de 10) - permite muchos reinicios
      min_uptime: '10s',
      restart_delay: 3000, // ✅ Reducido a 3s (de 5s) - reinicio más rápido
      exp_backoff_restart_delay: 5000, // ✅ Backoff exponencial - evita reinicio en loop infinito
      listen_timeout: 10000, // ✅ Timeout para considerar el worker como iniciado
      kill_timeout: 5000 // ✅ Timeout para matar el proceso
    },
    {
      name: 'worker-monitor',
      script: './monitor-daemon.js',
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '200M',
      env: {
        NODE_ENV: 'production',
        PATH: process.env.PATH + ':/home/ubuntu/.npm-global/bin'
      },
      error_file: './monitor.error.log',
      out_file: './monitor.log',
      time: true,
      autorestart: true,
      max_restarts: 100, // ✅ Aumentado - el monitor debe ser super resiliente
      min_uptime: '5s',
      restart_delay: 3000
    },
    {
      name: 'system-supervisor',
      script: './supervisor.js',
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '150M',
      env: {
        NODE_ENV: 'production',
        PATH: process.env.PATH + ':/home/ubuntu/.npm-global/bin'
      },
      error_file: './supervisor.error.log',
      out_file: './supervisor.log',
      time: true,
      autorestart: true,
      max_restarts: 1000,
      min_uptime: '10s',
      restart_delay: 5000
    },
    {
      // 🌐 SERVIDOR DE RECUPERACIÓN PARA CRON EXTERNO
      // Este servidor permite que servicios externos (cron-job.org) 
      // verifiquen y recuperen el sistema automáticamente
      name: 'cron-recovery-server',
      script: './cron-recovery-server.js',
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '100M',
      env: {
        NODE_ENV: 'production',
        PATH: process.env.PATH + ':/home/ubuntu/.npm-global/bin'
      },
      error_file: './cron-recovery.error.log',
      out_file: './cron-recovery.log',
      time: true,
      autorestart: true,
      max_restarts: 1000,
      min_uptime: '5s',
      restart_delay: 3000
    }
  ]
};
