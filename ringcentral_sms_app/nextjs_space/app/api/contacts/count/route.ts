import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

// GET /api/contacts/count - Obtener el conteo total de contactos
export async function GET(request: NextRequest) {
  try {
    const count = await prisma.contact.count();
    return NextResponse.json({ count });
  } catch (error: any) {
    console.error('Error counting contacts:', error);
    return NextResponse.json(
      { error: 'Error al contar contactos', details: error.message },
      { status: 500 }
    );
  }
}
