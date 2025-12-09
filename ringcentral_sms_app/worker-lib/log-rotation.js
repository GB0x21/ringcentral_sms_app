/**
 * 🗄️ LOG ROTATION - Gestión automática de logs
 * 
 * Este módulo maneja la rotación y limpieza automática de logs
 * para prevenir que crezcan indefinidamente y consuman espacio en disco.
 */

const fs = require('fs');
const path = require('path');
const { log } = require('./logger');

// Configuración
const MAX_LOG_SIZE_MB = 50; // Rotar cuando el log exceda 50 MB
const MAX_LOG_AGE_DAYS = 7; // Eliminar logs > 7 días
const LOG_FILES = [
  'worker.log',
  'worker.error.log',
  'monitor.log',
  'monitor.error.log'
];

/**
 * Obtener tamaño de archivo en MB
 */
function getFileSizeMB(filePath) {
  try {
    const stats = fs.statSync(filePath);
    return stats.size / (1024 * 1024); // Convertir a MB
  } catch (error) {
    return 0;
  }
}

/**
 * Rotar un archivo de log (renombrar y crear uno nuevo)
 */
function rotateLogFile(filePath) {
  try {
    // Crear nombre con timestamp
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const ext = path.extname(filePath);
    const baseName = path.basename(filePath, ext);
    const dirName = path.dirname(filePath);
    const rotatedPath = path.join(dirName, `${baseName}.${timestamp}${ext}`);
    
    // Renombrar archivo actual
    fs.renameSync(filePath, rotatedPath);
    
    // Crear archivo vacío
    fs.writeFileSync(filePath, '');
    
    log('info', '🔄 Log rotado', {
      originalFile: filePath,
      rotatedFile: rotatedPath,
      sizeBeforeMB: getFileSizeMB(rotatedPath).toFixed(2)
    });
    
    return true;
  } catch (error) {
    log('error', 'Error rotando log', {
      file: filePath,
      error: error.message
    });
    return false;
  }
}

/**
 * Limpiar logs antiguos
 */
function cleanOldLogs(baseDir) {
  try {
    const now = Date.now();
    const maxAge = MAX_LOG_AGE_DAYS * 24 * 60 * 60 * 1000; // Días a ms
    
    const files = fs.readdirSync(baseDir);
    let deletedCount = 0;
    let freedSpaceMB = 0;
    
    for (const file of files) {
      // Solo procesar archivos de log con timestamp (rotados)
      if (!file.match(/\.(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2})\./)) {
        continue;
      }
      
      const filePath = path.join(baseDir, file);
      const stats = fs.statSync(filePath);
      const fileAge = now - stats.mtimeMs;
      
      if (fileAge > maxAge) {
        const sizeMB = stats.size / (1024 * 1024);
        fs.unlinkSync(filePath);
        deletedCount++;
        freedSpaceMB += sizeMB;
      }
    }
    
    if (deletedCount > 0) {
      log('info', '🗑️ Logs antiguos eliminados', {
        deletedFiles: deletedCount,
        freedSpaceMB: freedSpaceMB.toFixed(2),
        maxAgeDays: MAX_LOG_AGE_DAYS
      });
    }
    
    return { deletedCount, freedSpaceMB };
  } catch (error) {
    log('error', 'Error limpiando logs antiguos', {
      error: error.message
    });
    return { deletedCount: 0, freedSpaceMB: 0 };
  }
}

/**
 * Ejecutar rotación de logs si es necesario
 */
function performLogRotation(baseDir) {
  try {
    let rotatedCount = 0;
    
    for (const logFile of LOG_FILES) {
      const filePath = path.join(baseDir, logFile);
      
      if (!fs.existsSync(filePath)) {
        continue;
      }
      
      const sizeMB = getFileSizeMB(filePath);
      
      if (sizeMB > MAX_LOG_SIZE_MB) {
        log('info', `📋 Log de ${sizeMB.toFixed(2)}MB detectado, rotando...`, {
          file: logFile,
          threshold: MAX_LOG_SIZE_MB
        });
        
        if (rotateLogFile(filePath)) {
          rotatedCount++;
        }
      }
    }
    
    // Limpiar logs antiguos después de rotar
    cleanOldLogs(baseDir);
    
    return rotatedCount;
  } catch (error) {
    log('error', 'Error en log rotation', {
      error: error.message
    });
    return 0;
  }
}

/**
 * Obtener estadísticas de espacio en disco usado por logs
 */
function getLogStats(baseDir) {
  try {
    const files = fs.readdirSync(baseDir);
    let totalSizeMB = 0;
    let logCount = 0;
    
    for (const file of files) {
      if (file.includes('.log')) {
        const filePath = path.join(baseDir, file);
        totalSizeMB += getFileSizeMB(filePath);
        logCount++;
      }
    }
    
    return {
      totalSizeMB: totalSizeMB.toFixed(2),
      logCount,
      maxLogSizeMB: MAX_LOG_SIZE_MB,
      maxLogAgeDays: MAX_LOG_AGE_DAYS
    };
  } catch (error) {
    return {
      totalSizeMB: 0,
      logCount: 0,
      error: error.message
    };
  }
}

module.exports = {
  performLogRotation,
  getLogStats,
  rotateLogFile,
  cleanOldLogs
};
