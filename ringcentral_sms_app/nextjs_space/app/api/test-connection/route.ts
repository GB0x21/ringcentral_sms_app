
import { NextResponse } from 'next/server';
import { getRingCentralService } from '@/lib/ringcentral';

export async function GET() {
  try {
    const rcService = getRingCentralService();
    await rcService.authenticate();
    
    return NextResponse.json({
      success: true,
      message: 'Conexión exitosa con RingCentral',
      phoneNumber: process.env.RINGCENTRAL_PHONE_NUMBER
    });
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message || 'Error desconocido',
      details: 'Verifica que tus credenciales de RingCentral estén configuradas correctamente'
    }, { status: 500 });
  }
}
