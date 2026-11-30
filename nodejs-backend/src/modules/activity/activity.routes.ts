/** Geo location while signed in (ping) and Admin → User Locations. Mounted at /activity. See activity.service.ts. */
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/auth';
import { requireModule } from '../../middlewares/permission';
import { validate } from '../../middlewares/validate';
import { sendSuccess } from '../../utils/response';
import { GeoSchema } from '../auth/geo';
import * as svc from './activity.service';
import { clientIp } from '../../utils/clientIp';

const router = Router();
router.use(authenticate);

// the app reports the browser location every few minutes, or that it is off
const PingSchema = z.object({ location: GeoSchema.nullish(), off: z.enum(['DENIED', 'UNAVAILABLE', 'UNSUPPORTED']).nullish() });
router.post('/ping', validate(PingSchema), async (req, res, next) => {
  try {
    const client = { ip: clientIp(req), userAgent: req.get('user-agent') ?? null, geo: req.body.location ?? null };
    sendSuccess(res, await svc.ping(req.user as { sub: string; sid?: string }, client, req.body.off ?? null));
  } catch (e) { next(e); }
});

// Admin → User Locations
const PAGE = 'userLocations';
router.get('/users', requireModule(PAGE), async (_req, res, next) => {
  try { sendSuccess(res, await svc.users()); } catch (e) { next(e); }
});
router.get('/events', requireModule(PAGE), async (req, res, next) => {
  try {
    const ev = typeof req.query['event'] === 'string' && /^[A-Z_]{2,32}$/.test(req.query['event']) ? req.query['event'] : null;
    sendSuccess(res, await svc.events(Number(req.query['days'] ?? 1), ev));
  } catch (e) { next(e); }
});

export default router;
