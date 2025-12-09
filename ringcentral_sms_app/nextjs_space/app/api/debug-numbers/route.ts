
import { NextResponse } from 'next/server';
import { getRingCentralService } from '@/lib/ringcentral';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const rcService = getRingCentralService();
    const phoneNumbers = await rcService.getAccountPhoneNumbers();
    
    return NextResponse.json({
      success: true,
      allPhoneNumbers: phoneNumbers,
      total: phoneNumbers.length
    });
  } catch (error: any) {
    console.error('Error fetching phone numbers:', error);
    return NextResponse.json({
      success: false,
      error: error.message || 'Error desconocido',
      phoneNumbers: []
    }, { status: 500 });
  }
}
