
/**
 * 📦 S3 & IMAGE PROCESSING MODULE
 * Operaciones de S3 y compresión de imágenes
 */

const { GetObjectCommand } = require('@aws-sdk/client-s3');
const sharp = require('sharp');
const { log } = require('./logger');

async function downloadImageFromS3(s3Client, bucketName, key) {
  try {
    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: key
    });
    
    const response = await s3Client.send(command);
    const chunks = [];
    
    for await (const chunk of response.Body) {
      chunks.push(chunk);
    }
    
    return Buffer.concat(chunks);
  } catch (error) {
    log('error', 'Error descargando imagen de S3', { key, error: error.message });
    throw error;
  }
}

async function compressImage(buffer, originalName) {
  try {
    const metadata = await sharp(buffer).metadata();
    const sizeInKB = buffer.length / 1024;
    
    log('info', 'Comprimiendo imagen', {
      originalSize: `${sizeInKB.toFixed(2)} KB`,
      width: metadata.width,
      height: metadata.height
    });
    
    // Si es menor a 1.5MB, no comprimir
    if (sizeInKB < 1500) {
      log('info', 'Imagen no requiere compresión');
      return buffer;
    }
    
    // Comprimir progresivamente
    let quality = 85;
    let compressed = buffer;
    let compressedSize = sizeInKB;
    
    while (compressedSize > 1400 && quality > 40) {
      compressed = await sharp(buffer)
        .jpeg({ quality, progressive: true })
        .toBuffer();
      
      compressedSize = compressed.length / 1024;
      
      if (compressedSize > 1400) {
        quality -= 10;
      }
    }
    
    log('info', 'Imagen comprimida exitosamente', {
      finalSize: `${compressedSize.toFixed(2)} KB`,
      quality,
      reduction: `${((1 - compressedSize / sizeInKB) * 100).toFixed(1)}%`
    });
    
    return compressed;
  } catch (error) {
    log('error', 'Error comprimiendo imagen', { error: error.message });
    throw error;
  }
}

module.exports = { downloadImageFromS3, compressImage };
