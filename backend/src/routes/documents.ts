import crypto from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { AppConfig } from '../config';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { DocumentModel } from '../models/Document';
import { PermissionModel } from '../models/Permission';
import { UserModel } from '../models/User';
import { recordAudit } from '../services/audit';
import { StorageAdapter } from '../storage/storage';
import { validateUploadedFile } from '../security/fileValidation';
import { shareSchema } from '../validation/schemas';

function sanitizeFilename(name: string): string {
  return String(name || 'document').replace(/[\r\n"\\/]/g, '_');
}

type AccessCheckResult =
  | { allowed: false; status: 403 | 404; error: string }
  | {
      allowed: true;
      role: 'owner' | 'recipient';
      permission: 'view' | 'download';
      doc: {
        id: string;
        owner_id: string;
        title: string;
        filename: string;
        mime_type: string;
        size_bytes: number;
        storage_key: string;
        created_at: Date;
        owner_name: string;
        owner_email: string;
      };
    };

/**
 * Security Gate G1 & G2:
 * Verifies document existence, ownership or active (revoked_at === null) permission grant.
 */
async function resolveDocumentAccess(
  documentId: string,
  userId: string
): Promise<AccessCheckResult> {
  if (!mongoose.isValidObjectId(documentId)) {
    return { allowed: false, status: 404, error: 'Document not found' };
  }

  const doc = await DocumentModel.findById(documentId)
    .populate<{ owner_id: { _id: mongoose.Types.ObjectId; name: string; email: string } }>(
      'owner_id',
      'name email'
    )
    .lean();

  if (!doc) {
    return { allowed: false, status: 404, error: 'Document not found' };
  }

  const ownerIdStr = String(doc.owner_id._id);
  const mappedDoc = {
    id: String(doc._id),
    owner_id: ownerIdStr,
    title: doc.title,
    filename: doc.filename,
    mime_type: doc.mime_type,
    size_bytes: doc.size_bytes,
    storage_key: doc.storage_key,
    created_at: doc.created_at,
    owner_name: doc.owner_id.name,
    owner_email: doc.owner_id.email,
  };

  if (ownerIdStr === userId) {
    return { allowed: true, role: 'owner', permission: 'download', doc: mappedDoc };
  }

  const grant = await PermissionModel.findOne({
    document_id: doc._id,
    user_id: userId,
    revoked_at: null,
  }).lean();

  if (!grant) {
    return { allowed: false, status: 403, error: 'Access denied' };
  }

  return {
    allowed: true,
    role: 'recipient',
    permission: grant.permission === 'download' ? 'download' : 'view',
    doc: mappedDoc,
  };
}

export function createDocumentsRouter(config: AppConfig, storage: StorageAdapter) {
  const router = express.Router();
  router.use(requireAuth);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.maxFileSizeBytes },
  });

  // My Documents: separate owned and active shared lists
  router.get('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.id;

      const ownedDocs = await DocumentModel.find({ owner_id: userId })
        .sort({ created_at: -1 })
        .lean();

      const ownedIds = ownedDocs.map((d) => d._id);
      const activeCounts = await PermissionModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
        { $match: { document_id: { $in: ownedIds }, revoked_at: null } },
        { $group: { _id: '$document_id', count: { $sum: 1 } } },
      ]);
      const countMap = new Map(activeCounts.map((c) => [String(c._id), c.count]));

      const owned = ownedDocs.map((d) => ({
        id: String(d._id),
        title: d.title,
        filename: d.filename,
        mime_type: d.mime_type,
        size_bytes: d.size_bytes,
        created_at: d.created_at,
        share_count: countMap.get(String(d._id)) ?? 0,
      }));

      const sharedGrants = await PermissionModel.find({ user_id: userId, revoked_at: null })
        .sort({ updated_at: -1 })
        .populate<{
          document_id: {
            _id: mongoose.Types.ObjectId;
            title: string;
            filename: string;
            mime_type: string;
            size_bytes: number;
            created_at: Date;
            owner_id: { name: string; email: string };
          };
        }>({
          path: 'document_id',
          populate: { path: 'owner_id', select: 'name email' },
        })
        .lean();

      const shared = sharedGrants
        .filter((g) => g.document_id)
        .map((g) => ({
          id: String(g.document_id._id),
          title: g.document_id.title,
          filename: g.document_id.filename,
          mime_type: g.document_id.mime_type,
          size_bytes: g.document_id.size_bytes,
          created_at: g.document_id.created_at,
          permission: g.permission,
          shared_at: g.updated_at,
          owner_name: g.document_id.owner_id.name,
          owner_email: g.document_id.owner_id.email,
        }));

      res.json({ owned, shared });
    } catch (err) {
      next(err);
    }
  });

  // Upload: private by default
  router.post('/', upload.single('file'), async (req: AuthenticatedRequest, res, next) => {
    if (!req.file) {
      res.status(400).json({ error: 'File is required' });
      return;
    }

    let checksum: string;
    try {
      ({ checksum } = validateUploadedFile(req.file));
    } catch (validationErr) {
      res.status(400).json({
        error: validationErr instanceof Error ? validationErr.message : 'Invalid uploaded file',
      });
      return;
    }

    const storageKey = crypto.randomUUID();
    const filename = req.file.originalname || 'untitled';
    const title = String(req.body?.title || filename).trim() || filename;
    const mimeType = req.file.mimetype || 'application/octet-stream';
    const sizeBytes = req.file.size;

    try {
      await storage.putObject(storageKey, req.file.buffer, mimeType);

      const doc = await DocumentModel.create({
        owner_id: req.user!.id,
        title,
        filename,
        mime_type: mimeType,
        size_bytes: sizeBytes,
        checksum,
        storage_key: storageKey,
      });

      await recordAudit({
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'upload',
        documentId: String(doc._id),
        documentTitle: doc.title,
        details: JSON.stringify({ filename, sizeBytes, mimeType }),
      });

      res.status(201).json({
        document: {
          id: String(doc._id),
          title: doc.title,
          filename: doc.filename,
          mime_type: doc.mime_type,
          size_bytes: doc.size_bytes,
          created_at: doc.created_at,
          share_count: 0,
        },
      });
    } catch (err) {
      await storage.deleteObject(storageKey).catch(() => {});
      next(err);
    }
  });

  // Document metadata (G1)
  router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const access = await resolveDocumentAccess(String(req.params.id), req.user!.id);
      if (!access.allowed) {
        res.status(access.status).json({ error: access.error });
        return;
      }

      const { doc, role, permission } = access;
      res.json({
        document: {
          id: doc.id,
          title: doc.title,
          filename: doc.filename,
          mime_type: doc.mime_type,
          size_bytes: doc.size_bytes,
          created_at: doc.created_at,
          owner_name: doc.owner_name,
          owner_email: doc.owner_email,
        },
        access: { role, permission },
      });
    } catch (err) {
      next(err);
    }
  });

  // View file inline (G1 + G2)
  router.get('/:id/view', async (req: AuthenticatedRequest, res, next) => {
    try {
      const access = await resolveDocumentAccess(String(req.params.id), req.user!.id);
      if (!access.allowed) {
        res.status(access.status).json({ error: access.error });
        return;
      }

      const stream = await storage.getObjectStream(access.doc.storage_key);
      if (!stream) {
        res.status(404).json({ error: 'Stored file not found' });
        return;
      }

      await recordAudit({
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'view',
        documentId: access.doc.id,
        documentTitle: access.doc.title,
        details: JSON.stringify({ role: access.role, permission: access.permission }),
      });

      const safeName = sanitizeFilename(access.doc.filename);
      res.setHeader('Content-Type', access.doc.mime_type || 'application/octet-stream');
      res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      stream.pipe(res);
    } catch (err) {
      next(err);
    }
  });

  // Download file as attachment (G1 + G2 + G3)
  router.get('/:id/download', async (req: AuthenticatedRequest, res, next) => {
    try {
      const access = await resolveDocumentAccess(String(req.params.id), req.user!.id);
      if (!access.allowed) {
        res.status(access.status).json({ error: access.error });
        return;
      }

      if (access.permission !== 'download') {
        res.status(403).json({ error: 'Download permission required. You only have view access.' });
        return;
      }

      const stream = await storage.getObjectStream(access.doc.storage_key);
      if (!stream) {
        res.status(404).json({ error: 'Stored file not found' });
        return;
      }

      await recordAudit({
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'download',
        documentId: access.doc.id,
        documentTitle: access.doc.title,
        details: JSON.stringify({ role: access.role, permission: access.permission }),
      });

      const safeName = sanitizeFilename(access.doc.filename);
      res.setHeader('Content-Type', access.doc.mime_type || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      stream.pipe(res);
    } catch (err) {
      next(err);
    }
  });

  // Delete document (G4: owner or admin)
  router.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const docId = String(req.params.id);
      if (!mongoose.isValidObjectId(docId)) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }

      const doc = await DocumentModel.findById(docId);
      if (!doc) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      if (String(doc.owner_id) !== req.user!.id && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Only the document owner or an admin can delete this document' });
        return;
      }

      await PermissionModel.deleteMany({ document_id: doc._id });
      await DocumentModel.deleteOne({ _id: doc._id });
      await storage.deleteObject(doc.storage_key).catch(() => {});

      await recordAudit({
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'delete',
        documentId: String(doc._id),
        documentTitle: doc.title,
      });

      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // List active shares (G4: owner or admin)
  router.get('/:id/shares', async (req: AuthenticatedRequest, res, next) => {
    try {
      const docId = String(req.params.id);
      if (!mongoose.isValidObjectId(docId)) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }

      const doc = await DocumentModel.findById(docId).lean();
      if (!doc) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      if (String(doc.owner_id) !== req.user!.id && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Only the document owner or an admin can manage shares' });
        return;
      }

      const grants = await PermissionModel.find({ document_id: doc._id, revoked_at: null })
        .sort({ updated_at: -1 })
        .populate<{ user_id: { _id: mongoose.Types.ObjectId; name: string; email: string } }>(
          'user_id',
          'name email'
        )
        .lean();

      res.json({
        shares: grants.map((g) => ({
          id: String(g._id),
          user_id: String(g.user_id._id),
          name: g.user_id.name,
          email: g.user_id.email,
          permission: g.permission,
          created_at: g.created_at,
          updated_at: g.updated_at,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  // Share or update permission (G4: owner or admin, validated with Zod)
  router.post('/:id/shares', async (req: AuthenticatedRequest, res, next) => {
    try {
      const docId = String(req.params.id);
      if (!mongoose.isValidObjectId(docId)) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }

      const doc = await DocumentModel.findById(docId).lean();
      if (!doc) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      if (String(doc.owner_id) !== req.user!.id && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Only the document owner or an admin can share this document' });
        return;
      }

      const parsed = shareSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
        return;
      }

      const { email: targetEmail, permission } = parsed.data;
      const targetUser = await UserModel.findOne({ email: targetEmail }).lean();
      if (!targetUser) {
        res.status(404).json({ error: 'No user found with that email' });
        return;
      }
      if (String(targetUser._id) === String(doc.owner_id)) {
        res.status(400).json({ error: 'The document owner already has full access' });
        return;
      }

      const saved = await PermissionModel.findOneAndUpdate(
        { document_id: doc._id, user_id: targetUser._id },
        {
          $set: {
            permission,
            granted_by: req.user!.id,
            revoked_at: null,
          },
        },
        { upsert: true, new: true }
      );

      await recordAudit({
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'share',
        documentId: String(doc._id),
        documentTitle: doc.title,
        targetUserId: String(targetUser._id),
        targetUserEmail: targetUser.email,
        details: JSON.stringify({ permission }),
      });

      res.status(201).json({
        share: {
          id: String(saved._id),
          user_id: String(targetUser._id),
          name: targetUser.name,
          email: targetUser.email,
          permission: saved.permission,
          created_at: saved.created_at,
          updated_at: saved.updated_at,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Revoke access immediately (G2 + G4)
  router.delete('/:id/shares/:userId', async (req: AuthenticatedRequest, res, next) => {
    try {
      const docId = String(req.params.id);
      const targetUserId = String(req.params.userId);
      if (!mongoose.isValidObjectId(docId) || !mongoose.isValidObjectId(targetUserId)) {
        res.status(404).json({ error: 'Document or user not found' });
        return;
      }

      const doc = await DocumentModel.findById(docId).lean();
      if (!doc) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      if (String(doc.owner_id) !== req.user!.id && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Only the document owner or an admin can revoke access' });
        return;
      }

      const existing = await PermissionModel.findOne({
        document_id: doc._id,
        user_id: targetUserId,
        revoked_at: null,
      }).populate<{ user_id: { email: string } }>('user_id', 'email');

      if (!existing) {
        res.status(404).json({ error: 'Active share not found for this user' });
        return;
      }

      existing.revoked_at = new Date();
      await existing.save();

      await recordAudit({
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'revoke',
        documentId: String(doc._id),
        documentTitle: doc.title,
        targetUserId,
        targetUserEmail: existing.user_id.email,
        details: JSON.stringify({ previousPermission: existing.permission }),
      });

      res.json({ revoked: true, userId: targetUserId });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
