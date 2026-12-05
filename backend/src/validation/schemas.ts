import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email is required').transform((e) => e.toLowerCase()),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').transform((e) => e.toLowerCase()),
  password: z.string().min(1, 'Password is required'),
});

export const shareSchema = z.object({
  email: z.string().trim().email('Valid recipient email is required').transform((e) => e.toLowerCase()),
  permission: z.enum(['view', 'download'], {
    errorMap: () => ({ message: 'Permission must be "view" or "download"' }),
  }),
});

export const auditQuerySchema = z.object({
  documentId: z.string().trim().optional(),
  action: z
    .enum([
      'register',
      'login',
      'logout',
      'upload',
      'share',
      'revoke',
      'view',
      'download',
      'delete',
      'DOCUMENT_EXPIRY_SET',
      'DOCUMENT_EXPIRY_UPDATED',
      'DOCUMENT_EXPIRED',
      'DOCUMENT_EXPIRY_EXTENSION',
    ])
    .optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

export const EXPIRY_PRESET_MS: Record<string, number> = {
  '1h': 1 * 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '12h': 12 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '3d': 3 * 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '15d': 15 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

export const extendExpirySchema = z.object({
  expiresAt: z.string().datetime({ message: 'Valid ISO-8601 UTC timestamp is required' }),
});
