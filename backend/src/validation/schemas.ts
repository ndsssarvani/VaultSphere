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
    .enum(['register', 'login', 'logout', 'upload', 'share', 'revoke', 'view', 'download', 'delete'])
    .optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});
