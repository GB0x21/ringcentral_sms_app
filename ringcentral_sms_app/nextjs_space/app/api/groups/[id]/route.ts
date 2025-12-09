
import { NextRequest, NextResponse } from 'next/server'
import { PrismaClient } from '@prisma/client'

export const dynamic = "force-dynamic"

const prisma = new PrismaClient()

// PUT - Actualizar grupo
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json()
    const { name, color } = body
    
    if (!name?.trim()) {
      return NextResponse.json(
        { message: 'El nombre del grupo es requerido' },
        { status: 400 }
      )
    }
    
    const group = await prisma.group.update({
      where: { id: params.id },
      data: {
        name: name.trim(),
        color: color || '#3B82F6'
      }
    })
    
    return NextResponse.json({ group })
  } catch (error) {
    console.error('Error updating group:', error)
    return NextResponse.json(
      { message: 'Error al actualizar grupo' },
      { status: 500 }
    )
  }
}

// DELETE - Eliminar grupo específico
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await prisma.group.delete({
      where: { id: params.id }
    })
    
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting group:', error)
    return NextResponse.json(
      { message: 'Error al eliminar grupo' },
      { status: 500 }
    )
  }
}
