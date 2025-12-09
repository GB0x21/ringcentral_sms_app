
import { NextRequest, NextResponse } from 'next/server'
import { getRingCentralService } from '@/lib/ringcentral'
import { uploadFile } from '@/lib/s3'
import { PrismaClient } from '@prisma/client'

export const dynamic = "force-dynamic"
export const maxDuration = 300 // 5 minutos para envíos masivos

const prisma = new PrismaClient()

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const message = formData.get('message') as string
    const imageFile = formData.get('image') as File | null
    
    // Nuevo sistema: soporta tanto IDs individuales como criterios de selección
    const contactsJson = formData.get('contacts') as string | null
    const selectionMode = formData.get('selectionMode') as string // 'ids' | 'criteria'
    const groupId = formData.get('groupId') as string | null
    const search = formData.get('search') as string | null
    
    if (!message) {
      return NextResponse.json(
        { message: 'Mensaje es requerido' },
        { status: 400 }
      )
    }

    const ringCentralService = getRingCentralService()
    let imageUrl: string | undefined

    // Subir imagen a S3 si existe
    if (imageFile) {
      try {
        const buffer = Buffer.from(await imageFile.arrayBuffer())
        const fileName = `${Date.now()}-${imageFile.name}`
        imageUrl = await uploadFile(buffer, fileName)
        console.log(`📤 Imagen subida: ${fileName}`)
      } catch (uploadError) {
        console.error('Error uploading image:', uploadError)
        return NextResponse.json(
          { message: 'Error al subir la imagen' },
          { status: 500 }
        )
      }
    }

    let contactIds: string[] = []

    // Determinar qué contactos procesar basado en el modo de selección
    if (selectionMode === 'criteria') {
      // Modo optimizado: obtener contactos basados en criterios del servidor
      console.log('📊 Modo: Selección por criterios')
      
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
      
      // Obtener solo los IDs (mucho más eficiente)
      const contacts = await prisma.contact.findMany({
        where,
        select: { id: true },
        orderBy: { createdAt: 'desc' }
      })
      
      contactIds = contacts.map(c => c.id)
      console.log(`✅ ${contactIds.length} contactos seleccionados por criterios`)
      
    } else {
      // Modo legacy: lista de IDs (para selecciones manuales pequeñas)
      console.log('📊 Modo: Selección por IDs')
      
      if (!contactsJson) {
        return NextResponse.json(
          { message: 'Contactos son requeridos' },
          { status: 400 }
        )
      }

      try {
        contactIds = JSON.parse(contactsJson)
      } catch {
        return NextResponse.json(
          { message: 'Formato de contactos inválido' },
          { status: 400 }
        )
      }
    }

    if (contactIds.length === 0) {
      return NextResponse.json(
        { message: 'No hay contactos para enviar' },
        { status: 400 }
      )
    }

    console.log(`📤 Agregando ${contactIds.length} mensajes a la cola...`)
    console.log(`📷 Tipo de mensaje: ${imageUrl ? 'MMS (con imagen)' : 'SMS (solo texto)'}`)
    if (imageUrl) {
      console.log(`   🔗 URL de imagen: ${imageUrl}`)
    }

    // Agregar mensajes a la cola en lotes para mejor rendimiento
    let queued = 0
    const errors: string[] = []
    const BATCH_SIZE = 100

    for (let i = 0; i < contactIds.length; i += BATCH_SIZE) {
      const batch = contactIds.slice(i, i + BATCH_SIZE)
      const promises = batch.map(contactId => 
        ringCentralService.addToQueue(
          contactId,
          message,
          imageUrl ? 'mms' : 'sms',  // ✅ CORREGIDO: Usar imageUrl en lugar de imageFile
          imageUrl
        ).catch(error => {
          console.error(`Error queuing message for contact ${contactId}:`, error)
          errors.push(`Error para contacto ${contactId}: ${error.message}`)
          return null
        })
      )
      
      const results = await Promise.all(promises)
      queued += results.filter(r => r !== null).length
      
      // Log de progreso
      const progress = Math.round(((i + batch.length) / contactIds.length) * 100)
      console.log(`📊 Progreso: ${progress}% (${queued}/${contactIds.length})`)
    }

    console.log(`✅ ${queued} mensajes agregados a la cola`)

    return NextResponse.json({
      queued,
      total: contactIds.length,
      errors: errors.length > 0 ? errors.slice(0, 10) : undefined,
      message: `${queued} mensajes agregados a la cola de envío`
    })

  } catch (error) {
    console.error('Error in send API:', error)
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    )
  }
}
