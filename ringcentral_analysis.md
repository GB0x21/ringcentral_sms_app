# Análisis de RingCentral SMS API

## Resumen General

Este documento contiene información recopilada del repositorio [ringcentral-tutorials/sms-api-nodejs-demo](https://github.com/ringcentral-tutorials/sms-api-nodejs-demo) y la documentación oficial de RingCentral sobre cómo implementar la integración con RingCentral API para enviar SMS y MMS.

---

## 1. Autenticación con RingCentral usando JWT

### Configuración del SDK con JWT

A diferencia del método tradicional username/password, la autenticación JWT es más segura y apropiada para aplicaciones server-side.

#### Instalación de dependencias
```bash
npm install ringcentral dotenv
```

#### Configuración básica con JWT

```javascript
const SDK = require('ringcentral');
require('dotenv').config();

// Inicializar el SDK
const rcsdk = new SDK({
  server: process.env.RINGCENTRAL_SERVER_URL, // https://platform.ringcentral.com (producción)
  clientId: process.env.RINGCENTRAL_CLIENT_ID,
  clientSecret: process.env.RINGCENTRAL_CLIENT_SECRET
});

const platform = rcsdk.platform();

// Autenticación con JWT
platform.login({
  jwt: process.env.RINGCENTRAL_JWT_TOKEN
})
.then(response => {
  console.log('Autenticación exitosa');
  // Aquí puedes realizar tus llamadas API
})
.catch(error => {
  console.error('Error de autenticación:', error);
});
```

#### Variables de Entorno Requeridas

```env
# URL del servidor (Producción)
RINGCENTRAL_SERVER_URL=https://platform.ringcentral.com
# URL del servidor (Sandbox/Testing)
# RINGCENTRAL_SERVER_URL=https://platform.devtest.ringcentral.com

# Credenciales de la aplicación
RINGCENTRAL_CLIENT_ID=tu_client_id
RINGCENTRAL_CLIENT_SECRET=tu_client_secret

# Token JWT (creado en RingCentral Developer Console)
RINGCENTRAL_JWT_TOKEN=tu_jwt_token

# Número de teléfono emisor
RINGCENTRAL_PHONE_NUMBER=+1234567890
```

### Cómo crear un JWT Token

1. Inicia sesión en [RingCentral Developer Console](https://developers.ringcentral.com/)
2. Ve a tu perfil → Credentials
3. Click en "Create JWT"
4. (Recomendado) Restringe el uso a tu aplicación específica para mayor seguridad
5. Copia el token generado

**⚠️ Importante sobre JWT:**
- El JWT token actúa como sustituto de username/password
- Debe almacenarse de forma segura (nunca en el código fuente)
- Los access tokens obtenidos tienen tiempo de expiración limitado
- Reutiliza los access tokens para evitar límites de tasa
- Es ideal para aplicaciones server-to-server

---

## 2. Envío de SMS Simples

### Ejemplo Básico

```javascript
const SDK = require('ringcentral');
require('dotenv').config();

const rcsdk = new SDK({
  server: process.env.RINGCENTRAL_SERVER_URL,
  clientId: process.env.RINGCENTRAL_CLIENT_ID,
  clientSecret: process.env.RINGCENTRAL_CLIENT_SECRET
});

const platform = rcsdk.platform();

// Función para enviar SMS
async function enviarSMS(numeroDestino, mensaje) {
  try {
    // Autenticación
    await platform.login({ jwt: process.env.RINGCENTRAL_JWT_TOKEN });
    
    // Parámetros del SMS
    const params = {
      from: { phoneNumber: process.env.RINGCENTRAL_PHONE_NUMBER },
      to: [{ phoneNumber: numeroDestino }],
      text: mensaje
    };
    
    // Enviar SMS
    const response = await platform.post('/account/~/extension/~/sms', params);
    const data = await response.json();
    
    console.log('SMS enviado exitosamente');
    console.log('Estado de entrega:', data.messageStatus);
    console.log('ID del mensaje:', data.id);
    
    return data;
  } catch (error) {
    console.error('Error al enviar SMS:', error);
    throw error;
  }
}

// Uso
enviarSMS('+1234567890', 'Hola desde RingCentral!')
  .then(result => console.log('Resultado:', result))
  .catch(error => console.error('Error:', error));
```

### Respuesta de la API

```json
{
  "id": 12345678,
  "to": [{ "phoneNumber": "+1234567890" }],
  "from": { "phoneNumber": "+0987654321" },
  "type": "SMS",
  "creationTime": "2025-10-28T10:00:00.000Z",
  "readStatus": "Unread",
  "priority": "Normal",
  "attachments": null,
  "direction": "Outbound",
  "availability": "Alive",
  "subject": "Text message",
  "messageStatus": "Sent",
  "conversationId": 123456789,
  "lastModifiedTime": "2025-10-28T10:00:00.000Z"
}
```

### Estados de Mensajes

- `Queued` - En cola para envío
- `Sent` - Enviado al carrier
- `Delivered` - Entregado al destinatario
- `DeliveryFailed` - Fallo en la entrega
- `SendingFailed` - Error al enviar

---

## 3. Envío de MMS con Imágenes Adjuntas

### Requisitos Adicionales

```bash
npm install form-data
```

### Ejemplo Completo

```javascript
const SDK = require('ringcentral');
const FormData = require('form-data');
const fs = require('fs');
require('dotenv').config();

const rcsdk = new SDK({
  server: process.env.RINGCENTRAL_SERVER_URL,
  clientId: process.env.RINGCENTRAL_CLIENT_ID,
  clientSecret: process.env.RINGCENTRAL_CLIENT_SECRET
});

const platform = rcsdk.platform();

// Función para enviar MMS con imagen
async function enviarMMS(numeroDestino, mensaje, rutaImagen) {
  try {
    // Autenticación
    await platform.login({ jwt: process.env.RINGCENTRAL_JWT_TOKEN });
    
    // Crear FormData
    const formData = new FormData();
    
    // Cuerpo del mensaje (JSON)
    const body = {
      from: { phoneNumber: process.env.RINGCENTRAL_PHONE_NUMBER },
      to: [{ phoneNumber: numeroDestino }],
      text: mensaje
    };
    
    // Agregar el cuerpo como JSON
    formData.append('body', Buffer.from(JSON.stringify(body)), {
      filename: 'body.json',
      contentType: 'application/json'
    });
    
    // Agregar la imagen como adjunto
    formData.append('attachment', fs.createReadStream(rutaImagen));
    
    // Enviar MMS
    const response = await platform.post('/account/~/extension/~/sms', formData);
    const data = await response.json();
    
    console.log('MMS enviado exitosamente');
    console.log('Estado de entrega:', data.messageStatus);
    console.log('ID del mensaje:', data.id);
    
    return data;
  } catch (error) {
    console.error('Error al enviar MMS:', error);
    throw error;
  }
}

// Uso
enviarMMS('+1234567890', 'Mira esta imagen!', './imagen.jpg')
  .then(result => console.log('Resultado:', result))
  .catch(error => console.error('Error:', error));
```

### Rastrear Estado de Entrega de MMS

```javascript
// Función para rastrear el estado de entrega
async function rastrearEstadoMMS(messageId) {
  const maxIntentos = 30; // máximo 30 segundos
  let intentos = 0;
  
  while (intentos < maxIntentos) {
    try {
      const response = await platform.get(
        `/account/~/extension/~/message-store/${messageId}`
      );
      const data = await response.json();
      
      console.log(`Estado actual: ${data.messageStatus}`);
      
      // Si el mensaje ya no está en cola, retornar
      if (data.messageStatus !== 'Queued') {
        return data;
      }
      
      // Esperar 1 segundo antes del siguiente intento
      await new Promise(resolve => setTimeout(resolve, 1000));
      intentos++;
    } catch (error) {
      console.error('Error al rastrear estado:', error);
      throw error;
    }
  }
  
  throw new Error('Timeout: El mensaje sigue en cola');
}

// Uso después de enviar MMS
const resultado = await enviarMMS('+1234567890', 'Test', './imagen.jpg');
const estadoFinal = await rastrearEstadoMMS(resultado.id);
console.log('Estado final:', estadoFinal.messageStatus);
```

### Formatos de Imagen Soportados

- JPEG (.jpg, .jpeg)
- PNG (.png)
- GIF (.gif)
- BMP (.bmp)

**⚠️ Limitaciones:**
- Tamaño máximo de archivo: 1.5 MB
- Máximo 10 adjuntos por mensaje

---

## 4. Estructura de las Peticiones API

### Endpoint Principal para SMS/MMS

```
POST /restapi/v1.0/account/~/extension/~/sms
```

**Forma corta:** `/account/~/extension/~/sms`

El símbolo `~` representa:
- `account/~` - La cuenta actual autenticada
- `extension/~` - La extensión actual del usuario

### Headers Comunes

```javascript
{
  'Content-Type': 'application/json',
  'Authorization': 'Bearer <access_token>'
}
```

**Nota:** El SDK maneja automáticamente la autenticación y headers.

### Estructura de Petición SMS (JSON)

```json
{
  "from": {
    "phoneNumber": "+1234567890"
  },
  "to": [
    {
      "phoneNumber": "+0987654321"
    }
  ],
  "text": "Mensaje de texto"
}
```

### Estructura de Petición MMS (multipart/form-data)

```
Content-Type: multipart/form-data; boundary=----Boundary

------Boundary
Content-Disposition: form-data; name="body"; filename="body.json"
Content-Type: application/json

{
  "from": {"phoneNumber": "+1234567890"},
  "to": [{"phoneNumber": "+0987654321"}],
  "text": "Mensaje con imagen"
}
------Boundary
Content-Disposition: form-data; name="attachment"; filename="imagen.jpg"
Content-Type: image/jpeg

<binary image data>
------Boundary--
```

### Otros Endpoints Útiles

#### Obtener mensajes
```
GET /account/~/extension/~/message-store
```

Parámetros opcionales:
- `readStatus`: 'Read' | 'Unread'
- `dateFrom`: fecha de inicio (ISO 8601)
- `dateTo`: fecha fin (ISO 8601)
- `perPage`: mensajes por página (max 100)
- `page`: número de página

#### Obtener un mensaje específico
```
GET /account/~/extension/~/message-store/{messageId}
```

#### Actualizar estado de lectura
```
PUT /account/~/extension/~/message-store/{messageId}
```

Body:
```json
{
  "readStatus": "Read"
}
```

#### Eliminar mensaje
```
DELETE /account/~/extension/~/message-store/{messageId}
```

---

## 5. Manejo de Rate Limiting

### Límites de Tasa por Defecto

RingCentral aplica límites de tasa organizados en grupos:

| Grupo | Límite por Minuto | APIs Típicas |
|-------|-------------------|--------------|
| Light | 50 requests/min | Message Store, Account Info |
| Medium | 40 requests/min | SMS/MMS Envío |
| Heavy | 10 requests/min | Operaciones complejas |
| Auth | 5 requests/min | Autenticación |

**Nota:** Los límites son por usuario y aplicación.

### Headers de Rate Limit

Cada respuesta de la API incluye headers informativos:

```javascript
// Ejemplo de headers en la respuesta
{
  'X-Rate-Limit-Group': 'medium',          // Grupo de la API
  'X-Rate-Limit-Limit': '40',              // Límite máximo
  'X-Rate-Limit-Remaining': '38',          // Requests restantes
  'X-Rate-Limit-Window': '60'              // Ventana de tiempo (segundos)
}
```

### Detectar Rate Limits

```javascript
async function enviarSMSConRateLimiting(numeroDestino, mensaje) {
  try {
    const response = await platform.post('/account/~/extension/~/sms', {
      from: { phoneNumber: process.env.RINGCENTRAL_PHONE_NUMBER },
      to: [{ phoneNumber: numeroDestino }],
      text: mensaje
    });
    
    // Verificar headers de rate limit
    const headers = response.headers;
    const remaining = headers.get('X-Rate-Limit-Remaining');
    const limit = headers.get('X-Rate-Limit-Limit');
    
    console.log(`Requests restantes: ${remaining}/${limit}`);
    
    // Si quedan pocos requests, esperar
    if (parseInt(remaining) < 5) {
      console.log('Advertencia: Cerca del límite de tasa');
    }
    
    return await response.json();
  } catch (error) {
    console.error('Error:', error);
    throw error;
  }
}
```

### Manejo del Error 429 (Too Many Requests)

```javascript
async function enviarSMSConReintento(numeroDestino, mensaje, maxReintentos = 3) {
  let intentos = 0;
  
  while (intentos < maxReintentos) {
    try {
      const response = await platform.post('/account/~/extension/~/sms', {
        from: { phoneNumber: process.env.RINGCENTRAL_PHONE_NUMBER },
        to: [{ phoneNumber: numeroDestino }],
        text: mensaje
      });
      
      return await response.json();
      
    } catch (error) {
      // Verificar si es error 429
      if (error.response && error.response.status === 429) {
        intentos++;
        
        // Obtener tiempo de espera del header Retry-After
        const retryAfter = error.response.headers.get('Retry-After') || 60;
        
        console.log(`Rate limit alcanzado. Esperando ${retryAfter} segundos...`);
        
        if (intentos < maxReintentos) {
          await new Promise(resolve => 
            setTimeout(resolve, parseInt(retryAfter) * 1000)
          );
        } else {
          throw new Error('Máximo de reintentos alcanzado');
        }
      } else {
        throw error;
      }
    }
  }
}
```

### Implementación de Cola para Mensajes Masivos

```javascript
class SMSQueue {
  constructor(platform, phoneNumber, requestsPerMinute = 35) {
    this.platform = platform;
    this.phoneNumber = phoneNumber;
    this.queue = [];
    this.isProcessing = false;
    this.requestsPerMinute = requestsPerMinute;
    this.delayBetweenRequests = (60 * 1000) / requestsPerMinute; // ms
  }
  
  // Agregar mensaje a la cola
  agregarMensaje(numeroDestino, mensaje, esImagen = false, rutaImagen = null) {
    return new Promise((resolve, reject) => {
      this.queue.push({
        numeroDestino,
        mensaje,
        esImagen,
        rutaImagen,
        resolve,
        reject
      });
      
      if (!this.isProcessing) {
        this.procesarCola();
      }
    });
  }
  
  // Procesar cola
  async procesarCola() {
    if (this.queue.length === 0) {
      this.isProcessing = false;
      return;
    }
    
    this.isProcessing = true;
    const item = this.queue.shift();
    
    try {
      let resultado;
      
      if (item.esImagen && item.rutaImagen) {
        resultado = await this.enviarMMS(
          item.numeroDestino,
          item.mensaje,
          item.rutaImagen
        );
      } else {
        resultado = await this.enviarSMS(
          item.numeroDestino,
          item.mensaje
        );
      }
      
      item.resolve(resultado);
      
    } catch (error) {
      item.reject(error);
    }
    
    // Esperar antes de procesar el siguiente
    await new Promise(resolve => 
      setTimeout(resolve, this.delayBetweenRequests)
    );
    
    // Procesar siguiente
    this.procesarCola();
  }
  
  async enviarSMS(numeroDestino, mensaje) {
    const response = await this.platform.post('/account/~/extension/~/sms', {
      from: { phoneNumber: this.phoneNumber },
      to: [{ phoneNumber: numeroDestino }],
      text: mensaje
    });
    return await response.json();
  }
  
  async enviarMMS(numeroDestino, mensaje, rutaImagen) {
    const FormData = require('form-data');
    const fs = require('fs');
    
    const formData = new FormData();
    const body = {
      from: { phoneNumber: this.phoneNumber },
      to: [{ phoneNumber: numeroDestino }],
      text: mensaje
    };
    
    formData.append('body', Buffer.from(JSON.stringify(body)), {
      filename: 'body.json',
      contentType: 'application/json'
    });
    formData.append('attachment', fs.createReadStream(rutaImagen));
    
    const response = await this.platform.post('/account/~/extension/~/sms', formData);
    return await response.json();
  }
}

// Uso de la cola
async function enviarMensajesMasivos() {
  await platform.login({ jwt: process.env.RINGCENTRAL_JWT_TOKEN });
  
  const cola = new SMSQueue(
    platform,
    process.env.RINGCENTRAL_PHONE_NUMBER,
    35 // 35 requests por minuto (por debajo del límite de 40)
  );
  
  const destinatarios = ['+1234567890', '+0987654321', '+1122334455'];
  
  // Agregar todos los mensajes a la cola
  const promesas = destinatarios.map(numero => 
    cola.agregarMensaje(numero, 'Mensaje masivo')
  );
  
  // Esperar a que todos se envíen
  const resultados = await Promise.all(promesas);
  console.log('Todos los mensajes enviados:', resultados);
}
```

### Mejores Prácticas para Rate Limiting

1. **Monitorear headers de rate limit**: Verifica siempre `X-Rate-Limit-Remaining`
2. **Implementar backoff exponencial**: Aumenta el tiempo de espera con cada reintento
3. **Usar colas**: Para operaciones masivas, implementa un sistema de cola
4. **Cachear access tokens**: Reutiliza tokens en lugar de autenticar repetidamente
5. **Manejar errores 429 gracefully**: Siempre implementa lógica de reintento
6. **Respetar Retry-After header**: Usa el valor del header para esperar

---

## 6. Recibir y Responder SMS (Webhooks/Subscriptions)

### Crear Suscripción para Notificaciones

```javascript
async function configurarNotificaciones() {
  await platform.login({ jwt: process.env.RINGCENTRAL_JWT_TOKEN });
  
  // Crear suscripción
  const subscription = rcsdk.createSubscription();
  
  // Eventos a escuchar
  const eventFilters = [
    '/account/~/extension/~/message-store/instant?type=SMS',
    '/account/~/extension/~/voicemail'
  ];
  
  subscription
    .setEventFilters(eventFilters)
    .register()
    .then(response => {
      console.log('Suscripción activa. Esperando notificaciones...');
    });
  
  // Manejar notificaciones
  subscription.on(subscription.events.notification, async (msg) => {
    if (msg.event.indexOf('/message-store/instant') > -1) {
      console.log('SMS recibido de:', msg.body.from.phoneNumber);
      console.log('Contenido:', msg.body.subject);
      
      // Responder automáticamente
      await responderSMS(msg.body.from.phoneNumber, 
        'Gracias por tu mensaje. Te responderemos pronto.');
    }
  });
}

async function responderSMS(numeroDestino, mensaje) {
  const response = await platform.post('/account/~/extension/~/sms', {
    from: { phoneNumber: process.env.RINGCENTRAL_PHONE_NUMBER },
    to: [{ phoneNumber: numeroDestino }],
    text: mensaje
  });
  
  console.log('Respuesta enviada');
  return await response.json();
}
```

---

## 7. Código de Ejemplo Completo - Aplicación Web

### Estructura Sugerida

```
ringcentral-sms-app/
├── .env                    # Credenciales (no subir a git)
├── .gitignore
├── package.json
├── server.js               # Servidor Express principal
├── ringcentral-service.js  # Servicio de RingCentral
└── public/
    ├── index.html          # Interfaz web
    └── app.js              # JavaScript del cliente
```

### ringcentral-service.js

```javascript
const SDK = require('ringcentral');
const FormData = require('form-data');
const fs = require('fs');
require('dotenv').config();

class RingCentralService {
  constructor() {
    this.rcsdk = new SDK({
      server: process.env.RINGCENTRAL_SERVER_URL,
      clientId: process.env.RINGCENTRAL_CLIENT_ID,
      clientSecret: process.env.RINGCENTRAL_CLIENT_SECRET
    });
    this.platform = this.rcsdk.platform();
    this.authenticated = false;
  }
  
  async authenticate() {
    if (this.authenticated) return;
    
    try {
      await this.platform.login({
        jwt: process.env.RINGCENTRAL_JWT_TOKEN
      });
      this.authenticated = true;
      console.log('✓ Autenticado con RingCentral');
    } catch (error) {
      console.error('Error de autenticación:', error);
      throw error;
    }
  }
  
  async enviarSMS(numeroDestino, mensaje) {
    await this.authenticate();
    
    const response = await this.platform.post('/account/~/extension/~/sms', {
      from: { phoneNumber: process.env.RINGCENTRAL_PHONE_NUMBER },
      to: [{ phoneNumber: numeroDestino }],
      text: mensaje
    });
    
    return await response.json();
  }
  
  async enviarMMS(numeroDestino, mensaje, rutaImagen) {
    await this.authenticate();
    
    const formData = new FormData();
    const body = {
      from: { phoneNumber: process.env.RINGCENTRAL_PHONE_NUMBER },
      to: [{ phoneNumber: numeroDestino }],
      text: mensaje
    };
    
    formData.append('body', Buffer.from(JSON.stringify(body)), {
      filename: 'body.json',
      contentType: 'application/json'
    });
    formData.append('attachment', fs.createReadStream(rutaImagen));
    
    const response = await this.platform.post('/account/~/extension/~/sms', formData);
    return await response.json();
  }
  
  async obtenerMensajes(filtros = {}) {
    await this.authenticate();
    
    const response = await this.platform.get('/account/~/extension/~/message-store', filtros);
    return await response.json();
  }
}

module.exports = new RingCentralService();
```

---

## 8. Referencias y Recursos

### Documentación Oficial
- [RingCentral Developer Guide](https://developers.ringcentral.com/)
- [JWT Authentication Guide](https://developers.ringcentral.com/guide/authentication/jwt/quick-start)
- [SMS API Reference](https://developers.ringcentral.com/api-reference/SMS/createSMSMessage)
- [Rate Limits Guide](https://developers.ringcentral.com/guide/basics/rate-limits)

### SDK y Herramientas
- [RingCentral Node.js SDK](https://github.com/ringcentral/ringcentral-js)
- [Repositorio de Ejemplos](https://github.com/ringcentral-tutorials/sms-api-nodejs-demo)
- [Developer Console](https://developers.ringcentral.com/my-account.html)

### Soporte
- [Developer Forum](https://community.ringcentral.com/developer-platform-apis-integrations-5)
- [Stack Overflow Tag: ringcentral](https://stackoverflow.com/questions/tagged/ringcentral)

---

## 9. Checklist de Implementación

### Fase 1: Configuración
- [ ] Crear cuenta de RingCentral Developer
- [ ] Crear aplicación en Developer Console
- [ ] Obtener Client ID y Client Secret
- [ ] Generar JWT Token
- [ ] Verificar número de teléfono habilitado para SMS
- [ ] Configurar variables de entorno

### Fase 2: Desarrollo
- [ ] Instalar dependencias (ringcentral, dotenv, form-data)
- [ ] Implementar servicio de autenticación JWT
- [ ] Crear función para enviar SMS
- [ ] Crear función para enviar MMS
- [ ] Implementar manejo de rate limiting
- [ ] Agregar sistema de cola para mensajes masivos
- [ ] Implementar manejo de errores

### Fase 3: Testing
- [ ] Probar autenticación JWT
- [ ] Probar envío de SMS simple
- [ ] Probar envío de MMS con imagen
- [ ] Verificar manejo de rate limits
- [ ] Probar con diferentes formatos de números
- [ ] Validar manejo de errores

### Fase 4: Producción
- [ ] Cambiar a servidor de producción
- [ ] Configurar logging apropiado
- [ ] Implementar monitoreo de rate limits
- [ ] Configurar alertas de errores
- [ ] Documentar API endpoints
- [ ] Preparar respaldos de credenciales

---

## 10. Consideraciones de Seguridad

⚠️ **IMPORTANTE:**

1. **Nunca expongas las credenciales**: Usa variables de entorno
2. **JWT Token es sensible**: Trátalo como una contraseña
3. **HTTPS obligatorio**: Siempre usa conexiones seguras
4. **Validación de input**: Sanitiza números de teléfono y mensajes
5. **Rate limiting local**: Implementa límites en tu aplicación
6. **Logs seguros**: No loguees credenciales o tokens
7. **Rotación de credenciales**: Cambia JWT tokens periódicamente
8. **Restricción de JWT**: Limita el JWT a tu aplicación específica

---

**Fecha de análisis:** 28 de Octubre, 2025  
**Repositorio analizado:** [ringcentral-tutorials/sms-api-nodejs-demo](https://github.com/ringcentral-tutorials/sms-api-nodejs-demo)
