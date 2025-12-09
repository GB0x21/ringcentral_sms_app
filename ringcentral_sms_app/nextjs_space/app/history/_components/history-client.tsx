
'use client'

import { useState, useEffect } from 'react'
import { MessageSquare, Search, RefreshCw, Phone, UserPlus, Flag, MoreVertical, User, AlertCircle, XCircle } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { useToast } from '@/hooks/use-toast'
import { Header } from '@/components/header'
import { Alert, AlertDescription } from '@/components/ui/alert'

interface Message {
  id: string
  content: string
  imageUrl?: string
  status: string
  type: string
  direction: string
  sentAt: string
  errorMessage?: string
  contactId: string
  contact: {
    id: string
    name: string
    phone: string
  }
}

interface Conversation {
  contactId: string
  contactName: string
  contactPhone: string
  lastMessage: string
  lastMessageDate: Date
  unreadCount: number
  status: string
  hasError: boolean
}

export function HistoryClient() {
  const [messages, setMessages] = useState<Message[]>([])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [filteredConversations, setFilteredConversations] = useState<Conversation[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState<'all' | 'unread'>('all')
  const [isSyncing, setIsSyncing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { toast } = useToast()

  useEffect(() => {
    fetchMessages()
    // Auto-refresh cada 30 segundos
    const interval = setInterval(fetchMessages, 30000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    // Agrupar mensajes por contacto
    const conversationMap = new Map<string, Conversation>()
    
    messages.forEach(msg => {
      const contactId = msg.contactId
      const existing = conversationMap.get(contactId)
      
      if (!existing) {
        conversationMap.set(contactId, {
          contactId,
          contactName: msg.contact.name,
          contactPhone: msg.contact.phone,
          lastMessage: msg.content,
          lastMessageDate: new Date(msg.sentAt),
          unreadCount: msg.direction === 'inbound' ? 1 : 0,
          status: msg.status,
          hasError: msg.status === 'failed'
        })
      } else {
        const msgDate = new Date(msg.sentAt)
        if (msgDate > existing.lastMessageDate) {
          existing.lastMessage = msg.content
          existing.lastMessageDate = msgDate
          existing.status = msg.status
        }
        if (msg.direction === 'inbound') {
          existing.unreadCount++
        }
        if (msg.status === 'failed') {
          existing.hasError = true
        }
      }
    })
    
    // Convertir a array y ordenar por fecha más reciente
    const conversationList = Array.from(conversationMap.values())
      .sort((a, b) => b.lastMessageDate.getTime() - a.lastMessageDate.getTime())
    
    setConversations(conversationList)
  }, [messages])

  useEffect(() => {
    // Filtrar conversaciones por búsqueda y tipo
    let filtered = conversations
    
    // Filtro por búsqueda
    if (searchTerm) {
      filtered = filtered.filter(conv =>
        conv.contactName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        conv.contactPhone.includes(searchTerm) ||
        conv.lastMessage.toLowerCase().includes(searchTerm.toLowerCase())
      )
    }
    
    // Filtro por tipo (all/unread)
    if (filterType === 'unread') {
      filtered = filtered.filter(conv => conv.unreadCount > 0)
    }
    
    setFilteredConversations(filtered)
  }, [conversations, searchTerm, filterType])

  const fetchMessages = async () => {
    try {
      setError(null)
      console.log('🔄 Fetching messages...')
      
      const response = await fetch('/api/messages')
      
      console.log('📡 Response status:', response.status)
      
      if (!response.ok) {
        const errorData = await response.json()
        console.error('❌ Error response:', errorData)
        throw new Error(errorData.error || `Failed to fetch messages: ${response.status}`)
      }
      
      const data = await response.json()
      console.log('✅ Received data:', {
        messageCount: data?.messages?.length ?? 0,
        success: data?.success
      })
      
      setMessages(data?.messages ?? [])
    } catch (error: any) {
      console.error('❌ Error fetching messages:', error)
      setError(error.message || 'No se pudo cargar el historial')
      
      // Mostrar toast con el error
      toast({
        title: 'Error al cargar mensajes',
        description: error.message,
        variant: 'destructive'
      })
    }
  }

  const syncMessages = async () => {
    setIsSyncing(true)
    setError(null)
    try {
      const response = await fetch('/api/sync-messages', {
        method: 'POST'
      })
      
      if (response.ok) {
        const data = await response.json()
        toast({
          title: 'Sincronización completa',
          description: `${data.synced} mensajes nuevos sincronizados`
        })
        await fetchMessages() // Recargar mensajes
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || 'No se pudo sincronizar mensajes')
      }
    } catch (error: any) {
      console.error('Error syncing messages:', error)
      setError(error.message || 'Error al sincronizar mensajes')
      toast({
        title: 'Error',
        description: error.message || 'Error al sincronizar mensajes',
        variant: 'destructive'
      })
    } finally {
      setIsSyncing(false)
    }
  }

  const formatDate = (date: Date) => {
    const now = new Date()
    const diff = now.getTime() - date.getTime()
    const days = Math.floor(diff / (1000 * 60 * 60 * 24))
    
    if (days === 0) {
      return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
    } else if (days < 7) {
      return date.toLocaleDateString('es-ES', { weekday: 'short' })
    } else {
      return date.toLocaleDateString('es-ES', { month: 'numeric', day: 'numeric' })
    }
  }

  const getInitials = (name: string) => {
    const parts = name.trim().split(' ')
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase()
    }
    return name.substring(0, 2).toUpperCase()
  }

  const getStatusText = (status: string) => {
    switch (status) {
      case 'failed':
        return 'Text send failure'
      case 'sent':
      case 'delivered':
        return 'Delivered'
      case 'queued':
        return 'Sending...'
      default:
        return 'Stop'
    }
  }

  return (
    <>
      <Header />
      <main className="container mx-auto max-w-4xl px-0 py-0 h-screen flex flex-col">
        {/* Header */}
        <div className="bg-white border-b px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <MessageSquare className="h-6 w-6 text-blue-600" />
            <h1 className="text-xl font-semibold text-gray-900">Text</h1>
          </div>
          <Button
            onClick={syncMessages}
            disabled={isSyncing}
            size="sm"
            variant="ghost"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
          </Button>
        </div>

        {/* Search Bar */}
        <div className="bg-white border-b px-4 py-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
            <Input
              placeholder="Search texts"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 bg-gray-50 border-gray-200"
            />
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="bg-white border-b px-4 py-2 flex gap-4">
          <button 
            onClick={() => setFilterType('all')}
            className={`text-sm font-medium pb-1 transition-colors ${
              filterType === 'all' 
                ? 'text-blue-600 border-b-2 border-blue-600' 
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            ALL
          </button>
          <button 
            onClick={() => setFilterType('unread')}
            className={`text-sm font-medium pb-1 transition-colors ${
              filterType === 'unread' 
                ? 'text-blue-600 border-b-2 border-blue-600' 
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            UNREAD
          </button>
        </div>

        {/* Error Alert */}
        {error && (
          <Alert variant="destructive" className="m-4">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Conversations List */}
        <div className="flex-1 bg-white overflow-y-auto">
          {filteredConversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-500 p-8">
              <MessageSquare className="h-16 w-16 mb-4 text-gray-300" />
              <p className="text-lg font-medium">No hay conversaciones</p>
              <p className="text-sm text-gray-400 mt-2">
                {searchTerm ? 'No se encontraron resultados' : 'Envía tu primer mensaje para comenzar'}
              </p>
            </div>
          ) : (
            filteredConversations.map((conv) => (
              <div
                key={conv.contactId}
                className="flex items-center gap-3 px-4 py-3 border-b hover:bg-gray-50 cursor-pointer transition-colors"
              >
                {/* Avatar */}
                <div className="relative">
                  <Avatar className="h-10 w-10 bg-blue-100">
                    <AvatarFallback className="text-blue-700 font-medium">
                      {getInitials(conv.contactName)}
                    </AvatarFallback>
                  </Avatar>
                  {conv.unreadCount > 0 && (
                    <div className="absolute -top-1 -right-1 bg-orange-500 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center">
                      {conv.unreadCount}
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="font-semibold text-gray-900 truncate">
                      {conv.contactName}
                    </h3>
                    <span className="text-xs text-gray-500 ml-2 flex-shrink-0">
                      {formatDate(conv.lastMessageDate)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 truncate">
                    {conv.contactPhone}
                  </p>
                  <div className="flex items-center gap-2">
                    {conv.hasError ? (
                      <div className="flex items-center gap-1 text-xs text-red-600">
                        <XCircle className="h-3 w-3" />
                        <span>Text send failure</span>
                      </div>
                    ) : (
                      <p className="text-sm text-gray-600 truncate">
                        {getStatusText(conv.status)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Icons */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button className="text-gray-400 hover:text-gray-600">
                    <Phone className="h-5 w-5" />
                  </button>
                  <button className="text-gray-400 hover:text-gray-600">
                    <UserPlus className="h-5 w-5" />
                  </button>
                  <button className="text-gray-400 hover:text-gray-600">
                    <Flag className="h-5 w-5" />
                  </button>
                  <button className="text-gray-400 hover:text-gray-600">
                    <MoreVertical className="h-5 w-5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Bottom Info */}
        <div className="bg-gray-50 border-t px-4 py-2 text-xs text-gray-500 text-center">
          {filteredConversations.length} conversaciones
        </div>
      </main>
    </>
  )
}
