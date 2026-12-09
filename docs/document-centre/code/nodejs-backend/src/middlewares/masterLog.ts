/**
 * Master Log: writes one row for every change a person makes (see modules/masterlog/masterLog.service.ts), when the
 * response has been sent, so the outcome (status, error) is known. Who: the signed-in user; for sign-in, the email
 * typed or the user the new session belongs to. A route can add a plain note (e.g. the document and the delete
 * reason) with masterNote(res, "…").
 */
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { clientIp } from '../utils/clientIp';
import { cleanBody, describe, record } from '../modules/masterlog/masterLog.service';

export const masterNote = (res: Response, note: string) => { res.locals['masterNote'] = note; };

/** The user id inside a sign-in response's token, if any */
function tokenUser(body: unknown): number | null {
  const find = (o: unknown, depth = 0): string | null => {
    if (!o || typeof o !== 'object' || depth > 2) return null;
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      if (typeof v === 'string' && /token|jwt/i.test(k) && v.split('.').length === 3) return v;
      const deeper = find(v, depth + 1);
      if (deeper) return deeper;
    }
    return null;
  };
  const t = find(body);
  const sub = t ? (jwt.decode(t) as { sub?: string } | null)?.sub : null;
  return sub && Number(sub) ? Number(sub) : null;
}

export function masterLog(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'OPTIONS' || req.method === 'HEAD') return next();
  const started = Date.now();
  let sent: unknown;
  const json = res.json.bind(res);
  res.json = (b: unknown) => { sent = b; return json(b); };
  res.on('finish', () => {
    try {
      const d = describe(req.method, req.originalUrl, req.body);
      // X-Auto: the app loaded it by itself (the sign-in acknowledgement popup), not a person's action
      if (d.skip || req.header('x-auto') === '1') return;
      const body = req.body as Record<string, unknown> | Buffer | undefined;
      const typed = !Buffer.isBuffer(body) && body && typeof body === 'object' ? (body['username'] ?? body['email']) : null;
      const userId = req.user?.sub ? Number(req.user.sub) : tokenUser(sent);
      const fileName = req.header('x-file-name') ? decodeURIComponent(String(req.header('x-file-name'))) : null;
      const error = res.statusCode >= 400 && sent && typeof sent === 'object' ? String((sent as Record<string, unknown>)['message'] ?? '') || null : null;
      record({
        userId, who: req.user?.email ?? (typeof typed === 'string' ? typed : null), module: d.module, action: d.action, method: req.method,
        path: d.route, entity: d.entity, note: (res.locals['masterNote'] as string | undefined) ?? null, detail: cleanBody(body, fileName),
        status: res.statusCode, error, ip: clientIp(req), userAgent: req.get('user-agent') ?? null, ms: Date.now() - started,
      });
    } catch { /* the log must never break a request */ }
  });
  next();
}
