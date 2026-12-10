import path from 'path';
import type mysql from 'mysql2/promise';
import { Router, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import multer from 'multer';
import { ocrPdf } from './ocrPdf';
import { z } from 'zod';
import * as svc from './jobApplications.service';
import { DuplicateApplicationError } from './jobApplications.service';
import { addLog, getLogs } from './talentLogs.service';
import { sendApplicationEmails, sendInterviewScheduleEmail } from './mail.service';
import { uploadToCDN, cdnConfigured } from './cdn.service';
import { saveLocalUpload } from './localUpload';
import { createMeetEvent, googleConfigured } from './google.service';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';

const ALLOWED_EXTS = ['.pdf', '.doc', '.docx'];
const MAX_SIZE_MB = 5;
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_SIZE_BYTES,
    fieldSize: 1 * 1024 * 1024, // 1 MB per text field
    fields: 30,
    files: 2,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXTS.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file type "${ext}". Only PDF, DOC, and DOCX are accepted.`));
    }
  },
});

function replyUploadError(req: Request, res: Response, message: string) {
  // Drain any remaining body so the connection is not left hanging (BUG-007)
  req.resume();
  res.status(400).json({ success: false, message });
}

function handleUpload(field: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    upload.single(field)(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          replyUploadError(req, res, `File too large. Maximum allowed size is ${MAX_SIZE_MB} MB.`);
          return;
        }
        replyUploadError(req, res, err.message);
        return;
      }
      if (err) {
        replyUploadError(req, res, (err as Error).message);
        return;
      }
      next();
    });
  };
}

function handleMultiUpload(fields: { name: string; maxCount: number }[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    upload.fields(fields)(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          replyUploadError(req, res, `File too large. Maximum allowed size is ${MAX_SIZE_MB} MB.`);
          return;
        }
        replyUploadError(req, res, err.message);
        return;
      }
      if (err) {
        replyUploadError(req, res, (err as Error).message);
        return;
      }
      next();
    });
  };
}

async function storeFile(file: Express.Multer.File, folder: 'resumes' | 'jd' | 'cover-letters'): Promise<string> {
  if (cdnConfigured()) {
    try {
      const { cdnUrl } = await uploadToCDN(file.buffer, file.originalname, folder, file.mimetype);
      return cdnUrl;
    } catch { /* fall through to local */ }
  }
  return saveLocalUpload(folder, file);
}

// Public form: every field has a length limit (the columns' sizes) and links must be http(s)
const webUrl = z.string().trim().max(500).url().refine((u) => /^https?:\/\//i.test(u), 'Must start with http:// or https://');
const NOTICE_PERIOD_OPTIONS = ['Immediate', '15 days', '30 days', '45 days', '60 days', '90 days'] as const;
const ApplySchema = z.object({
  openRoleId: z.coerce.number().int().positive().optional(),
  roleTitle: z.string().trim().min(1).max(200),
  fullName: z.string().trim().min(1).max(200),
  email: z.string().trim().max(255).email(),
  phone: z.string().trim().min(1).max(20),
  totalExperience: z.string().trim().max(20).optional(),
  relevantExperience: z.string().trim().max(20).optional(),
  currentCtc: z.string().trim().max(50).optional(),
  expectedCtc: z.string().trim().max(50).optional(),
  noticePeriod: z.enum(NOTICE_PERIOD_OPTIONS).optional(),
  currentCompany: z.string().trim().max(200).optional(),
  currentDesignation: z.string().trim().max(200).optional(),
  currentLocation: z.string().trim().max(100).optional(),
  preferredLocation: z.string().trim().max(100).optional(),
  linkedinUrl: webUrl,
  githubUrl: webUrl.optional().or(z.literal('')),
  portfolioUrl: webUrl.optional().or(z.literal('')),
  coverNote: z.string().max(5000).optional(),
});

// ── Public router (no auth, wide CORS) ───────────────────────────────────────
export const publicApplicationsRouter = Router();
// BUG-005: remove credentials header set by the global CORS middleware before overriding with wildcard origin
publicApplicationsRouter.use((_req, res, next) => { res.removeHeader('Access-Control-Allow-Credentials'); next(); });
publicApplicationsRouter.use(cors({ origin: '*', credentials: false, methods: ['GET', 'POST', 'OPTIONS'] }));

publicApplicationsRouter.post('/', handleMultiUpload([{ name: 'resume', maxCount: 1 }, { name: 'coverNoteFile', maxCount: 1 }]), async (req: Request, res: Response) => {
  const body = { ...req.body };
  const parsed = ApplySchema.safeParse(body);
  if (!parsed.success) {
    res.status(400).json({ success: false, errors: parsed.error.flatten() });
    return;
  }
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const resumeFile = files?.['resume']?.[0];
  const coverFile = files?.['coverNoteFile']?.[0];

  let resumePath: string | undefined;
  if (resumeFile) {
    resumePath = await storeFile(resumeFile, 'resumes');
  }
  let coverLetterPath: string | undefined;
  if (coverFile) {
    coverLetterPath = await storeFile(coverFile, 'cover-letters');
  }
  let application: Awaited<ReturnType<typeof svc.submitApplication>>;
  try {
    application = await svc.submitApplication({ ...parsed.data, resumePath, coverLetterPath, source: 'Website' });
  } catch (err) {
    if (err instanceof DuplicateApplicationError) {
      res.status(409).json({ success: false, message: 'You have already applied for this position. We will be in touch if your profile is a good match.' });
      return;
    }
    throw err;
  }
  if (application) {
    await addLog(
      'APPLICATION',
      application.id,
      'Application submitted',
      `${parsed.data.roleTitle} · ${parsed.data.currentCompany ?? ''} · ${parsed.data.totalExperience ?? ''}`.replace(/ · $/, ''),
      parsed.data.fullName,
    );
    // fire-and-forget — don't block the response on email delivery
    sendApplicationEmails({
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      phone: parsed.data.phone,
      roleTitle: parsed.data.roleTitle,
      currentCompany: parsed.data.currentCompany,
      totalExperience: parsed.data.totalExperience,
      noticePeriod: parsed.data.noticePeriod,
      currentLocation: parsed.data.currentLocation,
      linkedinUrl: parsed.data.linkedinUrl || undefined,
      coverNote: parsed.data.coverNote,
      resumePath: resumePath,
    }).catch(() => {/* already logged inside sendApplicationEmails */});
  }
  res.status(201).json({ success: true, data: application, message: 'Application submitted successfully.' });
});

// GET /meta — returns form field options for the public careers site
publicApplicationsRouter.get('/meta', (_req: Request, res: Response) => {
  res.json({ success: true, data: { noticePeriodOptions: NOTICE_PERIOD_OPTIONS } });
});

// ── Admin router (authenticated, used under the BASE path) ───────────────────
export const adminApplicationsRouter = Router();

const EMPTY_PARSE = { fullName: '', email: '', phone: '', totalExperience: '', linkedinUrl: '', currentLocation: '', currentCompany: '', currentDesignation: '', currentCtc: '', expectedCtc: '', noticePeriod: '' };

// POST parse-resume — extracts text from uploaded PDF/DOCX/DOC and returns parsed fields
adminApplicationsRouter.post('/parse-resume', handleUpload('resume'), async (req: Request, res: Response) => {
  if (!req.file) { res.status(400).json({ success: false, message: 'No file uploaded.' }); return; }
  try {
    const ext = path.extname(req.file.originalname).toLowerCase();
    let finalRaw = '';
    let ocrUsed = false;

    if (ext === '.docx' || ext === '.doc') {
      try {
        const result = await mammoth.extractRawText({ buffer: req.file.buffer });
        finalRaw = result.value ?? '';
        console.log('[parse-resume] mammoth extracted', finalRaw.length, 'chars from', ext);
      } catch (e) {
        console.error('[parse-resume] mammoth failed:', (e as Error).message);
        res.json({ success: true, parseWarning: 'Could not read this DOC/DOCX file. Please fill in the fields manually.', data: EMPTY_PARSE });
        return;
      }
      if (finalRaw.trim().length < 20) {
        res.json({ success: true, parseWarning: 'The document appears to be empty. Please fill in the fields manually.', data: EMPTY_PARSE });
        return;
      }
    } else {
      const pdfData = await pdfParse(req.file.buffer);
      const raw = pdfData.text ?? '';

      // Image-based / scanned PDF — fall back to OCR
      finalRaw = raw;
      if (raw.trim().length < 20) {
        console.log('[parse-resume] no text layer detected — attempting OCR');
        try {
          const ocrText = await ocrPdf(req.file.buffer);
          if (ocrText.trim().length > 20) {
            finalRaw = ocrText;
            ocrUsed = true;
            console.log('[parse-resume] OCR succeeded, extracted', ocrText.length, 'chars');
          } else {
            res.json({ success: true, parseWarning: 'This PDF could not be read — it may be encrypted or corrupted. Please fill in the fields manually.', data: EMPTY_PARSE });
            return;
          }
        } catch (ocrErr) {
          console.error('[parse-resume] OCR failed:', (ocrErr as Error).message);
          res.json({ success: true, parseWarning: 'This PDF appears to be a scanned image and OCR extraction failed. Please fill in the fields manually.', data: EMPTY_PARSE });
          return;
        }
      }
    }
    const text = finalRaw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = text.split('\n').map((l: string) => l.trim()).filter(Boolean);

    // ── Email ────────────────────────────────────────────────────────────────
    const emailMatch = text.match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/);

    // ── Phone — Indian numbers: 3+3+4, 5+5, or 10-digit; also US ───────────
    const phoneMatch = text.match(
      /(?:\+91[\s.\-]?)?(?:[6-9]\d{4}[\s.\-]?\d{5}|[6-9]\d{2}[\s.\-]?\d{3}[\s.\-]?\d{4})|(?:\+1[\s.\-]?)?\(?\d{3}\)?[\s.\-]?\d{3}[\s.\-]?\d{4}/
    );

    // ── LinkedIn ─────────────────────────────────────────────────────────────
    // Try full URL first (linkedin.com/in/profile-id)
    const linkedinMatch = text.match(/linkedin\.com\/in\/([a-zA-Z0-9_\-]+)/i);
    // Fallback: profile ID appearing inline after "linkedin" label (many PDFs strip the domain from hyperlinks)
    const linkedinLabelMatch = !linkedinMatch
      ? text.match(/(?:linkedin|li)\s*[:\|\/]?\s*((?:[a-zA-Z][a-zA-Z0-9\-]{3,50}))/i)
      : null;

    // ── Name: first short title-cased line ───────────────────────────────────
    const SKIP_NAME = /^(email|phone|mobile|address|linkedin|summary|experience|education|skill|work|project|certification|profile|objective|contact|reference|total|current|expected|notice|preferred|reason|source|gender|dob|date|senior|junior|lead|software|full|frontend|backend)/i;
    const nameLine = lines.find((l: string) => {
      const words = l.trim().split(/\s+/);
      return words.length >= 2 && words.length <= 5 &&
        l.length < 80 &&
        /^[A-Z]/.test(l) &&
        !SKIP_NAME.test(l) &&
        !/[@\d\/\|•·–——–]/.test(l);
    });

    // ── Helper: extract labelled value robustly ───────────────────────────────
    // Priority: "Label: Value" (colon) → "Label  Value" (spaces, same line, non-label value) → next-line (label alone)
    function extractLabelled(label: RegExp): string {
      // 1) Colon-separated (most reliable, works for "Current CTC: 18 LPA")
      const colon = text.match(new RegExp(label.source + '\\s*:\\s*([^\\n]{1,60})', 'i'));
      if (colon?.[1]?.trim()) return colon[1].trim();
      // 2) Whitespace-separated same line — but only if captured text isn't another label (all-caps phrase)
      const space = text.match(new RegExp(label.source + '[\\t ]+([^\\n]{1,60})', 'i'));
      if (space?.[1]?.trim()) {
        const val = space[1].trim();
        if (!/^[A-Z\s]+$/.test(val)) return val; // discard all-caps label text
      }
      // 3) Next-line: only when the line contains nothing but the label
      for (let i = 0; i < lines.length - 1; i++) {
        const stripped = lines[i].replace(label, '').trim();
        if (label.test(lines[i]) && stripped.length <= 2 && lines[i + 1]?.trim()) {
          return lines[i + 1].trim();
        }
      }
      return '';
    }

    // ── CTC — colon form first; fall back to nearest LPA value ───────────────
    function extractCTC(label: RegExp): string {
      const labelled = extractLabelled(label);
      if (labelled && /LPA|lac|lakhs?|\d/i.test(labelled)) return labelled.split(/\t/)[0].trim();
      // scan for closest LPA value after the label
      const lpa = text.match(new RegExp(label.source + '[\\s\\S]{0,60}?(\\d+(?:\\.\\d+)?\\s*(?:LPA|lac|lakhs?))', 'i'));
      return lpa?.[1]?.trim() ?? labelled;
    }

    // ── Experience ───────────────────────────────────────────────────────────
    const totalExpInline  = text.match(/total[\s\S]{0,20}?experience[\s\S]{0,10}?(\d+(?:\.\d+)?)\s*(?:\+\s*)?(?:year|yr)/i);
    const totalExpSummary = text.match(/(\d+(?:\.\d+)?)\+?\s*(?:year|yr)s?\s*(?:of\s+)?(?:experience|exp)/i);
    const totalExpAny     = text.match(/(\d+(?:\.\d+)?)\s*(?:\+\s*)?(?:year|yr)s?[\s\S]{0,20}?(?:experience|exp)/i);
    const totalExpNum     = totalExpInline ?? totalExpSummary ?? totalExpAny;

    // ── Location ─────────────────────────────────────────────────────────────
    const locationRaw  = extractLabelled(/(?:current\s+)?(?:location|city|address)/i)
                      || extractLabelled(/preferred\s+location/i);
    const locationPipe = text.match(/\|\s*([A-Z][a-zA-Z\s,]{3,40}?)\s*(?:\n|$)/);
    // Icon-prefixed: "📍 Bengaluru, Karnataka" — emoji may appear as Unicode escape
    const locationIcon = text.match(/(?:📍|📌|📍|📌)[^\w\n]*([A-Za-z][a-zA-Z\s,]{3,40}?)(?:\n|$)/);
    const locationLine = locationRaw
      ? [null, locationRaw]
      : locationPipe ?? locationIcon ?? null;

    // ── CTC ──────────────────────────────────────────────────────────────────
    const currentCtc  = extractCTC(/current\s*ctc/i);
    const expectedCtc = extractCTC(/expected\s*ctc/i);

    // ── Notice period ─────────────────────────────────────────────────────────
    const noticePeriod = extractLabelled(/notice\s+period/i)
      || text.match(/(\d+)\s*days?\s*(?:notice|np)/i)?.[1] || '';

    // ── Current company + designation ─────────────────────────────────────────
    let currentCompany    = extractLabelled(/current\s+company/i);
    let currentDesignation = extractLabelled(/current\s+designation/i);

    // Strip trailing dates from any field (e.g. "Zoho Corporation   Jul 2022 – Present")
    const stripDates = (s: string) => s.replace(/[\s\t]+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+\d{4}.*/i, '').trim();

    // Fallback: scan work experience section
    if (!currentCompany || !currentDesignation) {
      const expIdx = lines.findIndex((l: string) => /^(work\s+experience|experience|employment\s+history)$/i.test(l));
      if (expIdx !== -1) {
        const slice = lines.slice(expIdx + 1, expIdx + 25);
        if (!currentDesignation) {
          const desigLine = slice.find((l: string) =>
            /\b(engineer|developer|analyst|manager|lead|architect|designer|consultant|officer|executive|specialist|associate|intern|head|director|vp|president|recruiter|hr|cto|ceo|coo)\b/i.test(l)
            && l.length < 140
          );
          if (desigLine) currentDesignation = stripDates(desigLine);
        }
        if (!currentCompany) {
          const beforeDesig = currentDesignation ? slice.slice(0, slice.indexOf(currentDesignation)) : slice;
          const compLine = beforeDesig.find((l: string) =>
            l.length > 2 && l.length < 100 &&
            /^[A-Z]/.test(l) &&
            !/^(senior|junior|lead|principal|manager|engineer|developer|analyst|intern|associate)/i.test(l) &&
            !/^\d/.test(l) &&
            !/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(l)
          );
          if (compLine) currentCompany = stripDates(compLine);
        }
      }
    }

    const result = {
      fullName:          nameLine ?? '',
      email:             emailMatch?.[0] ?? '',
      phone:             phoneMatch?.[0] ?? '',
      totalExperience:   totalExpNum ? `${totalExpNum[1]}+ years` : '',
      linkedinUrl:       linkedinMatch
        ? `https://linkedin.com/in/${linkedinMatch[1]}`
        : linkedinLabelMatch?.[1] ? `https://linkedin.com/in/${linkedinLabelMatch[1]}` : '',
      currentLocation:   (Array.isArray(locationLine) ? locationLine[1] : locationLine)?.trim() ?? '',
      currentCompany,
      currentDesignation,
      currentCtc,
      expectedCtc,
      noticePeriod,
    };
    const emptyCount = Object.values(result).filter(v => !v).length;
    const parseWarning = emptyCount >= 8
      ? 'Could not extract enough data from this PDF — please fill in the fields manually.'
      : undefined;
    res.json({ success: true, ...(parseWarning ? { parseWarning } : {}), ...(ocrUsed ? { ocrUsed: true } : {}), data: result });
  } catch (err) {
    console.error('[parse-resume] error:', (err as Error)?.message ?? err);
    // Return empty fields so the frontend still shows the form for manual entry
    res.json({
      success: true,
      parseWarning: 'Could not auto-parse this PDF — please fill in the fields manually.',
      data: {
        fullName: '', email: '', phone: '', totalExperience: '',
        linkedinUrl: '', currentLocation: '', currentCompany: '',
        currentDesignation: '', currentCtc: '', expectedCtc: '', noticePeriod: '',
      },
    });
  }
});

// POST upload-applicant — HR manually adds an applicant with parsed/edited details + resume
adminApplicationsRouter.post('/upload-applicant', handleUpload('resume'), async (req: Request, res: Response) => {
  const { roleTitle, fullName, email, phone, currentCompany, currentDesignation,
          totalExperience, relevantExperience, noticePeriod, currentCtc, expectedCtc,
          currentLocation, preferredLocation, linkedinUrl, githubUrl,
          source, internalNotes, sourcedBy, referralEmployeeId, openRoleId } = req.body as Record<string, string>;

  if (!fullName || !email || !roleTitle) {
    res.status(400).json({ success: false, message: 'fullName, email, and roleTitle are required.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ success: false, message: 'email must be a valid email address.' });
    return;
  }
  const VALID_NOTICE_PERIODS = ['Immediate', '15 days', '30 days', '45 days', '60 days', '90 days'];
  if (noticePeriod && !VALID_NOTICE_PERIODS.includes(noticePeriod)) {
    res.status(400).json({ success: false, message: `noticePeriod must be one of: ${VALID_NOTICE_PERIODS.join(', ')}` });
    return;
  }

  let resumePath: string | undefined;
  if (req.file) {
    if (cdnConfigured()) {
      try {
        const { cdnUrl } = await uploadToCDN(req.file.buffer, req.file.originalname, 'resumes', req.file.mimetype);
        resumePath = cdnUrl;
      } catch { /* fall through */ }
    }
    if (!resumePath) {
      resumePath = saveLocalUpload('resumes', req.file!);
    }
  }

  const app = await svc.submitApplication({
    openRoleId: openRoleId ? Number(openRoleId) : undefined,
    roleTitle, fullName, email, phone: phone || '',
    currentCompany: currentCompany || undefined,
    currentDesignation: currentDesignation || undefined,
    totalExperience: totalExperience || undefined,
    relevantExperience: relevantExperience || undefined,
    noticePeriod: noticePeriod || undefined,
    currentCtc: currentCtc || undefined,
    expectedCtc: expectedCtc || undefined,
    currentLocation: currentLocation || undefined,
    preferredLocation: preferredLocation || undefined,
    linkedinUrl: linkedinUrl || undefined,
    githubUrl: githubUrl || undefined,
    resumePath,
    source: source || 'Database',
    internalNotes: internalNotes || undefined,
    sourcedBy: sourcedBy || undefined,
    referralEmployeeId: referralEmployeeId || undefined,
  });

  const actor = (req as any).user?.username ?? 'Admin';
  await addLog('APPLICATION', app.id, 'Application added', `Manually uploaded by ${actor} · Source: ${source || 'Database'}`, actor);
  res.status(201).json({ success: true, data: app });
});

// POST generate-meet — creates a Google Calendar event and returns the Meet link
adminApplicationsRouter.post('/generate-meet', async (req: Request, res: Response) => {
  if (!googleConfigured()) {
    res.status(503).json({ success: false, message: 'Google Calendar integration is not configured.' });
    return;
  }
  const { title, dateStr, timeStr, durationMinutes, description } = req.body as {
    title?: string; dateStr?: string; timeStr?: string; durationMinutes?: number; description?: string;
  };
  if (!dateStr || !timeStr) {
    res.status(400).json({ success: false, message: 'dateStr and timeStr are required.' });
    return;
  }
  try {
    const result = await createMeetEvent({
      title: title ?? 'Interview',
      dateStr,
      timeStr,
      durationMinutes: durationMinutes ?? 60,
      description,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    // BUG-006: log full error server-side only; never expose third-party error details to the client
    console.error('[generate-meet] error:', (err as Error).message);
    res.status(500).json({ success: false, message: 'Could not create meeting link. Please add it manually.' });
  }
});

// GET logs for an application
adminApplicationsRouter.get('/:id/logs', async (req: Request, res: Response) => {
  const logs = await getLogs('APPLICATION', Number(req.params.id));
  res.json({ success: true, data: logs });
});

// GET single application by ID
adminApplicationsRouter.get('/:id', async (req: Request, res: Response) => {
  const app = await svc.getById(Number(req.params.id));
  if (!app) { res.status(404).json({ success: false, message: 'Not found' }); return; }
  res.json({ success: true, data: app });
});

// GET all applications — supports optional ?page=1&limit=50 for pagination (G-001)
adminApplicationsRouter.get('/', async (req: Request, res: Response) => {
  const pageParam = req.query.page ? Number(req.query.page) : undefined;
  const limitParam = req.query.limit ? Math.min(Number(req.query.limit), 200) : undefined;
  if (pageParam !== undefined && limitParam !== undefined && pageParam >= 1 && limitParam >= 1) {
    const result = await svc.listAll(pageParam, limitParam) as { data: unknown[]; total: number; page: number; limit: number };
    res.json({ success: true, data: result.data, total: result.total, page: result.page, limit: result.limit });
    return;
  }
  const all = await svc.listAll();
  const data = Array.isArray(all) ? all : (all as { data: unknown[] }).data;
  res.json({ success: true, data, total: data.length });
});

// PATCH interview stage (kanban column)
adminApplicationsRouter.patch('/:id/interview-stage', async (req: Request, res: Response) => {
  const {
    stage, note,
    sourcedBy, screenedBy, screeningNotes, referralEmployeeId,
    rejectionReason,
    offeredCtc, expectedDoj,
    expectedCtc, noticePeriod,
    interviewDate, interviewerName, interviewMode, interviewLink,
  } = req.body as Record<string, string>;

  const allowed = ['applied', 'screened', 'l1', 'l2', 'l3', 'offer', 'rejected'];
  if (!allowed.includes(stage)) {
    res.status(400).json({ success: false, message: `stage must be one of: ${allowed.join(', ')}` });
    return;
  }
  const id = Number(req.params.id);
  const before = await svc.getById(id);
  if (!before) { res.status(404).json({ success: false, message: 'Not found' }); return; }

  const { pool } = await import('../../config/db');

  // Gate: forward moves from interview stages require the previous round to be "Selected"
  const gateMap: Record<string, { round: number; label: string }> = {
    l2: { round: 1, label: 'Interview 1' },
    l3: { round: 2, label: 'Interview 2' },
    offer: { round: 3, label: 'Interview 3' },
  };
  if (gateMap[stage]) {
    const { round, label } = gateMap[stage];
    const [roundRows] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT status FROM InterviewRounds WHERE applicationId = ? AND roundNumber = ?', [id, round]
    );
    if (!roundRows[0] || roundRows[0].status !== 'Selected') {
      res.status(400).json({ success: false, message: `${label} must be marked "Selected" before moving forward.` });
      return;
    }
  }

  // Backend validation for required fields per stage
  if (stage === 'screened' && !sourcedBy?.trim()) {
    res.status(400).json({ success: false, message: 'sourcedBy is required when moving to Screened.' });
    return;
  }
  if (['l1', 'l2', 'l3'].includes(stage)) {
    if (!interviewDate?.trim()) {
      res.status(400).json({ success: false, message: `interviewDate is required when moving to ${stage.toUpperCase()}.` });
      return;
    }
    if (!interviewerName?.trim()) {
      res.status(400).json({ success: false, message: `interviewerName is required when moving to ${stage.toUpperCase()}.` });
      return;
    }
  }

  // Build field updates
  const updates: Parameters<typeof svc.updateApplication>[1] = {};
  if (stage === 'screened') {
    if (sourcedBy) updates.sourcedBy = sourcedBy;
    if (screenedBy) updates.screenedBy = screenedBy;
    if (referralEmployeeId) updates.referralEmployeeId = referralEmployeeId;
    if (screeningNotes) updates.screeningNotes = screeningNotes;
    if (expectedCtc) updates.expectedCtc = expectedCtc;
    if (noticePeriod) updates.noticePeriod = noticePeriod;
  }
  if (stage === 'offer') {
    updates.finalStatus = 'Offer Pending';
    if (offeredCtc) updates.offeredCtc = offeredCtc;
    if (expectedDoj) updates.expectedDoj = expectedDoj;
  }
  if (stage === 'rejected') {
    if (!rejectionReason?.trim()) {
      res.status(400).json({ success: false, message: 'rejectionReason is required when rejecting.' });
      return;
    }
    updates.rejectionReason = rejectionReason;
    updates.rejectedAtStage = before.interviewStage;
    updates.finalStatus = 'Rejected';
  }
  if (Object.keys(updates).length) await svc.updateApplication(id, updates);

  // Persist interview schedule when moving to l1 / l2 / l3
  const roundMap: Record<string, number> = { l1: 1, l2: 2, l3: 3 };
  if (roundMap[stage] && interviewDate) {
    await pool.query(
      `INSERT INTO InterviewRounds
         (applicationId, roundNumber, interviewDate, interviewerName, interviewLink, mode, status)
       VALUES (?, ?, ?, ?, ?, ?, 'Scheduled')
       ON DUPLICATE KEY UPDATE
         interviewDate   = VALUES(interviewDate),
         interviewerName = VALUES(interviewerName),
         interviewLink   = COALESCE(VALUES(interviewLink), interviewLink),
         mode            = COALESCE(VALUES(mode), mode),
         updatedAt       = CURRENT_TIMESTAMP`,
      [id, roundMap[stage], interviewDate, interviewerName || null, interviewLink || null, interviewMode || 'online']
    );
  }

  const updated = await svc.updateInterviewStage(id, stage as any);
  if (!updated) { res.status(404).json({ success: false, message: 'Not found' }); return; }

  const actor = (req as any).user?.username ?? 'Admin';
  const stageLabel: Record<string, string> = { applied: 'Applied', screened: 'Screened', l1: 'Interview 1', l2: 'Interview 2', l3: 'Interview 3', offer: 'Offer', rejected: 'Rejected' };
  const parts = [
    note,
    sourcedBy && `Sourced by: ${sourcedBy}`,
    screenedBy && `Screened by: ${screenedBy}`,
    rejectionReason && `Reason: ${rejectionReason}`,
  ].filter(Boolean);
  const details = `${stageLabel[before.interviewStage ?? 'applied']} → ${stageLabel[stage]}${parts.length ? ' · ' + parts.join(' · ') : ''}`;
  await addLog('APPLICATION', id, 'Stage moved', details, actor);
  res.json({ success: true, data: updated });
});

// PATCH final status for offer-stage updates
adminApplicationsRouter.patch('/:id/final-status', async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const { finalStatus } = req.body as { finalStatus: string };
  const allowed = ['Offer Pending', 'Offer Released', 'Offer Accepted', 'Offer Declined', 'Joined', 'Dropped', 'Rejected'];
  if (!finalStatus || !allowed.includes(finalStatus)) {
    res.status(400).json({ success: false, message: `finalStatus must be one of: ${allowed.join(', ')}` });
    return;
  }
  const updated = await svc.updateApplication(id, { finalStatus });
  if (!updated) { res.status(404).json({ success: false, message: 'Not found' }); return; }
  const actor = (req as any).user?.username ?? 'Admin';
  await addLog('APPLICATION', id, 'Final status updated', finalStatus, actor);
  res.json({ success: true, data: updated });
});

// GET applications for a specific open role
adminApplicationsRouter.get('/role/:roleId', async (req: Request, res: Response) => {
  const data = await svc.listByRole(Number(req.params.roleId));
  res.json({ success: true, data, total: data.length });
});

// POST schedule interview — sends candidate email, moves to SCREENING, logs it
adminApplicationsRouter.post('/:id/schedule-interview', async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const { interviewDate, interviewTime, interviewType, interviewerName, meetingLink, notes } = req.body;

  if (!interviewDate || !interviewTime || !interviewType) {
    res.status(400).json({ success: false, message: 'interviewDate, interviewTime and interviewType are required' });
    return;
  }

  const application = await svc.getById(id);
  if (!application) { res.status(404).json({ success: false, message: 'Application not found' }); return; }

  const actor = (req as any).user?.username ?? 'Talent Team';

  // Move to SCREENING
  await svc.updateStatus(id, 'SCREENING');
  await addLog('APPLICATION', id, 'Interview scheduled',
    `${interviewDate} · ${interviewTime} · ${interviewType}${interviewerName ? ' · ' + interviewerName : ''}${meetingLink ? ' · ' + meetingLink : ''}`,
    actor,
  );

  // Send email (fire-and-forget)
  sendInterviewScheduleEmail({
    fullName: application.fullName,
    email: application.email,
    roleTitle: application.roleTitle,
    interviewDate,
    interviewTime,
    interviewType,
    interviewerName: interviewerName || undefined,
    meetingLink: meetingLink || undefined,
    notes: notes || undefined,
    scheduledBy: actor,
    resumePath: application.resumePath || undefined,
  }).catch(() => {});

  res.json({ success: true, message: 'Interview scheduled and candidate notified.' });
});

// PATCH general update (used by CSV import)
const UpdateSchema = z.object({
  roleTitle: z.string().optional(),
  fullName: z.string().optional(),
  currentCompany: z.string().optional(),
  currentDesignation: z.string().optional(),
  totalExperience: z.string().optional(),
  currentCtc: z.string().optional(),
  expectedCtc: z.string().optional(),
  noticePeriod: z.string().optional(),
  currentLocation: z.string().optional(),
  preferredLocation: z.string().optional(),
  linkedinUrl: z.string().optional(),
  githubUrl: z.string().optional(),
  portfolioUrl: z.string().optional(),
  coverNote: z.string().optional(),
  source: z.string().optional(),
  internalNotes: z.string().optional(),
  sourcedBy: z.string().optional(),
  screenedBy: z.string().optional(),
  referralEmployeeId: z.string().optional(),
  relevantExperience: z.string().optional(),
  status: z.enum(['NEW', 'SCREENING', 'SHORTLISTED', 'REJECTED', 'HIRED']).optional(),
});

adminApplicationsRouter.patch('/:id', async (req: Request, res: Response) => {
  const parsed = UpdateSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, errors: parsed.error.flatten() }); return; }
  const id = Number(req.params.id);
  const before = await svc.getById(id);
  if (!before) { res.status(404).json({ success: false, message: 'Not found' }); return; }
  const updated = await svc.updateApplication(id, parsed.data);
  const actor = (req as any).user?.username ?? 'Admin';
  const changes = Object.entries(parsed.data)
    .filter(([k, v]) => v !== undefined && String((before as Record<string, unknown>)[k] ?? '') !== String(v))
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');
  if (changes) await addLog('APPLICATION', id, 'Application updated', changes, actor);
  res.json({ success: true, data: updated });
});

// PATCH status update
adminApplicationsRouter.patch('/:id/status', async (req: Request, res: Response) => {
  const { status, note } = req.body;
  const allowed = ['NEW', 'SCREENING', 'SHORTLISTED', 'REJECTED', 'HIRED'];
  if (!allowed.includes(status)) {
    res.status(400).json({ success: false, message: `status must be one of: ${allowed.join(', ')}` });
    return;
  }
  const id = Number(req.params.id);
  const before = await svc.getById(id);
  const updated = await svc.updateStatus(id, status);
  if (!updated) { res.status(404).json({ success: false, message: 'Not found' }); return; }

  const actor = (req as any).user?.username ?? 'Admin';
  const details = note
    ? `${before?.status ?? '?'} → ${status} · ${note}`
    : `${before?.status ?? '?'} → ${status}`;
  await addLog('APPLICATION', id, 'Status changed', details, actor);
  res.json({ success: true, data: updated });
});

// GET interview rounds for an application
adminApplicationsRouter.get('/:id/rounds', async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const [rows] = await (await import('../../config/db')).pool.query(
    'SELECT * FROM InterviewRounds WHERE applicationId = ? ORDER BY roundNumber ASC',
    [id]
  ) as any;
  res.json({ success: true, data: rows });
});

// PUT upsert a single round
adminApplicationsRouter.put('/:id/rounds/:round', async (req: Request, res: Response, next) => {
  try {
    const appId = Number(req.params.id);
    const roundNumber = Number(req.params.round);
    const {
      interviewDate, interviewerName, interviewLink, mode, venue,
      status: rStatus, feedback, managerFeedback, submittedBy,
    } = req.body as Record<string, string>;

    const { pool } = await import('../../config/db');
    await pool.query(
      `INSERT INTO InterviewRounds
         (applicationId, roundNumber, interviewDate, interviewerName, interviewLink, mode, venue, status, feedback, managerFeedback, submitted_by, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         interviewDate    = COALESCE(VALUES(interviewDate), interviewDate),
         interviewerName  = COALESCE(VALUES(interviewerName), interviewerName),
         interviewLink    = COALESCE(VALUES(interviewLink), interviewLink),
         mode             = COALESCE(VALUES(mode), mode),
         venue            = COALESCE(VALUES(venue), venue),
         status           = VALUES(status),
         feedback         = COALESCE(VALUES(feedback), feedback),
         managerFeedback  = COALESCE(VALUES(managerFeedback), managerFeedback),
         submitted_by     = COALESCE(VALUES(submitted_by), submitted_by),
         submitted_at     = COALESCE(VALUES(submitted_at), submitted_at),
         updatedAt        = CURRENT_TIMESTAMP`,
      [
        appId, roundNumber,
        interviewDate || null, interviewerName || null, interviewLink || null,
        mode || 'online', venue || null,
        rStatus || 'Scheduled',
        feedback || null, managerFeedback || null,
        submittedBy || null,
        (rStatus && rStatus !== 'Scheduled') ? new Date() : null,
      ]
    );

    // If status = Rejected, auto-reject the candidate
    if (rStatus === 'Rejected') {
      const stageMap: Record<number, string> = { 1: 'l1', 2: 'l2', 3: 'l3' };
      const atStage = stageMap[roundNumber] ?? 'l1';
      await svc.updateApplication(appId, {
        finalStatus: 'Rejected',
        rejectionReason: feedback || 'Did not clear interview',
        rejectedAtStage: atStage,
      });
      await svc.updateInterviewStage(appId, 'rejected');
    }

    const actor = (req as any).user?.username ?? 'Admin';
    await addLog('APPLICATION', appId, `Round ${roundNumber} ${rStatus ?? 'updated'}`,
      [interviewDate, interviewerName, rStatus, feedback && `Feedback: ${feedback.slice(0, 60)}`].filter(Boolean).join(' · '), actor);

    // Send reschedule email to candidate
    if (rStatus === 'Rescheduled' && interviewDate) {
      const application = await svc.getById(appId);
      if (application) {
        sendInterviewScheduleEmail({
          fullName: application.fullName,
          email: application.email,
          roleTitle: application.roleTitle,
          interviewDate,
          interviewTime: '',
          interviewType: `Round ${roundNumber} (Rescheduled)`,
          interviewerName: interviewerName || undefined,
          meetingLink: interviewLink || undefined,
          scheduledBy: actor,
        }).catch(() => {});
      }
    }

    const [rows] = await pool.query(
      'SELECT * FROM InterviewRounds WHERE applicationId = ? ORDER BY roundNumber ASC', [appId]
    ) as any;

    const app = await svc.getById(appId);
    res.json({ success: true, data: rows, app });
  } catch (e) { next(e); }
});
