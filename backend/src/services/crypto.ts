import crypto from 'node:crypto';
import argon2 from 'argon2';

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  try {
    return await argon2.verify(storedHash, password);
  } catch {
    return false;
  }
}

export function hashOtp(email: string, otp: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${email.toLowerCase().trim()}:${otp.trim()}`)
    .digest('hex');
}

export function verifyOtpHash(
  email: string,
  otp: string,
  storedHash: string,
  secret: string
): boolean {
  const candidate = Buffer.from(hashOtp(email, otp, secret), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export interface AuditHashPayload {
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  result: string;
  documentId: string | null;
  documentTitle: string | null;
  targetUserId: string | null;
  targetUserEmail: string | null;
  details: string | null;
  timestampIso: string;
}

export function computeAuditHash(
  previousHash: string,
  payload: AuditHashPayload,
  includeResult = true
): string {
  const base: Record<string, unknown> = {
    previousHash: previousHash || 'GENESIS',
    actorId: payload.actorId ?? null,
    actorEmail: payload.actorEmail ?? null,
    action: payload.action,
  };
  if (includeResult) {
    base.result = payload.result ?? 'SUCCESS';
  }
  base.documentId = payload.documentId ?? null;
  base.documentTitle = payload.documentTitle ?? null;
  base.targetUserId = payload.targetUserId ?? null;
  base.targetUserEmail = payload.targetUserEmail ?? null;
  base.details = payload.details ?? null;
  base.timestampIso = payload.timestampIso;

  return crypto.createHash('sha256').update(JSON.stringify(base)).digest('hex');
}
