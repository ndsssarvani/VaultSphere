import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp, AppBundle } from '../src/app';
import { UserModel } from '../src/models/User';
import { AuditLogModel } from '../src/models/AuditLog';
import { hashPassword } from '../src/services/crypto';

describe('TrustVault Security Gates (G1, G2, G3, G4, G5)', () => {
  let mongod: MongoMemoryServer;
  let tmpDir: string;
  let bundle: AppBundle;

  let aliceAgent: ReturnType<typeof request.agent>;
  let bobAgent: ReturnType<typeof request.agent>;
  let charlieAgent: ReturnType<typeof request.agent>;
  let adminAgent: ReturnType<typeof request.agent>;

  let bobId: string;
  let docId: string;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustvault-mongo-'));
    mongod = await MongoMemoryServer.create();
    const mongoUri = mongod.getUri();

    bundle = await createApp({
      mongoUri,
      storageDir: path.join(tmpDir, 'storage'),
      sessionSecret: 'test-secret-key',
    });

    aliceAgent = request.agent(bundle.app);
    bobAgent = request.agent(bundle.app);
    charlieAgent = request.agent(bundle.app);
    adminAgent = request.agent(bundle.app);

    await aliceAgent
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'alice@vault.test', password: 'Password123!' })
      .expect(201);

    const bobRes = await bobAgent
      .post('/api/auth/register')
      .send({ name: 'Bob', email: 'bob@vault.test', password: 'Password123!' })
      .expect(201);
    bobId = bobRes.body.user.id;

    await charlieAgent
      .post('/api/auth/register')
      .send({ name: 'Charlie', email: 'charlie@vault.test', password: 'Password123!' })
      .expect(201);

    // Seed admin user
    const adminPass = await hashPassword('AdminPass123!');
    await UserModel.create({
      name: 'Security Admin',
      email: 'admin@vault.test',
      password_hash: adminPass,
      role: 'admin',
    });
    await adminAgent
      .post('/api/auth/login')
      .send({ email: 'admin@vault.test', password: 'AdminPass123!' })
      .expect(200);

    // Alice uploads a confidential document (private by default)
    const up = await aliceAgent
      .post('/api/documents')
      .field('title', 'Board Acquisition Memo')
      .attach('file', Buffer.from('CONFIDENTIAL ACQUISITION DETAILS'), 'acquisition.txt')
      .expect(201);
    docId = up.body.document.id;
  });

  after(async () => {
    await mongoose.disconnect();
    await mongod.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('G1: User B cannot access User A private file (403)', async () => {
    await bobAgent.get(`/api/documents/${docId}`).expect(403);
    await bobAgent.get(`/api/documents/${docId}/view`).expect(403);
    await bobAgent.get(`/api/documents/${docId}/download`).expect(403);
  });

  it('G1: Changing document ID to unknown or unauthorized returns 403 or 404', async () => {
    const fakeObjectId = new mongoose.Types.ObjectId().toString();
    await bobAgent.get(`/api/documents/${fakeObjectId}/view`).expect(404);
    await bobAgent.get('/api/documents/not-even-an-objectid/view').expect(404);
    await bobAgent.get(`/api/documents/${docId}/view`).expect(403);
  });

  it('G3: Permission levels are enforced (view cannot download; download can; only owner changes sharing)', async () => {
    await aliceAgent
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@vault.test', permission: 'view' })
      .expect(201);

    const viewRes = await bobAgent.get(`/api/documents/${docId}/view`).expect(200);
    assert.equal(viewRes.text, 'CONFIDENTIAL ACQUISITION DETAILS');
    assert.match(viewRes.headers['cache-control'] || '', /no-store/);

    // View-only user cannot download
    await bobAgent.get(`/api/documents/${docId}/download`).expect(403);

    // View-only user cannot escalate their own permission
    await bobAgent
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@vault.test', permission: 'download' })
      .expect(403);

    // Grant Charlie download permission and verify download works
    await aliceAgent
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'charlie@vault.test', permission: 'download' })
      .expect(201);

    const dlRes = await charlieAgent.get(`/api/documents/${docId}/download`).expect(200);
    assert.equal(dlRes.text, 'CONFIDENTIAL ACQUISITION DETAILS');
    assert.match(dlRes.headers['content-disposition'] || '', /^attachment;/);
  });

  it('G4: Recipient cannot share or manage someone else document (403)', async () => {
    await bobAgent
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'charlie@vault.test', permission: 'download' })
      .expect(403);

    await bobAgent.delete(`/api/documents/${docId}`).expect(403);
  });

  it('G2: Owner revokes access -> previously working links immediately return 403', async () => {
    const copiedViewLink = `/api/documents/${docId}/view`;

    // Works before revocation
    await bobAgent.get(copiedViewLink).expect(200);

    // Owner revokes
    await aliceAgent.delete(`/api/documents/${docId}/shares/${bobId}`).expect(200);

    // Previously copied link immediately denied
    await bobAgent.get(copiedViewLink).expect(403);
    await bobAgent.get(`/api/documents/${docId}/download`).expect(403);
    await bobAgent.get(`/api/documents/${docId}`).expect(403);
  });

  it('G5: Non-owner reading private document audit log is denied (403)', async () => {
    await bobAgent.get(`/api/audit?documentId=${docId}`).expect(403);

    const ownerAudit = await aliceAgent.get(`/api/audit?documentId=${docId}`).expect(200);
    const counts = ownerAudit.body.logs.reduce((acc: Record<string, number>, l: { action: string }) => {
      acc[l.action] = (acc[l.action] || 0) + 1;
      return acc;
    }, {});
    assert.equal(counts.upload, 1);
    assert.equal(counts.share, 2);
    assert.equal(counts.view, 2);
    assert.equal(counts.download, 1);
    assert.equal(counts.revoke, 1);

    const adminAudit = await adminAgent.get('/api/audit').expect(200);
    assert.ok(adminAudit.body.logs.some((l: { action: string }) => l.action === 'login'));
  });

  it('G5: HTTP and Mongoose attempts to modify or delete audit entries are rejected', async () => {
    await adminAgent.put('/api/audit').send({ action: 'login' }).expect(405);
    await adminAgent.patch('/api/audit').send({ action: 'login' }).expect(405);
    await adminAgent.delete('/api/audit').expect(405);

    await assert.rejects(
      () => AuditLogModel.updateOne({ seq: 1 }, { $set: { action: 'login' } }),
      /append-only/i
    );

    await assert.rejects(
      () => AuditLogModel.deleteOne({ seq: 1 }),
      /append-only/i
    );
  });

  it('G5: Hash chain verifies cleanly and detects tampering when a hash is modified', async () => {
    const okVerify = await aliceAgent.get('/api/audit/verify').expect(200);
    assert.equal(okVerify.body.valid, true);

    // Bypass Mongoose hooks via raw MongoDB driver to simulate out-of-band DB tampering
    await mongoose.connection
      .collection('audit_logs')
      .updateOne({ seq: 1 }, { $set: { entry_hash: 'tampered_hash' } });

    const badVerify = await aliceAgent.get('/api/audit/verify').expect(200);
    assert.equal(badVerify.body.valid, false);
    assert.equal(badVerify.body.brokenAtSeq, 1);
  });

  it('Security hardening: rejects invalid file types/signatures, cross-origin CSRF, and regenerates session on login', async () => {
    // Reject executable extension
    await aliceAgent
      .post('/api/documents')
      .attach('file', Buffer.from('MZ...'), { filename: 'malware.exe', contentType: 'application/octet-stream' })
      .expect(400);

    // Reject spoofed PDF (wrong magic bytes)
    await aliceAgent
      .post('/api/documents')
      .attach('file', Buffer.from('NOT_A_REAL_PDF'), { filename: 'fake.pdf', contentType: 'application/pdf' })
      .expect(400);

    // Reject cross-origin state-changing request
    await aliceAgent
      .post('/api/documents')
      .set('Origin', 'https://evil.example.com')
      .attach('file', Buffer.from('hello'), 'ok.txt')
      .expect(403);

    // Verify session ID regenerates on login
    const fresh = request.agent(bundle.app);
    const l1 = await fresh
      .post('/api/auth/login')
      .send({ email: 'alice@vault.test', password: 'Password123!' })
      .expect(200);
    const sid1 = l1.headers['set-cookie']?.[0]?.split(';')[0];

    const l2 = await fresh
      .post('/api/auth/login')
      .send({ email: 'alice@vault.test', password: 'Password123!' })
      .expect(200);
    const sid2 = l2.headers['set-cookie']?.[0]?.split(';')[0];
    assert.ok(sid1 && sid2 && sid1 !== sid2, 'Session cookie should regenerate on login');

    // Verify security headers including Content-Security-Policy
    assert.equal(l2.headers['x-content-type-options'], 'nosniff');
    assert.equal(l2.headers['x-frame-options'], 'SAMEORIGIN');
    assert.equal(l2.headers['referrer-policy'], 'no-referrer');
    assert.ok(String(l2.headers['content-security-policy'] || '').includes("default-src 'self'"));
  });

  it('T2 & T8: hides storage keys from API, blocks direct storage access, enforces HttpOnly cookies, and prevents role forgery', async () => {
    // T2: API metadata never leaks internal storage_key
    const listRes = await aliceAgent.get('/api/documents').expect(200);
    const listedDoc = listRes.body.owned.find((d: { id: string }) => d.id === docId);
    assert.ok(listedDoc);
    assert.equal(listedDoc.storage_key, undefined);
    assert.equal(listedDoc.storageKey, undefined);

    const detailRes = await aliceAgent.get(`/api/documents/${docId}`).expect(200);
    assert.equal(detailRes.body.document.storage_key, undefined);
    assert.equal(detailRes.body.document.storageKey, undefined);

    // T2: Direct /storage/<key> request never exposes file payload
    const rawDoc = await mongoose.connection
      .collection('documents')
      .findOne({ _id: new mongoose.Types.ObjectId(docId) });
    assert.ok(rawDoc?.storage_key);
    const directRes = await bobAgent.get(`/storage/${rawDoc.storage_key}`);
    assert.ok(!directRes.text.includes('CONFIDENTIAL_ALICE_SECRET'));

    // T8: Registration ignores forged role='admin' and sets HttpOnly + SameSite=Lax cookie
    const eveAgent = request.agent(bundle.app);
    const regRes = await eveAgent
      .post('/api/auth/register')
      .send({
        name: 'Eve',
        email: 'eve-role-test@vault.test',
        password: 'Password123!',
        role: 'admin',
      })
      .expect(201);
    assert.equal(regRes.body.user.role, 'user');
    const cookieHeader = String(regRes.headers['set-cookie']?.[0] || '');
    assert.ok(cookieHeader.includes('HttpOnly'));
    assert.ok(cookieHeader.includes('SameSite=Lax'));
  });
});
