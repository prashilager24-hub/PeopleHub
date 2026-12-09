/** Admin → Master Log (Access Management id "masterLog"). Mounted at /master-log. See masterLog.service.ts. */
import { Router } from 'express';
import { authenticate } from '../../middlewares/auth';
import { requireModule } from '../../middlewares/permission';
import { sendSuccess } from '../../utils/response';
import * as svc from './masterLog.service';

const router = Router();
router.use(authenticate, requireModule('masterLog'));

/** an instant from the page (ISO), e.g. the start of its local day */
const instant = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(v) && !isNaN(Date.parse(v)) ? v : undefined);
const str = (v: unknown, max = 100) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

router.get('/', async (req, res, next) => {
  try {
    const q = req.query;
    sendSuccess(res, await svc.list({
      from: instant(q['from']), to: instant(q['to']), userId: Number(q['userId']) || undefined, module: str(q['module']),
      outcome: q['outcome'] === 'ok' || q['outcome'] === 'failed' ? q['outcome'] : undefined, q: str(q['q']),
      page: Number(q['page']) || 1, size: Number(q['size']) || 50,
    }));
  } catch (e) { next(e); }
});
router.get('/filters', async (req, res, next) => {
  try { const since = instant(req.query['since']); sendSuccess(res, await svc.filters(since ? new Date(since) : new Date(Date.now() - 864e5))); } catch (e) { next(e); }
});

export default router;
