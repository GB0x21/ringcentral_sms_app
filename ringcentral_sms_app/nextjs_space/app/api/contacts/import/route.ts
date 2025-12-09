
import { NextRequest, NextResponse } from 'next/server'
import { PrismaClient } from '@prisma/client'

export const dynamic = "force-dynamic"
export const maxDuration = 300 // 5 minutos de timeout para grandes volúmenes

const prisma = new PrismaClient()

// Tamaño del lote para procesamiento (aumentado para mejor rendimiento)
const BATCH_SIZE = 500

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const file = formData.get('file') as File
    const groupId = formData.get('groupId') as string | null
    
    if (!file) {
      return NextResponse.json(
        { message: 'No se ha proporcionado ningún archivo' },
        { status: 400 }
      )
    }

    if (!file.name.endsWith('.csv')) {
      return NextResponse.json(
        { message: 'El archivo debe ser un CSV' },
        { status: 400 }
      )
    }

    const text = await file.text()
    const lines = text.split('\n').filter(line => line.trim() !== '')
    
    if (lines.length === 0) {
      return NextResponse.json(
        { message: 'El archivo CSV está vacío' },
        { status: 400 }
      )
    }

    console.log(`📊 Procesando ${lines.length} líneas del CSV...`)

    let imported = 0
    let skipped = 0
    let errors: string[] = []
    
    // Procesar en lotes para mejor rendimiento
    const batches = []
    for (let i = 0; i < lines.length; i += BATCH_SIZE) {
      batches.push(lines.slice(i, i + BATCH_SIZE))
    }

    console.log(`📦 Dividido en ${batches.length} lotes de ${BATCH_SIZE} registros`)

    // Obtener teléfonos únicos del CSV para consulta eficiente
    const csvPhones = new Set<string>()
    for (const line of lines) {
      const parts = line.split(',').map(part => part.trim().replace(/^"(.*)"$/, '$1'))
      if (parts.length >= 2 && parts[1]) {
        csvPhones.add(parts[1])
      }
    }
    
    console.log(`📱 ${csvPhones.size} números únicos en el CSV`)

    // Consultar solo los teléfonos que están en el CSV (mucho más eficiente)
    const existingContacts = await prisma.contact.findMany({ 
      where: {
        phone: {
          in: Array.from(csvPhones)
        }
      },
      select: { phone: true } 
    })
    
    const existingPhones = new Set(existingContacts.map(c => c.phone))
    
    console.log(`📞 ${existingPhones.size} números ya existentes en la base de datos`)

    // Procesar cada lote
    for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
      const batch = batches[batchIndex]
      const contactsToCreate = []

      console.log(`⚙️ Procesando lote ${batchIndex + 1}/${batches.length}...`)

      for (let i = 0; i < batch.length; i++) {
        const line = batch[i]?.trim()
        if (!line) continue

        const lineNumber = batchIndex * BATCH_SIZE + i + 1

        // Dividir por comas, pero manejar comas dentro de comillas
        const parts = line.split(',').map(part => part.trim().replace(/^"(.*)"$/, '$1'))
        
        if (parts.length < 2) {
          if (errors.length < 50) { // Limitar errores guardados en memoria
            errors.push(`Línea ${lineNumber}: Formato incorrecto (requiere nombre,número)`)
          }
          continue
        }

        const [name, phone, groupName] = parts
        
        if (!name || !phone) {
          if (errors.length < 50) {
            errors.push(`Línea ${lineNumber}: Nombre y número no pueden estar vacíos`)
          }
          continue
        }

        // Validar formato de teléfono básico
        const phoneRegex = /^\+?[\d\s\-()]+$/
        if (!phoneRegex.test(phone)) {
          if (errors.length < 50) {
            errors.push(`Línea ${lineNumber}: Formato de teléfono inválido - ${phone}`)
          }
          continue
        }

        // Verificar duplicados en memoria (más eficiente)
        if (existingPhones.has(phone)) {
          skipped++
          continue
        }

        // Agregar a la lista de contactos a crear
        contactsToCreate.push({
          name,
          phone,
          groupId: groupId || null
        })

        // Agregar al set para evitar duplicados en el mismo archivo
        existingPhones.add(phone)
      }

      // Insertar lote completo en una sola transacción
      if (contactsToCreate.length > 0) {
        try {
          const result = await prisma.contact.createMany({
            data: contactsToCreate,
            skipDuplicates: true // Protección adicional
          })
          imported += result.count
          const progress = Math.round(((batchIndex + 1) / batches.length) * 100)
          console.log(`✅ Lote ${batchIndex + 1}/${batches.length} (${progress}%): ${result.count} contactos creados, Total: ${imported}`)
        } catch (dbError: any) {
          console.error(`❌ Error en lote ${batchIndex + 1}:`, dbError)
          if (errors.length < 50) {
            errors.push(`Error en lote ${batchIndex + 1}: ${dbError.message}`)
          }
        }
      } else {
        const progress = Math.round(((batchIndex + 1) / batches.length) * 100)
        console.log(`⏭️ Lote ${batchIndex + 1}/${batches.length} (${progress}%): Sin contactos nuevos para crear`)
      }
    }

    console.log(`✅ Importación completada: ${imported} contactos importados, ${skipped} duplicados omitidos de ${lines.length} líneas procesadas`)

    return NextResponse.json({
      imported,
      skipped,
      total: lines.length,
      errors: errors.slice(0, 20), // Limitar errores mostrados
      totalErrors: errors.length,
      message: `Importación exitosa: ${imported} contactos nuevos, ${skipped} duplicados omitidos`
    })

  } catch (error: any) {
    console.error('❌ Error importing CSV:', error)
    return NextResponse.json(
      { message: `Error al procesar el archivo CSV: ${error.message}` },
      { status: 500 }
    )
  }
}
