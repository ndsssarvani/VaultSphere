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

export function computeAuditHash(previousHash: string, payload: AuditHashPayload): string {
  const canonical = JSON.stringify({
    previousHash: previousHash || 'GENESIS',
    actorId: payload.actorId ?? null,
    actorEmail: payload.actorEmail ?? null,
    action: payload.action,
    result: payload.result ?? 'SUCCESS',
    documentId: payload.documentId ?? null,
    documentTitle: payload.documentTitle ?? null,
    targetUserId: payload.targetUserId ?? null,
    targetUserEmail: payload.targetUserEmail ?? null,
    details: payload.details ?? null,
    timestampIso: payload.timestampIso,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}
