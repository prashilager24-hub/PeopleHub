/**
 * UserGoalData routes — UserGoalDataController port
 * Base: /t2.0/authentificationUtilization/userGoalData
 */
import { Router } from 'express';
import { authenticate } from '../../middlewares/auth';
import { validate } from '../../middlewares/validate';
import { z } from 'zod';
import { sendSuccess } from '../../utils/response';
import { javaOk } from '../../utils/javaCompat';
import { reviewStatusSummary } from '../reviews/pmsReviews.service';
import { assertLeads } from '../access/team';
import { ownersOf } from '../form/form.service';
import * as svc from './userGoalData.service';

const router = Router();
router.use(authenticate);

// The Goals page sends camelCase filters with nulls / 0 / NaN for "any"
const optId = z.preprocess((v) => (v === "" || v === 0 || (typeof v === "number" && Number.isNaN(v)) ? null : v), z.coerce.number().int().nullish());
const ListFilterSchema = z.object({
  userID: optId,
  departmentID: optId,
  goalID: optId,
  eLID: optId,
  fLID: optId,
  goalStartDate: z.string().nullish(),
  goalEndDate: z.string().nullish(),
  startDate: z.string().nullish(),
  endDate: z.string().nullish(),
  searchText: z.string().nullish(),
}).passthrough();

// What Quarterly Review sends: ENTER a value, then APPROVE / REJECT it
const RevisedGoalSchema = z.object({
  userGoalDataID: z.coerce.number().int().positive(),
  action: z.enum(['ENTER', 'APPROVE', 'REJECT']),
  revisedGoal: z.object({ value: z.coerce.number().min(0).nullish(), comment: z.string().max(2000).nullish() }).passthrough().nullish(),
}).refine((b) => b.action !== 'ENTER' || b.revisedGoal?.value != null, { message: 'Enter the revised value', path: ['revisedGoal'] });

const ReviewStatusFilterSchema = z.object({
  departmentID: z.number().int().positive().nullish(),
  filterType: z.string(),
  quarter: z.string().optional(),
  month: z.number().int().optional(),
  year: z.union([z.string(), z.number()]).transform(String).optional(),
});

// POST /userGoalData/list
router.post('/list', validate(ListFilterSchema), async (req, res, next) => {
  try {
    const page = req.query['page'] ? Number(req.query['page']) : undefined;
    const size = req.query['size'] ? Number(req.query['size']) : undefined;
    const sortBy = req.query['sortBy'] ? String(req.query['sortBy']) : undefined;
    // Java answers with { status, statusCode, message, response }
    res.json(javaOk('Paginated user goal data retrieved successfully', await svc.listUserGoalData(req.body, page, size, sortBy)));
  } catch (e) { next(e); }
});

// PUT /userGoalData/revised-goal
router.put('/revised-goal', validate(RevisedGoalSchema), async (req, res, next) => {
  try {
    const me = Number(req.user!.sub);
    await assertLeads(me, Number(req.user!.role), await ownersOf([], [req.body.userGoalDataID]), { self: false }, 'You can revise only your team’s figures');
    sendSuccess(res, await svc.updateRevisedGoal(req.body, me));
  } catch (e) { next(e); }
});

// POST /userGoalData/review-status
router.post('/review-status', validate(ReviewStatusFilterSchema), async (req, res, next) => {
  try { res.json(await reviewStatusSummary({ ...req.body, departmentID: req.body.departmentID ?? undefined })); } catch (e) { next(e); }
});

// GET /userGoalData/revised-goal/:userGoalDataID
router.get('/revised-goal/:userGoalDataID', async (req, res, next) => {
  try {
    sendSuccess(res, await svc.getRevisedGoalById(Number(req.params['userGoalDataID'])));
  } catch (e) { next(e); }
});

// GET /userGoalData/revised-goal?userId=&goalId=&workDate=
router.get('/revised-goal', async (req, res, next) => {
  try {
    const { userId, goalId, workDate } = req.query as Record<string, string>;
    sendSuccess(res, await svc.getRevisedGoal(Number(userId), Number(goalId), workDate));
  } catch (e) { next(e); }
});

export default router;
