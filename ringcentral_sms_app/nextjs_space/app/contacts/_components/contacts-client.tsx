'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { Users, Plus, Upload, Search, Edit, Trash2, Download, FolderPlus, Filter, Tag } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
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
  createdAt: string
}

export function ContactsClient() {
  const [activeView, setActiveView] = useState<'contacts' | 'groups'>('contacts')
  const [contacts, setContacts] = useState<Contact[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [isGroupDialogOpen, setIsGroupDialogOpen] = useState(false)
  const [editingContact, setEditingContact] = useState<Contact | null>(null)
  
  const [formData, setFormData] = useState({ name: '', phone: '', groupId: '' })
  const [groupFormData, setGroupFormData] = useState({ name: '', color: '#3B82F6' })
  
  const [csvFile, setCsvFile] = useState<File | null>(null)
  const [csvGroupId, setCsvGroupId] = useState<string>('')
  const [isLoading, setIsLoading] = useState(false)
  
  const { toast } = useToast()

  // Debounce para búsqueda (mejora rendimiento)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm)
    }, 300)

    return () => clearTimeout(timer)
  }, [searchTerm])

  useEffect(() => {
    fetchContacts()
    fetchGroups()
  }, [])

  // Filtrado optimizado con useMemo
  const filteredContacts = useMemo(() => {
    let filtered = contacts

    // Filtro por grupo
    if (selectedGroupFilter !== 'all') {
      if (selectedGroupFilter === 'ungrouped') {
        filtered = filtered.filter(c => !c.groupId)
      } else {
        filtered = filtered.filter(c => c.groupId === selectedGroupFilter)
      }
    }

    // Filtro por búsqueda
    if (debouncedSearch) {
      const search = debouncedSearch.toLowerCase()
      filtered = filtered.filter(contact =>
        contact.name?.toLowerCase().includes(search) ||
        contact.phone?.includes(search) ||
        contact.group?.name?.toLowerCase().includes(search)
      )
    }

    return filtered
  }, [contacts, selectedGroupFilter, debouncedSearch])

  const fetchContacts = async () => {
    try {
      const response = await fetch('/api/contacts')
      if (response.ok) {
        const data = await response.json()
        setContacts(data?.contacts ?? [])
      }
    } catch (error) {
      console.error('Error fetching contacts:', error)
      toast({
        title: 'Error',
        description: 'No se pudieron cargar los contactos',
        variant: 'destructive'
      })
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

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    
    try {
      const response = await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          phone: formData.phone,
          groupId: formData.groupId || null
        })
      })
      
      if (response.ok) {
        toast({
          title: 'Éxito',
          description: 'Contacto agregado correctamente'
        })
        setIsAddDialogOpen(false)
        setFormData({ name: '', phone: '', groupId: '' })
        fetchContacts()
      } else {
        const error = await response.json()
        toast({
          title: 'Error',
          description: error?.message ?? 'No se pudo agregar el contacto',
          variant: 'destructive'
        })
      }
    } catch (error) {
      console.error('Error adding contact:', error)
      toast({
        title: 'Error',
        description: 'Error al agregar contacto',
        variant: 'destructive'
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleEditContact = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingContact) return
    
    setIsLoading(true)
    
    try {
      const response = await fetch(`/api/contacts/${editingContact.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          phone: formData.phone,
          groupId: formData.groupId || null
        })
      })
      
      if (response.ok) {
        toast({
          title: 'Éxito',
          description: 'Contacto actualizado correctamente'
        })
        setIsEditDialogOpen(false)
        setEditingContact(null)
        setFormData({ name: '', phone: '', groupId: '' })
        fetchContacts()
      } else {
        const error = await response.json()
        toast({
          title: 'Error',
          description: error?.message ?? 'No se pudo actualizar el contacto',
          variant: 'destructive'
        })
      }
    } catch (error) {
      console.error('Error editing contact:', error)
      toast({
        title: 'Error',
        description: 'Error al actualizar contacto',
        variant: 'destructive'
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleAddGroup = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    
    try {
      const response = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(groupFormData)
      })
      
      if (response.ok) {
        toast({
          title: 'Éxito',
          description: 'Grupo creado correctamente'
        })
        setIsGroupDialogOpen(false)
        setGroupFormData({ name: '', color: '#3B82F6' })
        fetchGroups()
      } else {
        const error = await response.json()
        toast({
          title: 'Error',
          description: error?.message ?? 'No se pudo crear el grupo',
          variant: 'destructive'
        })
      }
    } catch (error) {
      console.error('Error creating group:', error)
      toast({
        title: 'Error',
        description: 'Error al crear grupo',
        variant: 'destructive'
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteContact = async (contactId: string) => {
    if (!confirm('¿Estás seguro de que quieres eliminar este contacto?')) return
    
    try {
      const response = await fetch(`/api/contacts/${contactId}`, {
        method: 'DELETE'
      })
      
      if (response.ok) {
        toast({
          title: 'Éxito',
          description: 'Contacto eliminado correctamente'
        })
        fetchContacts()
      } else {
        const error = await response.json()
        toast({
          title: 'Error',
          description: error?.message ?? 'No se pudo eliminar el contacto',
          variant: 'destructive'
        })
      }
    } catch (error) {
      console.error('Error deleting contact:', error)
      toast({
        title: 'Error',
        description: 'Error al eliminar contacto',
        variant: 'destructive'
      })
    }
  }

  const handleDeleteGroup = async (groupId: string) => {
    if (!confirm('¿Estás seguro de que quieres eliminar este grupo? Los contactos no se eliminarán.')) return
    
    try {
      const response = await fetch(`/api/groups/${groupId}`, {
        method: 'DELETE'
      })
      
      if (response.ok) {
        toast({
          title: 'Éxito',
          description: 'Grupo eliminado correctamente'
        })
        fetchGroups()
        fetchContacts()
      } else {
        const error = await response.json()
        toast({
          title: 'Error',
          description: error?.message ?? 'No se pudo eliminar el grupo',
          variant: 'destructive'
        })
      }
    } catch (error) {
      console.error('Error deleting group:', error)
      toast({
        title: 'Error',
        description: 'Error al eliminar grupo',
        variant: 'destructive'
      })
    }
  }

  const handleDeleteAllContacts = async () => {
    if (!confirm('⚠️ ADVERTENCIA: ¿Estás seguro de que quieres eliminar TODOS los contactos? Esta acción no se puede deshacer.')) return
    
    setIsLoading(true)
    try {
      const response = await fetch('/api/contacts', {
        method: 'DELETE'
      })
      
      if (response.ok) {
        const result = await response.json()
        toast({
          title: 'Éxito',
          description: `${result?.count ?? 0} contactos eliminados correctamente`
        })
        fetchContacts()
      } else {
        const error = await response.json()
        toast({
          title: 'Error',
          description: error?.message ?? 'No se pudo eliminar los contactos',
          variant: 'destructive'
        })
      }
    } catch (error) {
      console.error('Error deleting all contacts:', error)
      toast({
        title: 'Error',
        description: 'Error al eliminar contactos',
        variant: 'destructive'
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleCsvUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!csvFile) return
    
    setIsLoading(true)
    const formData = new FormData()
    formData.append('file', csvFile)
    if (csvGroupId) {
      formData.append('groupId', csvGroupId)
    }
    
    try {
      const response = await fetch('/api/contacts/import', {
        method: 'POST',
        body: formData
      })
      
      if (response.ok) {
        const result = await response.json()
        const totalProcessed = result.total || (result.imported + result.skipped)
        const message = `✅ Procesadas ${totalProcessed.toLocaleString()} líneas:\n${result.imported.toLocaleString()} nuevos contactos importados\n${result.skipped.toLocaleString()} duplicados omitidos`
        
        toast({
          title: 'Importación Completada',
          description: message,
          duration: 8000 // Más tiempo para leer el resultado
        })
        
        if (result.totalErrors > 0) {
          toast({
            title: 'Advertencia',
            description: `${result.totalErrors} líneas con errores (ver consola para detalles)`,
            variant: 'destructive',
            duration: 6000
          })
        }
        
        setCsvFile(null)
        setCsvGroupId('')
        fetchContacts()
      } else {
        const error = await response.json()
        toast({
          title: 'Error',
          description: error?.message ?? 'No se pudo importar el archivo CSV',
          variant: 'destructive'
        })
      }
    } catch (error) {
      console.error('Error uploading CSV:', error)
      toast({
        title: 'Error',
        description: 'Error al importar archivo CSV',
        variant: 'destructive'
      })
    } finally {
      setIsLoading(false)
    }
  }

  const openEditDialog = (contact: Contact) => {
    setEditingContact(contact)
    setFormData({ 
      name: contact.name, 
      phone: contact.phone,
      groupId: contact.groupId || ''
    })
    setIsEditDialogOpen(true)
  }

  const handleExportContacts = () => {
    if (filteredContacts.length === 0) {
      toast({
        title: 'Sin contactos',
        description: 'No hay contactos para exportar',
        variant: 'destructive'
      })
      return
    }

    const csvHeader = 'Nombre,Numero,Grupo,Fecha de Creacion\n'
    const csvRows = filteredContacts.map(contact => 
      `"${contact.name}","${contact.phone}","${contact.group?.name || 'Sin grupo'}","${new Date(contact.createdAt).toLocaleString()}"`
    ).join('\n')
    const csvContent = csvHeader + csvRows

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    
    link.setAttribute('href', url)
    link.setAttribute('download', `contactos_${new Date().toISOString().split('T')[0]}.csv`)
    link.style.visibility = 'hidden'
    
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    toast({
      title: 'Éxito',
      description: `${filteredContacts.length} contactos exportados correctamente`
    })
  }

  const colorOptions = [
    { value: '#3B82F6', label: 'Azul' },
    { value: '#10B981', label: 'Verde' },
    { value: '#F59E0B', label: 'Naranja' },
    { value: '#EF4444', label: 'Rojo' },
    { value: '#8B5CF6', label: 'Púrpura' },
    { value: '#EC4899', label: 'Rosa' },
    { value: '#6366F1', label: 'Índigo' },
    { value: '#14B8A6', label: 'Turquesa' },
  ]

  return (
    <>
      <Header />
      <main className="container mx-auto max-w-7xl px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-2">
            <Users className="h-8 w-8 text-blue-600" />
            <h1 className="text-3xl font-bold text-gray-900">Gestión de Contactos</h1>
          </div>
          <div className="flex gap-2">
            <Badge variant="outline" className="text-lg px-4 py-2">
              {filteredContacts.length} contactos
            </Badge>
          </div>
        </div>

        <div className="space-y-6">
          {/* Botones de navegación */}
          <div className="inline-flex h-10 items-center justify-center rounded-md bg-gray-100 p-1 max-w-md">
            <Button
              variant={activeView === 'contacts' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setActiveView('contacts')}
              className="flex items-center gap-2"
            >
              <Users className="h-4 w-4" />
              Contactos
            </Button>
            <Button
              variant={activeView === 'groups' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setActiveView('groups')}
              className="flex items-center gap-2"
            >
              <Tag className="h-4 w-4" />
              Grupos
            </Button>
          </div>

          {/* VISTA: CONTACTOS */}
          {activeView === 'contacts' && (
            <div className="space-y-6">
            {/* Filtros y Acciones */}
            <div className="flex flex-col lg:flex-row gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                <Input
                  placeholder="Buscar por nombre, teléfono o grupo..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              
              <Select value={selectedGroupFilter} onValueChange={setSelectedGroupFilter}>
                <SelectTrigger className="w-[200px]">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Filtrar por grupo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los grupos</SelectItem>
                  <SelectItem value="ungrouped">Sin grupo</SelectItem>
                  {groups.map(group => (
                    <SelectItem key={group.id} value={group.id}>
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-3 h-3 rounded-full" 
                          style={{ backgroundColor: group.color || '#3B82F6' }}
                        />
                        {group.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button 
                onClick={handleExportContacts}
                variant="outline"
                disabled={filteredContacts.length === 0}
                className="border-green-600 text-green-600 hover:bg-green-50"
              >
                <Download className="h-4 w-4 mr-2" />
                Exportar
              </Button>

              <Button 
                onClick={handleDeleteAllContacts}
                variant="outline"
                disabled={contacts.length === 0 || isLoading}
                className="border-red-600 text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Eliminar Todos
              </Button>

              <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="bg-blue-600 hover:bg-blue-700">
                    <Plus className="h-4 w-4 mr-2" />
                    Agregar
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Agregar Nuevo Contacto</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleAddContact} className="space-y-4">
                    <div>
                      <Label htmlFor="name">Nombre</Label>
                      <Input
                        id="name"
                        value={formData.name}
                        onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="phone">Número de Teléfono</Label>
                      <Input
                        id="phone"
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                        placeholder="+1234567890"
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="group">Grupo (Opcional)</Label>
                      <Select 
                        value={formData.groupId || 'none'} 
                        onValueChange={(value) => setFormData(prev => ({ ...prev, groupId: value === 'none' ? '' : value }))}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Sin grupo" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Sin grupo</SelectItem>
                          {groups.map(group => (
                            <SelectItem key={group.id} value={group.id}>
                              {group.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex gap-2">
                      <Button type="submit" disabled={isLoading} className="flex-1">
                        {isLoading ? 'Agregando...' : 'Agregar'}
                      </Button>
                      <Button type="button" variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                        Cancelar
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>

            {/* CSV Import */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Upload className="h-5 w-5" />
                  Importar desde CSV (Optimizado para archivos grandes)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCsvUpload} className="space-y-4">
                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <Label>Archivo CSV (formato: nombre, numero)</Label>
                      <Input
                        type="file"
                        accept=".csv"
                        onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Asignar a Grupo (Opcional)</Label>
                      <Select value={csvGroupId || 'none'} onValueChange={(v) => setCsvGroupId(v === 'none' ? '' : v)}>
                        <SelectTrigger className="mt-1">
                          <SelectValue placeholder="Sin grupo" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Sin grupo</SelectItem>
                          {groups.map(group => (
                            <SelectItem key={group.id} value={group.id}>
                              {group.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <Button type="submit" disabled={!csvFile || isLoading} variant="outline">
                      {isLoading ? 'Importando...' : 'Importar CSV'}
                    </Button>
                    <p className="text-sm text-gray-500">
                      ⚡ Procesamiento optimizado por lotes de 100 contactos
                    </p>
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* Lista de Contactos */}
            <div className="grid gap-4">
              {filteredContacts.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center text-gray-500">
                    {searchTerm || selectedGroupFilter !== 'all' 
                      ? 'No se encontraron contactos con los filtros aplicados' 
                      : 'No hay contactos aún. ¡Agrega algunos!'}
                  </CardContent>
                </Card>
              ) : (
                filteredContacts.map((contact) => (
                  <Card key={contact.id} className="hover:shadow-md transition-shadow">
                    <CardContent className="p-6">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="font-semibold text-lg text-gray-900">{contact.name}</h3>
                            {contact.group && (
                              <Badge 
                                style={{ 
                                  backgroundColor: contact.group.color || '#3B82F6',
                                  color: 'white'
                                }}
                              >
                                {contact.group.name}
                              </Badge>
                            )}
                          </div>
                          <p className="text-gray-600">{contact.phone}</p>
                          <p className="text-sm text-gray-400">
                            Agregado: {new Date(contact.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openEditDialog(contact)}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDeleteContact(contact.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
            </div>
          )}

          {/* VISTA: GRUPOS */}
          {activeView === 'groups' && (
            <div className="space-y-6">
            <div className="flex justify-between items-center">
              <p className="text-gray-600">
                Organiza tus contactos en grupos para facilitar el envío de mensajes masivos
              </p>
              <Dialog open={isGroupDialogOpen} onOpenChange={setIsGroupDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="bg-purple-600 hover:bg-purple-700">
                    <FolderPlus className="h-4 w-4 mr-2" />
                    Crear Grupo
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Crear Nuevo Grupo</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleAddGroup} className="space-y-4">
                    <div>
                      <Label htmlFor="group-name">Nombre del Grupo</Label>
                      <Input
                        id="group-name"
                        value={groupFormData.name}
                        onChange={(e) => setGroupFormData(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="Ej: Clientes VIP"
                        required
                      />
                    </div>
                    <div>
                      <Label>Color del Grupo</Label>
                      <div className="grid grid-cols-4 gap-2 mt-2">
                        {colorOptions.map(option => (
                          <button
                            key={option.value}
                            type="button"
                            className={`h-10 rounded-md border-2 transition-all ${
                              groupFormData.color === option.value 
                                ? 'border-gray-900 scale-110' 
                                : 'border-gray-200'
                            }`}
                            style={{ backgroundColor: option.value }}
                            onClick={() => setGroupFormData(prev => ({ ...prev, color: option.value }))}
                            title={option.label}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button type="submit" disabled={isLoading} className="flex-1">
                        {isLoading ? 'Creando...' : 'Crear Grupo'}
                      </Button>
                      <Button type="button" variant="outline" onClick={() => setIsGroupDialogOpen(false)}>
                        Cancelar
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {groups.length === 0 ? (
                <Card className="col-span-full">
                  <CardContent className="py-8 text-center text-gray-500">
                    No hay grupos creados. ¡Crea uno para organizar tus contactos!
                  </CardContent>
                </Card>
              ) : (
                groups.map((group) => (
                  <Card key={group.id} className="hover:shadow-md transition-shadow">
                    <CardContent className="p-6">
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <div 
                            className="w-4 h-4 rounded-full"
                            style={{ backgroundColor: group.color || '#3B82F6' }}
                          />
                          <h3 className="font-semibold text-lg">{group.name}</h3>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteGroup(group.id)}
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      </div>
                      <div className="flex items-center justify-between text-sm text-gray-600">
                        <span>{group._count?.contacts ?? 0} contactos</span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedGroupFilter(group.id)
                            setActiveView('contacts')
                          }}
                        >
                          Ver contactos
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
            </div>
          )}
        </div>

        {/* Edit Dialog */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar Contacto</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleEditContact} className="space-y-4">
              <div>
                <Label htmlFor="edit-name">Nombre</Label>
                <Input
                  id="edit-name"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  required
                />
              </div>
              <div>
                <Label htmlFor="edit-phone">Número de Teléfono</Label>
                <Input
                  id="edit-phone"
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                  placeholder="+1234567890"
                  required
                />
              </div>
              <div>
                <Label htmlFor="edit-group">Grupo (Opcional)</Label>
                <Select 
                  value={formData.groupId || 'none'} 
                  onValueChange={(value) => setFormData(prev => ({ ...prev, groupId: value === 'none' ? '' : value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Sin grupo" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin grupo</SelectItem>
                    {groups.map(group => (
                      <SelectItem key={group.id} value={group.id}>
                        {group.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={isLoading} className="flex-1">
                  {isLoading ? 'Actualizando...' : 'Actualizar'}
                </Button>
                <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                  Cancelar
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </main>
    </>
  )
}
