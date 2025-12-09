
import Link from 'next/link'
import { MessageSquare, Users, History, Upload } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { WorkerStatus } from './_components/worker-status'

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-blue-100">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-blue-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/60">
        <div className="container mx-auto max-w-6xl px-4">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-8 w-8 text-blue-600" />
              <span className="text-xl font-bold text-gray-900">SMS Manager</span>
            </div>
            <nav className="flex items-center gap-4">
              <Link href="/contacts">
                <Button variant="ghost" size="sm" className="text-gray-700 hover:text-blue-600">
                  <Users className="h-4 w-4 mr-2" />
                  Contactos
                </Button>
              </Link>
              <Link href="/send">
                <Button variant="ghost" size="sm" className="text-gray-700 hover:text-blue-600">
                  <MessageSquare className="h-4 w-4 mr-2" />
                  Enviar
                </Button>
              </Link>
              <Link href="/history">
                <Button variant="ghost" size="sm" className="text-gray-700 hover:text-blue-600">
                  <History className="h-4 w-4 mr-2" />
                  Historial
                </Button>
              </Link>
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto max-w-6xl px-4 py-12">
        {/* Hero Section */}
        <div className="text-center mb-16">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            Gestión Completa de <span className="text-blue-600">SMS Masivos</span>
          </h1>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            Envía mensajes SMS y MMS a múltiples contactos con RingCentral API de forma rápida y eficiente
          </p>
        </div>

        {/* Feature Cards */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
          <Card className="group hover:shadow-lg transition-all duration-300 border-blue-100 hover:border-blue-200">
            <CardHeader>
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4 group-hover:bg-blue-200 transition-colors">
                <Users className="h-6 w-6 text-blue-600" />
              </div>
              <CardTitle className="text-lg">Gestión de Contactos</CardTitle>
              <CardDescription>
                Administra tus contactos, agrégalos manualmente o importa desde CSV
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/contacts">
                <Button className="w-full bg-blue-600 hover:bg-blue-700">
                  Ver Contactos
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="group hover:shadow-lg transition-all duration-300 border-blue-100 hover:border-blue-200">
            <CardHeader>
              <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4 group-hover:bg-green-200 transition-colors">
                <MessageSquare className="h-6 w-6 text-green-600" />
              </div>
              <CardTitle className="text-lg">Envío de Mensajes</CardTitle>
              <CardDescription>
                Envía SMS individuales o masivos con rate limiting automático
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/send">
                <Button className="w-full bg-green-600 hover:bg-green-700">
                  Enviar SMS
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="group hover:shadow-lg transition-all duration-300 border-blue-100 hover:border-blue-200">
            <CardHeader>
              <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4 group-hover:bg-purple-200 transition-colors">
                <Upload className="h-6 w-6 text-purple-600" />
              </div>
              <CardTitle className="text-lg">Soporte MMS</CardTitle>
              <CardDescription>
                Envía imágenes junto con tus mensajes de texto
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/send">
                <Button className="w-full bg-purple-600 hover:bg-purple-700">
                  Enviar MMS
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="group hover:shadow-lg transition-all duration-300 border-blue-100 hover:border-blue-200">
            <CardHeader>
              <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4 group-hover:bg-orange-200 transition-colors">
                <History className="h-6 w-6 text-orange-600" />
              </div>
              <CardTitle className="text-lg">Historial Completo</CardTitle>
              <CardDescription>
                Revisa todos los mensajes enviados con su estado de entrega
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/history">
                <Button className="w-full bg-orange-600 hover:bg-orange-700">
                  Ver Historial
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Worker Status */}
        <div className="mb-12">
          <WorkerStatus />
        </div>

        {/* Stats Section */}
        <div className="bg-white rounded-xl shadow-sm border border-blue-100 p-8">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Características Principales</h2>
            <p className="text-gray-600">Toda la funcionalidad que necesitas para gestionar tus campañas SMS</p>
          </div>
          
          <div className="grid md:grid-cols-3 gap-8">
            <div className="text-center">
              <div className="text-3xl font-bold text-blue-600 mb-2">3</div>
              <div className="text-sm text-gray-600">SMS por minuto</div>
              <div className="text-xs text-gray-500 mt-1">Rate limiting automático (20s)</div>
            </div>
            
            <div className="text-center">
              <div className="text-3xl font-bold text-green-600 mb-2">CSV</div>
              <div className="text-sm text-gray-600">Importación masiva</div>
              <div className="text-xs text-gray-500 mt-1">Formato: nombre, numero</div>
            </div>
            
            <div className="text-center">
              <div className="text-3xl font-bold text-purple-600 mb-2">1.5MB</div>
              <div className="text-sm text-gray-600">Tamaño máximo MMS</div>
              <div className="text-xs text-gray-500 mt-1">JPG, PNG, GIF, BMP</div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
