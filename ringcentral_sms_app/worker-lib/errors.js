
/**
 * ⚠️ ERROR CLASSIFICATION MODULE
 * Clasifica errores para determinar si son temporales y reintentables
 */

function classifyError(error) {
  const message = error.message?.toLowerCase() || '';
  const stack = error.stack?.toLowerCase() || '';
  
  // Errores de autenticación
  if (message.includes('auth') || message.includes('token') || message.includes('oauth') || 
      message.includes('unauthorized') || message.includes('401')) {
    return { type: 'auth', temporary: false, retryable: true };
  }
  
  // Errores de red (temporales)
  if (message.includes('network') || message.includes('timeout') || message.includes('econnrefused') ||
      message.includes('enotfound') || message.includes('socket') || message.includes('503') ||
      message.includes('502') || message.includes('504')) {
    return { type: 'network', temporary: true, retryable: true };
  }
  
  // Rate limit exceeded
  if (message.includes('rate limit') || message.includes('429') || message.includes('too many requests')) {
    return { type: 'rateLimit', temporary: true, retryable: true };
  }
  
  // Errores de imagen
  if (message.includes('image') || message.includes('sharp') || message.includes('compress') ||
      stack.includes('sharp')) {
    return { type: 'image', temporary: false, retryable: false };
  }
  
  // Número inválido
  if (message.includes('invalid') && message.includes('phone') || message.includes('recipient')) {
    return { type: 'invalidNumber', temporary: false, retryable: false };
  }
  
  // Errores de S3
  if (message.includes('s3') || message.includes('bucket') || message.includes('nosuchkey')) {
    return { type: 's3', temporary: false, retryable: false };
  }
  
  // Errores de base de datos (temporales)
  if (message.includes('prisma') || message.includes('database') || message.includes('connection')) {
    return { type: 'database', temporary: true, retryable: true };
  }
  
  // Error genérico
  return { type: 'unknown', temporary: false, retryable: true };
}

module.exports = { classifyError };
