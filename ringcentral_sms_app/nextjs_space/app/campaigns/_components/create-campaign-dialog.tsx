'use client'

import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { useToast } from '@/hooks/use-toast'
import { Image as ImageIcon, Loader2 } from 'lucide-react'
import { uploadFile } from '@/lib/s3'

interface Group {
  id: string
  name: string
  color?: string
  _count?: {
    contacts: number
  }
}

interface CreateCampaignDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export function CreateCampaignDialog({ open, onOpenChange, onSuccess }: CreateCampaignDialogProps) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [content, setContent] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [selectionMode, setSelectionMode] = useState<'groups' | 'all'>('groups')
  const [selectedGroups, setSelectedGroups] = useState<string[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [isCreating, setIsCreating] = useState(false)
  const [totalContacts, setTotalContacts] = useState(0)
  
  const { toast } = useToast()

  useEffect(() => {
    if (open) {
      fetchGroups()
      resetForm()
    }
  }, [open])

  useEffect(() => {
    updateContactCount()
  }, [selectionMode, selectedGroups, groups])

  const fetchGroups = async () => {
    try {
      const response = await fetch('/api/groups')
      if (response.ok) {
        const data = await response.json()
        setGroups(data.groups)
      }
    } catch (error) {
      console.error('Error fetching groups:', error)
    }
  }

  const updateContactCount = async () => {
    if (selectionMode === 'all') {
      const response = await fetch('/api/contacts/count')
      if (response.ok) {
        const data = await response.json()
        setTotalContacts(data.count)
      }
    } else if (selectedGroups.length > 0) {
      let count = 0
      for (const groupId of selectedGroups) {
        const group = groups.find(g => g.id === groupId)
        if (group && group._count) {
          count += group._count.contacts
        }
      }
      setTotalContacts(count)
    } else {
      setTotalContacts(0)
    }
  }

  const resetForm = () => {
    setName('')
    setDescription('')
    setContent('')
    setImageFile(null)
    setImagePreview(null)
    setSelectionMode('groups')
    setSelectedGroups([])
    setTotalContacts(0)
  }

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast({
          title: '❌ Archivo muy grande',
          description: 'La imagen debe ser menor a 10MB',
          variant: 'destructive'
        })
        return
      }

      setImageFile(file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setImagePreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const toggleGroup = (groupId: string) => {
    setSelectedGroups(prev => 
      prev.includes(groupId) 
        ? prev.filter(id => id !== groupId)
        : [...prev, groupId]
    )
  }

  const handleCreate = async () => {
    if (!name.trim()) {
      toast({
        title: '❌ Error',
        description: 'El nombre de la campaña es requerido',
        variant: 'destructive'
      })
      return
    }

    if (!content.trim()) {
      toast({
        title: '❌ Error',
        description: 'El mensaje es requerido',
        variant: 'destructive'
      })
      return
    }

    if (selectionMode === 'groups' && selectedGroups.length === 0) {
      toast({
        title: '❌ Error',
        description: 'Selecciona al menos un grupo',
        variant: 'destructive'
      })
      return
    }

    if (totalContacts === 0) {
      toast({
        title: '❌ Error',
        description: 'No hay contactos seleccionados',
        variant: 'destructive'
      })
      return
    }

    setIsCreating(true)

    try {
      let imageUrl: string | undefined

      // Subir imagen si existe
      if (imageFile) {
        const buffer = Buffer.from(await imageFile.arrayBuffer())
        const fileName = `${Date.now()}-${imageFile.name}`
        imageUrl = await uploadFile(buffer, fileName)
      }

      // Crear la campaña
      const response = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description,
          content,
          imageUrl,
          type: imageUrl ? 'mms' : 'sms',
          groupIds: selectionMode === 'groups' ? selectedGroups : undefined,
          contactIds: selectionMode === 'all' ? undefined : undefined
        })
      })

      if (response.ok) {
        const data = await response.json()
        toast({
          title: '✅ Campaña creada',
          description: `${data.campaign.messagesCreated} mensajes creados y listos para enviar`
        })
        onSuccess()
      } else {
        const data = await response.json()
        toast({
          title: '❌ Error',
          description: data.error || 'No se pudo crear la campaña',
          variant: 'destructive'
        })
      }
    } catch (error: any) {
      console.error('Error creating campaign:', error)
      toast({
        title: '❌ Error',
        description: error.message || 'Error al crear la campaña',
        variant: 'destructive'
      })
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Crear Nueva Campaña</DialogTitle>
          <DialogDescription>
            Configura una campaña para enviar mensajes masivos a tus contactos
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Nombre */}
          <div>
            <Label htmlFor="name">Nombre de la Campaña *</Label>
            <Input
              id="name"
              placeholder="Ej: Promoción Black Friday 2024"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isCreating}
            />
          </div>

          {/* Descripción */}
          <div>
            <Label htmlFor="description">Descripción (opcional)</Label>
            <Input
              id="description"
              placeholder="Breve descripción de la campaña"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isCreating}
            />
          </div>

          {/* Mensaje */}
          <div>
            <Label htmlFor="content">Mensaje *</Label>
            <Textarea
              id="content"
              placeholder="Escribe tu mensaje aquí..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={4}
              disabled={isCreating}
            />
            <p className="text-sm text-gray-500 mt-1">
              {content.length} caracteres
            </p>
          </div>

          {/* Imagen */}
          <div>
            <Label>Imagen (opcional)</Label>
            <div className="flex items-center gap-3">
              <Input
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                disabled={isCreating}
                className="flex-1"
              />
              {imagePreview && (
                <div className="relative w-16 h-16 border rounded overflow-hidden">
                  <img 
                    src={imagePreview} 
                    alt="Preview" 
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
            <p className="text-sm text-gray-500 mt-1">
              La imagen será comprimida automáticamente para MMS
            </p>
          </div>

          {/* Selección de destinatarios */}
          <div className="border-t pt-4">
            <Label className="text-base font-semibold mb-3 block">Destinatarios</Label>
            
            <div className="flex gap-4 mb-4">
              <button
                onClick={() => setSelectionMode('groups')}
                disabled={isCreating}
                className={`flex-1 py-3 px-4 rounded-lg border-2 transition-colors ${
                  selectionMode === 'groups'
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <p className="font-semibold">Por Grupos</p>
                <p className="text-sm text-gray-600">Selecciona grupos específicos</p>
              </button>
              <button
                onClick={() => setSelectionMode('all')}
                disabled={isCreating}
                className={`flex-1 py-3 px-4 rounded-lg border-2 transition-colors ${
                  selectionMode === 'all'
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <p className="font-semibold">Todos los Contactos</p>
                <p className="text-sm text-gray-600">Enviar a toda la base</p>
              </button>
            </div>

            {selectionMode === 'groups' && (
              <div className="space-y-2 max-h-48 overflow-y-auto border rounded-lg p-3">
                {groups.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-4">
                    No hay grupos disponibles
                  </p>
                ) : (
                  groups.map(group => (
                    <div key={group.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`group-${group.id}`}
                        checked={selectedGroups.includes(group.id)}
                        onCheckedChange={() => toggleGroup(group.id)}
                        disabled={isCreating}
                      />
                      <Label
                        htmlFor={`group-${group.id}`}
                        className="flex-1 cursor-pointer"
                      >
                        <span className="font-medium">{group.name}</span>
                        {group._count && (
                          <span className="text-sm text-gray-500 ml-2">
                            ({group._count.contacts} contactos)
                          </span>
                        )}
                      </Label>
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="mt-4 p-3 bg-blue-50 rounded-lg">
              <p className="text-sm font-semibold text-blue-900">
                Total de contactos: {totalContacts}
              </p>
              <p className="text-xs text-blue-700 mt-1">
                Se crearán {totalContacts} mensajes en la cola
              </p>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isCreating}
          >
            Cancelar
          </Button>
          <Button onClick={handleCreate} disabled={isCreating}>
            {isCreating && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Crear Campaña
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
