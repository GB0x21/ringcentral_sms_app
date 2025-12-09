
import { NextRequest, NextResponse } from 'next/server'
import { PrismaClient } from '@prisma/client'

export const dynamic = "force-dynamic";

const prisma = new PrismaClient()

// GET - Obtener todos los contactos (con paginación y filtros opcionales)
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '200000') // Aumentado a 200k para soportar grandes volúmenes
    const groupId = searchParams.get('groupId')
    const search = searchParams.get('search')
    
    const skip = (page - 1) * limit
    
    // Construir filtros dinámicamente
    const where: any = {}
    
    if (groupId && groupId !== 'all') {
      where.groupId = groupId === 'ungrouped' ? null : groupId
    }
    
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } }
      ]
    }
    
    // Obtener contactos con información del grupo
    const [contacts, total] = await Promise.all([
      prisma.contact.findMany({
        where,
        include: {
          group: {
            select: { id: true, name: true, color: true }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit
      }),
      prisma.contact.count({ where })
    ])
    
    return NextResponse.json({ 
      contacts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    })
  } catch (error) {
    console.error('Error fetching contacts:', error)
    return NextResponse.json(
      { error: 'Error al obtener contactos' },
      { status: 500 }
    )
  }
}

// POST - Crear nuevo contacto
export async function POST(request: NextRequest) {
  try {
    const { name, phone, groupId } = await request.json()
    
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

    // Verificar si el teléfono ya existe
    const existingContact = await prisma.contact.findFirst({
      where: { phone }
    })

    if (existingContact) {
      return NextResponse.json(
        { message: 'Ya existe un contacto con este número de teléfono' },
        { status: 400 }
      )
    }

    const contact = await prisma.contact.create({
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
    
    return NextResponse.json({ contact }, { status: 201 })
  } catch (error) {
    console.error('Error creating contact:', error)
    return NextResponse.json(
      { message: 'Error al crear contacto' },
      { status: 500 }
    )
  }
}

// DELETE - Eliminar todos los contactos
export async function DELETE() {
  try {
    const result = await prisma.contact.deleteMany({})
    
    return NextResponse.json({ 
      message: 'Todos los contactos fueron eliminados',
      count: result.count 
    })
  } catch (error) {
    console.error('Error deleting all contacts:', error)
    return NextResponse.json(
      { message: 'Error al eliminar contactos' },
      { status: 500 }
    )
  }
}
