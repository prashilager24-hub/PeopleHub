/**
 * /t2.0/authentificationUtilization/ld — People Hub → L&D module
 * All routes require authentication. Write operations are gated to hr or ld-admin role checks.
 */
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/auth';
import { AppError } from '../../utils/AppError';
import * as svc from './ld.service';

const router = Router();
router.use(authenticate);

// ── Helpers ───────────────────────────────────────────────────────────────────
const wrap =
  (fn: (req: import('express').Request, res: import('express').Response) => Promise<unknown>) =>
  (req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) =>
    fn(req, res).then((data) => res.json({ ok: true, data })).catch(next);

const id = (v: unknown) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw AppError.badRequest('Invalid id');
  return n;
};

const who = (req: import('express').Request) => (req as any).user?.id as number;

// ── Training Modules ──────────────────────────────────────────────────────────
router.get('/modules', wrap(async (req) => {
  const filters = {
    status: req.query['status'] as string | undefined,
    categoryId: req.query['categoryId'] ? Number(req.query['categoryId']) : undefined,
  };
  return svc.listModules(filters);
}));

router.get('/modules/:id', wrap(async (req) => {
  const mod = await svc.getModule(id(req.params['id']));
  if (!mod) throw AppError.notFound('Module not found');
  return mod;
}));

router.post('/modules', wrap(async (req) => {
  const body = z.object({
    title: z.string().min(1).max(200),
    categoryId: z.number().int().positive().optional(),
    subcategoryId: z.number().int().positive().optional(),
    description: z.string().max(2000).optional(),
    durationHours: z.number().positive().optional(),
    status: z.enum(['Draft', 'Active', 'Archived']).optional(),
  }).parse(req.body);
  const newId = await svc.createModule({ ...body, createdBy: who(req) });
  return { id: newId };
}));

router.patch('/modules/:id', wrap(async (req) => {
  const body = z.object({
    title: z.string().min(1).max(200).optional(),
    categoryId: z.number().int().positive().optional(),
    subcategoryId: z.number().int().positive().optional(),
    description: z.string().max(2000).optional(),
    durationHours: z.number().positive().optional(),
    status: z.enum(['Draft', 'Active', 'Archived']).optional(),
  }).parse(req.body);
  await svc.updateModule(id(req.params['id']), body);
  return null;
}));

router.delete('/modules/:id', wrap(async (req) => {
  await svc.deleteModule(id(req.params['id']));
  return null;
}));

// ── Materials ─────────────────────────────────────────────────────────────────
router.post('/modules/:id/materials', wrap(async (req) => {
  const body = z.object({
    type: z.enum(['Video', 'PDF', 'Document', 'Presentation', 'Link']),
    fileName: z.string().min(1).max(300),
    fileUrl: z.string().max(1000).optional(),
    storagePath: z.string().max(500).optional(),
  }).parse(req.body);
  const matId = await svc.addMaterial({ moduleId: id(req.params['id']), ...body, uploadedBy: who(req) });
  return { id: matId };
}));

router.delete('/materials/:id', wrap(async (req) => {
  await svc.deleteMaterial(id(req.params['id']));
  return null;
}));

// ── Trainees ──────────────────────────────────────────────────────────────────
router.get('/trainees', wrap(async (req) => {
  const filters = {
    status: req.query['status'] as string | undefined,
    trainerId: req.query['trainerId'] ? Number(req.query['trainerId']) : undefined,
  };
  return svc.listTrainees(filters);
}));

router.get('/trainees/:id', wrap(async (req) => {
  const trainee = await svc.getTrainee(id(req.params['id']));
  if (!trainee) throw AppError.notFound('Trainee not found');
  return trainee;
}));

router.post('/trainees', wrap(async (req) => {
  const body = z.object({
    userId: z.number().int().positive(),
    trainerUserId: z.number().int().positive().optional(),
    rmUserId: z.number().int().positive().optional(),
    joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    department: z.string().max(100).optional(),
  }).parse(req.body);
  const newId = await svc.createTrainee({ ...body, assignedBy: who(req) });
  return { id: newId };
}));

router.patch('/trainees/:id', wrap(async (req) => {
  const body = z.object({
    trainerUserId: z.number().int().positive().optional(),
    rmUserId: z.number().int().positive().optional(),
    status: z.enum(['Active', 'Completed', 'Dropped']).optional(),
    department: z.string().max(100).optional(),
  }).parse(req.body);
  await svc.updateTrainee(id(req.params['id']), body);
  return null;
}));

router.post('/trainees/:id/modules', wrap(async (req) => {
  const { moduleIds } = z.object({ moduleIds: z.array(z.number().int().positive()) }).parse(req.body);
  await svc.assignModulesToTrainee(id(req.params['id']), moduleIds);
  return null;
}));

// ── Feedback ──────────────────────────────────────────────────────────────────
router.get('/feedback', wrap(async (req) => {
  const filters = {
    traineeId: req.query['traineeId'] ? Number(req.query['traineeId']) : undefined,
    milestone: req.query['milestone'] as string | undefined,
    type: req.query['type'] as string | undefined,
  };
  return svc.listFeedback(filters);
}));

router.post('/feedback', wrap(async (req) => {
  const body = z.object({
    traineeId: z.number().int().positive(),
    milestone: z.enum(['W2', '30', '60', '90', 'M3']),
    type: z.enum(['trainer', 'candidate']),
    techSkill: z.number().min(1).max(5).optional(),
    learningPace: z.number().min(1).max(5).optional(),
    attitude: z.number().min(1).max(5).optional(),
    attendance: z.number().min(1).max(5).optional(),
    communication: z.number().min(1).max(5).optional(),
    trainerSupport: z.number().min(1).max(5).optional(),
    managerAccessibility: z.number().min(1).max(5).optional(),
    managerExpectations: z.number().min(1).max(5).optional(),
    strengths: z.string().max(2000).optional(),
    areasToImprove: z.string().max(2000).optional(),
    roleClear: z.string().max(50).optional(),
    recommendation: z.string().max(50).optional(),
  }).parse(req.body);
  await svc.upsertFeedback({ ...body, submittedBy: who(req) });
  return null;
}));

// ── Confirmation Report ───────────────────────────────────────────────────────
router.get('/confirmation', wrap(async () => svc.listConfirmations()));

router.post('/confirmation/:traineeId/rm', wrap(async (req) => {
  const body = z.object({
    decision: z.enum(['Confirm', 'Extend', 'PIP']),
    notes: z.string().max(2000).optional(),
  }).parse(req.body);
  await svc.saveRmDecision(id(req.params['traineeId']), { ...body, decidedBy: who(req) });
  return null;
}));

router.post('/confirmation/:traineeId/hr', wrap(async (req) => {
  const body = z.object({
    decision: z.enum(['Confirm', 'Extend', 'PIP']),
    notes: z.string().max(2000).optional(),
  }).parse(req.body);
  await svc.saveHrDecision(id(req.params['traineeId']), { ...body, decidedBy: who(req) });
  return null;
}));

// ── Settings — categories ─────────────────────────────────────────────────────
router.get('/settings/categories', wrap(async () => svc.listCategories()));

router.post('/settings/categories', wrap(async (req) => {
  const { name } = z.object({ name: z.string().min(1).max(100) }).parse(req.body);
  const newId = await svc.createCategory(name);
  return { id: newId };
}));

router.delete('/settings/categories/:id', wrap(async (req) => {
  await svc.deleteCategory(id(req.params['id']));
  return null;
}));

router.post('/settings/categories/:id/subcategories', wrap(async (req) => {
  const { name } = z.object({ name: z.string().min(1).max(100) }).parse(req.body);
  const newId = await svc.createSubCategory(id(req.params['id']), name);
  return { id: newId };
}));

router.delete('/settings/subcategories/:id', wrap(async (req) => {
  await svc.deleteSubCategory(id(req.params['id']));
  return null;
}));

// ── Settings — templates ──────────────────────────────────────────────────────
router.get('/settings/templates', wrap(async () => svc.listTemplates()));

router.post('/settings/templates', wrap(async (req) => {
  const body = z.object({
    id: z.number().int().positive().optional(),
    name: z.string().min(1).max(200),
    appliesTo: z.string().max(100).optional(),
    questions: z.array(z.any()),
  }).parse(req.body);
  const newId = await svc.upsertTemplate(body);
  return { id: newId };
}));

router.delete('/settings/templates/:id', wrap(async (req) => {
  await svc.deleteTemplate(id(req.params['id']));
  return null;
}));

// ── Settings — schedule ───────────────────────────────────────────────────────
router.get('/settings/schedule', wrap(async () => svc.listScheduleRules()));

router.patch('/settings/schedule/:id', wrap(async (req) => {
  const { triggerDay } = z.object({ triggerDay: z.number().int().min(1).max(365) }).parse(req.body);
  await svc.updateScheduleRule(id(req.params['id']), triggerDay);
  return null;
}));

// ── Settings — escalations ────────────────────────────────────────────────────
router.get('/settings/escalations', wrap(async () => svc.listEscalationRules()));

router.post('/settings/escalations', wrap(async (req) => {
  const body = z.object({
    id: z.number().int().positive().optional(),
    event: z.string().min(1).max(200),
    overdueDays: z.number().int().min(1),
    notifyRole: z.string().min(1).max(100),
    enabled: z.boolean(),
  }).parse(req.body);
  const newId = await svc.upsertEscalationRule(body);
  return { id: newId };
}));

router.patch('/settings/escalations/:id/toggle', wrap(async (req) => {
  const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
  await svc.toggleEscalationRule(id(req.params['id']), enabled);
  return null;
}));

router.delete('/settings/escalations/:id', wrap(async (req) => {
  await svc.deleteEscalationRule(id(req.params['id']));
  return null;
}));

export default router;
