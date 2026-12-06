import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp, AppBundle } from '../src/app';
import { createTestEmailSpy, registerAndVerify } from './helpers/registerVerified';

describe('Document History & Lifecycle Tracking', () => {
  let mongod: MongoMemoryServer;
  let tmpDir: string;
  let bundle: AppBundle;
  let currentNow: Date;

  let ownerAgent: ReturnType<typeof request.agent>;
  let recipientAgent: ReturnType<typeof request.agent>;
  let recipientId: string;
  let docId: string;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustvault-history-'));
    mongod = await MongoMemoryServer.create();
    currentNow = new Date('2026-12-05T10:00:00.000Z');

    const spy = createTestEmailSpy();
    bundle = await createApp({
      mongoUri: mongod.getUri(),
      storageDir: path.join(tmpDir, 'storage'),
      sessionSecret: 'history-test-secret',
      nowProvider: () => currentNow,
      emailSender: spy.emailSender,
    });

    ownerAgent = request.agent(bundle.app);
    recipientAgent = request.agent(bundle.app);

    await registerAndVerify(ownerAgent, spy, {
      name: 'Owner',
      email: 'owner@hist.test',
      password: 'Password123!',
    });

    const recRes = await registerAndVerify(recipientAgent, spy, {
      name: 'Recipient',
      email: 'rec@hist.test',
      password: 'Password123!',
    });
    recipientId = recRes.body.user.id;
  });

  after(async () => {
    await mongoose.disconnect();
    await mongod.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('tracks complete lifecycle events, permission updates, denied attempts, filtering, pagination, and CSV export', async () => {
    // 1. Upload with 24h expiry
    const up = await ownerAgent
      .post('/api/documents')
      .field('title', 'Quarterly Audit Report')
      .field('expiryPreset', '24h')
      .attach('file', Buffer.from('SECRET_REPORT_BODY'), 'report.txt')
      .expect(201);
    docId = up.body.document.id;

    // 2. Share as VIEW, then upgrade to DOWNLOAD (records share + PERMISSION_UPDATED)
    await ownerAgent
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'rec@hist.test', permission: 'view' })
      .expect(201);

    // Denied download attempt while VIEW-only
    await recipientAgent.get(`/api/documents/${docId}/download`).expect(403);

    await ownerAgent
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'rec@hist.test', permission: 'download' })
      .expect(201);

    // 3. View and Download
    await recipientAgent.get(`/api/documents/${docId}/view`).expect(200);
    await recipientAgent.get(`/api/documents/${docId}/download`).expect(200);

    // 4. Revoke access
    await ownerAgent.delete(`/api/documents/${docId}/shares/${recipientId}`).expect(200);

    // 5. Denied attempt after revocation
    await recipientAgent.get(`/api/documents/${docId}/view`).expect(403);

    // Unauthorized recipient cannot inspect owner's document history or export it
    await recipientAgent.get(`/api/audit/documents/${docId}`).expect(403);
    await recipientAgent.get(`/api/audit/documents/${docId}/export`).expect(403);

    // Owner inspects full chronological history
    const histRes = await ownerAgent.get(`/api/audit/documents/${docId}`).expect(200);
    assert.equal(histRes.body.integrity.valid, true);
    const actions = histRes.body.logs.map((l: { action: string }) => l.action);
    for (const expected of [
      'upload',
      'DOCUMENT_EXPIRY_SET',
      'share',
      'PERMISSION_UPDATED',
      'view',
      'download',
      'revoke',
      'ACCESS_DENIED',
    ]) {
      assert.ok(actions.includes(expected), `Missing lifecycle action ${expected}`);
    }

    // Category filtering: denied only
    const deniedOnly = await ownerAgent
      .get(`/api/audit/documents/${docId}?category=denied`)
      .expect(200);
    assert.equal(deniedOnly.body.logs.length, 2);
    assert.ok(deniedOnly.body.logs.every((l: { result: string }) => l.result === 'DENIED'));

    // Pagination: page 1 & page 2 with limit 3 have no overlap
    const p1 = await ownerAgent.get(`/api/audit/documents/${docId}?page=1&limit=3`).expect(200);
    const p2 = await ownerAgent.get(`/api/audit/documents/${docId}?page=2&limit=3`).expect(200);
    assert.equal(p1.body.logs.length, 3);
    assert.equal(p2.body.logs.length, 3);
    const p1Ids = new Set(p1.body.logs.map((l: { id: string }) => l.id));
    for (const item of p2.body.logs) {
      assert.ok(!p1Ids.has(item.id), 'Pagination should not duplicate events');
    }

    // CSV export succeeds, never includes file content, and records HISTORY_EXPORTED
    const csvRes = await ownerAgent.get(`/api/audit/documents/${docId}/export`).expect(200);
    assert.match(csvRes.headers['content-type'] || '', /text\/csv/);
    assert.ok(csvRes.text.includes('Quarterly Audit Report'));
    assert.ok(csvRes.text.includes('PERMISSION_UPDATED'));
    assert.ok(!csvRes.text.includes('SECRET_REPORT_BODY'));

    const afterExport = await ownerAgent.get(`/api/audit/documents/${docId}`).expect(200);
    assert.ok(
      afterExport.body.logs.some((l: { action: string }) => l.action === 'HISTORY_EXPORTED')
    );
  });

  it('preserves complete document history even after document deletion', async () => {
    await ownerAgent.delete(`/api/documents/${docId}`).expect(200);

    // Owner can still inspect the historical audit trail after deletion
    const postDeleteHist = await ownerAgent.get(`/api/audit/documents/${docId}`).expect(200);
    assert.ok(postDeleteHist.body.logs.some((l: { action: string }) => l.action === 'delete'));
    assert.ok(postDeleteHist.body.logs.some((l: { action: string }) => l.action === 'upload'));

    // Non-owner is still denied
    await recipientAgent.get(`/api/audit/documents/${docId}`).expect(403);
  });
});
