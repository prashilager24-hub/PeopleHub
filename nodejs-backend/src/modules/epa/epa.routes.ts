/** PMS → EPA Review (see epa.service.ts for who sees and writes what). Mounted at /epa. */
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/auth';
import { requireModule } from '../../middlewares/permission';
import { validate } from '../../middlewares/validate';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import { EPA_PAGE, personYear, saveFeedback, saveSelf, teamList, teamQuarter, viewerOf } from './epa.service';

const router = Router();
router.use(authenticate, requireModule(EPA_PAGE));

const int = (x: unknown, what: string, min = 1, max = 1e9) => { const n = Number(x); if (!Number.isInteger(n) || n < min || n > max) throw AppError.badRequest(`Invalid ${what}`); return n; };
const key = (p: Record<string, string | undefined>) => ({ userId: int(p['userId'], 'person'), year: int(p['year'], 'year', 2020, 2100), quarter: int(p['quarter'], 'quarter', 1, 4) });

/** who is looking: whether they have a team tab, and whether they are HR */
router.get('/context', async (req, res, next) => {
  try {
    const v = await viewerOf(req);
    const team = await teamList(v);
    sendSuccess(res, { me: v.id, isHr: v.hr, hasTeam: team.length > 0 });
  } catch (e) { next(e); }
});

router.get('/team', async (req, res, next) => {
  try { sendSuccess(res, await teamList(await viewerOf(req))); } catch (e) { next(e); }
});

/** the whole team for one quarter: figures, what they wrote, and the three statuses */
router.get('/team/:year/:quarter', async (req, res, next) => {
  try { sendSuccess(res, await teamQuarter(await viewerOf(req), int(req.params['year'], 'year', 2020, 2100), int(req.params['quarter'], 'quarter', 1, 4))); } catch (e) { next(e); }
});

router.get('/:userId/:year', async (req, res, next) => {
  try {
    const v = await viewerOf(req);
    sendSuccess(res, await personYear(v, int(req.params['userId'], 'person'), int(req.params['year'], 'year', 2020, 2100)));
  } catch (e) { next(e); }
});

const text = z.string().max(5000).nullish();
router.put('/:userId/:year/:quarter/self', validate(z.object({ selfComments: text, biggestAchievement: text, biggestFailure: text })), async (req, res, next) => {
  try {
    const k = key(req.params);
    await saveSelf(await viewerOf(req), k.userId, k.year, k.quarter, req.body);
    sendSuccess(res, { saved: true });
  } catch (e) { next(e); }
});

router.put('/:userId/:year/:quarter/:who(manager|hr)', validate(z.object({ feedback: text })), async (req, res, next) => {
  try {
    const k = key(req.params);
    await saveFeedback(await viewerOf(req), req.params['who'] as 'manager' | 'hr', k.userId, k.year, k.quarter, req.body.feedback);
    sendSuccess(res, { saved: true });
  } catch (e) { next(e); }
});

export default router;
