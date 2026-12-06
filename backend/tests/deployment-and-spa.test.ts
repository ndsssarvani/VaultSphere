import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp, AppBundle } from '../src/app';

describe('Deployment Health, Frontend SPA Serving & End-to-End Journey', () => {
  let mongod: MongoMemoryServer;
  let tmpDir: string;
  let bundle: AppBundle;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustvault-deploy-'));
    mongod = await MongoMemoryServer.create();
    bundle = await createApp({
      mongoUri: mongod.getUri(),
      storageDir: tmpDir,
      frontendOrigin: 'http://localhost:5173',
      sessionSecret: 'deploy-test-secret-0123456789abcdef',
      isProduction: false,
    });
  });

  after(async () => {
    await mongoose.disconnect();
    await mongod.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('exposes /api/health with DB status, storage mode, and security headers, without SPA fallback on unknown /api/*', async () => {
    const health = await request(bundle.app).get('/api/health').expect(200);
    assert.equal(health.body.status, 'ok');
    assert.equal(health.body.database, 'connected');
    assert.equal(health.body.storage, 'local');
    assert.equal(typeof health.body.uptimeSeconds, 'number');
    assert.equal(health.headers['x-content-type-options'], 'nosniff');
    assert.equal(health.headers['x-frame-options'], 'SAMEORIGIN');
    assert.ok(String(health.headers['content-security-policy'] || '').includes("default-src 'self'"));

    const unknownApi = await request(bundle.app).get('/api/nonexistent-endpoint').expect(404);
    assert.ok(!String(unknownApi.headers['content-type'] || '').includes('text/html'));
  });

  it('serves built frontend SPA routes and JS bundle with CSP headers', async () => {
    const frontendDist = path.resolve(__dirname, '../../frontend/dist');
    if (!fs.existsSync(frontendDist)) {
      return;
    }

    for (const route of ['/', '/login', '/register', '/dashboard', '/audit']) {
      const res = await request(bundle.app).get(route).expect(200);
      assert.ok(String(res.headers['content-type'] || '').includes('text/html'));
      assert.ok(res.text.includes('<div id="root"></div>'));
    }

    const jsRes = await request(bundle.app).get('/assets/index.js').expect(200);
    assert.ok(String(jsRes.headers['content-type'] || '').includes('javascript'));
  });

  it('completes a full end-to-end user journey (register -> upload -> view -> share -> upgrade -> download -> revoke -> verify -> logout)', async () => {
    const owner = request.agent(bundle.app);
    const recipient = request.agent(bundle.app);

    await owner
      .post('/api/auth/register')
      .send({ name: 'Owner One', email: 'owner1@vault.test', password: 'Password123!' })
      .expect(201);

    const recReg = await recipient
      .post('/api/auth/register')
      .send({ name: 'Recipient One', email: 'recipient1@vault.test', password: 'Password123!' })
      .expect(201);
    const recipientId = recReg.body.user.id;

    const uploadRes = await owner
      .post('/api/documents')
      .field('title', 'Quarterly Report')
      .attach('file', Buffer.from('QUARTERLY_SECRET_DATA'), { filename: 'report.txt', contentType: 'text/plain' })
      .expect(201);
    const docId = uploadRes.body.document.id;

    await owner
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'recipient1@vault.test', permission: 'view' })
      .expect(201);

    const viewRes = await recipient.get(`/api/documents/${docId}/view`).expect(200);
    assert.ok(viewRes.text.includes('QUARTERLY_SECRET_DATA'));
    await recipient.get(`/api/documents/${docId}/download`).expect(403);

    await owner
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'recipient1@vault.test', permission: 'download' })
      .expect(201);

    const dlRes = await recipient.get(`/api/documents/${docId}/download`).expect(200);
    assert.ok(dlRes.text.includes('QUARTERLY_SECRET_DATA'));

    await owner.delete(`/api/documents/${docId}/shares/${recipientId}`).expect(200);
    await recipient.get(`/api/documents/${docId}/view`).expect(403);
    await recipient.get(`/api/documents/${docId}/download`).expect(403);

    const verify = await owner.get('/api/audit/verify').expect(200);
    assert.equal(verify.body.valid, true);

    await owner.post('/api/auth/logout').expect(200);
    await owner.get('/api/auth/me').expect(401);
  });
});
