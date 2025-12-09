'use client';

import { useEffect, useRef } from 'react';

// Componente invisible que verifica el sistema cada 3 minutos
// Si detecta que el sistema está detenido, inicia recuperación automática
export function SystemHealthCheck() {
  const lastCheckRef = useRef<number>(0);
  const isCheckingRef = useRef<boolean>(false);
  
  useEffect(() => {
    // Función de verificación
    const checkSystem = async () => {
      // Evitar múltiples verificaciones simultáneas
      if (isCheckingRef.current) return;
      
      // Evitar verificaciones muy frecuentes (mínimo 2 minutos entre verificaciones)
      const now = Date.now();
      if (now - lastCheckRef.current < 120000) return;
      
      isCheckingRef.current = true;
      lastCheckRef.current = now;
      
      try {
        const response = await fetch('/api/system/ensure-running', {
          method: 'GET',
          cache: 'no-store'
        });
        
        const data = await response.json();
        
        if (data.status === 'recovered') {
          console.log('[SystemHealthCheck] Sistema recuperado automáticamente:', data);
        } else if (data.status === 'healthy') {
          console.log('[SystemHealthCheck] Sistema saludable');
        } else {
          console.warn('[SystemHealthCheck] Estado:', data.status, data.message);
        }
      } catch (error) {
        console.error('[SystemHealthCheck] Error verificando sistema:', error);
      } finally {
        isCheckingRef.current = false;
      }
    };
    
    // Verificar inmediatamente al cargar
    checkSystem();
    
    // Verificar cada 3 minutos
    const interval = setInterval(checkSystem, 180000); // 3 minutos
    
    // Verificar cuando la página vuelve a estar visible
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkSystem();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    // Verificar cuando se recupera la conexión
    const handleOnline = () => {
      checkSystem();
    };
    window.addEventListener('online', handleOnline);
    
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
    };
  }, []);
  
  // Componente invisible
  return null;
}
