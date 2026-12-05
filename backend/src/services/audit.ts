import crypto from 'node:crypto';
import { AuditActionType, AuditLogModel, IAuditLog } from '../models/AuditLog';
import { computeAuditHash } from './crypto';

export type AuditAction = AuditActionType;

export interface AuditEntryInput {
  actorId?: string | null;
  actorEmail?: string | null;
  action: AuditAction;
  result?: 'SUCCESS' | 'DENIED';
  correlationId?: string | null;
  documentId?: string | null;
  documentTitle?: string | null;
  targetUserId?: string | null;
  targetUserEmail?: string | null;
  details?: string | null;
}

export async function recordAudit(input: AuditEntryInput): Promise<IAuditLog> {
  const timestamp = new Date();
  const timestampIso = timestamp.toISOString();
  const result = input.result ?? 'SUCCESS';
  const correlationId = input.correlationId ?? crypto.randomUUID();

  const last = await AuditLogModel.findOne().sort({ seq: -1 }).lean();
  const seq = last ? last.seq + 1 : 1;
  const previousHash = last ? last.entry_hash : 'GENESIS';

  const entryHash = computeAuditHash(previousHash, {
    actorId: input.actorId ?? null,
    actorEmail: input.actorEmail ?? null,
    action: input.action,
    result,
    documentId: input.documentId ?? null,
    documentTitle: input.documentTitle ?? null,
    targetUserId: input.targetUserId ?? null,
    targetUserEmail: input.targetUserEmail ?? null,
    details: input.details ?? null,
    timestampIso,
  });

  return AuditLogModel.create({
    seq,
    actor_id: input.actorId ?? null,
    actor_email: input.actorEmail ?? null,
    action: input.action,
    result,
    correlation_id: correlationId,
    document_id: input.documentId ?? null,
    document_title: input.documentTitle ?? null,
    target_user_id: input.targetUserId ?? null,
    target_user_email: input.targetUserEmail ?? null,
    details: input.details ?? null,
    timestamp,
    previous_hash: previousHash,
    entry_hash: entryHash,
  });
}

export interface AuditVerifyResult {
  valid: boolean;
  totalEntries: number;
  brokenAtSeq: number | null;
}

export async function verifyAuditChain(): Promise<AuditVerifyResult> {
  const rows = await AuditLogModel.find().sort({ seq: 1 }).lean();
  let expectedPrev = 'GENESIS';
  let expectedSeq = 1;
  const seenIds = new Set<string>();

  for (const row of rows) {
    const idStr = String(row._id);
    if (seenIds.has(idStr)) {
      return { valid: false, totalEntries: rows.length, brokenAtSeq: row.seq };
    }
    seenIds.add(idStr);

    if (row.seq !== expectedSeq) {
      return { valid: false, totalEntries: rows.length, brokenAtSeq: expectedSeq };
    }

    if (row.previous_hash !== expectedPrev) {
      return { valid: false, totalEntries: rows.length, brokenAtSeq: row.seq };
    }

    const hasResultInHash = Boolean(row.correlation_id);
    const recomputed = computeAuditHash(
      row.previous_hash,
      {
        actorId: row.actor_id,
        actorEmail: row.actor_email,
        action: row.action,
        result: row.result ?? 'SUCCESS',
        documentId: row.document_id,
        documentTitle: row.document_title,
        targetUserId: row.target_user_id,
        targetUserEmail: row.target_user_email,
        details: row.details,
        timestampIso: new Date(row.timestamp).toISOString(),
      },
      hasResultInHash
    );

    if (recomputed !== row.entry_hash) {
      return { valid: false, totalEntries: rows.length, brokenAtSeq: row.seq };
    }
    expectedPrev = row.entry_hash;
    expectedSeq += 1;
  }

  return { valid: true, totalEntries: rows.length, brokenAtSeq: null };
}
