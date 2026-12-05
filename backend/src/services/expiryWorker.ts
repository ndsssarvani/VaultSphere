import { DocumentModel } from '../models/Document';
import { recordAudit } from './audit';

/**
 * Idempotently marks documents whose expires_at <= now as EXPIRED
 * and writes exactly one DOCUMENT_EXPIRED audit entry per document.
 */
export async function processExpiredDocuments(nowProvider: () => Date = () => new Date()): Promise<number> {
  const now = nowProvider();
  const candidates = await DocumentModel.find({
    expiry_status: 'ACTIVE',
    expires_at: { $ne: null, $lte: now },
  })
    .select('_id')
    .lean();

  let expiredCount = 0;

  for (const candidate of candidates) {
    // Atomic state transition ensures concurrent workers never double-process or emit duplicate audit logs
    const updated = await DocumentModel.findOneAndUpdate(
      {
        _id: candidate._id,
        expiry_status: 'ACTIVE',
        expires_at: { $ne: null, $lte: now },
      },
      {
        $set: {
          expiry_status: 'EXPIRED',
          expired_at: now,
        },
      },
      { new: true }
    );

    if (updated) {
      expiredCount += 1;
      await recordAudit({
        actorId: String(updated.owner_id),
        actorEmail: 'system-expiry-worker',
        action: 'DOCUMENT_EXPIRED',
        documentId: String(updated._id),
        documentTitle: updated.title,
        details: JSON.stringify({
          expiresAt: updated.expires_at?.toISOString(),
          expiredAt: now.toISOString(),
        }),
      });
    }
  }

  return expiredCount;
}

export function startExpiryScheduler(
  nowProvider: () => Date = () => new Date(),
  intervalMs = 30_000
): () => void {
  const timer = setInterval(() => {
    processExpiredDocuments(nowProvider).catch((err) => {
      console.error('Expiry worker error:', err);
    });
  }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
