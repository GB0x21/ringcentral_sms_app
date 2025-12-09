
/**
 * 📝 LOGGER MODULE
 * Sistema de logging estructurado para el worker
 */

function log(level, message, data = {}) {
  const timestamp = new Date().toISOString();
  const logData = {
    timestamp,
    level,
    message,
    ...data
  };
  
  if (level === 'error') {
    console.error(JSON.stringify(logData));
  } else {
    console.log(JSON.stringify(logData));
  }
}

module.exports = { log };
