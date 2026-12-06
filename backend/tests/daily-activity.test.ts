import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp, AppBundle } from '../src/app';
import { AuditLogModel } from '../src/models/AuditLog';
import { createTestEmailSpy, registerAndVerify } from './helpers/registerVerified';

describe('Automatic Daily Refresh of Recent Activity', () => {
  let mongod: MongoMemoryServer;
  let tmpDir: string;
  let bundle: AppBundle;
  let currentNow: Date;

  let ownerAgent: ReturnType<typeof request.agent>;
  let otherAgent: ReturnType<typeof request.agent>;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustvault-daily-'));
    mongod = await MongoMemoryServer.create();
    // 2026-12-05 23:30:00 IST (18:00:00 UTC)
    currentNow = new Date('2026-12-05T18:00:00.000Z');

    const spy = createTestEmailSpy();
    bundle = await createApp({
      mongoUri: mongod.getUri(),
      storageDir: path.join(tmpDir, 'storage'),
      sessionSecret: 'daily-test-secret',
      nowProvider: () => currentNow,
      emailSender: spy.emailSender,
    });

    ownerAgent = request.agent(bundle.app);
    otherAgent = request.agent(bundle.app);

    await registerAndVerify(ownerAgent, spy, {
      name: 'Owner',
      email: 'owner@daily.test',
      password: 'Password123!',
    });

    await registerAndVerify(otherAgent, spy, {
      name: 'Other',
      email: 'other@daily.test',
      password: 'Password123!',
    });
  });

  after(async () => {
    await mongoose.disconnect();
    await mongod.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('shows today activities in Asia/Kolkata, resets at midnight, preserves yesterday/all history, and respects timezone & auth', async () => {
    // Upload on Dec 5 23:30 IST (Dec 5 18:00 UTC)
    const up1 = await ownerAgent
      .post('/api/documents')
      .field('title', 'Dec 5 IST Doc')
      .attach('file', Buffer.from('DAY1'), 'day1.txt')
      .expect(201);
    const doc1Id = up1.body.document.id;

    // Align the upload audit timestamp with our simulated clock (2026-12-05T18:00:00Z = 23:30 IST)
    await mongoose.connection
      .collection('audit_logs')
      .updateMany({ document_id: doc1Id }, { $set: { timestamp: currentNow } });

    // 1. Today in Asia/Kolkata (Dec 5) shows Dec 5 IST Doc
    const todayIst1 = await ownerAgent
      .get('/api/audit?datePreset=today&timezone=Asia/Kolkata')
      .expect(200);
    assert.equal(todayIst1.body.dateWindow.dateLabel, '2026-12-05');
    assert.equal(todayIst1.body.logs.length, 1);
    assert.equal(todayIst1.body.logs[0].document_title, 'Dec 5 IST Doc');

    // 2. Simulate midnight rollover in Asia/Kolkata -> 2026-12-06 00:10:00 IST (2026-12-05 18:40:00 UTC)
    currentNow = new Date('2026-12-05T18:40:00.000Z');

    const todayIstAfterMidnight = await ownerAgent
      .get('/api/audit?datePreset=today&timezone=Asia/Kolkata')
      .expect(200);
    assert.equal(todayIstAfterMidnight.body.dateWindow.dateLabel, '2026-12-06');
    assert.equal(todayIstAfterMidnight.body.logs.length, 0);

    // 3. Yesterday in Asia/Kolkata still has Dec 5 IST Doc (never deleted)
    const yesterdayIst = await ownerAgent
      .get('/api/audit?datePreset=yesterday&timezone=Asia/Kolkata')
      .expect(200);
    assert.equal(yesterdayIst.body.dateWindow.dateLabel, '2026-12-05');
    assert.equal(yesterdayIst.body.logs.length, 1);

    // 5. Changing timezone to UTC (still 2026-12-05 18:40 UTC) shows Dec 5 doc in UTC 'today'
    const todayUtc = await ownerAgent.get('/api/audit?datePreset=today&timezone=UTC').expect(200);
    assert.equal(todayUtc.body.dateWindow.dateLabel, '2026-12-05');
    assert.equal(todayUtc.body.logs.length, 1);

    // 7. New action on Dec 6 IST appears immediately in Dec 6 'today'
    const up2 = await ownerAgent
      .post('/api/documents')
      .field('title', 'Dec 6 IST Doc')
      .attach('file', Buffer.from('DAY2'), 'day2.txt')
      .expect(201);
    await mongoose.connection
      .collection('audit_logs')
      .updateMany({ document_id: up2.body.document.id }, { $set: { timestamp: currentNow } });

    const countBeforeRefresh = await AuditLogModel.countDocuments();
    const todayIst2 = await ownerAgent
      .get('/api/audit?datePreset=today&timezone=Asia/Kolkata')
      .expect(200);
    assert.equal(todayIst2.body.logs.length, 1);
    assert.equal(todayIst2.body.logs[0].document_title, 'Dec 6 IST Doc');

    // 6. Refreshing never creates duplicate audit events
    await ownerAgent.get('/api/audit?datePreset=today&timezone=Asia/Kolkata').expect(200);
    assert.equal(await AuditLogModel.countDocuments(), countBeforeRefresh);

    // 4. All History preserves both days
    const allHistory = await ownerAgent.get('/api/audit?datePreset=all').expect(200);
    assert.equal(allHistory.body.logs.length, 2);

    // 8. Unauthorized user sees none of owner's activity
    const otherRes = await otherAgent
      .get('/api/audit?datePreset=all&timezone=Asia/Kolkata')
      .expect(200);
    assert.equal(otherRes.body.logs.length, 0);
  });
});
