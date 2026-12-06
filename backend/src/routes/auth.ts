import crypto from 'node:crypto';
import express from 'express';
import { AppConfig } from '../config';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { createRateLimiter } from '../middleware/rateLimit';
import { EmailOtpModel } from '../models/EmailOtp';
import { UserModel } from '../models/User';
import { recordAudit } from '../services/audit';
import { hashOtp, hashPassword, verifyOtpHash, verifyPassword } from '../services/crypto';
import { createSmtpEmailSender } from '../services/email';
import {
  loginSchema,
  registerSchema,
  resendOtpSchema,
  verifyOtpSchema,
} from '../validation/schemas';

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const MAX_OTP_ATTEMPTS = 5;

export function createAuthRouter(config: AppConfig) {
  const router = express.Router();
  const emailSender = config.emailSender ?? createSmtpEmailSender(config);

  const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 50,
    message: 'Too many authentication attempts. Please try again later.',
  });

  const otpVerifyLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 25,
    message: 'Too many verification attempts. Please try again later.',
  });

  const otpSendLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: 'Too many verification code requests. Please try again later.',
  });

  async function regenerateAndSaveSession(req: express.Request, userId: string): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      req.session.regenerate((err) => {
        if (err) return reject(err);
        req.session.userId = userId;
        req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
      });
    });
  }

  // Step 1 of Registration: Validate, hash password & 6-digit OTP, send verification email
  router.post('/register', otpSendLimiter, async (req, res, next) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
        return;
      }

      const { name, email, password } = parsed.data;
      const existing = await UserModel.findOne({ email }).lean();
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists' });
        return;
      }

      const now = config.nowProvider();
      const recentPending = await EmailOtpModel.findOne({
        email,
        verified: false,
        invalidated: false,
      })
        .sort({ created_at: -1 })
        .lean();

      if (recentPending) {
        const elapsedMs = now.getTime() - new Date(recentPending.last_sent_at).getTime();
        if (elapsedMs < RESEND_COOLDOWN_MS) {
          const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsedMs) / 1000);
          res.status(429).json({
            error: `Please wait ${waitSec}s before requesting a new verification code.`,
            retryAfterSeconds: waitSec,
          });
          return;
        }
      }

      // Invalidate any prior unverified OTPs for this email
      await EmailOtpModel.updateMany(
        { email, verified: false, invalidated: false },
        { $set: { invalidated: true } }
      );

      const otp = crypto.randomInt(100000, 1000000).toString();
      const otpHash = hashOtp(email, otp, config.sessionSecret);
      const passwordHash = await hashPassword(password);

      const otpRecord = await EmailOtpModel.create({
        email,
        name,
        password_hash: passwordHash,
        otp_hash: otpHash,
        expires_at: new Date(now.getTime() + OTP_TTL_MS),
        attempt_count: 0,
        verified: false,
        invalidated: false,
        last_sent_at: now,
        created_at: now,
      });

      try {
        await emailSender.sendVerificationOtp({ to: email, name, otp });
      } catch (mailErr) {
        await EmailOtpModel.deleteOne({ _id: otpRecord._id }).catch(() => {});
        console.error('Failed to send verification email:', mailErr);
        res.status(503).json({
          error:
            mailErr instanceof Error && mailErr.message.includes('not configured')
              ? mailErr.message
              : 'Unable to send verification email. Please try again later.',
        });
        return;
      }

      res.status(202).json({
        otpRequired: true,
        email,
        expiresInSeconds: 300,
        resendCooldownSeconds: 60,
        message: 'Verification code sent to your email address.',
      });
    } catch (err) {
      next(err);
    }
  });

  // Step 2 of Registration: Verify 6-digit OTP, create verified account, audit & issue session
  router.post('/verify-otp', otpVerifyLimiter, async (req, res, next) => {
    try {
      const parsed = verifyOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid verification code' });
        return;
      }

      const { email, otp } = parsed.data;
      const now = config.nowProvider();

      const existingUser = await UserModel.findOne({ email }).lean();
      if (existingUser) {
        res.status(409).json({ error: 'An account with this email already exists' });
        return;
      }

      const record = await EmailOtpModel.findOne({
        email,
        verified: false,
        invalidated: false,
      }).sort({ created_at: -1 });

      if (!record) {
        res.status(400).json({ error: 'No active verification code found. Please request a new code.' });
        return;
      }

      if (now.getTime() >= new Date(record.expires_at).getTime()) {
        record.invalidated = true;
        await record.save();
        res.status(400).json({ error: 'Verification code has expired. Please request a new code.' });
        return;
      }

      if (record.attempt_count >= MAX_OTP_ATTEMPTS) {
        record.invalidated = true;
        await record.save();
        res.status(429).json({
          error: 'Maximum verification attempts exceeded. Please request a new code.',
        });
        return;
      }

      const validOtp = verifyOtpHash(email, otp, record.otp_hash, config.sessionSecret);
      if (!validOtp) {
        const updated = await EmailOtpModel.findByIdAndUpdate(
          record._id,
          { $inc: { attempt_count: 1 } },
          { new: true }
        );
        const attemptsLeft = Math.max(0, MAX_OTP_ATTEMPTS - (updated?.attempt_count ?? 0));
        if (attemptsLeft === 0 && updated) {
          updated.invalidated = true;
          await updated.save();
          res.status(429).json({
            error: 'Maximum verification attempts exceeded. Please request a new code.',
          });
          return;
        }
        res.status(400).json({
          error: `Invalid verification code. ${attemptsLeft} attempt(s) remaining.`,
        });
        return;
      }

      // Atomically claim the OTP so it can never be reused
      const claimed = await EmailOtpModel.findOneAndUpdate(
        { _id: record._id, verified: false, invalidated: false },
        { $set: { verified: true } },
        { new: true }
      );
      if (!claimed) {
        res.status(400).json({ error: 'Verification code has already been used.' });
        return;
      }

      const user = await UserModel.create({
        name: claimed.name,
        email: claimed.email,
        password_hash: claimed.password_hash,
        role: 'user',
      });

      await recordAudit({
        actorId: String(user._id),
        actorEmail: user.email,
        action: 'register',
      });

      await recordAudit({
        actorId: String(user._id),
        actorEmail: user.email,
        action: 'EMAIL_VERIFIED',
        details: JSON.stringify({ method: 'email_otp' }),
      });

      await regenerateAndSaveSession(req, String(user._id));

      res.status(201).json({
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          role: user.role,
        },
        message: 'Email verified and account created successfully.',
      });
    } catch (err) {
      next(err);
    }
  });

  // Resend OTP with 60s cooldown & invalidation of previous OTP
  router.post('/resend-otp', otpSendLimiter, async (req, res, next) => {
    try {
      const parsed = resendOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Valid email is required' });
        return;
      }

      const { email } = parsed.data;
      const existingUser = await UserModel.findOne({ email }).lean();
      if (existingUser) {
        res.status(409).json({ error: 'An account with this email already exists' });
        return;
      }

      const latest = await EmailOtpModel.findOne({
        email,
        verified: false,
      })
        .sort({ created_at: -1 })
        .lean();

      if (!latest) {
        res.status(400).json({ error: 'No pending registration found for this email.' });
        return;
      }

      const now = config.nowProvider();
      const elapsedMs = now.getTime() - new Date(latest.last_sent_at).getTime();
      if (elapsedMs < RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsedMs) / 1000);
        res.status(429).json({
          error: `Please wait ${waitSec}s before requesting another code.`,
          retryAfterSeconds: waitSec,
        });
        return;
      }

      await EmailOtpModel.updateMany(
        { email, verified: false, invalidated: false },
        { $set: { invalidated: true } }
      );

      const otp = crypto.randomInt(100000, 1000000).toString();
      const otpHash = hashOtp(email, otp, config.sessionSecret);

      const created = await EmailOtpModel.create({
        email,
        name: latest.name,
        password_hash: latest.password_hash,
        otp_hash: otpHash,
        expires_at: new Date(now.getTime() + OTP_TTL_MS),
        attempt_count: 0,
        verified: false,
        invalidated: false,
        last_sent_at: now,
        created_at: now,
      });

      try {
        await emailSender.sendVerificationOtp({ to: email, name: latest.name, otp });
      } catch (mailErr) {
        await EmailOtpModel.deleteOne({ _id: created._id }).catch(() => {});
        console.error('Failed to resend verification email:', mailErr);
        res.status(503).json({
          error:
            mailErr instanceof Error && mailErr.message.includes('not configured')
              ? mailErr.message
              : 'Unable to resend verification email. Please try again later.',
        });
        return;
      }

      res.json({
        sent: true,
        expiresInSeconds: 300,
        resendCooldownSeconds: 60,
        message: 'A new 6-digit verification code has been sent.',
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', authLimiter, async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
        return;
      }

      const { email, password } = parsed.data;
      const user = await UserModel.findOne({ email });
      if (!user) {
        await recordAudit({
          actorId: null,
          actorEmail: email,
          action: 'LOGIN_FAILED',
          result: 'DENIED',
          details: JSON.stringify({ reason: 'USER_NOT_FOUND' }),
        });
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const valid = await verifyPassword(password, user.password_hash);
      if (!valid) {
        await recordAudit({
          actorId: String(user._id),
          actorEmail: user.email,
          action: 'LOGIN_FAILED',
          result: 'DENIED',
          details: JSON.stringify({ reason: 'INVALID_PASSWORD' }),
        });
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      await regenerateAndSaveSession(req, String(user._id));

      await recordAudit({
        actorId: String(user._id),
        actorEmail: user.email,
        action: 'login',
      });

      res.json({
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          role: user.role,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      await recordAudit({
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'logout',
      });

      await new Promise<void>((resolve, reject) =>
        req.session.destroy((err) => (err ? reject(err) : resolve()))
      );
      res.clearCookie(config.sessionCookieName, { path: '/' });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  return router;
}
