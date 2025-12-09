
import { NextResponse } from 'next/server';
import { getRingCentralService } from '@/lib/ringcentral';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const rcService = getRingCentralService();
    const phoneNumbers = await rcService.getAccountPhoneNumbers();
    
    // Filter to only SMS-enabled numbers
    const smsNumbers = phoneNumbers.filter((num: any) => 
      num.features?.includes('SmsSender') && num.phoneNumber
    ).map((num: any) => ({
      phoneNumber: num.phoneNumber,
      type: num.type,
      usageType: num.usageType,
      features: num.features
    }));
    
    return NextResponse.json({
      success: true,
      phoneNumbers: smsNumbers,
      total: smsNumbers.length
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
