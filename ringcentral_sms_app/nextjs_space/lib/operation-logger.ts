/**
 * Sistema de logs de operaciones
 * 
 * Este módulo proporciona funciones para registrar eventos importantes
 * de la aplicación en la base de datos para auditoría y debugging.
 */

import { prisma } from './db';

export type LogLevel = 'info' | 'warn' | 'error' | 'success';

export type LogCategory = 
  | 'auth'       // Autenticación con RingCentral
  | 'worker'     // Operaciones del worker
  | 'message'    // Envío/recepción de mensajes
  | 'campaign'   // Operaciones de campañas
  | 'system'     // Operaciones del sistema (restart, health checks)
  | 'api'        // Llamadas a endpoints API
  | 'queue';     // Operaciones de la cola de mensajes

export interface LogOptions {
  level: LogLevel;
  category: LogCategory;
  operation: string;
  message: string;
  details?: any; // Se convertirá a JSON
  contactId?: string;
  campaignId?: string;
  messageId?: string;
  userId?: string;
  ipAddress?: string;
}

/**
 * Registra una operación en la base de datos
 */
export async function logOperation(options: LogOptions): Promise<void> {
  try {
    const detailsJson = options.details ? JSON.stringify(options.details, null, 2) : null;
    
    await prisma.operationLog.create({
      data: {
        level: options.level,
        category: options.category,
        operation: options.operation,
        message: options.message,
        details: detailsJson,
        contactId: options.contactId,
        campaignId: options.campaignId,
        messageId: options.messageId,
        userId: options.userId,
        ipAddress: options.ipAddress,
      },
    });
    
    // También loguear a consola para debugging inmediato
    const consolePrefix = `[${options.category.toUpperCase()}]`;
    const consoleMsg = `${options.operation}: ${options.message}`;
    
    switch (options.level) {
      case 'error':
        console.error(consolePrefix, consoleMsg, options.details || '');
        break;
      case 'warn':
        console.warn(consolePrefix, consoleMsg);
        break;
      case 'success':
        console.log(consolePrefix, '✅', consoleMsg);
        break;
      default:
        console.log(consolePrefix, consoleMsg);
    }
  } catch (error) {
    // Si falla el logging, no queremos romper la aplicación
    // Solo lo reportamos a la consola
    console.error('[LOGGER] Error registrando log:', error);
  }
}

/**
 * Helpers para niveles específicos
 */
export const logInfo = (category: LogCategory, operation: string, message: string, details?: any) =>
  logOperation({ level: 'info', category, operation, message, details });

export const logWarn = (category: LogCategory, operation: string, message: string, details?: any) =>
  logOperation({ level: 'warn', category, operation, message, details });

export const logError = (category: LogCategory, operation: string, message: string, details?: any) =>
  logOperation({ level: 'error', category, operation, message, details });

export const logSuccess = (category: LogCategory, operation: string, message: string, details?: any) =>
  logOperation({ level: 'success', category, operation, message, details });

/**
 * Helper para registrar errores con stack trace completo
 */
export const logErrorWithTrace = (
  category: LogCategory,
  operation: string,
  message: string,
  error: any,
  additionalContext?: any
) => {
  const details = {
    error: error?.message || String(error),
    stack: error?.stack,
    ...additionalContext,
  };
  
  return logOperation({ level: 'error', category, operation, message, details });
};

/**
 * Limpia logs antiguos (para mantenimiento)
 * Mantiene solo los últimos 30 días por defecto
 */
export async function cleanOldLogs(daysToKeep: number = 30): Promise<number> {
  try {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
    
    const result = await prisma.operationLog.deleteMany({
      where: {
        createdAt: {
          lt: cutoffDate,
        },
      },
    });
    
    console.log(`[LOGGER] Limpiados ${result.count} logs antiguos`);
    return result.count;
  } catch (error) {
    console.error('[LOGGER] Error limpiando logs antiguos:', error);
    return 0;
  }
}
