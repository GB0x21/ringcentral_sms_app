'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, RefreshCw, Search, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';

interface Log {
  id: string;
  level: string;
  category: string;
  operation: string;
  message: string;
  details: string | null;
  contactId: string | null;
  campaignId: string | null;
  messageId: string | null;
  createdAt: string;
}

interface LogsResponse {
  logs: Log[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  stats: {
    last24h: Record<string, number>;
    total: number;
  };
}

export default function LogsClient() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 0,
  });
  
  // Filtros
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const fetchLogs = async (page: number = 1) => {
    try {
      setLoading(true);
      
      const params = new URLSearchParams({
        page: page.toString(),
        limit: pagination.limit.toString(),
      });
      
      if (levelFilter !== 'all') params.append('level', levelFilter);
      if (categoryFilter !== 'all') params.append('category', categoryFilter);
      if (searchQuery) params.append('search', searchQuery);
      
      const response = await fetch(`/api/logs?${params}`);
      const data: LogsResponse = await response.json();
      
      if (response.ok) {
        setLogs(data.logs);
        setPagination(data.pagination);
        setStats(data.stats.last24h);
      } else {
        toast.error('Error al cargar logs');
      }
    } catch (error) {
      console.error('Error fetching logs:', error);
      toast.error('Error al cargar logs');
    } finally {
      setLoading(false);
    }
  };

  const handleCleanOldLogs = async () => {
    if (!confirm('¿Estás seguro de eliminar logs antiguos (>30 días)?')) return;
    
    try {
      const response = await fetch('/api/logs?daysToKeep=30', {
        method: 'DELETE',
      });
      
      const data = await response.json();
      
      if (response.ok) {
        toast.success(data.message);
        fetchLogs(1);
      } else {
        toast.error('Error al limpiar logs');
      }
    } catch (error) {
      console.error('Error cleaning logs:', error);
      toast.error('Error al limpiar logs');
    }
  };

  useEffect(() => {
    fetchLogs(1);
  }, [levelFilter, categoryFilter]);

  const handleSearch = () => {
    fetchLogs(1);
  };

  const getLevelIcon = (level: string) => {
    switch (level) {
      case 'error':
        return <AlertCircle className="h-4 w-4" />;
      case 'warn':
        return <AlertTriangle className="h-4 w-4" />;
      case 'success':
        return <CheckCircle2 className="h-4 w-4" />;
      default:
        return <Info className="h-4 w-4" />;
    }
  };

  const getLevelColor = (level: string) => {
    switch (level) {
      case 'error':
        return 'destructive';
      case 'warn':
        return 'warning';
      case 'success':
        return 'default';
      default:
        return 'secondary';
    }
  };

  const getCategoryColor = (category: string) => {
    const colors: Record<string, string> = {
      auth: 'bg-blue-500/10 text-blue-500',
      worker: 'bg-purple-500/10 text-purple-500',
      message: 'bg-green-500/10 text-green-500',
      campaign: 'bg-orange-500/10 text-orange-500',
      system: 'bg-red-500/10 text-red-500',
      api: 'bg-cyan-500/10 text-cyan-500',
      queue: 'bg-yellow-500/10 text-yellow-500',
    };
    return colors[category] || 'bg-gray-500/10 text-gray-500';
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('es-ES', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <div className="space-y-6">
      {/* Estadísticas */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Errores (24h)</CardTitle>
            <AlertCircle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.error || 0}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Advertencias (24h)</CardTitle>
            <AlertTriangle className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.warn || 0}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Éxitos (24h)</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.success || 0}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total</CardTitle>
            <Info className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pagination.total}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filtros */}
      <Card>
        <CardHeader>
          <CardTitle>Logs de Operaciones</CardTitle>
          <CardDescription>
            Historial completo de operaciones del sistema para debugging y auditoría
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <div className="flex gap-2">
                <Input
                  placeholder="Buscar en mensajes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                />
                <Button onClick={handleSearch} variant="secondary">
                  <Search className="h-4 w-4" />
                </Button>
              </div>
            </div>
            
            <Select value={levelFilter} onValueChange={setLevelFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Nivel" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los niveles</SelectItem>
                <SelectItem value="error">Solo errores</SelectItem>
                <SelectItem value="warn">Solo advertencias</SelectItem>
                <SelectItem value="success">Solo éxitos</SelectItem>
                <SelectItem value="info">Solo info</SelectItem>
              </SelectContent>
            </Select>
            
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Categoría" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="auth">Autenticación</SelectItem>
                <SelectItem value="worker">Worker</SelectItem>
                <SelectItem value="message">Mensajes</SelectItem>
                <SelectItem value="campaign">Campañas</SelectItem>
                <SelectItem value="system">Sistema</SelectItem>
                <SelectItem value="api">API</SelectItem>
                <SelectItem value="queue">Cola</SelectItem>
              </SelectContent>
            </Select>
            
            <Button onClick={() => fetchLogs(pagination.page)} variant="outline">
              <RefreshCw className="h-4 w-4 mr-2" />
              Actualizar
            </Button>
            
            <Button onClick={handleCleanOldLogs} variant="outline" className="text-red-500">
              <Trash2 className="h-4 w-4 mr-2" />
              Limpiar
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Lista de logs */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center text-muted-foreground">
              Cargando logs...
            </div>
          ) : logs.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              No se encontraron logs con los filtros aplicados
            </div>
          ) : (
            <div className="divide-y">
              {logs.map((log) => (
                <div key={log.id} className="p-4 hover:bg-muted/50 transition-colors">
                  <div className="flex items-start gap-4">
                    <div className="flex-shrink-0 mt-1">
                      {getLevelIcon(log.level)}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant={getLevelColor(log.level) as any}>
                          {log.level}
                        </Badge>
                        <Badge className={getCategoryColor(log.category)}>
                          {log.category}
                        </Badge>
                        <span className="text-sm font-medium">{log.operation}</span>
                        <span className="text-xs text-muted-foreground ml-auto">
                          {formatDate(log.createdAt)}
                        </span>
                      </div>
                      
                      <p className="text-sm text-foreground mb-2">{log.message}</p>
                      
                      {log.details && (
                        <div className="mt-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setExpandedLogId(expandedLogId === log.id ? null : log.id)}
                            className="h-7 text-xs"
                          >
                            {expandedLogId === log.id ? 'Ocultar' : 'Ver'} detalles
                          </Button>
                          
                          {expandedLogId === log.id && (
                            <pre className="mt-2 p-3 bg-muted rounded-lg text-xs overflow-x-auto">
                              {log.details}
                            </pre>
                          )}
                        </div>
                      )}
                      
                      {(log.contactId || log.campaignId || log.messageId) && (
                        <div className="flex gap-2 mt-2">
                          {log.contactId && (
                            <span className="text-xs text-muted-foreground">
                              Contacto: {log.contactId.substring(0, 8)}...
                            </span>
                          )}
                          {log.campaignId && (
                            <span className="text-xs text-muted-foreground">
                              Campaña: {log.campaignId.substring(0, 8)}...
                            </span>
                          )}
                          {log.messageId && (
                            <span className="text-xs text-muted-foreground">
                              Mensaje: {log.messageId.substring(0, 8)}...
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Paginación */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <div className="text-sm text-muted-foreground">
            Página {pagination.page} de {pagination.totalPages} ({pagination.total} logs en total)
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => fetchLogs(pagination.page - 1)}
              disabled={pagination.page === 1}
            >
              <ChevronLeft className="h-4 w-4 mr-2" />
              Anterior
            </Button>
            <Button
              variant="outline"
              onClick={() => fetchLogs(pagination.page + 1)}
              disabled={pagination.page === pagination.totalPages}
            >
              Siguiente
              <ChevronRight className="h-4 w-4 ml-2" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
