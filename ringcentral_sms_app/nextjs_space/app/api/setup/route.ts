

import { NextRequest, NextResponse } from 'next/server';
import { writeFile, readFile } from 'fs/promises';
import { join } from 'path';

export async function POST(request: NextRequest) {
  try {
    const { jwtToken } = await request.json();
    
    if (!jwtToken || typeof jwtToken !== 'string' || jwtToken.length < 100) {
      return NextResponse.json(
        { message: 'JWT token inválido. Debe ser una cadena larga de texto.' },
        { status: 400 }
      );
    }

    // Read current .env file
    const envPath = join(process.cwd(), '.env');
    let envContent = await readFile(envPath, 'utf-8');
    
    // Check if RINGCENTRAL_JWT_TOKEN already exists
    const jwtTokenRegex = /^RINGCENTRAL_JWT_TOKEN=.*/m;
    
    if (jwtTokenRegex.test(envContent)) {
      // Replace existing token
      envContent = envContent.replace(jwtTokenRegex, `RINGCENTRAL_JWT_TOKEN=${jwtToken}`);
    } else {
      // Add new token
      envContent += `\nRINGCENTRAL_JWT_TOKEN=${jwtToken}\n`;
    }
    
    // Write back to .env file
    await writeFile(envPath, envContent, 'utf-8');
    
    return NextResponse.json({
      success: true,
      message: 'JWT token guardado exitosamente. Por favor recarga la página para que los cambios surtan efecto.'
    });
  } catch (error: any) {
    console.error('Error saving JWT token:', error);
    return NextResponse.json(
      { message: 'Error al guardar el JWT token', error: error.message },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    // Check if JWT token is configured
    const hasJwtToken = !!process.env.RINGCENTRAL_JWT_TOKEN && process.env.RINGCENTRAL_JWT_TOKEN.length > 100;
    
    return NextResponse.json({
      configured: hasJwtToken,
      clientId: process.env.RINGCENTRAL_CLIENT_ID,
      phoneNumber: process.env.RINGCENTRAL_PHONE_NUMBER,
      jwtTokenLength: process.env.RINGCENTRAL_JWT_TOKEN?.length || 0
    });
  } catch (error: any) {
    return NextResponse.json(
      { message: 'Error al verificar configuración', error: error.message },
      { status: 500 }
    );
  }
}
