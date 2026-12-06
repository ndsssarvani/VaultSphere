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

export const verifyOtpSchema = z.object({
  email: z.string().trim().email('Valid email is required').transform((e) => e.toLowerCase()),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Verification code must be exactly 6 digits'),
});

export const resendOtpSchema = z.object({
  email: z.string().trim().email('Valid email is required').transform((e) => e.toLowerCase()),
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
      'EMAIL_VERIFIED',
      'login',
      'LOGIN_FAILED',
      'logout',
      'upload',
      'share',
      'PERMISSION_UPDATED',
      'revoke',
      'view',
      'download',
      'ACCESS_DENIED',
      'delete',
      'DOCUMENT_EXPIRY_SET',
      'DOCUMENT_EXPIRY_UPDATED',
      'DOCUMENT_EXPIRED',
      'DOCUMENT_EXPIRY_EXTENSION',
      'HISTORY_EXPORTED',
    ])
    .optional(),
  category: z
    .enum([
      'all',
      'uploads',
      'views',
      'downloads',
      'shares',
      'revocations',
      'expiry',
      'permissions',
      'deletions',
      'success',
      'denied',
    ])
    .optional(),
  search: z.string().trim().max(120).optional(),
  datePreset: z.enum(['all', 'today', 'yesterday', '7d', '30d', 'custom']).optional(),
  timezone: z.string().trim().max(64).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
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
