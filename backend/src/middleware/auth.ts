import { NextFunction, Request, Response } from 'express';
import { UserModel } from '../models/User';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
  }
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const user = await UserModel.findById(userId).lean();
    if (!user) {
      req.session.destroy(() => {});
      res.status(401).json({ error: 'Session expired or invalid' });
      return;
    }

    req.user = {
      id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role,
    };
    next();
  } catch (err) {
    next(err);
  }
}
