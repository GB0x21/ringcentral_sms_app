

'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, XCircle, AlertCircle, Loader2 } from 'lucide-react';

export default function SetupPage() {
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; error?: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [jwtToken, setJwtToken] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveResult, setSaveResult] = useState<{ success: boolean; message: string } | null>(null);
  const [configStatus, setConfigStatus] = useState<any>(null);
  const [phoneNumbers, setPhoneNumbers] = useState<any[]>([]);
  const [loadingNumbers, setLoadingNumbers] = useState(false);

  useEffect(() => {
    checkConfigStatus();
    // Don't auto-fetch phone numbers on load - let user do it after testing connection
  }, []);

  const checkConfigStatus = async () => {
    try {
      const response = await fetch('/api/setup');
      const data = await response.json();
      setConfigStatus(data);
    } catch (error) {
      console.error('Error checking config status:', error);
    }
  };

  const fetchPhoneNumbers = async () => {
    setLoadingNumbers(true);
    try {
      const response = await fetch('/api/phone-numbers');
      const data = await response.json();
      if (data.success) {
        setPhoneNumbers(data.phoneNumbers || []);
      }
    } catch (error) {
      console.error('Error fetching phone numbers:', error);
    } finally {
      setLoadingNumbers(false);
    }
  };

  const testConnection = async () => {
    setTesting(true);
    setTestResult(null);
    
    try {
      const response = await fetch('/api/test-connection');
      const data = await response.json();
      setTestResult(data);
      
      // Si la conexión es exitosa, intentar obtener números de teléfono
      if (data.success) {
        fetchPhoneNumbers();
      }
    } catch (error: any) {
      setTestResult({
        success: false,
        message: 'Error al conectar con el servidor',
        error: error.message
      });
    } finally {
      setTesting(false);
    }
  };

  const saveJwtToken = async () => {
    setSaving(true);
    setSaveResult(null);
    
    try {
      const response = await fetch('/api/setup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ jwtToken: jwtToken.trim() }),
      });
      
      const data = await response.json();
      
      if (response.ok) {
        setSaveResult({ success: true, message: data.message });
        setJwtToken('');
        setTimeout(() => {
          window.location.reload();
        }, 2000);
      } else {
        setSaveResult({ success: false, message: data.message || 'Error al guardar el token' });
      }
    } catch (error: any) {
      setSaveResult({
        success: false,
        message: 'Error al conectar con el servidor: ' + error.message
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container mx-auto py-8 px-4 max-w-4xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Configuración de RingCentral</h1>
        <p className="text-muted-foreground">
          Configura tus credenciales de RingCentral para comenzar a enviar SMS
        </p>
      </div>

      <div className="space-y-6">
        {/* Estado de Conexión */}
        <Card>
          <CardHeader>
            <CardTitle>Estado de Conexión</CardTitle>
            <CardDescription>Verifica que tu aplicación pueda conectarse a RingCentral</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <Button onClick={testConnection} disabled={testing} className="w-full">
                {testing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Probando conexión...
                  </>
                ) : (
                  'Probar Conexión'
                )}
              </Button>

              {testResult && (
                <Alert variant={testResult.success ? 'default' : 'destructive'}>
                  <div className="flex items-start gap-2">
                    {testResult.success ? (
                      <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5" />
                    ) : (
                      <XCircle className="h-5 w-5 mt-0.5" />
                    )}
                    <div className="flex-1">
                      <AlertDescription className="font-semibold">
                        {testResult.message}
                      </AlertDescription>
                      {testResult.error && (
                        <AlertDescription className="text-sm mt-1 opacity-90">
                          {testResult.error}
                        </AlertDescription>
                      )}
                      {testResult.success && (
                        <AlertDescription className="text-sm mt-1 opacity-90">
                          Número de teléfono: {(testResult as any).phoneNumber}
                        </AlertDescription>
                      )}
                    </div>
                  </div>
                </Alert>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Números de Teléfono Disponibles */}
        {phoneNumbers.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Números de Teléfono Disponibles para SMS</CardTitle>
              <CardDescription>
                Estos son los números habilitados para enviar SMS en tu cuenta de RingCentral
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {phoneNumbers.map((num, index) => (
                  <div 
                    key={index}
                    className="flex items-center justify-between p-3 border rounded-lg bg-muted/50"
                  >
                    <div>
                      <p className="font-mono font-semibold text-lg">{num.phoneNumber}</p>
                      <div className="flex gap-2 mt-1">
                        <Badge variant="outline" className="text-xs">
                          {num.type}
                        </Badge>
                        {num.usageType && (
                          <Badge variant="outline" className="text-xs">
                            {num.usageType}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <CheckCircle2 className="h-5 w-5 text-green-600" />
                  </div>
                ))}
              </div>
              <Alert className="mt-4">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="text-sm">
                  <strong>Nota:</strong> La aplicación usará automáticamente el primer número disponible con capacidad de envío de SMS. 
                  Si deseas usar un número específico, puedes configurarlo en el archivo .env con la variable RINGCENTRAL_PHONE_NUMBER.
                </AlertDescription>
              </Alert>
            </CardContent>
          </Card>
        )}

        {loadingNumbers && phoneNumbers.length === 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Números de Teléfono</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                <span className="ml-2 text-muted-foreground">Cargando números disponibles...</span>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Configurar JWT Token */}
        <Card>
          <CardHeader>
            <CardTitle>Configurar JWT Token</CardTitle>
            <CardDescription>Pega tu JWT token de RingCentral aquí</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <Label className="text-sm text-muted-foreground">Client ID</Label>
                  <p className="font-mono text-sm mt-1">{configStatus?.clientId || '4isbT1TTxn9esggxnHOkC1'}</p>
                </div>
                <div>
                  <Label className="text-sm text-muted-foreground">Número de Teléfono</Label>
                  <p className="font-mono text-sm mt-1">{configStatus?.phoneNumber || '(No configurado)'}</p>
                </div>
                <div className="col-span-2">
                  <Label className="text-sm text-muted-foreground">JWT Token</Label>
                  {configStatus?.configured ? (
                    <Badge variant="default" className="mt-1 bg-green-600">
                      <CheckCircle2 className="h-3 w-3 mr-1" />
                      Configurado ({configStatus?.jwtTokenLength} caracteres)
                    </Badge>
                  ) : (
                    <Badge variant="destructive" className="mt-1">
                      <XCircle className="h-3 w-3 mr-1" />
                      No configurado
                    </Badge>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="jwtToken">JWT Token</Label>
                <Textarea
                  id="jwtToken"
                  placeholder="Pega tu JWT token aquí (debe empezar con 'eyJ...')"
                  value={jwtToken}
                  onChange={(e) => setJwtToken(e.target.value)}
                  rows={6}
                  className="font-mono text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  El token debe tener más de 100 caracteres y empezar con "eyJ"
                </p>
              </div>

              <Button 
                onClick={saveJwtToken} 
                disabled={saving || !jwtToken.trim() || jwtToken.length < 100}
                className="w-full"
              >
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  'Guardar JWT Token'
                )}
              </Button>

              {saveResult && (
                <Alert variant={saveResult.success ? 'default' : 'destructive'}>
                  <div className="flex items-start gap-2">
                    {saveResult.success ? (
                      <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5" />
                    ) : (
                      <XCircle className="h-5 w-5 mt-0.5" />
                    )}
                    <AlertDescription>
                      {saveResult.message}
                    </AlertDescription>
                  </div>
                </Alert>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Guía de Configuración */}
        <Card>
          <CardHeader>
            <CardTitle>Guía de Configuración JWT</CardTitle>
            <CardDescription>Sigue estos pasos para obtener tu JWT token</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="bg-muted p-4 rounded-lg space-y-3">
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-bold">
                    1
                  </div>
                  <div>
                    <p className="font-medium">Accede a la Consola de Desarrolladores</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Ve a{' '}
                      <a 
                        href="https://developers.ringcentral.com/console" 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-primary hover:underline"
                      >
                        developers.ringcentral.com/console
                      </a>
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-bold">
                    2
                  </div>
                  <div>
                    <p className="font-medium">Configura tu aplicación</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Asegúrate de que tu aplicación esté configurada con "JWT auth flow" y que tenga permisos de SMS
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-bold">
                    3
                  </div>
                  <div>
                    <p className="font-medium">Genera el JWT Token</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Haz clic en tu nombre (esquina superior derecha) → "Credentials" → "Create JWT"
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-bold">
                    4
                  </div>
                  <div>
                    <p className="font-medium">Copia y pega el token</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Copia el JWT token generado (es una cadena muy larga que empieza con "eyJ") y pégalo en el formulario arriba
                    </p>
                  </div>
                </div>
              </div>

              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="text-sm">
                  <strong>Nota:</strong> El JWT token expira después de un tiempo. Si dejas de poder enviar mensajes, genera un nuevo token y actualízalo aquí.
                </AlertDescription>
              </Alert>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
