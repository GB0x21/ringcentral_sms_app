
import { NextRequest, NextResponse } from 'next/server';
import { getRingCentralService } from '@/lib/ringcentral';

export async function POST(request: NextRequest) {
  try {
    const ringCentral = getRingCentralService();
    
    const result = await ringCentral.syncInboundMessages();
    
    return NextResponse.json({
      success: true,
      synced: result.synced,
      errors: result.errors
    });
  } catch (error: any) {
    console.error('Error syncing messages:', error);
    return NextResponse.json(
      { error: error.message || 'Error al sincronizar mensajes' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const ringCentral = getRingCentralService();
    
    const result = await ringCentral.syncInboundMessages();
    
    return NextResponse.json({
      success: true,
      synced: result.synced,
      errors: result.errors
    });
  } catch (error: any) {
    console.error('Error syncing messages:', error);
    return NextResponse.json(
      { error: error.message || 'Error al sincronizar mensajes' },
      { status: 500 }
    );
  }
}
