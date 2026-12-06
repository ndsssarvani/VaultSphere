import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp, AppBundle } from '../src/app';
import { processExpiredDocuments } from '../src/services/expiryWorker';
import { AuditLogModel } from '../src/models/AuditLog';
import { createTestEmailSpy, registerAndVerify } from './helpers/registerVerified';

describe('Document Expiry Timer Security & Lifecycle', () => {
  let mongod: MongoMemoryServer;
  let tmpDir: string;
  let bundle: AppBundle;
  let currentNow: Date;

  let ownerAgent: ReturnType<typeof request.agent>;
  let viewerAgent: ReturnType<typeof request.agent>;
  let downloaderAgent: ReturnType<typeof request.agent>;

  let docId: string;
  let storageKeyUsed: string;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustvault-expiry-'));
    mongod = await MongoMemoryServer.create();
    currentNow = new Date('2026-12-05T12:00:00.000Z');

    const spy = createTestEmailSpy();
    bundle = await createApp({
      mongoUri: mongod.getUri(),
      storageDir: path.join(tmpDir, 'storage'),
      sessionSecret: 'expiry-test-secret',
      nowProvider: () => currentNow,
      emailSender: spy.emailSender,
    });

    ownerAgent = request.agent(bundle.app);
    viewerAgent = request.agent(bundle.app);
    downloaderAgent = request.agent(bundle.app);

    await registerAndVerify(ownerAgent, spy, {
      name: 'Owner',
      email: 'owner@expiry.test',
      password: 'Password123!',
    });

    await registerAndVerify(viewerAgent, spy, {
      name: 'Viewer',
      email: 'viewer@expiry.test',
      password: 'Password123!',
    });

    await registerAndVerify(downloaderAgent, spy, {
      name: 'Downloader',
      email: 'downloader@expiry.test',
      password: 'Password123!',
    });
  });

  after(async () => {
    await mongoose.disconnect();
    await mongod.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('uploads with 1h expiry, allows authorized access before expiry, and allows owner extension', async () => {
    // 1. Upload document with 1-hour expiry
    const up = await ownerAgent
      .post('/api/documents')
      .field('title', 'Board Briefing')
      .field('expiryPreset', '1h')
      .attach('file', Buffer.from('EXPIRY_TEST_PAYLOAD'), 'briefing.txt')
      .expect(201);

    docId = up.body.document.id;
    assert.equal(up.body.document.expiry_status, 'ACTIVE');
    assert.equal(
      new Date(up.body.document.expires_at).toISOString(),
      '2026-12-05T13:00:00.000Z'
    );

    const dbDoc = await mongoose.connection.collection('documents').findOne({
      _id: new mongoose.Types.ObjectId(docId),
    });
    storageKeyUsed = dbDoc?.storage_key;

    // Share with VIEW and DOWNLOAD recipients
    await ownerAgent
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'viewer@expiry.test', permission: 'view' })
      .expect(201);

    await ownerAgent
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'downloader@expiry.test', permission: 'download' })
      .expect(201);

    // 2-6. Accessible before expiry
    const listRes = await ownerAgent.get('/api/documents').expect(200);
    assert.equal(listRes.body.owned[0].expiry_status, 'ACTIVE');
    assert.ok(listRes.body.owned[0].expires_at);

    await ownerAgent.get(`/api/documents/${docId}/view`).expect(200);
    await viewerAgent.get(`/api/documents/${docId}/view`).expect(200);
    await viewerAgent.get(`/api/documents/${docId}/download`).expect(403);
    const dl = await downloaderAgent.get(`/api/documents/${docId}/download`).expect(200);
    assert.equal(dl.text, 'EXPIRY_TEST_PAYLOAD');

    // 15. Recipient cannot extend expiry
    await viewerAgent
      .patch(`/api/documents/${docId}/expiry`)
      .send({ expiresAt: '2026-12-05T15:00:00.000Z' })
      .expect(403);

    // 16-17. Owner extends active document expiry -> recorded in audit log
    const ext = await ownerAgent
      .patch(`/api/documents/${docId}/expiry`)
      .send({ expiresAt: '2026-12-05T14:00:00.000Z' })
      .expect(200);
    assert.equal(
      new Date(ext.body.document.expires_at).toISOString(),
      '2026-12-05T14:00:00.000Z'
    );

    const auditBeforeExpiry = await ownerAgent.get(`/api/audit?documentId=${docId}`).expect(200);
    const actionsBefore = auditBeforeExpiry.body.logs.map((l: { action: string }) => l.action);
    assert.ok(actionsBefore.includes('DOCUMENT_EXPIRY_SET'));
    assert.ok(actionsBefore.includes('DOCUMENT_EXPIRY_EXTENSION'));
  });

  it('denies owner and all recipients immediately on expiry even before background worker runs', async () => {
    // 7. Advance controllable clock past 14:00Z (background worker has NOT run yet)
    currentNow = new Date('2026-12-05T14:00:01.000Z');

    // 8-13. Owner, VIEW recipient, DOWNLOAD recipient all immediately denied (410)
    const ownerView = await ownerAgent.get(`/api/documents/${docId}/view`).expect(410);
    assert.equal(ownerView.body.error, 'Document Expired');

    await ownerAgent.get(`/api/documents/${docId}/download`).expect(410);
    await viewerAgent.get(`/api/documents/${docId}/view`).expect(410);
    await viewerAgent.get(`/api/documents/${docId}`).expect(410);
    await downloaderAgent.get(`/api/documents/${docId}/view`).expect(410);
    await downloaderAgent.get(`/api/documents/${docId}/download`).expect(410);

    // 19. Direct storage path never exposes the confidential file
    const directStorageRes = await downloaderAgent.get(`/storage/${storageKeyUsed}`);
    assert.ok(!directStorageRes.text.includes('EXPIRY_TEST_PAYLOAD'));

    // 18. Expired document cannot be reactivated via extension
    await ownerAgent
      .patch(`/api/documents/${docId}/expiry`)
      .send({ expiresAt: '2026-12-06T14:00:00.000Z' })
      .expect(400);
  });

  it('processes expiry idempotently in background worker, emits exactly one DOCUMENT_EXPIRED event, and keeps audit chain valid', async () => {
    // 14. Run worker multiple times; only 1 DOCUMENT_EXPIRED event should be created
    const firstRun = await processExpiredDocuments(() => currentNow);
    const secondRun = await processExpiredDocuments(() => currentNow);
    assert.equal(firstRun, 1);
    assert.equal(secondRun, 0);

    const expiredLogs = await AuditLogModel.find({
      document_id: docId,
      action: 'DOCUMENT_EXPIRED',
    }).lean();
    assert.equal(expiredLogs.length, 1);

    // 20. Hash chain integrity remains valid after expiry and extension events
    const verify = await ownerAgent.get('/api/audit/verify').expect(200);
    assert.equal(verify.body.valid, true);
  });
});
