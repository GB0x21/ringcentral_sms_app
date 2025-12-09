
/**
 * 🔐 AUTHENTICATION MODULE
 * Manejo de autenticación con RingCentral
 */

const { log } = require('./logger');

const AUTH_RETRY_DELAY = 30000; // 30 segundos

let platform = null; // Cachear instancia autenticada
let authFailCount = 0;
let lastAuthAttempt = null;

async function authenticate(rcsdk, forceNew = false, stats = null) {
  try {
    // Si ya tenemos una plataforma autenticada y no se fuerza nueva, reusar
    if (platform && !forceNew) {
      // Verificar si el token sigue válido
      try {
        await platform.get('/restapi/v1.0/account/~/extension/~');
        log('info', 'Reutilizando sesión autenticada');
        authFailCount = 0; // Resetear contador de fallos
        if (stats) stats.authErrors = 0;
        return platform;
      } catch (error) {
        // Token expirado, obtener nuevo
        log('warn', 'Token expirado, reautenticando...');
      }
    }
    
    // Verificar si debemos esperar antes de reintentar
    if (lastAuthAttempt && authFailCount > 0) {
      const timeSinceLastAttempt = Date.now() - lastAuthAttempt;
      if (timeSinceLastAttempt < AUTH_RETRY_DELAY) {
        const waitTime = AUTH_RETRY_DELAY - timeSinceLastAttempt;
        log('warn', 'Esperando antes de reintentar autenticación', {
          waitTime: `${(waitTime / 1000).toFixed(0)}s`,
          failCount: authFailCount
        });
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }
    
    lastAuthAttempt = Date.now();
    
    const newPlatform = rcsdk.platform();
    
    await newPlatform.login({
      jwt: process.env.RINGCENTRAL_JWT_TOKEN
    });
    
    log('info', '✅ Autenticado exitosamente con RingCentral');
    platform = newPlatform;
    authFailCount = 0;
    if (stats) stats.authErrors = 0;
    
    return platform;
  } catch (error) {
    authFailCount++;
    if (stats) stats.authErrors++;
    
    log('error', '❌ Error de autenticación', { 
      error: error.message,
      failCount: authFailCount
    });
    
    if (authFailCount >= 3) {
      log('error', '🚨 Múltiples fallos de autenticación - verificar credenciales', {
        failCount: authFailCount
      });
    }
    
    throw error;
  }
}

function resetAuth() {
  platform = null;
}

function getAuthStats() {
  return { authFailCount, lastAuthAttempt };
}

module.exports = { authenticate, resetAuth, getAuthStats };
