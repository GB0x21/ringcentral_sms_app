
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createS3Client, getBucketConfig } from "./aws-config";

const s3Client = createS3Client();
const { bucketName, folderPrefix } = getBucketConfig();

export async function uploadFile(buffer: Buffer, fileName: string): Promise<string> {
  const key = `${folderPrefix}uploads/${Date.now()}-${fileName}`;
  
  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
    Body: buffer,
  });

  await s3Client.send(command);
  return key;
}

export async function downloadFile(key: string): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: key,
  });

  const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });
  return signedUrl;
}

export async function downloadFileAsBuffer(key: string): Promise<Buffer> {
  try {
    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
    });

    // Timeout de 30 segundos para descargas
    const response = await Promise.race([
      s3Client.send(command),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Timeout descargando imagen de S3')), 30000)
      )
    ]) as any;
    
    if (!response || !response.Body) {
      throw new Error('Respuesta vacía de S3');
    }
    
    // Convert stream to buffer de manera eficiente
    const chunks: Uint8Array[] = [];
    const stream = response.Body as any;
    let totalSize = 0;
    const maxSize = 15 * 1024 * 1024; // Máximo 15 MB
    
    for await (const chunk of stream) {
      totalSize += chunk.length;
      
      // Protección contra archivos muy grandes
      if (totalSize > maxSize) {
        throw new Error(`Archivo muy grande: ${(totalSize / 1024 / 1024).toFixed(2)} MB. Máximo: 15 MB`);
      }
      
      chunks.push(chunk);
    }
    
    const buffer = Buffer.concat(chunks);
    console.log(`✅ Archivo descargado de S3: ${key} (${(buffer.length / 1024).toFixed(2)} KB)`);
    
    return buffer;
  } catch (error: any) {
    console.error(`❌ Error descargando archivo de S3:`, error);
    throw new Error(`Error descargando ${key}: ${error.message}`);
  }
}

export async function deleteFile(key: string): Promise<void> {
  const command = new DeleteObjectCommand({
    Bucket: bucketName,
    Key: key,
  });

  await s3Client.send(command);
}
