/** /t2.0/authentificationUtilization/daily-tasks — People Hub → PMS → Daily Tasks (see dailyTasks.service.ts) */
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/auth';
import { requireModule } from '../../middlewares/permission';
import { validate } from '../../middlewares/validate';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import * as svc from './dailyTasks.service';

const router = Router();
router.use(authenticate, requireModule(svc.PAGE));

const h = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };
const validDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const ymd = z.string().refine(validDay, 'Use a date like 2026-01-31');
const day = (v: unknown, what: string) => { const s = String(v ?? ''); if (!validDay(s)) throw AppError.badRequest(`${what} must be a date like 2026-01-31`); return s; };
const person = (req: Request, v: svc.Viewer) => { const x = req.query['userId'] ? Number(req.query['userId']) : v.id; if (!Number.isInteger(x) || x <= 0) throw AppError.badRequest('Invalid person'); svc.assertRead(v, x); return x; };

router.get('/context', h(async (req, res) => {
  const v = await svc.viewerOf(req);
  sendSuccess(res, { me: v.id, kind: v.admin ? 'admin' : v.team !== 'all' && v.team.size ? 'lead' : 'employee' });
}));

/** the person's tasks (every sub department) and what is already logged that day */
router.get('/day', h(async (req, res) => {
  const v = await svc.viewerOf(req), userId = person(req, v), date = day(req.query['date'], 'date');
  const [tasks, subDepartments, entries] = await Promise.all([svc.tasksOf(userId), svc.subDepartmentsOf(userId), svc.entries(userId, date, date)]);
  sendSuccess(res, { userId, date, tasks, subDepartments, entries, weeklyPulse: subDepartments.some((s) => s.id === svc.TECH_DEPT), canLog: userId === v.id || v.admin });
}));

router.get('/entries', h(async (req, res) => {
  const v = await svc.viewerOf(req), userId = person(req, v), from = day(req.query['from'], 'from'), to = day(req.query['to'], 'to');
  if (from > to) throw AppError.badRequest('The start date must be on or before the end date');
  sendSuccess(res, await svc.entries(userId, from, to));
}));

router.get('/team', h(async (req, res) => { sendSuccess(res, await svc.team(await svc.viewerOf(req), day(req.query['date'], 'date'))); }));

const minutes = z.coerce.number().min(0).max(100000).nullable();
const Entry = { count: z.coerce.number().int().min(1).max(150).nullish(), taken: minutes, remarks: z.string().max(2000).nullish(), subTasks: z.array(z.coerce.number().int()).max(50).nullish() };
const Save = z.object({
  userId: z.coerce.number().int().positive().nullish(), workDate: ymd, leave: z.enum(['NONE', 'HALF_DAY', 'FULL_DAY']).default('NONE'),
  rows: z.array(z.object({ row: z.number().int().nullish(), taskId: z.coerce.number().int().positive(), workDate: ymd, ...Entry })).max(500).default([]),
});
router.post('/', requireModule(svc.PAGE, 'create'), validate(Save), h(async (req, res) => {
  const v = await svc.viewerOf(req), userId = req.body.userId ?? v.id;
  svc.assertWrite(v, userId);
  const out = await svc.save(userId, req.body);
  if (out.errors.length) { res.status(400).json({ success: false, message: `${out.errors.length} row${out.errors.length === 1 ? '' : 's'} need fixing. Nothing was saved.`, errors: out.errors.slice(0, 200) }); return; }
  sendSuccess(res, { saved: out.saved }, 201);
}));

router.put('/:id', requireModule(svc.PAGE, 'update'), validate(z.object(Entry)), h(async (req, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) throw AppError.badRequest('Invalid entry');
  sendSuccess(res, await svc.update(await svc.viewerOf(req), id, req.body));
}));

export default router;
