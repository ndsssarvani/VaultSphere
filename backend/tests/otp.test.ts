import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp, AppBundle } from '../src/app';
import { EmailOtpModel } from '../src/models/EmailOtp';
import { UserModel } from '../src/models/User';
import { AuditLogModel } from '../src/models/AuditLog';
import { createTestEmailSpy } from './helpers/registerVerified';

describe('Email OTP Verification Security & Lifecycle', () => {
  let mongod: MongoMemoryServer;
  let tmpDir: string;
  let currentNow: Date;
  let spy: ReturnType<typeof createTestEmailSpy>;
  let shouldFailEmail = false;
  let bundle: AppBundle;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustvault-otp-'));
    mongod = await MongoMemoryServer.create();
    currentNow = new Date('2026-12-06T08:00:00.000Z');
    spy = createTestEmailSpy();

    bundle = await createApp({
      mongoUri: mongod.getUri(),
      storageDir: path.join(tmpDir, 'storage'),
      sessionSecret: 'otp-test-secret',
      nowProvider: () => currentNow,
      emailSender: {
        async sendVerificationOtp(payload) {
          if (shouldFailEmail) {
            throw new Error('SMTP connection refused');
          }
          await spy.emailSender.sendVerificationOtp(payload);
        },
      },
    });
  });

  after(async () => {
    await mongoose.disconnect();
    await mongod.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('prevents account creation & login before OTP verification, hashes OTP in DB, verifies correctly, and prevents OTP reuse', async () => {
    const agent = request.agent(bundle.app);
    const email = 'alice@otp.test';

    // 1. Register triggers OTP (202) and never exposes OTP in response
    const regRes = await agent
      .post('/api/auth/register')
      .send({ name: 'Alice', email, password: 'Password123!' })
      .expect(202);
    assert.equal(regRes.body.otpRequired, true);
    assert.equal(regRes.body.otp, undefined);

    const otp = spy.getLatestOtp(email);
    assert.match(otp, /^\d{6}$/);

    // OTP is hashed in MongoDB (never plaintext)
    const dbOtp = await EmailOtpModel.findOne({ email }).lean();
    assert.ok(dbOtp);
    assert.notEqual(dbOtp.otp_hash, otp);

    // Account does not exist yet and cannot log in before verification
    assert.equal(await UserModel.findOne({ email }).lean(), null);
    await agent
      .post('/api/auth/login')
      .send({ email, password: 'Password123!' })
      .expect(401);

    // 2. Verify with correct OTP -> 201, user created, EMAIL_VERIFIED logged
    const verifyRes = await agent.post('/api/auth/verify-otp').send({ email, otp }).expect(201);
    assert.equal(verifyRes.body.user.email, email);

    const verifiedAudit = await AuditLogModel.findOne({
      actor_email: email,
      action: 'EMAIL_VERIFIED',
    }).lean();
    assert.ok(verifiedAudit);

    // 3. Reusing the same OTP fails
    await agent.post('/api/auth/verify-otp').send({ email, otp }).expect(409);

    // 4. Duplicate email registration rejected
    await agent
      .post('/api/auth/register')
      .send({ name: 'Alice 2', email, password: 'Password123!' })
      .expect(409);
  });

  it('enforces 5-attempt brute-force lock, 5-minute expiry, 60s resend cooldown, and invalidates old OTP on resend', async () => {
    const agent = request.agent(bundle.app);
    const email = 'bob@otp.test';

    await agent
      .post('/api/auth/register')
      .send({ name: 'Bob', email, password: 'Password123!' })
      .expect(202);
    const firstOtp = spy.getLatestOtp(email);

    // Resend before 60s cooldown -> 429
    await agent.post('/api/auth/resend-otp').send({ email }).expect(429);

    // Advance 61 seconds and resend -> invalidates firstOtp
    currentNow = new Date(currentNow.getTime() + 61 * 1000);
    await agent.post('/api/auth/resend-otp').send({ email }).expect(200);
    const secondOtp = spy.getLatestOtp(email);
    assert.notEqual(secondOtp, firstOtp);

    // Old OTP no longer works
    await agent.post('/api/auth/verify-otp').send({ email, otp: firstOtp }).expect(400);

    // Brute-force: 3 more wrong attempts (4 total) -> 400, 5th wrong attempt -> 429 & invalidates OTP
    for (let i = 0; i < 3; i++) {
      await agent.post('/api/auth/verify-otp').send({ email, otp: '000000' }).expect(400);
    }
    await agent.post('/api/auth/verify-otp').send({ email, otp: '000000' }).expect(429);

    // Even the real secondOtp is now invalidated
    await agent.post('/api/auth/verify-otp').send({ email, otp: secondOtp }).expect(400);

    // Advance 61s, resend, then advance 6 minutes (expired) -> 400
    currentNow = new Date(currentNow.getTime() + 61 * 1000);
    await agent.post('/api/auth/resend-otp').send({ email }).expect(200);
    const thirdOtp = spy.getLatestOtp(email);

    currentNow = new Date(currentNow.getTime() + 6 * 60 * 1000);
    await agent.post('/api/auth/verify-otp').send({ email, otp: thirdOtp }).expect(400);
  });

  it('handles email delivery failure cleanly without creating account or pending OTP', async () => {
    const agent = request.agent(bundle.app);
    const email = 'failmail@otp.test';

    shouldFailEmail = true;
    await agent
      .post('/api/auth/register')
      .send({ name: 'FailMail', email, password: 'Password123!' })
      .expect(503);
    shouldFailEmail = false;

    assert.equal(await UserModel.findOne({ email }).lean(), null);
    assert.equal(await EmailOtpModel.findOne({ email }).lean(), null);
  });
});
