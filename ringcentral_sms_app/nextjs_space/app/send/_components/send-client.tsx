'use client'

import { useState, useEffect, useMemo } from 'react'
import { MessageSquare, Users, Send, Image, Clock, Pause, Play, Trash2, Filter, CheckSquare, Square, ChevronLeft, ChevronRight } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { Header } from '@/components/header'

interface Group {
  id: string
  name: string
  color?: string
  _count?: {
    contacts: number
  }
}

interface Contact {
  id: string
  name: string
  phone: string
  groupId?: string | null
  group?: {
    id: string
    name: string
    color?: string
  } | null
}

interface QueueStatus {
  status: {
    workerRunning: boolean
    workerPaused: boolean
    pending: number
    processing: number
    completed: number
    failed: number
    total: number
    delayBetweenRequests: number
    estimatedCompletionMinutes: number
  }
  recentMessages?: any[]
  failedMessages?: any[]
  nextMessage?: any
}

type SelectionMode = 'manual' | 'all' | 'group' | 'filtered'

export function SendClient() {
  // Estados de UI
  const [groups, setGroups] = useState<Group[]>([])
  const [message, setMessage] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [queueStatus, setQueueStatus] = useState<QueueStatus | null>(null)
  const [sendProgress, setSendProgress] = useState(0)
  
  // Nuevo sistema de selección optimizado
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('manual')
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedContactIds, setSelectedContactIds] = useState<Set<string>>(new Set())
  
  // Para modo manual: muestra limitada de contactos (paginación)
  const [previewContacts, setPreviewContacts] = useState<Contact[]>([])
  const [currentPage, setCurrentPage] = useState(1)
  const [totalContacts, setTotalContacts] = useState(0)
  const CONTACTS_PER_PAGE = 50
  
  const { toast } = useToast()

  useEffect(() => {
    fetchGroups()
    // Polling para estado de la cola
    const interval = setInterval(fetchQueueStatus, 2000)
    return () => clearInterval(interval)
  }, [])

  // Cuando cambian los filtros, actualizar el conteo
  useEffect(() => {
    updateContactCount()
  }, [selectedGroupId, searchTerm])

  // Cargar preview de contactos solo en modo manual
  useEffect(() => {
    if (selectionMode === 'manual') {
      fetchPreviewContacts()
    }
  }, [currentPage, selectedGroupId, searchTerm, selectionMode])

  const updateContactCount = async () => {
    try {
      const params = new URLSearchParams()
      if (selectedGroupId && selectedGroupId !== 'all') {
        params.append('groupId', selectedGroupId)
      }
      if (searchTerm) {
        params.append('search', searchTerm)
      }
      
      const response = await fetch(`/api/contacts/count?${params}`)
      if (response.ok) {
        const data = await response.json()
        setTotalContacts(data.count)
      }
    } catch (error) {
      console.error('Error counting contacts:', error)
    }
  }

  const fetchPreviewContacts = async () => {
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: CONTACTS_PER_PAGE.toString()
      })
      
      if (selectedGroupId && selectedGroupId !== 'all') {
        params.append('groupId', selectedGroupId)
      }
      if (searchTerm) {
        params.append('search', searchTerm)
      }
      
      const response = await fetch(`/api/contacts?${params}`)
      if (response.ok) {
        const data = await response.json()
        setPreviewContacts(data?.contacts ?? [])
      }
    } catch (error) {
      console.error('Error fetching contacts:', error)
    }
  }

  const fetchGroups = async () => {
    try {
      const response = await fetch('/api/groups')
      if (response.ok) {
        const data = await response.json()
        setGroups(data?.groups ?? [])
      }
    } catch (error) {
      console.error('Error fetching groups:', error)
    }
  }

  const fetchQueueStatus = async () => {
    try {
      const response = await fetch('/api/queue/status')
      if (response.ok) {
        const status = await response.json()
        setQueueStatus(status)
      }
    } catch (error) {
      console.error('Error fetching queue status:', error)
    }
  }

  const handleQueueControl = async (action: 'pause' | 'resume' | 'clear') => {
    try {
      const response = await fetch('/api/queue/control', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ action })
      })

      if (response.ok) {
        const result = await response.json()
        toast({
          title: 'Éxito',
          description: result.message
        })
        fetchQueueStatus()
      } else {
        const error = await response.json()
        toast({
          title: 'Error',
          description: error.message,
          variant: 'destructive'
        })
      }
    } catch (error) {
      console.error('Error controlling queue:', error)
      toast({
        title: 'Error',
        description: 'Error al controlar la cola',
        variant: 'destructive'
      })
    }
  }

  const handleRetryFailed = async () => {
    try {
      const response = await fetch('/api/queue/retry-failed', {
        method: 'POST'
      })

      if (response.ok) {
        const result = await response.json()
        toast({
          title: 'Éxito',
          description: result.message
        })
        fetchQueueStatus()
      } else {
        const error = await response.json()
        toast({
          title: 'Error',
          description: error.message,
          variant: 'destructive'
        })
      }
    } catch (error) {
      console.error('Error retrying failed messages:', error)
      toast({
        title: 'Error',
        description: 'Error al reintentar mensajes fallidos',
        variant: 'destructive'
      })
    }
  }

  // Funciones de selección optimizadas
  const handleContactToggle = (contactId: string) => {
    setSelectedContactIds(prev => {
      const newSet = new Set(prev)
      if (newSet.has(contactId)) {
        newSet.delete(contactId)
      } else {
        newSet.add(contactId)
      }
      return newSet
    })
  }

  const handleSelectAll = () => {
    if (selectionMode === 'all') {
      // Ya está en modo "todos", deseleccionar
      setSelectionMode('manual')
      setSelectedContactIds(new Set())
    } else {
      // Activar modo "todos"
      setSelectionMode('all')
      setSelectedContactIds(new Set())
    }
  }

  const handleSelectGroup = (groupId: string) => {
    setSelectedGroupId(groupId)
    if (groupId === 'all') {
      setSelectionMode('all')
    } else {
      setSelectionMode('group')
    }
    setSelectedContactIds(new Set())
  }

  const clearSelection = () => {
    setSelectionMode('manual')
    setSelectedContactIds(new Set())
    setSelectedGroupId('all')
    setSearchTerm('')
  }

  // Calcular cuántos contactos están seleccionados
  const selectedCount = useMemo(() => {
    if (selectionMode === 'all') {
      return totalContacts
    } else if (selectionMode === 'group' || selectionMode === 'filtered') {
      return totalContacts
    } else {
      return selectedContactIds.size
    }
  }, [selectionMode, totalContacts, selectedContactIds])

  const handleSend = async () => {
    if (!message.trim()) {
      toast({
        title: 'Error',
        description: 'Por favor escribe un mensaje',
        variant: 'destructive'
      })
      return
    }

    if (selectedCount === 0) {
      toast({
        title: 'Error',
        description: 'Selecciona al menos un contacto',
        variant: 'destructive'
      })
      return
    }

    setIsSending(true)
    setSendProgress(0)

    try {
      const formData = new FormData()
      formData.append('message', message)
      
      if (imageFile) {
        formData.append('image', imageFile)
      }

      // Usar el nuevo sistema optimizado
      if (selectionMode === 'manual' && selectedContactIds.size > 0) {
        // Modo manual: enviar IDs específicos
        formData.append('selectionMode', 'ids')
        formData.append('contacts', JSON.stringify(Array.from(selectedContactIds)))
      } else {
        // Modo optimizado: enviar criterios para que el servidor procese
        formData.append('selectionMode', 'criteria')
        if (selectedGroupId && selectedGroupId !== 'all') {
          formData.append('groupId', selectedGroupId)
        }
        if (searchTerm) {
          formData.append('search', searchTerm)
        }
      }

      const response = await fetch('/api/send', {
        method: 'POST',
        body: formData
      })

      if (response.ok) {
        const result = await response.json()
        toast({
          title: 'Éxito',
          description: `${result?.queued ?? 0} mensajes agregados a la cola de envío`,
          duration: 5000
        })
        
        // Limpiar formulario
        setMessage('')
        setImageFile(null)
        clearSelection()
        
        // Simular progreso
        let progress = 0
        const progressInterval = setInterval(() => {
          progress += 10
          setSendProgress(progress)
          if (progress >= 100) {
            clearInterval(progressInterval)
            setTimeout(() => setSendProgress(0), 1000)
          }
        }, 200)
        
      } else {
        const error = await response.json()
        toast({
          title: 'Error',
          description: error?.message ?? 'Error al enviar mensajes',
          variant: 'destructive'
        })
      }
    } catch (error) {
      console.error('Error sending messages:', error)
      toast({
        title: 'Error',
        description: 'Error al enviar mensajes',
        variant: 'destructive'
      })
    } finally {
      setIsSending(false)
    }
  }

  const messageType = imageFile ? 'MMS' : 'SMS'
  const estimatedTime = Math.ceil(selectedCount * 6 / 60) // minutos (6 segundos por mensaje con rate limit de 10 MMS/min)
  const totalPages = Math.ceil(totalContacts / CONTACTS_PER_PAGE)

  return (
    <>
      <Header />
      <main className="container mx-auto max-w-6xl px-4 py-8">
        <div className="flex items-center gap-2 mb-8">
          <MessageSquare className="h-8 w-8 text-blue-600" />
          <h1 className="text-3xl font-bold text-gray-900">Enviar Mensajes</h1>
        </div>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Formulario de Mensaje */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Composición del Mensaje</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="message">Mensaje de Texto</Label>
                  <Textarea
                    id="message"
                    placeholder="Escribe tu mensaje aquí..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={6}
                    maxLength={1600}
                  />
                  <div className="flex justify-between text-sm text-gray-500 mt-1">
                    <span>Tipo: {messageType}</span>
                    <span>{message.length}/1600</span>
                  </div>
                </div>

                <div>
                  <Label htmlFor="image">Imagen Adjunta (Opcional)</Label>
                  <Input
                    id="image"
                    type="file"
                    accept="image/*"
                    onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                  />
                  {imageFile && (
                    <p className="text-sm text-green-600 mt-1">
                      <Image className="h-4 w-4 inline mr-1" />
                      {imageFile.name} ({(imageFile.size / 1024 / 1024).toFixed(2)} MB)
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* NUEVO SISTEMA DE SELECCIÓN OPTIMIZADO */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="h-5 w-5" />
                      Selección de Contactos
                    </CardTitle>
                    <p className="text-sm text-gray-500 mt-1">
                      {selectedCount.toLocaleString()} contacto{selectedCount !== 1 ? 's' : ''} seleccionado{selectedCount !== 1 ? 's' : ''}
                      {selectionMode !== 'manual' && ' (modo rápido)'}
                    </p>
                  </div>
                  {selectionMode !== 'manual' && (
                    <Badge variant="secondary" className="bg-blue-100 text-blue-700">
                      {selectionMode === 'all' && 'Todos'}
                      {selectionMode === 'group' && 'Por Grupo'}
                      {selectionMode === 'filtered' && 'Filtrados'}
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Selección Rápida */}
                <div className="space-y-3">
                  <Label className="text-base font-semibold">Selección Rápida (Recomendado para grandes volúmenes)</Label>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Button 
                      variant={selectionMode === 'all' ? 'default' : 'outline'}
                      onClick={handleSelectAll}
                      className="w-full justify-start"
                    >
                      {selectionMode === 'all' ? (
                        <CheckSquare className="h-4 w-4 mr-2" />
                      ) : (
                        <Square className="h-4 w-4 mr-2" />
                      )}
                      Seleccionar Todos ({totalContacts.toLocaleString()})
                    </Button>

                    <Select value={selectedGroupId} onValueChange={handleSelectGroup}>
                      <SelectTrigger>
                        <Filter className="h-4 w-4 mr-2" />
                        <SelectValue placeholder="Por Grupo" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos los grupos</SelectItem>
                        <SelectItem value="ungrouped">Sin grupo</SelectItem>
                        {groups.map(group => (
                          <SelectItem key={group.id} value={group.id}>
                            <div className="flex items-center gap-2">
                              <div 
                                className="w-3 h-3 rounded-full flex-shrink-0" 
                                style={{ backgroundColor: group.color || '#3B82F6' }}
                              />
                              <span className="truncate">{group.name}</span>
                              <span className="text-gray-500 ml-1">({group._count?.contacts ?? 0})</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Búsqueda */}
                  <div>
                    <Input
                      placeholder="🔍 Buscar por nombre o teléfono..."
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value)
                        if (e.target.value && selectionMode === 'manual') {
                          setSelectionMode('filtered')
                        }
                      }}
                    />
                  </div>

                  {(selectionMode !== 'manual' || selectedContactIds.size > 0) && (
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={clearSelection}
                      className="w-full"
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Limpiar Selección
                    </Button>
                  )}
                </div>

                {/* Modo Manual - Vista Previa con Paginación */}
                {selectionMode === 'manual' && (
                  <div className="space-y-3 pt-4 border-t">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-semibold">
                        Selección Manual (Vista previa: {CONTACTS_PER_PAGE} de {totalContacts.toLocaleString()})
                      </Label>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                          disabled={currentPage === 1}
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <span className="text-sm text-gray-600">
                          Página {currentPage} de {totalPages}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                          disabled={currentPage >= totalPages}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="max-h-64 overflow-y-auto space-y-2 border rounded-lg p-3 bg-gray-50">
                      {previewContacts.map(contact => (
                        <div 
                          key={contact.id}
                          className="flex items-center gap-3 p-2 bg-white rounded border hover:bg-gray-50 cursor-pointer"
                          onClick={() => handleContactToggle(contact.id)}
                        >
                          <Checkbox
                            checked={selectedContactIds.has(contact.id)}
                            onCheckedChange={() => handleContactToggle(contact.id)}
                          />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm truncate">{contact.name}</p>
                            <p className="text-xs text-gray-500">{contact.phone}</p>
                          </div>
                          {contact.group && (
                            <Badge 
                              variant="secondary" 
                              className="text-xs"
                              style={{ 
                                backgroundColor: `${contact.group.color}20`,
                                color: contact.group.color 
                              }}
                            >
                              {contact.group.name}
                            </Badge>
                          )}
                        </div>
                      ))}
                      {previewContacts.length === 0 && (
                        <p className="text-center text-gray-500 py-4">
                          No hay contactos para mostrar
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Botón de Envío */}
            <Button 
              className="w-full h-12 text-lg bg-blue-600 hover:bg-blue-700"
              onClick={handleSend}
              disabled={isSending || selectedCount === 0 || !message.trim()}
            >
              {isSending ? (
                <>
                  <Clock className="h-5 w-5 mr-2 animate-spin" />
                  Enviando...
                </>
              ) : (
                <>
                  <Send className="h-5 w-5 mr-2" />
                  Enviar a {selectedCount.toLocaleString()} contacto{selectedCount !== 1 ? 's' : ''}
                </>
              )}
            </Button>

            {sendProgress > 0 && (
              <div className="space-y-2">
                <Progress value={sendProgress} className="w-full" />
                <p className="text-sm text-center text-gray-600">
                  Agregando mensajes a la cola... {sendProgress}%
                </p>
              </div>
            )}
          </div>

          {/* Panel Lateral - Estadísticas */}
          <div className="space-y-6">
            {/* Información del Envío */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-blue-600" />
                  Información del Envío
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Contactos seleccionados:</span>
                    <span className="font-semibold">{selectedCount.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Tipo de mensaje:</span>
                    <Badge variant={messageType === 'MMS' ? 'default' : 'secondary'}>
                      {messageType}
                    </Badge>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Tiempo estimado:</span>
                    <span className="font-semibold">
                      {estimatedTime < 60 
                        ? `${estimatedTime} min` 
                        : `${Math.floor(estimatedTime / 60)}h ${estimatedTime % 60}m`
                      }
                    </span>
                  </div>
                  <div className="flex justify-between text-sm pt-2 border-t">
                    <span className="text-gray-600">Rate limit:</span>
                    <span className="font-semibold">3 msgs/min</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Estado de la Cola 24/7 */}
            {queueStatus && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Users className="h-5 w-5 text-purple-600" />
                    Worker 24/7
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Estado:</span>
                      <Badge variant={queueStatus.status.workerRunning && !queueStatus.status.workerPaused ? 'default' : 'secondary'}>
                        {queueStatus.status.workerPaused ? '⏸️ Pausado' : queueStatus.status.workerRunning ? '🟢 Activo' : '⚫ Detenido'}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t">
                      <div className="text-sm">
                        <span className="text-gray-600">Pendientes:</span>
                        <span className="ml-2 font-semibold text-orange-600">{queueStatus.status.pending}</span>
                      </div>
                      <div className="text-sm">
                        <span className="text-gray-600">Procesando:</span>
                        <span className="ml-2 font-semibold text-blue-600">{queueStatus.status.processing}</span>
                      </div>
                      <div className="text-sm">
                        <span className="text-gray-600">Completados:</span>
                        <span className="ml-2 font-semibold text-green-600">{queueStatus.status.completed}</span>
                      </div>
                      <div className="text-sm">
                        <span className="text-gray-600">Fallidos:</span>
                        <span className="ml-2 font-semibold text-red-600">{queueStatus.status.failed}</span>
                      </div>
                    </div>
                    {queueStatus.status.pending > 0 && (
                      <div className="flex justify-between text-sm pt-2 border-t">
                        <span className="text-gray-600">Tiempo estimado:</span>
                        <span className="font-semibold">
                          ~{queueStatus.status.estimatedCompletionMinutes} min
                        </span>
                      </div>
                    )}
                    {queueStatus.nextMessage && (
                      <div className="text-xs text-gray-500 pt-2 border-t">
                        <div>Próximo: {queueStatus.nextMessage.contactName}</div>
                        <div className="text-gray-400">{queueStatus.nextMessage.contactPhone}</div>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 pt-2 border-t">
                    {queueStatus.status.workerPaused ? (
                      <Button 
                        variant="default" 
                        size="sm" 
                        onClick={() => handleQueueControl('resume')}
                        className="flex-1"
                      >
                        <Play className="h-4 w-4 mr-1" />
                        Reanudar
                      </Button>
                    ) : (
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => handleQueueControl('pause')}
                        className="flex-1"
                        disabled={!queueStatus.status.workerRunning || queueStatus.status.pending === 0}
                      >
                        <Pause className="h-4 w-4 mr-1" />
                        Pausar
                      </Button>
                    )}
                    {queueStatus.status.pending > 0 && (
                      <Button 
                        variant="destructive" 
                        size="sm" 
                        onClick={() => handleQueueControl('clear')}
                        className="flex-1"
                      >
                        <Trash2 className="h-4 w-4 mr-1" />
                        Limpiar
                      </Button>
                    )}
                  </div>
                  
                  {queueStatus.status.failed > 0 && (
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={handleRetryFailed}
                      className="w-full"
                    >
                      ♻️ Reintentar {queueStatus.status.failed} fallidos
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Ayuda */}
            <Card className="bg-blue-50 border-blue-200">
              <CardHeader>
                <CardTitle className="text-blue-900 text-base">💡 Consejo</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-blue-800">
                  Para envíos masivos (&gt;1000 contactos), usa <strong>Selección Rápida</strong> 
                  en lugar de selección manual para un rendimiento óptimo.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </>
  )
}
