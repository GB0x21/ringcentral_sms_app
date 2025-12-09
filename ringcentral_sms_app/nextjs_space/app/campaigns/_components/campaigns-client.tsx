
'use client'

import { useState, useEffect } from 'react'
import { Plus, Play, Pause, Trash2, BarChart, RefreshCw } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { useToast } from '@/hooks/use-toast'
import { Header } from '@/components/header'
import { CreateCampaignDialog } from './create-campaign-dialog'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

interface Campaign {
  id: string
  name: string
  description?: string
  status: string
  totalMessages: number
  sentMessages: number
  failedMessages: number
  content?: string
  type: string
  createdAt: string
  startedAt?: string
  completedAt?: string
  pausedAt?: string
  _count?: {
    queuedMessages: number
    messages: number
  }
}

export function CampaignsClient() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    fetchCampaigns()
    // Actualizar cada 3 segundos
    const interval = setInterval(fetchCampaigns, 3000)
    return () => clearInterval(interval)
  }, [])

  const fetchCampaigns = async () => {
    try {
      const response = await fetch('/api/campaigns')
      if (response.ok) {
        const data = await response.json()
        setCampaigns(data.campaigns)
      }
    } catch (error) {
      console.error('Error fetching campaigns:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const startCampaign = async (campaignId: string) => {
    try {
      const response = await fetch(`/api/campaigns/${campaignId}/start`, {
        method: 'PUT'
      })
      
      if (response.ok) {
        toast({
          title: '✅ Campaña iniciada',
          description: 'Los mensajes comenzarán a enviarse'
        })
        fetchCampaigns()
      } else {
        const data = await response.json()
        toast({
          title: '❌ Error',
          description: data.error || 'No se pudo iniciar la campaña',
          variant: 'destructive'
        })
      }
    } catch (error) {
      toast({
        title: '❌ Error',
        description: 'Error al iniciar la campaña',
        variant: 'destructive'
      })
    }
  }

  const pauseCampaign = async (campaignId: string) => {
    try {
      const response = await fetch(`/api/campaigns/${campaignId}/pause`, {
        method: 'PUT'
      })
      
      if (response.ok) {
        toast({
          title: '⏸️ Campaña pausada',
          description: 'El envío de mensajes se ha pausado'
        })
        fetchCampaigns()
      } else {
        const data = await response.json()
        toast({
          title: '❌ Error',
          description: data.error || 'No se pudo pausar la campaña',
          variant: 'destructive'
        })
      }
    } catch (error) {
      toast({
        title: '❌ Error',
        description: 'Error al pausar la campaña',
        variant: 'destructive'
      })
    }
  }

  const resumeCampaign = async (campaignId: string) => {
    try {
      const response = await fetch(`/api/campaigns/${campaignId}/resume`, {
        method: 'PUT'
      })
      
      if (response.ok) {
        toast({
          title: '▶️ Campaña reanudada',
          description: 'Los mensajes continuarán enviándose'
        })
        fetchCampaigns()
      } else {
        const data = await response.json()
        toast({
          title: '❌ Error',
          description: data.error || 'No se pudo reanudar la campaña',
          variant: 'destructive'
        })
      }
    } catch (error) {
      toast({
        title: '❌ Error',
        description: 'Error al reanudar la campaña',
        variant: 'destructive'
      })
    }
  }

  const deleteCampaign = async (campaignId: string, campaignName: string) => {
    if (!confirm(`¿Estás seguro que quieres eliminar la campaña "${campaignName}"?`)) {
      return
    }

    try {
      const response = await fetch(`/api/campaigns/${campaignId}`, {
        method: 'DELETE'
      })
      
      if (response.ok) {
        toast({
          title: '🗑️ Campaña eliminada',
          description: 'La campaña ha sido eliminada'
        })
        fetchCampaigns()
      } else {
        const data = await response.json()
        toast({
          title: '❌ Error',
          description: data.error || 'No se pudo eliminar la campaña',
          variant: 'destructive'
        })
      }
    } catch (error) {
      toast({
        title: '❌ Error',
        description: 'Error al eliminar la campaña',
        variant: 'destructive'
      })
    }
  }

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { label: string; variant: any }> = {
      draft: { label: 'Borrador', variant: 'secondary' },
      scheduled: { label: 'Programada', variant: 'default' },
      sending: { label: 'Enviando', variant: 'default' },
      paused: { label: 'Pausada', variant: 'secondary' },
      completed: { label: 'Completada', variant: 'default' },
      failed: { label: 'Fallida', variant: 'destructive' }
    }

    const config = statusConfig[status] || { label: status, variant: 'secondary' }
    return <Badge variant={config.variant}>{config.label}</Badge>
  }

  const calculateProgress = (campaign: Campaign) => {
    if (campaign.totalMessages === 0) return 0
    const processed = campaign.sentMessages + campaign.failedMessages
    return Math.round((processed / campaign.totalMessages) * 100)
  }

  return (
    <>
      <Header />
      <div className="container mx-auto px-4 py-8">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Campañas de SMS</h1>
            <p className="text-gray-600 mt-2">
              Gestiona y monitorea tus campañas de envío masivo de mensajes
            </p>
          </div>
          <Button onClick={() => setShowCreateDialog(true)} size="lg">
            <Plus className="w-5 h-5 mr-2" />
            Nueva Campaña
          </Button>
        </div>

        {/* Estadísticas generales */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Total Campañas</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{campaigns.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Activas</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-green-600">
                {campaigns.filter(c => c.status === 'sending').length}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Pausadas</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-yellow-600">
                {campaigns.filter(c => c.status === 'paused').length}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Completadas</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-blue-600">
                {campaigns.filter(c => c.status === 'completed').length}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Lista de campañas */}
        <div className="space-y-4">
          {isLoading ? (
            <Card>
              <CardContent className="py-12 text-center">
                <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-gray-400" />
                <p className="text-gray-600">Cargando campañas...</p>
              </CardContent>
            </Card>
          ) : campaigns.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <BarChart className="w-16 h-16 mx-auto mb-4 text-gray-300" />
                <h3 className="text-lg font-semibold mb-2">No hay campañas</h3>
                <p className="text-gray-600 mb-4">
                  Crea tu primera campaña para empezar a enviar mensajes masivos
                </p>
                <Button onClick={() => setShowCreateDialog(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  Crear Campaña
                </Button>
              </CardContent>
            </Card>
          ) : (
            campaigns.map((campaign) => (
              <Card key={campaign.id}>
                <CardHeader>
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <CardTitle className="text-xl">{campaign.name}</CardTitle>
                        {getStatusBadge(campaign.status)}
                        <Badge variant="outline">{campaign.type.toUpperCase()}</Badge>
                      </div>
                      {campaign.description && (
                        <CardDescription>{campaign.description}</CardDescription>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {campaign.status === 'draft' && (
                        <Button
                          onClick={() => startCampaign(campaign.id)}
                          size="sm"
                          variant="default"
                        >
                          <Play className="w-4 h-4 mr-1" />
                          Iniciar
                        </Button>
                      )}
                      {campaign.status === 'sending' && (
                        <Button
                          onClick={() => pauseCampaign(campaign.id)}
                          size="sm"
                          variant="secondary"
                        >
                          <Pause className="w-4 h-4 mr-1" />
                          Pausar
                        </Button>
                      )}
                      {campaign.status === 'paused' && (
                        <Button
                          onClick={() => resumeCampaign(campaign.id)}
                          size="sm"
                          variant="default"
                        >
                          <Play className="w-4 h-4 mr-1" />
                          Reanudar
                        </Button>
                      )}
                      {(campaign.status === 'draft' || campaign.status === 'paused' || campaign.status === 'completed') && (
                        <Button
                          onClick={() => deleteCampaign(campaign.id, campaign.name)}
                          size="sm"
                          variant="destructive"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {/* Progreso */}
                  <div className="mb-4">
                    <div className="flex justify-between text-sm mb-2">
                      <span className="text-gray-600">Progreso</span>
                      <span className="font-semibold">{calculateProgress(campaign)}%</span>
                    </div>
                    <Progress value={calculateProgress(campaign)} />
                    <div className="flex justify-between text-sm mt-2 text-gray-600">
                      <span>Total: {campaign.totalMessages}</span>
                      <span className="text-green-600">Enviados: {campaign.sentMessages}</span>
                      {campaign.failedMessages > 0 && (
                        <span className="text-red-600">Fallidos: {campaign.failedMessages}</span>
                      )}
                      <span className="text-gray-500">
                        Pendientes: {campaign.totalMessages - campaign.sentMessages - campaign.failedMessages}
                      </span>
                    </div>
                  </div>

                  {/* Contenido del mensaje */}
                  {campaign.content && (
                    <div className="bg-gray-50 rounded-lg p-3 mb-3">
                      <p className="text-sm text-gray-700 line-clamp-2">{campaign.content}</p>
                    </div>
                  )}

                  {/* Fechas */}
                  <div className="flex gap-4 text-sm text-gray-600">
                    <span>
                      Creada: {format(new Date(campaign.createdAt), 'dd MMM yyyy HH:mm', { locale: es })}
                    </span>
                    {campaign.startedAt && (
                      <span>
                        Iniciada: {format(new Date(campaign.startedAt), 'dd MMM yyyy HH:mm', { locale: es })}
                      </span>
                    )}
                    {campaign.completedAt && (
                      <span>
                        Completada: {format(new Date(campaign.completedAt), 'dd MMM yyyy HH:mm', { locale: es })}
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>

      {/* Diálogo de crear campaña */}
      <CreateCampaignDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        onSuccess={() => {
          setShowCreateDialog(false)
          fetchCampaigns()
        }}
      />
    </>
  )
}
