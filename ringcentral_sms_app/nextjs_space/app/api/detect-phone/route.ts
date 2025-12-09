
import { NextResponse } from 'next/server';
import { getRingCentralService } from '@/lib/ringcentral';

export async function POST() {
  try {
    const rcService = getRingCentralService();
    
    // Try to sync messages to detect the phone number
    const result = await rcService.syncInboundMessages();
    
    // After syncing, check if we detected a phone number
    const detectedNumber = process.env.RINGCENTRAL_PHONE_NUMBER;
    
    return NextResponse.json({
      success: true,
      detectedNumber,
      synced: result.synced,
      message: detectedNumber 
        ? `Número detectado: ${detectedNumber}` 
        : 'No se pudo detectar el número. Asegúrate de que hay mensajes entrantes.'
    });
  } catch (error: any) {
    console.error('Error detecting phone number:', error);
    return NextResponse.json({
      success: false,
      error: error.message || 'Error desconocido'
    }, { status: 500 });
  }
}
