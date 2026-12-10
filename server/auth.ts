import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Role, SafeUser } from '../src/shared/types.ts';
import { getDb, toSafeUser } from './db.ts';

const SESSION_COOKIE = 'ab_session';
const TOKEN_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export interface AuthenticatedRequest extends Request {
  authUser?: SafeUser;
}

interface TokenPayload {
  uid: string;
  role: Role;
  exp: number;
}

export function signSessionToken(user: SafeUser): string {
  const payload: TokenPayload = {
    uid: user.id,
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  try {
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as TokenPayload;
    if (!parsed.uid || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function extractAuthUser(req: Request): SafeUser | null {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
  const cookieToken = req.cookies?.[SESSION_COOKIE];
  const token = bearerToken || cookieToken;
  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload) return null;

  const db = getDb();
  const user = db.users.find((u) => u.id === payload.uid && u.active);
  if (!user) return null;
  return toSafeUser(user);
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = extractAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Non authentifié. Veuillez vous connecter.' });
    return;
  }
  req.authUser = user;
  next();
}

export function requireRoles(...allowed: Role[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Non authentifié.' });
      return;
    }
    if (!allowed.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Accès refusé pour votre rôle.' });
      return;
    }
    next();
  };
}

/**
 * Computes which factory IDs a user is allowed to access.
 * Returns null if unrestricted (super_admin, hr_manager).
 * Returns string[] if restricted (supervisor, factory_manager, employee).
 */
export function getAllowedFactoryIds(user: SafeUser): string[] | null {
  if (user.role === 'super_admin' || user.role === 'hr_manager') {
    return null;
  }
  if (user.role === 'factory_manager') {
    return user.factoryId ? [user.factoryId] : [];
  }
  if (user.role === 'supervisor') {
    return user.assignedFactoryIds ?? [];
  }
  // Employee: restricted to factory of their active assignment
  const db = getDb();
  const activeAsg = db.assignments.find((a) => a.employeeId === user.employeeId && a.status === 'active');
  return activeAsg ? [activeAsg.factoryId] : [];
}

export function canAccessFactory(user: SafeUser, factoryId: string): boolean {
  const allowed = getAllowedFactoryIds(user);
  if (allowed === null) return true;
  return allowed.includes(factoryId);
}

export function setSessionCookie(res: Response, token: string): void {
  const isHttps = res.req?.secure || res.req?.headers['x-forwarded-proto'] === 'https';
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: Boolean(isHttps),
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
    maxAge: 1000 * 60 * 60 * 24 * 7,
  });
}

export function clearSessionCookie(res: Response): void {
  const isHttps = res.req?.secure || res.req?.headers['x-forwarded-proto'] === 'https';
  res.clearCookie(SESSION_COOKIE, {
    path: '/',
    secure: Boolean(isHttps),
    sameSite: isHttps ? 'none' : 'lax',
  });
}

// Simple in-memory sliding-window rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Trop de requêtes. Veuillez réessayer dans quelques instants.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}
