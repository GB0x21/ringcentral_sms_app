
import { NextRequest, NextResponse } from 'next/server'
import { PrismaClient } from '@prisma/client'

export const dynamic = "force-dynamic";

const prisma = new PrismaClient()

// PUT - Actualizar contacto
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { name, phone, groupId } = await request.json()
    const { id } = params

    if (!name || !phone) {
      return NextResponse.json(
        { message: 'Nombre y teléfono son requeridos' },
        { status: 400 }
      )
    }

    // Validar formato de teléfono básico
    const phoneRegex = /^\+?[\d\s\-()]+$/
    if (!phoneRegex.test(phone)) {
      return NextResponse.json(
        { message: 'Formato de teléfono inválido' },
        { status: 400 }
      )
    }

    // Verificar si el teléfono ya existe en otro contacto
    const existingContact = await prisma.contact.findFirst({
      where: { 
        phone,
        NOT: { id }
      }
    })

    if (existingContact) {
      return NextResponse.json(
        { message: 'Ya existe otro contacto con este número de teléfono' },
        { status: 400 }
      )
    }

    const contact = await prisma.contact.update({
      where: { id },
      data: { 
        name, 
        phone,
        groupId: groupId || null
      },
      include: {
        group: {
          select: { id: true, name: true, color: true }
        }
      }
    })
    
    return NextResponse.json({ contact })
  } catch (error) {
    console.error('Error updating contact:', error)
    return NextResponse.json(
      { message: 'Error al actualizar contacto' },
      { status: 500 }
    )
  }
}

// DELETE - Eliminar contacto
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params

    await prisma.contact.delete({
      where: { id }
    })
    
    return NextResponse.json({ message: 'Contacto eliminado correctamente' })
  } catch (error) {
    console.error('Error deleting contact:', error)
    return NextResponse.json(
      { message: 'Error al eliminar contacto' },
      { status: 500 }
    )
  }
}
