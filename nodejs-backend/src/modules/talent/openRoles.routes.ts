import path from 'path';
import { Router, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import multer from 'multer';
import { z } from 'zod';
import * as svc from './openRoles.service';
import { addLog, getLogs } from './talentLogs.service';
import { uploadToCDN, cdnConfigured } from './cdn.service';
import { saveLocalUpload } from './localUpload';

const ALLOWED_EXTS = ['.doc', '.docx'];
const MAX_SIZE_MB = 10;
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_SIZE_BYTES,
    fieldSize: 1 * 1024 * 1024, // 1 MB per text field
    fields: 20,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXTS.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file type "${ext}". Only DOC and DOCX are accepted.`));
    }
  },
});

function handleUpload(field: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    upload.single(field)(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          req.resume(); // BUG-007: drain remaining body to prevent connection reset
          res.status(400).json({ success: false, message: `File too large. Maximum allowed size is ${MAX_SIZE_MB} MB.` });
          return;
        }
        req.resume();
        res.status(400).json({ success: false, message: err.message });
        return;
      }
      if (err) {
        req.resume();
        res.status(400).json({ success: false, message: (err as Error).message });
        return;
      }
      next();
    });
  };
}

async function handleJdUpload(file: Express.Multer.File): Promise<string> {
  if (cdnConfigured()) {
    try {
      const { cdnUrl } = await uploadToCDN(file.buffer, file.originalname, 'jd', file.mimetype);
      return cdnUrl;  // CDN URL stored in DB
    } catch (err) {
      console.error('[openRoles] CDN upload failed, falling back to local disk:', (err as Error).message);
      // fall through to local disk
    }
  }
  return saveLocalUpload('jd', file);
}

const CreateSchema = z.object({
  title: z.string().min(1),
  department: z.string().min(1),
  location: z.string().min(1),
  openings: z.coerce.number().int().positive().default(1),
  experience: z.string().min(1),
  employmentType: z.string().min(1),
  description: z.string().min(1),
  hiringManager: z.string().min(1),
  recruiter: z.string().min(1),
});

const UpdateSchema = CreateSchema.partial().extend({
  status: z.enum(['OPEN', 'ON_HOLD', 'CLOSED', 'REVOKED']).optional(),
});

function actor(req: Request) {
  return (req as any).user?.username ?? 'Admin';
}

const router = Router();

// GET logs for a role
router.get('/:id/logs', async (req: Request, res: Response) => {
  const logs = await getLogs('OPEN_ROLE', Number(req.params.id));
  res.json({ success: true, data: logs });
});

// GET all roles (admin: all statuses, optionally including soft-deleted)
router.get('/', async (req: Request, res: Response) => {
  const includeDeleted = req.query.includeDeleted === 'true';
  const data = includeDeleted ? await svc.listAllIncludingDeleted() : await svc.listAll();
  res.json({ success: true, data, total: data.length });
});

router.get('/:id', async (req: Request, res: Response) => {
  const role = await svc.getById(Number(req.params.id));
  if (!role) { res.status(404).json({ success: false, message: 'Not found' }); return; }
  res.json({ success: true, data: role });
});

router.post('/', handleUpload('description'), async (req: Request, res: Response) => {
  const body = { ...req.body };
  if (req.file) {
    body.description = await handleJdUpload(req.file);
  }

  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) { res.status(400).json({ success: false, errors: parsed.error.flatten() }); return; }

  const role = await svc.create({ ...parsed.data, createdBy: (req as any).user?.sub });
  if (role) {
    await addLog('OPEN_ROLE', role.id, 'Role created', `${role.title} · ${role.department} · ${role.location}`, actor(req));
  }
  invalidateOpenRolesCache();
  res.status(201).json({ success: true, data: role });
});

router.put('/:id', handleUpload('description'), async (req: Request, res: Response) => {
  const body = { ...req.body };
  if (req.file) {
    body.description = await handleJdUpload(req.file);
  }

  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) { res.status(400).json({ success: false, errors: parsed.error.flatten() }); return; }

  const id = Number(req.params.id);
  const before = await svc.getById(id);
  const role = await svc.update(id, parsed.data);
  if (!role) { res.status(404).json({ success: false, message: 'Not found' }); return; }
  invalidateOpenRolesCache();

  if (parsed.data.status && before?.status !== parsed.data.status) {
    await addLog('OPEN_ROLE', id, 'Status changed', `${before?.status} → ${parsed.data.status}`, actor(req));
  } else {
    const fieldDiffs: string[] = [];
    const toCheck: Array<[keyof typeof parsed.data, keyof NonNullable<typeof before>, string]> = [
      ['title', 'title', 'Title'],
      ['department', 'department', 'Department'],
      ['location', 'location', 'Location'],
      ['openings', 'openings', 'Openings'],
      ['experience', 'experience', 'Experience'],
      ['employmentType', 'employmentType', 'Employment type'],
      ['hiringManager', 'hiringManager', 'Hiring manager'],
      ['recruiter', 'recruiter', 'Recruiter'],
    ];
    for (const [newKey, oldKey, label] of toCheck) {
      const nv = parsed.data[newKey];
      if (nv === undefined) continue;
      const ov = before?.[oldKey];
      if (String(nv) !== String(ov ?? '')) {
        fieldDiffs.push(`${label}: ${ov ?? '—'} → ${nv}`);
      }
    }
    if (req.file) fieldDiffs.push('JD updated');
    if (fieldDiffs.length) {
      await addLog('OPEN_ROLE', id, 'Role updated', fieldDiffs.join(' · '), actor(req));
    }
  }
  res.json({ success: true, data: role });
});

router.delete('/:id', async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const before = await svc.getById(id);
  if (!before) { res.status(404).json({ success: false, message: 'Not found' }); return; }
  await svc.softDelete(id);
  await addLog('OPEN_ROLE', id, 'Role deleted', before.title, actor(req));
  invalidateOpenRolesCache();
  res.json({ success: true });
});

router.post('/:id/restore', async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  await svc.restore(id);
  const role = await svc.getById(id);
  await addLog('OPEN_ROLE', id, 'Role restored', role?.title ?? null, actor(req));
  invalidateOpenRolesCache();
  res.json({ success: true, data: role });
});

// ── In-memory cache for public open roles (30-second TTL) ────────────────────
// Short TTL ensures status changes appear on the careers site within ~30 s even
// if invalidateOpenRolesCache() doesn't reach this process (multi-instance deploys).
let rolesCache: { data: ReturnType<typeof svc.listPublic> extends Promise<infer T> ? T : never; expiresAt: number } | null = null;
const ROLES_CACHE_TTL_MS = 30 * 1000;

export function invalidateOpenRolesCache() {
  rolesCache = null;
}

// ── Rate limiter: 3 requests per IP per 15 minutes ────────────────────────────
const RATE_LIMIT = 30;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const ipHits = new Map<string, { count: number; windowStart: number }>();

function publicRateLimit(req: Request, res: Response, next: () => void) {
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now - entry.windowStart >= RATE_WINDOW_MS) {
    ipHits.set(ip, { count: 1, windowStart: now });
    return next();
  }
  if (entry.count >= RATE_LIMIT) {
    const retryAfter = Math.ceil((RATE_WINDOW_MS - (now - entry.windowStart)) / 1000);
    res.set('Retry-After', String(retryAfter));
    res.status(429).json({ success: false, message: 'Too many requests. Please try again later.' });
    return;
  }
  entry.count += 1;
  next();
}

// Public router: wide-open CORS, only OPEN roles
export const publicOpenRolesRouter = Router();
// BUG-005: remove credentials header set by the global CORS middleware before overriding with wildcard origin
publicOpenRolesRouter.use((_req, res, next) => { res.removeHeader('Access-Control-Allow-Credentials'); next(); });
publicOpenRolesRouter.use(cors({ origin: '*', credentials: false, methods: ['GET', 'OPTIONS'] }));
publicOpenRolesRouter.get('/', publicRateLimit, async (_req: Request, res: Response) => {
  const now = Date.now();
  if (rolesCache && now < rolesCache.expiresAt) {
    res.set('X-Cache', 'HIT');
    res.json({ success: true, data: rolesCache.data, total: rolesCache.data.length });
    return;
  }
  const data = await svc.listPublic();
  rolesCache = { data, expiresAt: now + ROLES_CACHE_TTL_MS };
  res.set('X-Cache', 'MISS');
  res.json({ success: true, data, total: data.length });
});

// Admin router: all statuses + CRUD + logs
export const adminOpenRolesRouter = router;
