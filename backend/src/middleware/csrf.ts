import { NextFunction, Request, Response } from 'express';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Defense-in-depth CSRF protection: if a browser sends an Origin header
 * on a state-changing request, verify it matches the allowed frontend origin.
 */
export function createCsrfOriginGuard(allowedOrigin: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!MUTATING_METHODS.has(req.method)) {
      next();
      return;
    }

    const origin = req.headers.origin;
    if (origin && origin !== allowedOrigin) {
      res.status(403).json({ error: 'Cross-origin state-changing request blocked' });
      return;
    }

    next();
  };
}
