import express from 'express';
import { UserModel } from '../models/User';
import { hashPassword, verifyPassword } from '../services/crypto';
import { recordAudit } from '../services/audit';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { createRateLimiter } from '../middleware/rateLimit';
import { loginSchema, registerSchema } from '../validation/schemas';
import { AppConfig } from '../config';

export function createAuthRouter(config: AppConfig) {
  const router = express.Router();
  const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 50,
    message: 'Too many authentication attempts. Please try again later.',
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

  router.post('/register', authLimiter, async (req, res, next) => {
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

      const passwordHash = await hashPassword(password);
      const user = await UserModel.create({
        name,
        email,
        password_hash: passwordHash,
        role: 'user',
      });

      await regenerateAndSaveSession(req, String(user._id));

      await recordAudit({
        actorId: String(user._id),
        actorEmail: user.email,
        action: 'register',
      });

      res.status(201).json({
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
