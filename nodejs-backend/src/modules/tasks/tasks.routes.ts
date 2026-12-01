import { Router } from 'express';
import { authenticate } from '../../middlewares/auth';
import { validate } from '../../middlewares/validate';
import { z } from 'zod';
import { sendJava } from '../../utils/javaCompat';
import * as svc from './tasks.service';

const router = Router();
router.use(authenticate);

// Request bodies mirror Java DepartmentTaskRequestDTO (camelCase, all optional)
const TaskSchema = z.object({
  departmentID: z.coerce.number().int().positive().nullish(),
  taskName: z.string().nullish(),
  standardTimeMins: z.coerce.number().nullish(),
  frequency: z.enum(['Daily', 'Weekly', 'Monthly', 'Dynamic', 'Not Daily']).nullish(),
  isDynamic: z.boolean().nullish(),
  description: z.string().nullish(),
  executiveLeaderID: z.number().nullish(),
  targetNumber: z.coerce.number().int().nullish(),
  isForTarget: z.boolean().nullish(),
  timingType: z.string().nullish(),
  // the forms send 0 when no role is picked; there is no role 0
  roleID: z.coerce.number().int().nullish().transform((v) => (v ? v : null)),
});

/** A new task needs a name and a department */
const TaskSchemaCreate = TaskSchema.extend({
  departmentID: z.coerce.number().int().positive({ message: 'Choose a department' }),
  taskName: z.string().trim().min(1, 'Enter a task name').max(255),
});

const TaskListSchema = z.object({
  searchText: z.string().nullish(),
  filter: z.string().nullish(),
  startDate: z.string().nullish(),
  endDate: z.string().nullish(),
}).passthrough();

// ── Java paths under /t2.0/authentificationUtilization/departmentTasks ────────

// These return the Java response bodies unwrapped — the frontend reads them directly.

// POST /departmentTasks/create
router.post('/create', validate(TaskSchemaCreate), async (req, res, next) => {
  try { const r = await svc.createDepartmentTask(req.body); sendJava(res, r, r.statusCode); } catch (e) { next(e); }
});

// POST /departmentTasks/list?page=&size=&sortBy=
router.post('/list', validate(TaskListSchema), async (req, res, next) => {
  try {
    const page = Number(req.query['page'] ?? 1);
    const size = Number(req.query['size'] ?? 10);
    const sortBy = String(req.query['sortBy'] ?? 'modifiedAt');
    sendJava(res, await svc.getAllDepartmentTasks(req.body, page, size, sortBy));
  } catch (e) { next(e); }
});

// POST /departmentTasks/getTasksByDepartment  { departmentId }
router.post('/getTasksByDepartment', async (req, res, next) => {
  try {
    const departmentId = Number(req.body.departmentId);
    if (!Number.isInteger(departmentId)) {
      sendJava(res, { status: 'error', statusCode: 400, result: 'departmentId is required' }, 400);
      return;
    }
    sendJava(res, await svc.getTasksByDepartmentId(departmentId));
  } catch (e) { next(e); }
});

// PUT /departmentTasks/update/:id
router.put('/update/:id', validate(TaskSchema), async (req, res, next) => {
  try { const r = await svc.updateDepartmentTask(Number(req.params['id']), req.body); sendJava(res, r, r.statusCode); } catch (e) { next(e); }
});

// PUT /departmentTasks/:taskID/status?isActive=true|false
router.put('/:taskID/status', async (req, res, next) => {
  try {
    const result = await svc.updateDepartmentTaskStatus(Number(req.params['taskID']), req.query['isActive'] === 'true');
    sendJava(res, result, result.statusCode);
  } catch (e) { next(e); }
});

export default router;
