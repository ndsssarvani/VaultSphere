import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import mongoose from 'mongoose';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { AppConfig, S3Config } from '../config';

export interface StorageAdapter {
  putObject(storageKey: string, buffer: Buffer, mimeType?: string): Promise<void>;
  getObjectStream(storageKey: string): Promise<Readable | null>;
  deleteObject(storageKey: string): Promise<void>;
}

/**
 * Private S3-compatible object storage adapter (AWS S3, Cloudflare R2, Backblaze B2, MinIO).
 * Objects are never public and no presigned URLs are ever exposed to clients.
 */
export class S3PrivateStorage implements StorageAdapter {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(s3Config: S3Config) {
    this.bucket = s3Config.bucket;
    this.client = new S3Client({
      region: s3Config.region,
      endpoint: s3Config.endpoint,
      forcePathStyle: s3Config.forcePathStyle,
      credentials:
        s3Config.accessKeyId && s3Config.secretAccessKey
          ? {
              accessKeyId: s3Config.accessKeyId,
              secretAccessKey: s3Config.secretAccessKey,
            }
          : undefined,
    });
  }

  async putObject(storageKey: string, buffer: Buffer, mimeType?: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        Body: buffer,
        ContentType: mimeType || 'application/octet-stream',
      })
    );
  }

  async getObjectStream(storageKey: string): Promise<Readable | null> {
    try {
      const res = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
        })
      );
      if (!res.Body) return null;
      return res.Body as Readable;
    } catch {
      return null;
    }
  }

  async deleteObject(storageKey: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
      })
    );
  }
}

/**
 * Local private disk storage fallback for development and automated tests.
 * Files live outside any static directory under randomized UUID keys.
 */
export class LocalPrivateStorage implements StorageAdapter {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
    fs.mkdirSync(this.baseDir, { recursive: true });
  }

  private resolveSafePath(storageKey: string): string {
    return path.join(this.baseDir, path.basename(storageKey));
  }

  async putObject(storageKey: string, buffer: Buffer): Promise<void> {
    await fs.promises.writeFile(this.resolveSafePath(storageKey), buffer);
  }

  async getObjectStream(storageKey: string): Promise<Readable | null> {
    const filePath = this.resolveSafePath(storageKey);
    if (!fs.existsSync(filePath)) return null;
    return fs.createReadStream(filePath);
  }

  async deleteObject(storageKey: string): Promise<void> {
    const filePath = this.resolveSafePath(storageKey);
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
    }
  }
}

export class HybridGridFsStorage implements StorageAdapter {
  private readonly localFallback: LocalPrivateStorage;

  constructor(baseDir: string) {
    this.localFallback = new LocalPrivateStorage(baseDir);
  }

  private getBucket(): mongoose.mongo.GridFSBucket | null {
    const db = mongoose.connection.db;
    if (!db) return null;
    return new mongoose.mongo.GridFSBucket(db, { bucketName: 'vault_files' });
  }

  async putObject(storageKey: string, buffer: Buffer, mimeType?: string): Promise<void> {
    const bucket = this.getBucket();
    if (!bucket) {
      await this.localFallback.putObject(storageKey, buffer);
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const uploadStream = bucket.openUploadStream(storageKey, {
        metadata: { contentType: mimeType || 'application/octet-stream' },
      });
      uploadStream.on('finish', () => resolve());
      uploadStream.on('error', (err) => reject(err));
      Readable.from(buffer).pipe(uploadStream);
    });
  }

  async getObjectStream(storageKey: string): Promise<Readable | null> {
    const bucket = this.getBucket();
    if (bucket) {
      const files = await bucket.find({ filename: storageKey }).limit(1).toArray();
      if (files.length > 0) {
        return bucket.openDownloadStreamByName(storageKey);
      }
    }
    return this.localFallback.getObjectStream(storageKey);
  }

  async deleteObject(storageKey: string): Promise<void> {
    const bucket = this.getBucket();
    if (bucket) {
      const files = await bucket.find({ filename: storageKey }).toArray();
      for (const file of files) {
        await bucket.delete(file._id);
      }
    }
    await this.localFallback.deleteObject(storageKey);
  }
}

export function createStorageAdapter(config: AppConfig): StorageAdapter {
  if (config.s3) {
    return new S3PrivateStorage(config.s3);
  }
  return new HybridGridFsStorage(config.storageDir);
}
