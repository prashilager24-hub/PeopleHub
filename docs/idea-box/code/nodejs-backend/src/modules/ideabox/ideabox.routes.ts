/** /t2.0/authentificationUtilization/ideabox — People Hub → Idea Box (see ideabox.service.ts) */
import fs from 'fs';
import path from 'path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { authenticate } from '../../middlewares/auth';
import { requireModule } from '../../middlewares/permission';
import { validate } from '../../middlewares/validate';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import * as svc from './ideabox.service';

const router = Router();
router.use(authenticate);

const me = (req: Request) => Number(req.user?.sub);
const wrap = (fn: (req: Request) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => { fn(req).then((d) => sendSuccess(res, d)).catch(next); };

// supporting files sent with the idea (multipart field "files"); plain JSON still works
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: svc.FILE_MAX_MB * 1024 * 1024, files: svc.FILE_MAX },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (svc.FILE_EXTS.includes(ext)) cb(null, true);
    else cb(new Error(`"${file.originalname}" is not accepted. Attach PDF, Word, Excel, PowerPoint, text, images or videos.`));
  },
});
const takeFiles = (req: Request, res: Response, next: NextFunction) => {
  upload.array('files', svc.FILE_MAX)(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      next(AppError.badRequest(err.code === 'LIMIT_FILE_SIZE' ? `A file is too large. Each file can be up to ${svc.FILE_MAX_MB} MB.`
        : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE' ? `Up to ${svc.FILE_MAX} files can be attached.` : err.message));
      return;
    }
    if (err) { next(AppError.badRequest((err as Error).message)); return; }
    next();
  });
};

// My Ideas: the box and what I submitted
router.get('/mine', requireModule('hub_ideabox_my'), wrap(async (req) => ({ ideas: await svc.mine(me(req)), quota: await svc.quota(me(req)) })));
router.post('/', requireModule('hub_ideabox_my', 'create'), takeFiles,
  // messages read as "Idea must have at least 10 characters." (validate() puts the field name first)
  validate(z.object({
    title: z.string().trim().min(svc.TITLE_MIN, 'is required').max(svc.TITLE_MAX, `must have at most ${svc.TITLE_MAX} characters`),
    idea: z.string().trim().min(svc.IDEA_MIN, `(description) must be more than ${svc.IDEA_MIN - 1} characters`).max(svc.IDEA_MAX, `must have at most ${svc.IDEA_MAX} characters`),
  })),
  wrap((req) => svc.submit(me(req), req.body.title, req.body.idea, (req.files as Express.Multer.File[] | undefined) ?? [])));

// All Ideas: everyone's for the Super Admin and HR Operations; an Executive Leader sees only their own team's
router.get('/all', requireModule('hub_ideabox_all'), wrap(async (req) => { await svc.assertAllIdeas(me(req)); return svc.all(me(req)); }));

router.get('/departments', requireModule('hub_ideabox_all'), wrap(async (req) => { await svc.assertAllIdeas(me(req)); return svc.departments(); }));

// Review: an Executive Leader (or the Super Admin) moves an idea to In review / Implemented / Rejected, with a reason
router.patch('/:id/status', requireModule('hub_ideabox_all', 'update'),
  validate(z.object({ status: z.string(), reason: z.string().max(svc.REASON_MAX + 200).optional() })),
  wrap(async (req) => {
    await svc.assertAllIdeas(me(req));
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) throw AppError.badRequest('Pick an idea');
    return svc.setStatus(me(req), id, req.body.status, req.body.reason);
  }));

// Activity log: every step of one idea, for the Super Admin
router.get('/:id/activity', requireModule('hub_ideabox_all'), wrap(async (req) => {
  await svc.assertSuperAdmin(me(req));
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) throw AppError.badRequest('Pick an idea');
  return svc.activity(id);
}));

// An attached file (the author, or whoever may read All Ideas); shown inline in the idea window
router.get('/files/:id', async (req, res, next) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) throw AppError.badRequest('Pick a file');
    const f = await svc.fileFor(me(req), id);
    res.setHeader('Content-Type', f.mime || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    fs.createReadStream(f.path).on('error', next).pipe(res);
  } catch (e) { next(e); }
});

export default router;
