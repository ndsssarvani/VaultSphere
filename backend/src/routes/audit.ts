import express from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { AuditLogModel } from '../models/AuditLog';
import { DocumentModel } from '../models/Document';
import { verifyAuditChain } from '../services/audit';
import { auditQuerySchema } from '../validation/schemas';

export function createAuditRouter() {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = auditQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid query' });
        return;
      }

      const { documentId, action, limit } = parsed.data;
      const filter: Record<string, unknown> = {};

      if (req.user!.role !== 'admin') {
        if (documentId) {
          if (!mongoose.isValidObjectId(documentId)) {
            res.status(403).json({ error: 'Access denied to audit logs for this document' });
            return;
          }
          const doc = await DocumentModel.findById(documentId).select('owner_id').lean();
          if (!doc || String(doc.owner_id) !== req.user!.id) {
            res.status(403).json({ error: 'Access denied to audit logs for this document' });
            return;
          }
          filter.document_id = documentId;
        } else {
          const ownedDocs = await DocumentModel.find({ owner_id: req.user!.id })
            .select('_id')
            .lean();
          filter.document_id = { $in: ownedDocs.map((d) => String(d._id)) };
        }
      } else if (documentId) {
        filter.document_id = documentId;
      }

      if (action) {
        filter.action = action;
      }

      const logs = await AuditLogModel.find(filter).sort({ seq: -1 }).limit(limit).lean();
      res.json({
        logs: logs.map((l) => ({
          ...l,
          id: String(l._id),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/verify', async (_req, res, next) => {
    try {
      const result = await verifyAuditChain();
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // G5: Reject any HTTP attempt to create, update, or delete audit entries
  router.use((_req, res) => {
    res.status(405).json({ error: 'Audit log is append-only and cannot be modified or deleted' });
  });

  return router;
}
