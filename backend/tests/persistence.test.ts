import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app';
import { AuditLogModel } from '../src/models/AuditLog';
import { createTestEmailSpy, registerAndVerify } from './helpers/registerVerified';

describe('Permanent MongoDB History Persistence & Server Restart Survival', () => {
  let mongod: MongoMemoryServer;
  let tmpDir: string;
  let mongoUri: string;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustvault-persist-'));
    mongod = await MongoMemoryServer.create();
    mongoUri = mongod.getUri();
  });

  after(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongod.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('persists every event across logout/login, daily refresh, revocation, deletion, and full server restart, and detects sequence gaps', async () => {
    const storageDir = path.join(tmpDir, 'storage');
    const spy = createTestEmailSpy();

    // --- SERVER INSTANCE #1 ---
    const app1 = await createApp({
      mongoUri,
      storageDir,
      sessionSecret: 'persist-secret',
      emailSender: spy.emailSender,
    });
    const owner1 = request.agent(app1.app);
    const rec1 = request.agent(app1.app);

    await registerAndVerify(owner1, spy, {
      name: 'Owner',
      email: 'owner@persist.test',
      password: 'Password123!',
    });

    // Failed login attempt is recorded
    await owner1
      .post('/api/auth/login')
      .send({ email: 'owner@persist.test', password: 'WrongPassword' })
      .expect(401);

    const recRes = await registerAndVerify(rec1, spy, {
      name: 'Rec',
      email: 'rec@persist.test',
      password: 'Password123!',
    });
    const recId = recRes.body.user.id;

    // Upload with 24h expiry, share, view, download, revoke, delete
    const up = await owner1
      .post('/api/documents')
      .field('title', 'Permanent Record')
      .field('expiryPreset', '24h')
      .attach('file', Buffer.from('PERSISTENT_DATA'), 'record.txt')
      .expect(201);
    const docId = up.body.document.id;

    await owner1
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'rec@persist.test', permission: 'download' })
      .expect(201);
    await rec1.get(`/api/documents/${docId}/view`).expect(200);
    await rec1.get(`/api/documents/${docId}/download`).expect(200);
    await owner1.delete(`/api/documents/${docId}/shares/${recId}`).expect(200);
    await owner1.delete(`/api/documents/${docId}`).expect(200);

    // Logout
    await owner1.post('/api/auth/logout').expect(200);

    const countBeforeRestart = await AuditLogModel.countDocuments();
    assert.ok(countBeforeRestart >= 10);

    // Simulate full server shutdown & restart
    await mongoose.disconnect();

    // --- SERVER INSTANCE #2 (fresh Express app & Mongoose connection) ---
    const app2 = await createApp({ mongoUri, storageDir, sessionSecret: 'persist-secret' });
    const owner2 = request.agent(app2.app);

    // Login again after restart
    await owner2
      .post('/api/auth/login')
      .send({ email: 'owner@persist.test', password: 'Password123!' })
      .expect(200);

    // History survives restart, logout/login, revocation, and document deletion
    const histRes = await owner2.get(`/api/audit/documents/${docId}`).expect(200);
    assert.equal(histRes.body.integrity.valid, true);
    const actions = histRes.body.logs.map((l: { action: string }) => l.action);
    for (const expected of [
      'upload',
      'DOCUMENT_EXPIRY_SET',
      'share',
      'view',
      'download',
      'revoke',
      'delete',
    ]) {
      assert.ok(actions.includes(expected), `Missing persisted action ${expected}`);
    }

    // Confirm LOGIN_FAILED and logout were persisted in audit_logs
    const failedLogin = await AuditLogModel.findOne({ action: 'LOGIN_FAILED' }).lean();
    assert.ok(failedLogin);
    assert.equal(failedLogin.result, 'DENIED');

    const logoutEvent = await AuditLogModel.findOne({ action: 'logout' }).lean();
    assert.ok(logoutEvent);

    // Unauthorized user cannot inspect owner's persisted history
    const rec2 = request.agent(app2.app);
    await rec2
      .post('/api/auth/login')
      .send({ email: 'rec@persist.test', password: 'Password123!' })
      .expect(200);
    await rec2.get(`/api/audit/documents/${docId}`).expect(403);

    // Sequence gap detection: simulate out-of-band deletion of seq #2
    await mongoose.connection.collection('audit_logs').deleteOne({ seq: 2 });
    const gapVerify = await owner2.get('/api/audit/verify').expect(200);
    assert.equal(gapVerify.body.valid, false);
    assert.equal(gapVerify.body.brokenAtSeq, 2);
  });
});
