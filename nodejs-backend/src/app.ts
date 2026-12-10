import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { logger } from './config/logger';
import { requestId } from './middlewares/requestId';
import { apiLimiter, publicFormLimiter, publicRolesLimiter } from './middlewares/rateLimiter';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler';
import { masterLog } from './middlewares/masterLog';

// Route imports
import authRouter from './modules/auth/auth.routes';
import accessRouter from './modules/access/access.routes';
import deptMgmtRouter from './modules/deptmgmt/deptmgmt.routes';
import notificationsRouter from './modules/notifications/notifications.routes';
import appraisalRouter from './modules/appraisal/appraisal.routes';
import { authenticate } from './middlewares/auth';
import { guardWrites, requireAnyModule, requireByMethod } from './middlewares/permission';
import { departmentsRouter, primaryDepartmentsRouter } from './modules/departments/departments.routes';
import tasksRouter from './modules/tasks/tasks.routes';
import dailyTasksRouter from './modules/tasks/dailyTasks.routes';
import goalsRouter from './modules/goals/goals.routes';
import targetsRouter from './modules/targets/targets.routes';
import profileRouter from './modules/profile/profile.routes';
import { monthlyRouter, quarterReflectionRouter, quarterlyRouter, quarterlyAliasRouter, goalEfficiencyRouter, pmsOverviewRouter } from './modules/reviews/reviews.routes';
import hrRouter, { queryRouter, engagementRouter, onboardingRouter } from './modules/hr/hr.routes';
import surveyTemplatesRouter from './modules/hr/surveyTemplates.routes';
import { salesCallsRouter, taCallsRouter, tamRouter } from './modules/sales/sales.routes';
import pushRouter from './modules/push/push.routes';
import adminRouter, { adminTicketsRouter, positionsRouter } from './modules/admin/admin.routes';
import reportsRouter from './modules/reports/reports.routes';
import targetGoalsRouter from './modules/reports/targetGoals.routes';
import epaRouter from './modules/epa/epa.routes';
import activityRouter from './modules/activity/activity.routes';
import variablePayRouter from './modules/variablePay/variablePay.routes';
import hrmsRouter from './modules/hrms/hrms.routes';
import ideaboxRouter from './modules/ideabox/ideabox.routes';
import masterLogRouter from './modules/masterlog/masterLog.routes';
import metaRouter from './modules/users/meta.routes';
import usersRouter from './modules/users/users.api.routes';
import monthlyTargetsRouter from './modules/targets/monthlyTargets.routes';
import formRouter from './modules/form/form.routes';
import userGoalDataRouter from './modules/userGoalData/userGoalData.routes';
import sprintEntryRouter from './modules/sprintEntry/sprintEntry.routes';
import path from 'path';
import techRouter from './modules/tech/tech.routes';
import { publicOpenRolesRouter, adminOpenRolesRouter } from './modules/talent/openRoles.routes';
import { publicApplicationsRouter, adminApplicationsRouter } from './modules/talent/jobApplications.routes';
import { getRecentAll } from './modules/talent/talentLogs.service';
import { offerLetterRouter } from './modules/talent/offerLetter.routes';
import { newHireNotificationRouter } from './modules/talent/newHireNotification.routes';
import ldRouter from './modules/ld/ld.routes';
import { getAllDepartments } from './modules/departments/departments.service';

const app = express();
// Behind nginx on the server: use the real client IP (sign-in rate limit, logs)
app.set('trust proxy', 1);

// ── Security headers ──────────────────────────────────────────────────────────
app.use(helmet());

// ── CORS ──────────────────────────────────────────────────────────────────────
app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-File-Name', 'X-Auto'],
  }),
);

// ── Body parser ───────────────────────────────────────────────────────────────
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Request ID + HTTP logging ─────────────────────────────────────────────────
app.use(requestId);
app.use(
  pinoHttp({
    logger,
    customProps: (req) => ({ requestId: (req as express.Request).id }),
    serializers: {
      req: (req) => ({ id: req.id, method: req.method, url: req.url }),
    },
  }),
);

// ── Master Log: one row for every change anyone makes (Admin → Master Log) ──
app.use(masterLog);

// ── Rate limiting ─────────────────────────────────────────────────────────────
app.use(apiLimiter);

// ── Static: uploaded resumes and JDs (local fallback when the CDN is not configured) ──
// Only these two folders; file names are random (not guessable); no directory listing. People Hub opens them through
// the same site (Vite proxy / nginx), so the default same-origin framing rule still lets the PDF preview work.
const UPLOADS = path.join(__dirname, '..', 'uploads');
app.use('/uploads/resumes', express.static(path.join(UPLOADS, 'resumes'), { index: false, dotfiles: 'deny' }));
app.use('/uploads/jd', express.static(path.join(UPLOADS, 'jd'), { index: false, dotfiles: 'deny' }));
app.use('/uploads/avatars', express.static(path.join(UPLOADS, 'avatars'), { index: false, dotfiles: 'deny' }));
app.use('/uploads/offer-letters', express.static(path.join(UPLOADS, 'offer-letters'), { index: false, dotfiles: 'deny' }));

// ── The PDF reader the app's file viewer uses (pdfjs-dist is already a backend dependency, for résumé OCR) ──
// Only the two minified browser files; served as JavaScript modules, cached for a day.
const PDFJS = path.join(__dirname, '..', 'node_modules', 'pdfjs-dist', 'build');
app.get('/t2.0/authentificationUtilization/vendor/pdfjs/:file', (req, res) => {
  const f = req.params['file'];
  if (f !== 'pdf.min.mjs' && f !== 'pdf.worker.min.mjs') { res.status(404).end(); return; }
  res.type('text/javascript').setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(path.join(PDFJS, f));
});

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), env: env.NODE_ENV });
});

// ── API routes (exact Java URL paths — React frontend zero changes) ───────────
const BASE = '/t2.0/authentificationUtilization';

// ── Auth (login, users, AMRole) ───────────────────────────────────────────────
app.use(`${BASE}/access`, accessRouter);
app.use(`${BASE}/dept-mgmt`, deptMgmtRouter);
app.use(`${BASE}/notifications`, notificationsRouter);
app.use(`${BASE}/appraisal`, appraisalRouter);
app.use(`${BASE}/profile`, profileRouter);
app.use(BASE, authRouter);

// ── Departments & PrimaryDepartments ─────────────────────────────────────────
// Java: /t2.0/authentificationUtilization/Department
// Changing departments / tasks / goals / targets needs access to that admin module; reading stays open for the forms
app.use(`${BASE}/Department`, authenticate, guardWrites('deptmgmt'), departmentsRouter);
app.use(`${BASE}/PrimaryDepartment`, authenticate, guardWrites('deptmgmt'), primaryDepartmentsRouter);

// ── Department-scoped tasks / goals / targets ─────────────────────────────────
// Java: /t2.0/authentificationUtilization/departmentTasks
// Java: /t2.0/authentificationUtilization/departmentGoals
// Java: /t2.0/authentificationUtilization/departmentTargets
app.use(`${BASE}/departmentTasks`, authenticate, guardWrites('taskmgmt'), tasksRouter);
app.use(`${BASE}/departmentGoals`, authenticate, guardWrites('goalmgmt'), goalsRouter);
app.use(`${BASE}/departmentTargets`, authenticate, guardWrites('targetmgmt'), targetsRouter);

// ── Monthly Targets ───────────────────────────────────────────────────────────
// Java: /t2.0/authentificationUtilization/monthly-targets
app.use(`${BASE}/monthly-targets`, monthlyTargetsRouter);

// ── Work data form entries ────────────────────────────────────────────────────
// Java: /t2.0/authentificationUtilization/form
app.use(`${BASE}/form`, formRouter);

// ── User goal data ────────────────────────────────────────────────────────────
// Java: /t2.0/authentificationUtilization/userGoalData
app.use(`${BASE}/userGoalData`, userGoalDataRouter);

// ── Sprint entries (createSprintEntry, updateSprint, getSprintEntry, labels) ──
// Java: /t2.0/authentificationUtilization/{createSprintEntry|updateSprint|...}
app.use(BASE, sprintEntryRouter);

// ── Tech sprints + stories ────────────────────────────────────────────────────
// Java: /t2.0/authentificationUtilization/tech
app.use(`${BASE}/tech`, techRouter);

// ── Reviews ───────────────────────────────────────────────────────────────────
// Java: /t2.0/authentificationUtilization/monthly-reviews
// Java: /t2.0/authentificationUtilization/quarterly-review
// Java: /t2.0/authentificationUtilization/goal-efficiency
app.use(`${BASE}/monthly-reviews`, monthlyRouter);
app.use(`${BASE}/quarterly-reviews`, quarterlyAliasRouter);
app.use(`${BASE}/quarterly-review`, quarterlyRouter);
app.use(`${BASE}/quarter-reflection`, quarterReflectionRouter);
app.use(`${BASE}/goal-efficiency`, goalEfficiencyRouter);
app.use(`${BASE}/pms-overview`, pmsOverviewRouter);

// ── HR Feedback ───────────────────────────────────────────────────────────────
// Java: /t2.0/authentificationUtilization/hrFeedback/query
// Java: /t2.0/authentificationUtilization/hrFeedback/engagement
// Java: /t2.0/authentificationUtilization/hrFeedback/onboarding
// Java: /t2.0/authentificationUtilization/hrFeedback/push (push notifications)
app.use(`${BASE}/hrFeedback/query`, queryRouter);
app.use(`${BASE}/hrFeedback/engagement`, engagementRouter);
app.use(`${BASE}/hrFeedback/onboarding`, onboardingRouter);
app.use(`${BASE}/hrFeedback/templates`, surveyTemplatesRouter);
app.use(`${BASE}/hrFeedback/push`, pushRouter);
app.use(`${BASE}/hrFeedback`, hrRouter);  // legacy fallback

// ── Sales calls / TA calls / TAM accounts ────────────────────────────────────
// Java: /t2.0/authentificationUtilization/sales/calls
// Java: /t2.0/authentificationUtilization/ta/calls
// Java: /t2.0/authentificationUtilization/tam
app.use(`${BASE}/sales/calls`, salesCallsRouter);
app.use(`${BASE}/ta/calls`, taCallsRouter);
app.use(`${BASE}/tam`, tamRouter);

// ── Admin tickets ─────────────────────────────────────────────────────────────
// Java: /t2.0/authentificationUtilization/adminTickets
app.use(`${BASE}/adminTickets`, adminTicketsRouter);

// ── Job Positions ─────────────────────────────────────────────────────────────
// Java: /t2.0/authentificationUtilization/positions
app.use(`${BASE}/positions`, positionsRouter);

// ── Legacy admin router (audit, etc.) ────────────────────────────────────────
app.use(`${BASE}`, adminRouter);

// ── Dashboard + efficiency reports + combined work data ───────────────────────
// Java: /t2.0/authentificationUtilization/{various report endpoints}
// People Hub → PMS → Target & Goals and the PMS Dashboard (every signed-in user; scoped to self / team / company)
app.use(`${BASE}/target-goals`, targetGoalsRouter);
app.use(`${BASE}/daily-tasks`, dailyTasksRouter); // PMS → Daily Tasks
app.use(`${BASE}/epa`, epaRouter); // PMS → EPA Review
app.use(`${BASE}/activity`, activityRouter); // geo location while signed in; Admin → User Locations
// People Hub → Variable Pay (requests up the A1 / A2 / Finance Head chain, based on the PMS score)
app.use(`${BASE}/variable-pay`, variablePayRouter);
app.use(`${BASE}/hrms`, hrmsRouter);
app.use(`${BASE}/ideabox`, ideaboxRouter); // People Hub → Idea Box (My Ideas, All Ideas)
app.use(`${BASE}/master-log`, masterLogRouter); // Admin → Master Log (every change anyone makes)
app.use(BASE, reportsRouter);

// ── Meta/reference data ───────────────────────────────────────────────────────
app.use('/api/meta', metaRouter);

// ── Users (read-only) — Java: /api/users ─────────────────────────────────────
// Port of UserController: GET /api/users, GET /api/users/:id
app.use('/api/users', usersRouter);

// ── Open Roles ────────────────────────────────────────────────────────────────
// Public (no auth, wide CORS): GET /api/open-roles — for external TapMind website
// Authenticated: /t2.0/.../open-roles — for People Hub admin panel
// People Hub: each call needs the matching Talent page permission (Access Management). Every Talent page lists roles;
// only Open Roles may create / change / delete them.
const TALENT_PAGES = ['hub_talent_open_roles', 'hub_talent_interview_tracker', 'hub_talent_upload_applicants', 'hub_talent_interview_stages', 'hub_talent_employee_database'];
const APPLICANT_PAGES = TALENT_PAGES.filter((m) => m !== 'hub_talent_open_roles');
app.use('/api/open-roles', publicRolesLimiter, publicOpenRolesRouter);
app.use(`${BASE}/open-roles`, authenticate, (req, res, next) => (req.method === 'GET' ? requireAnyModule(TALENT_PAGES)(req, res, next) : requireByMethod(['hub_talent_open_roles'])(req, res, next)), adminOpenRolesRouter);

// ── Job Applications ──────────────────────────────────────────────────────────
// Public: POST /api/apply — candidates submit from the TapMind careers website
// Authenticated: /t2.0/.../applications — People Hub interview tracker
app.use('/api/apply', publicFormLimiter, publicApplicationsRouter);
app.use(`${BASE}/applications`, authenticate, requireByMethod(APPLICANT_PAGES), adminApplicationsRouter);

// ── Offer Letter Generation ───────────────────────────────────────────────────
app.use(`${BASE}/offer-letter`, authenticate, requireAnyModule(TALENT_PAGES), offerLetterRouter);

// ── New Hire Notifications ────────────────────────────────────────────────────
app.use(`${BASE}/new-hire-notifications`, authenticate, requireAnyModule(TALENT_PAGES), newHireNotificationRouter);

// ── L&D (Learning & Development) ─────────────────────────────────────────────
app.use(`${BASE}/ld`, ldRouter);

// ── Talent: department name list (for dropdowns — no admin module required) ───
app.get(`${BASE}/talent/departments`, authenticate, requireAnyModule(TALENT_PAGES), async (_req, res) => {
  try {
    const result = await getAllDepartments({}, 1, 1000);
    const names: string[] = ((result as any)?.response?.departments ?? [])
      .map((d: any) => d.departmentName as string)
      .filter(Boolean)
      .sort();
    res.json({ success: true, departments: names });
  } catch (e) {
    res.status(500).json({ success: false });
  }
});

// ── Combined talent activity log (all entities, recent first) ─────────────────
app.get(`${BASE}/talent-logs`, authenticate, requireAnyModule(TALENT_PAGES), async (_req, res) => {
  const data = await getRecentAll(60);
  res.json({ success: true, data });
});

// ── 404 + global error handler ────────────────────────────────────────────────
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
