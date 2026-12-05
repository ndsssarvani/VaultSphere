import express from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest, AuthenticatedUser, requireAuth } from '../middleware/auth';
import { AuditLogModel } from '../models/AuditLog';
import { DocumentModel } from '../models/Document';
import { recordAudit, verifyAuditChain } from '../services/audit';
import { auditQuerySchema } from '../validation/schemas';

const CATEGORY_ACTIONS: Record<string, string[]> = {
  uploads: ['upload'],
  views: ['view'],
  downloads: ['download'],
  shares: ['share'],
  revocations: ['revoke'],
  expiry: [
    'DOCUMENT_EXPIRY_SET',
    'DOCUMENT_EXPIRY_UPDATED',
    'DOCUMENT_EXPIRED',
    'DOCUMENT_EXPIRY_EXTENSION',
  ],
  permissions: ['share', 'PERMISSION_UPDATED', 'revoke'],
  deletions: ['delete'],
};

function escapeCsv(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function isAuthorizedForDocumentHistory(
  user: AuthenticatedUser,
  documentId: string
): Promise<{ authorized: boolean; docMeta: Record<string, unknown> | null }> {
  if (mongoose.isValidObjectId(documentId)) {
    const doc = await DocumentModel.findById(documentId).lean();
    if (doc) {
      const isOwner = String(doc.owner_id) === user.id;
      return {
        authorized: user.role === 'admin' || isOwner,
        docMeta: {
          id: String(doc._id),
          title: doc.title,
          filename: doc.filename,
          mime_type: doc.mime_type,
          size_bytes: doc.size_bytes,
          expires_at: doc.expires_at,
          expiry_status: doc.expiry_status,
          expired_at: doc.expired_at,
          created_at: doc.created_at,
        },
      };
    }
  }

  // Fallback for deleted documents: preserve audit history ownership via historical upload event
  const uploadEvent = await AuditLogModel.findOne({
    document_id: documentId,
    action: 'upload',
  }).lean();

  if (!uploadEvent) {
    return { authorized: user.role === 'admin', docMeta: null };
  }

  const isHistoricalOwner = uploadEvent.actor_id === user.id;
  return {
    authorized: user.role === 'admin' || isHistoricalOwner,
    docMeta: {
      id: documentId,
      title: uploadEvent.document_title || 'Deleted Document',
      deleted: true,
    },
  };
}

function applyFilterConditions(
  filter: Record<string, unknown>,
  params: {
    action?: string;
    category?: string;
    search?: string;
    datePreset?: string;
    from?: string;
    to?: string;
  }
) {
  if (params.action) {
    filter.action = params.action;
  } else if (params.category && params.category !== 'all') {
    if (params.category === 'success') {
      filter.result = 'SUCCESS';
    } else if (params.category === 'denied') {
      filter.result = 'DENIED';
    } else if (CATEGORY_ACTIONS[params.category]) {
      filter.action = { $in: CATEGORY_ACTIONS[params.category] };
    }
  }

  if (params.datePreset && params.datePreset !== 'all') {
    const now = new Date();
    const tsRange: Record<string, Date> = {};
    if (params.datePreset === 'today') {
      const start = new Date(now);
      start.setUTCHours(0, 0, 0, 0);
      tsRange.$gte = start;
    } else if (params.datePreset === '7d') {
      tsRange.$gte = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (params.datePreset === '30d') {
      tsRange.$gte = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else if (params.datePreset === 'custom') {
      if (params.from) {
        const d = new Date(params.from);
        if (!Number.isNaN(d.getTime())) tsRange.$gte = d;
      }
      if (params.to) {
        const d = new Date(params.to);
        if (!Number.isNaN(d.getTime())) tsRange.$lte = d;
      }
    }
    if (Object.keys(tsRange).length > 0) {
      filter.timestamp = tsRange;
    }
  }

  if (params.search) {
    const escaped = params.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    const orList: Record<string, unknown>[] = [
      { document_title: regex },
      { document_id: regex },
      { actor_email: regex },
      { target_user_email: regex },
    ];
    if (mongoose.isValidObjectId(params.search)) {
      orList.push({ _id: new mongoose.Types.ObjectId(params.search) });
    }
    filter.$or = orList;
  }
}

export function createAuditRouter() {
  const router = express.Router();
  router.use(requireAuth);

  // Global & filtered activity history (owner-scoped or admin)
  router.get('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = auditQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid query' });
        return;
      }

      const { documentId, action, category, search, datePreset, from, to, page, limit } =
        parsed.data;
      const filter: Record<string, unknown> = {};

      if (req.user!.role !== 'admin') {
        if (documentId) {
          const authz = await isAuthorizedForDocumentHistory(req.user!, documentId);
          if (!authz.authorized) {
            res.status(403).json({ error: 'Access denied to audit logs for this document' });
            return;
          }
          filter.document_id = documentId;
        } else {
          const ownedDocs = await DocumentModel.find({ owner_id: req.user!.id })
            .select('_id')
            .lean();
          const historicalUploads = await AuditLogModel.find({
            actor_id: req.user!.id,
            action: 'upload',
          })
            .select('document_id')
            .lean();
          const accessibleIds = new Set<string>([
            ...ownedDocs.map((d) => String(d._id)),
            ...historicalUploads.map((h) => h.document_id).filter((x): x is string => Boolean(x)),
          ]);
          filter.document_id = { $in: Array.from(accessibleIds) };
        }
      } else if (documentId) {
        filter.document_id = documentId;
      }

      applyFilterConditions(filter, { action, category, search, datePreset, from, to });

      const skip = (page - 1) * limit;
      const [total, logs, integrity] = await Promise.all([
        AuditLogModel.countDocuments(filter),
        AuditLogModel.find(filter).sort({ seq: -1 }).skip(skip).limit(limit).lean(),
        verifyAuditChain(),
      ]);

      res.json({
        logs: logs.map((l) => ({ ...l, id: String(l._id) })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
        integrity,
      });
    } catch (err) {
      next(err);
    }
  });

  // Dedicated chronological document history view
  router.get('/documents/:documentId', async (req: AuthenticatedRequest, res, next) => {
    try {
      const documentId = String(req.params.documentId).trim();
      const authz = await isAuthorizedForDocumentHistory(req.user!, documentId);
      if (!authz.authorized) {
        res.status(403).json({ error: 'Access denied to this document history' });
        return;
      }

      const parsed = auditQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid query' });
        return;
      }

      const { action, category, search, datePreset, from, to, page, limit } = parsed.data;
      const filter: Record<string, unknown> = { document_id: documentId };
      applyFilterConditions(filter, { action, category, search, datePreset, from, to });

      const skip = (page - 1) * limit;
      const [total, logs, integrity] = await Promise.all([
        AuditLogModel.countDocuments(filter),
        AuditLogModel.find(filter).sort({ seq: 1 }).skip(skip).limit(limit).lean(),
        verifyAuditChain(),
      ]);

      res.json({
        document: authz.docMeta,
        logs: logs.map((l) => ({ ...l, id: String(l._id) })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
        integrity,
      });
    } catch (err) {
      next(err);
    }
  });

  // Export authorized document history as CSV (audits export request, never includes file contents)
  router.get('/documents/:documentId/export', async (req: AuthenticatedRequest, res, next) => {
    try {
      const documentId = String(req.params.documentId).trim();
      const authz = await isAuthorizedForDocumentHistory(req.user!, documentId);
      if (!authz.authorized) {
        res.status(403).json({ error: 'Access denied to export this document history' });
        return;
      }

      const docTitle = String(authz.docMeta?.title ?? documentId);
      await recordAudit({
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'HISTORY_EXPORTED',
        documentId,
        documentTitle: docTitle,
        details: JSON.stringify({ format: 'csv' }),
      });

      const [logs, integrity] = await Promise.all([
        AuditLogModel.find({ document_id: documentId }).sort({ seq: 1 }).lean(),
        verifyAuditChain(),
      ]);

      const lines: string[] = [
        `# TrustVault Document History Report`,
        `# Document Name,${escapeCsv(docTitle)}`,
        `# Document ID,${escapeCsv(documentId)}`,
        `# Requested By,${escapeCsv(req.user!.email)}`,
        `# Generated At (UTC),${new Date().toISOString()}`,
        `# Audit Integrity,${integrity.valid ? 'VERIFIED' : `INTEGRITY_ISSUE_AT_SEQ_${integrity.brokenAtSeq}`}`,
        'Sequence,Event ID,Timestamp (UTC),Actor,Action,Result,Target User,Details,Entry Hash',
      ];

      for (const l of logs) {
        lines.push(
          [
            l.seq,
            String(l._id),
            new Date(l.timestamp).toISOString(),
            l.actor_email || 'system',
            l.action,
            l.result || 'SUCCESS',
            l.target_user_email || '',
            l.details || '',
            l.entry_hash,
          ]
            .map(escapeCsv)
            .join(',')
        );
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="trustvault-history-${documentId}.csv"`
      );
      res.setHeader('Cache-Control', 'no-store');
      res.send(lines.join('\n'));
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
