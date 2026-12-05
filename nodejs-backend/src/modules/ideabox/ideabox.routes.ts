/** /t2.0/authentificationUtilization/ideabox — People Hub → Idea Box (see ideabox.service.ts) */
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/auth';
import { requireModule } from '../../middlewares/permission';
import { validate } from '../../middlewares/validate';
import { sendSuccess } from '../../utils/response';
import * as svc from './ideabox.service';

const router = Router();
router.use(authenticate);

const me = (req: Request) => Number(req.user?.sub);
const wrap = (fn: (req: Request) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => { fn(req).then((d) => sendSuccess(res, d)).catch(next); };

// My Ideas: the box and what I submitted
router.get('/mine', requireModule('hub_ideabox_my'), wrap((req) => svc.mine(me(req))));
router.post('/', requireModule('hub_ideabox_my', 'create'),
  // messages read as "Idea must have at least 10 characters." (validate() puts the field name first)
  validate(z.object({ idea: z.string().trim().min(svc.IDEA_MIN, `must have at least ${svc.IDEA_MIN} characters`).max(svc.IDEA_MAX, `must have at most ${svc.IDEA_MAX} characters`) })),
  wrap((req) => svc.submit(me(req), req.body.idea)));

// All Ideas: everyone's, read only (Super Admin and HR Operations)
router.get('/all', requireModule('hub_ideabox_all'), wrap(async (req) => { await svc.assertAllIdeas(me(req)); return svc.all(); }));

export default router;
