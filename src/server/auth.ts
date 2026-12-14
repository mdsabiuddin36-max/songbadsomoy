import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from './db.ts';
import type { PermissionCode, RoleName, UserSessionInfo } from '../types/news.ts';

let cachedJwtSecret: string | null = null;
export function getJwtSecret(): string {
  const envSecret = (process.env.JWT_SECRET || '').trim();
  if (envSecret) return envSecret;
  if (cachedJwtSecret) return cachedJwtSecret;

  const existing = db
    .prepare("SELECT value FROM settings WHERE key = '_internal_jwt_secret'")
    .get() as { value: string } | undefined;
  if (existing?.value) {
    cachedJwtSecret = existing.value;
    return cachedJwtSecret;
  }

  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('_internal_jwt_secret', ?) ON CONFLICT(key) DO NOTHING"
  ).run(generated);
  const row = db
    .prepare("SELECT value FROM settings WHERE key = '_internal_jwt_secret'")
    .get() as { value: string } | undefined;
  cachedJwtSecret = row?.value || generated;
  return cachedJwtSecret;
}

export const SESSION_COOKIE_NAME = 'fulbaria_session';

export interface AuthPayload {
  userId: string;
  sessionId: string;
}

export interface AuthedRequest extends Request {
  user?: UserSessionInfo;
  sessionId?: string;
}

export function isNonUserRole(user: Pick<UserSessionInfo, 'roles'> | null | undefined): boolean {
  if (!user || !Array.isArray(user.roles)) return false;
  return user.roles.some((r) => r !== 'User');
}

export function getUserWithPermissions(userId: string): UserSessionInfo | null {
  const user = db
    .prepare(
      `SELECT id, name, email, phone, show_phone, whatsapp_number, show_whatsapp,
              facebook_url, show_facebook, address, avatar_url, bio,
              designation, show_designation,
              is_banned, two_factor_enabled, is_blue_verified, blue_verify_status, blue_verify_note, blue_verify_requested_at, created_at
       FROM users WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        name: string;
        email: string;
        phone: string | null;
        show_phone: number;
        whatsapp_number: string | null;
        show_whatsapp: number;
        facebook_url: string | null;
        show_facebook: number;
        address: string | null;
        avatar_url: string | null;
        bio: string | null;
        designation: string | null;
        show_designation: number;
        is_banned: number;
        two_factor_enabled: number;
        is_blue_verified: number;
        blue_verify_status: 'none' | 'pending' | 'approved' | 'rejected';
        blue_verify_note: string | null;
        blue_verify_requested_at: string | null;
        created_at: string;
      }
    | undefined;

  if (!user) return null;

  const roleRows = db
    .prepare(
      `SELECT r.name FROM roles r
       JOIN user_roles ur ON ur.role_id = r.id
       WHERE ur.user_id = ?`
    )
    .all(userId) as { name: RoleName }[];

  const permRows = db
    .prepare(
      `SELECT DISTINCT p.code FROM permissions p
       JOIN role_permissions rp ON rp.permission_id = p.id
       JOIN user_roles ur ON ur.role_id = rp.role_id
       WHERE ur.user_id = ?`
    )
    .all(userId) as { code: PermissionCode }[];

  return {
    ...user,
    roles: roleRows.map((r) => r.name),
    permissions: permRows.map((p) => p.code),
  };
}

export function createSessionToken(userId: string, req: Request): string {
  const sessionId = crypto.randomUUID();
  const ua = req.headers['user-agent'] || 'Unknown';
  const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
  db.prepare('INSERT INTO user_sessions (id, user_id, user_agent, ip_address) VALUES (?, ?, ?, ?)').run(
    sessionId,
    userId,
    ua,
    ip
  );
  return jwt.sign({ userId, sessionId } satisfies AuthPayload, getJwtSecret(), { expiresIn: '7d' });
}

export function attachOptionalUser(req: AuthedRequest, _res: Response, next: NextFunction) {
  try {
    const cookieHeader = req.headers.cookie || '';
    const cookies: Record<string, string> = {};
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx > -1) {
        const k = part.slice(0, idx).trim();
        try {
          cookies[k] = decodeURIComponent(part.slice(idx + 1).trim());
        } catch {
          cookies[k] = part.slice(idx + 1).trim();
        }
      }
    }
    const bearerToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : '';
    const cookieToken = cookies[SESSION_COOKIE_NAME] || '';
    const candidateTokens = Array.from(new Set([bearerToken, cookieToken].filter(Boolean)));
    if (candidateTokens.length === 0) return next();

    const secret = getJwtSecret();
    for (const token of candidateTokens) {
      try {
        const decoded = jwt.verify(token, secret) as AuthPayload;
        if (!decoded?.sessionId || !decoded?.userId) continue;

        const sess = db
          .prepare('SELECT id, is_revoked FROM user_sessions WHERE id = ? AND user_id = ?')
          .get(decoded.sessionId, decoded.userId) as { id: string; is_revoked: number } | undefined;
        if (!sess || sess.is_revoked) continue;

        const user = getUserWithPermissions(decoded.userId);
        if (!user || user.is_banned) continue;

        db.prepare("UPDATE user_sessions SET last_seen_at = datetime('now') WHERE id = ?").run(sess.id);
        req.user = user;
        req.sessionId = sess.id;
        return next();
      } catch {
        // Try next candidate token
      }
    }
  } catch {
    // Ignore malformed headers/tokens on optional auth
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: 'এই কাজের জন্য লগইন করা প্রয়োজন।' });
    return;
  }
  next();
}

export function requirePermission(permission: PermissionCode) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'অনুমোদিত নয়: অনুগ্রহ করে লগইন করুন।' });
      return;
    }
    if (!req.user.permissions.includes(permission) && !req.user.roles.includes('Super Admin')) {
      res.status(403).json({ error: 'এই কাজের জন্য আপনার পর্যাপ্ত অনুমতি নেই।' });
      return;
    }
    next();
  };
}

let lastAuditPurgeAt = 0;

export function purgeExpiredAuditLogs(): number {
  try {
    const info = db
      .prepare("DELETE FROM audit_logs WHERE datetime(created_at) < datetime('now', '-1 day')")
      .run();
    return Number(info.changes || 0);
  } catch {
    return 0;
  }
}

export function recordAudit(
  req: AuthedRequest,
  action: string,
  entityType: string,
  entityId: string | null,
  details?: string
) {
  const now = Date.now();
  if (now - lastAuditPurgeAt > 60_000) {
    lastAuditPurgeAt = now;
    purgeExpiredAuditLogs();
  }
  db.prepare(
    'INSERT INTO audit_logs (id, user_id, user_name, action, entity_type, entity_id, details, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    crypto.randomUUID(),
    req.user?.id ?? null,
    req.user?.name ?? 'System',
    action,
    entityType,
    entityId,
    details ?? null,
    req.ip || '127.0.0.1'
  );
}

// Simple sliding-window in-memory rate limiter for public mutations
const rateBuckets = new Map<string, number[]>();
export function rateLimit(maxHits: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'ip'}:${req.path}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (hits.length >= maxHits) {
      res.status(429).json({ error: 'অতিরিক্ত অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
}
