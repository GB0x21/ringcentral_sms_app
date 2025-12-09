
'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MessageSquare, Users, History, Send, Settings, BarChart3, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SystemRestartButton } from '@/components/system-restart-button'

export function Header() {
  const pathname = usePathname()
  
  const isActive = (path: string) => pathname === path

  return (
    <header className="sticky top-0 z-40 border-b border-blue-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/60">
      <div className="container mx-auto max-w-6xl px-4">
        <div className="flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <MessageSquare className="h-8 w-8 text-blue-600" />
            <span className="text-xl font-bold text-gray-900">SMS Manager</span>
          </Link>
          
          <nav className="flex items-center gap-2">
            <Link href="/contacts">
              <Button 
                variant={isActive('/contacts') ? 'default' : 'ghost'} 
                size="sm" 
                className={isActive('/contacts') ? 'bg-blue-600 hover:bg-blue-700' : 'text-gray-700 hover:text-blue-600'}
              >
                <Users className="h-4 w-4 mr-2" />
                Contactos
              </Button>
            </Link>
            
            <Link href="/send">
              <Button 
                variant={isActive('/send') ? 'default' : 'ghost'} 
                size="sm"
                className={isActive('/send') ? 'bg-blue-600 hover:bg-blue-700' : 'text-gray-700 hover:text-blue-600'}
              >
                <Send className="h-4 w-4 mr-2" />
                Enviar
              </Button>
            </Link>
            
            <Link href="/campaigns">
              <Button 
                variant={isActive('/campaigns') ? 'default' : 'ghost'} 
                size="sm"
                className={isActive('/campaigns') ? 'bg-blue-600 hover:bg-blue-700' : 'text-gray-700 hover:text-blue-600'}
              >
                <BarChart3 className="h-4 w-4 mr-2" />
                Campañas
              </Button>
            </Link>
            
            <Link href="/history">
              <Button 
                variant={isActive('/history') ? 'default' : 'ghost'} 
                size="sm"
                className={isActive('/history') ? 'bg-blue-600 hover:bg-blue-700' : 'text-gray-700 hover:text-blue-600'}
              >
                <History className="h-4 w-4 mr-2" />
                Historial
              </Button>
            </Link>
            
            <Link href="/logs">
              <Button 
                variant={isActive('/logs') ? 'default' : 'ghost'} 
                size="sm"
                className={isActive('/logs') ? 'bg-blue-600 hover:bg-blue-700' : 'text-gray-700 hover:text-blue-600'}
              >
                <FileText className="h-4 w-4 mr-2" />
                Logs
              </Button>
            </Link>
            
            <Link href="/setup">
              <Button 
                variant={isActive('/setup') ? 'default' : 'ghost'} 
                size="sm"
                className={isActive('/setup') ? 'bg-blue-600 hover:bg-blue-700' : 'text-gray-700 hover:text-blue-600'}
              >
                <Settings className="h-4 w-4 mr-2" />
                Configuración
              </Button>
            </Link>
            
            <div className="h-8 w-px bg-gray-300 mx-2" />
            
            <SystemRestartButton />
          </nav>
        </div>
      </div>
    </header>
  )
}
