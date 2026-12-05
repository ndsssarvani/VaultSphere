import path from 'node:path';

export interface S3Config {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  forcePathStyle?: boolean;
}

export interface AppConfig {
  port: number;
  mongoUri: string;
  sessionSecret: string;
  storageDir: string;
  s3?: S3Config;
  frontendOrigin: string;
  sessionCookieName: string;
  sessionTtlMs: number;
  maxFileSizeBytes: number;
  isProduction: boolean;
  nowProvider: () => Date;
}

export function createConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const backendRoot = path.resolve(__dirname, '..');
  const s3Bucket = process.env.S3_BUCKET;

  return {
    port: Number(overrides.port ?? process.env.PORT ?? 3000),
    mongoUri: overrides.mongoUri ?? process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/trustvault',
    sessionSecret:
      overrides.sessionSecret ?? process.env.SESSION_SECRET ?? 'dev-only-change-in-production-secret',
    storageDir: overrides.storageDir ?? path.resolve(backendRoot, process.env.STORAGE_DIR ?? './storage'),
    s3:
      overrides.s3 ??
      (s3Bucket
        ? {
            bucket: s3Bucket,
            region: process.env.S3_REGION || 'auto',
            endpoint: process.env.S3_ENDPOINT || undefined,
            accessKeyId: process.env.S3_ACCESS_KEY_ID || undefined,
            secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || undefined,
            forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
          }
        : undefined),
    frontendOrigin: overrides.frontendOrigin ?? process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
    sessionCookieName: 'tv_sid',
    sessionTtlMs: 7 * 24 * 60 * 60 * 1000,
    maxFileSizeBytes: 25 * 1024 * 1024,
    isProduction: process.env.NODE_ENV === 'production',
    nowProvider: overrides.nowProvider ?? (() => new Date()),
  };
}
