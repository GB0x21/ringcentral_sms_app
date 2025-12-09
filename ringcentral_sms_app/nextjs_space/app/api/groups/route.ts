
import { NextRequest, NextResponse } from 'next/server'
import { PrismaClient } from '@prisma/client'

export const dynamic = "force-dynamic"

const prisma = new PrismaClient()

// GET - Obtener todos los grupos con conteo de contactos
export async function GET() {
  try {
    const groups = await prisma.group.findMany({
      include: {
        _count: {
          select: { contacts: true }
        }
      },
      orderBy: { name: 'asc' }
    })
    
    return NextResponse.json({ groups })
  } catch (error) {
    console.error('Error fetching groups:', error)
    return NextResponse.json(
      { message: 'Error al obtener grupos' },
      { status: 500 }
    )
  }
}

// POST - Crear nuevo grupo
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { name, color } = body
    
    if (!name?.trim()) {
      return NextResponse.json(
        { message: 'El nombre del grupo es requerido' },
        { status: 400 }
      )
    }
    
    const group = await prisma.group.create({
      data: {
        name: name.trim(),
        color: color || '#3B82F6'
      }
    })
    
    return NextResponse.json({ group })
  } catch (error) {
    console.error('Error creating group:', error)
    return NextResponse.json(
      { message: 'Error al crear grupo' },
      { status: 500 }
    )
  }
}

// DELETE - Eliminar todos los grupos
export async function DELETE() {
  try {
    const result = await prisma.group.deleteMany({})
    return NextResponse.json({ count: result.count })
  } catch (error) {
    console.error('Error deleting groups:', error)
    return NextResponse.json(
      { message: 'Error al eliminar grupos' },
      { status: 500 }
    )
  }
}
