/**
 * /t2.0/authentificationUtilization/hrms — People Hub → HRMS (real data).
 * Each page is an Access Management module (hub_hrms_*): read to open, create for self-service, update = HR.
 * Approvals (leave, regularization, resignation) go to accessor 1 from the hierarchy; team changes to the new team's EL.
 */
import express, { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/auth';
import { requireAnyModule, requireModule } from '../../middlewares/permission';
import { validate } from '../../middlewares/validate';
import { masterNote } from '../../middlewares/masterLog';
import { AppError } from '../../utils/AppError';
import { pool } from '../../config/db';
import { assessorsOf } from '../access/hierarchy';
import { assertHr, isHr, personOf, today, who, wrap, ymd } from './hrms.common';
import * as leave from './leave.service';
import * as att from './attendance.service';
import * as prob from './probation.service';
import * as exit from './exit.service';
import * as docs from './documents.service';
import * as onb from './onboarding.service';
import * as people from './people.service';
import * as rep from './reports.service';
import * as home from './home.service';

const router = Router();
router.use(authenticate);

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-01-31');
const text = (max: number, min = 0) => z.string().trim().min(min).max(max);
const id = (v: unknown) => { const n = Number(v); if (!Number.isInteger(n) || n <= 0) throw AppError.badRequest('Bad id'); return n; };
const yearOf = (v: unknown) => { const n = Number(v); return Number.isInteger(n) && n >= 2020 && n <= 2100 ? n : new Date().getFullYear(); };
const monthOf = (v: unknown) => (/^\d{4}-\d{2}$/.test(String(v ?? '')) ? String(v) : new Date().toISOString().slice(0, 7));
const decision = z.object({ approve: z.boolean(), note: text(1000).nullish() });

// ── Files (upload: raw body with the file name in X-File-Name; download: the bytes) ──
router.post('/files', express.raw({ type: () => true, limit: '6mb' }), wrap(async (req) => {
  const name = decodeURIComponent(String(req.header('x-file-name') ?? ''));
  if (!Buffer.isBuffer(req.body)) throw AppError.badRequest('Send the file as the request body');
  return docs.saveFile(who(req), name, req.body);
}));
router.get('/files/:id', (req, res, next) => {
  docs.readFile(who(req), id(req.params['id'])).then((f) => {
    res.setHeader('Content-Type', f.mime);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`);
    res.send(f.content);
  }).catch(next);
});

// ── Dashboard ──
router.get('/dashboard', requireModule('hub_dashboard_hrms'), wrap((req) => rep.dashboard(who(req))));

// ── Leave ──
const L = 'hub_hrms_leave';
// ── My Space (the home page): only the signed-in person's own leave and calendar, for everyone ──
router.get('/home', wrap(async (req) => {
  const v = who(req), year = yearOf(req.query['year']);
  const [p, bal, mine, hol, [dob], a, extra] = await Promise.all([
    personOf(v.id), leave.balances(v.id, year), leave.myRequests(v.id), leave.holidays(year),
    pool.query<import('mysql2/promise').RowDataPacket[]>('SELECT DateOfBirth FROM HrmsEmployee WHERE UserID = ?', [v.id]),
    assessorsOf(v.id), home.extras(v, year),
  ]);
  const t = today();
  return {
    today: t, year, person: { employeeId: p.employeeId, name: p.name, designation: p.designation, department: p.department, joinedOn: p.joinedOn, reportsTo: a.accessor1?.name ?? null },
    birthday: dob?.[0]?.['DateOfBirth'] ? ymd(dob[0]['DateOfBirth'])!.slice(5) : null,
    balances: bal.filter((b) => b.limited).map((b) => ({ code: b.code, name: b.name, color: b.color, granted: b.granted + b.adjusted, availed: b.availed, pending: b.pending, balance: b.balance })),
    requests: mine.filter((r) => r.to >= `${year}-01-01` && r.from <= `${year}-12-31` && r.status !== 'CANCELLED' && r.status !== 'REJECTED')
      .map((r) => ({ id: r.id, type: r.typeName, code: r.code, from: r.from, to: r.to, days: r.days, status: r.status })),
    holidays: hol, ...extra,
  };
}));

router.get('/leave/types', requireModule(L), wrap((req) => leave.types(req.query['all'] === '1')));
router.put('/leave/types', requireModule(L, 'update'), validate(z.object({
  code: z.string().trim().regex(/^[A-Za-z]{2,6}$/, 'Use 2–6 letters'), name: text(60, 2), yearlyQuota: z.number().min(0).max(365).nullable(),
  accrual: z.enum(['MONTHLY', 'YEARLY', 'MANUAL', 'NONE']), isPaid: z.boolean(), countsAsWorking: z.boolean(), color: text(10), active: z.boolean(),
})), wrap((req) => leave.saveType(req.body)));
router.get('/leave/holidays', requireModule(L), wrap((req) => leave.holidays(yearOf(req.query['year']))));
router.put('/leave/holidays', requireModule(L, 'update'), validate(z.object({ date, name: text(120, 2), optional: z.boolean() })), wrap(async (req) => { await leave.saveHoliday(req.body); return leave.holidays(Number(req.body.date.slice(0, 4))); }));
router.delete('/leave/holidays/:date', requireModule(L, 'update'), wrap(async (req) => { const d = date.parse(req.params['date']); await leave.deleteHoliday(d); return leave.holidays(Number(d.slice(0, 4))); }));
router.get('/leave/me', requireModule(L), wrap(async (req) => {
  const v = who(req), year = yearOf(req.query['year']);
  return { ...(await leave.ledger(v.id, year)), types: await leave.types(), holidays: await leave.holidays(year), hr: await isHr(v, L) };
}));
router.get('/leave/person/:userId', requireModule(L, 'update'), wrap(async (req) => leave.ledger(id(req.params['userId']), yearOf(req.query['year']))));
router.post('/leave/count', requireModule(L), validate(z.object({ from: date, to: date, session: z.enum(['FULL', 'FIRST_HALF', 'SECOND_HALF']) })), wrap((req) => leave.countDays(req.body.from, req.body.to, req.body.session)));
router.post('/leave', requireModule(L, 'create'), validate(z.object({
  userId: z.number().int().positive().optional(), code: text(10, 1), from: date, to: date, session: z.enum(['FULL', 'FIRST_HALF', 'SECOND_HALF']), reason: text(1000, 3),
})), wrap((req) => leave.apply(who(req), req.body)));
router.post('/leave/:id/cancel', requireModule(L), wrap(async (req) => { await leave.cancel(who(req), id(req.params['id'])); return { ok: true }; }));
router.get('/leave/approvals', requireModule(L), wrap((req) => leave.approvals(who(req), req.query['all'] === '1')));
router.post('/leave/:id/decide', requireModule(L), validate(decision), wrap(async (req) => { await leave.decide(who(req), id(req.params['id']), req.body.approve, req.body.note ?? null); return { ok: true }; }));
router.get('/leave/team', requireModule(L), wrap((req) => leave.teamOnLeave(who(req), date.parse(req.query['from']), date.parse(req.query['to']))));
router.post('/leave/adjust', requireModule(L, 'update'), validate(z.object({ userId: z.number().int().positive(), code: text(10, 1), year: z.number().int(), days: z.number().min(-60).max(60), note: text(500, 3) })),
  wrap(async (req) => { await leave.adjust(who(req), req.body); return leave.ledger(req.body.userId, req.body.year); }));

// ── Attendance ──
const A = 'hub_hrms_attendance';
router.get('/attendance/me', requireModule(A), wrap(async (req) => {
  const v = who(req);
  return { ...(await att.month(v, v.id, monthOf(req.query['month']))), regularizations: await att.myRegularizations(v.id), kinds: att.REGULARIZATION_KINDS, hr: await isHr(v, A) };
}));
router.get('/attendance/person/:userId', requireModule(A), wrap((req) => att.month(who(req), id(req.params['userId']), monthOf(req.query['month']))));
router.get('/attendance/team', requireModule(A), wrap((req) => att.teamMonth(who(req), monthOf(req.query['month']))));
router.post('/attendance/regularize', requireModule(A, 'create'), validate(z.object({
  date, kind: z.enum(['FORGOT_TO_LOG', 'ON_DUTY', 'CLIENT_VISIT', 'SYSTEM_ISSUE', 'OTHER']), minutes: z.number().int().min(0).max(1440).nullable(), reason: text(1000, 3),
})), wrap((req) => att.regularize(who(req), req.body)));
router.post('/attendance/regularize/:id/cancel', requireModule(A), wrap(async (req) => { await att.cancelRegularization(who(req), id(req.params['id'])); return { ok: true }; }));
router.get('/attendance/approvals', requireModule(A), wrap((req) => att.regularizationApprovals(who(req), req.query['all'] === '1')));
router.post('/attendance/regularize/:id/decide', requireModule(A), validate(decision), wrap(async (req) => { await att.decideRegularization(who(req), id(req.params['id']), req.body.approve, req.body.note ?? null); return { ok: true }; }));

// ── Probation ──
const P = 'hub_hrms_probation';
router.get('/probation', requireModule(P), wrap((req) => prob.page(who(req))));
router.post('/probation/start', requireModule(P, 'update'), validate(z.object({ userId: z.number().int().positive(), startDate: date.nullable() })),
  wrap(async (req) => { await prob.start(who(req), req.body.userId, req.body.startDate); return prob.page(who(req)); }));
router.post('/probation/:userId/feedback', requireModule(P), validate(z.object({
  checkpoint: z.number().int(), ratings: z.record(z.string(), z.number().int().min(1).max(5)), strengths: text(2000), improve: text(2000), comments: text(2000), confirmPct: z.number().int().min(0).max(100).nullable(),
})), wrap(async (req) => { await prob.giveFeedback(who(req), id(req.params['userId']), req.body); return prob.page(who(req)); }));
router.post('/probation/:userId/decide', requireModule(P, 'update'), validate(z.object({ decision: z.enum(['CONFIRMED', 'EXTENDED', 'REJECTED']), note: text(2000, 3), extendDays: z.number().int().nullish() })),
  wrap(async (req) => { await prob.decide(who(req), id(req.params['userId']), req.body); return prob.page(who(req)); }));
router.post('/probation/appeal', requireModule(P, 'create'), validate(z.object({ note: text(2000, 10) })), wrap(async (req) => { await prob.appeal(who(req), req.body.note); return prob.page(who(req)); }));
router.post('/probation/:userId/override', requireModule(P, 'update'), validate(z.object({ end: date, decisionDue: date, windowEnd: date, note: text(1000, 3) })),
  wrap(async (req) => { await prob.override(who(req), id(req.params['userId']), req.body); return prob.page(who(req)); }));

// ── Exit (F&F) ──
const X = 'hub_hrms_exit';
router.get('/exit/me', requireModule(X), wrap((req) => exit.mine(who(req).id)));
router.post('/exit/resign', requireModule(X, 'create'), validate(z.object({
  requestedLwd: date, reason: text(60, 2), altEmail: z.string().trim().email('Enter a valid email'), altPhone: z.string().trim().regex(/^[+\d][\d\s-]{6,18}$/, 'Enter a valid mobile number'),
  remarks: text(2000), discussedWith: z.enum(['MANAGER', 'HR', 'BOTH', 'NONE']).nullable(), attachmentFileId: z.number().int().positive().nullable(),
})), wrap((req) => exit.resign(who(req), req.body)));
router.post('/exit/:id/withdraw', requireModule(X), validate(z.object({ comment: text(1000) })), wrap(async (req) => { await exit.withdraw(who(req), id(req.params['id']), req.body.comment); return exit.mine(who(req).id); }));
router.get('/exit', requireModule(X), wrap((req) => exit.list(who(req))));
router.get('/exit/:id', requireModule(X), wrap((req) => exit.one(who(req), id(req.params['id']))));
router.post('/exit/:id/comment', requireModule(X), validate(z.object({ comment: text(2000, 1) })), wrap(async (req) => { await exit.comment(who(req), id(req.params['id']), req.body.comment); return exit.one(who(req), id(req.params['id'])); }));
router.post('/exit/:id/accept', requireModule(X), validate(z.object({ approvedLwd: date, remarksForEmployee: text(2000), remarksForManager: text(2000) })),
  wrap(async (req) => { await exit.accept(who(req), id(req.params['id']), req.body); return exit.one(who(req), id(req.params['id'])); }));
router.post('/exit/:id/revoke', requireModule(X), validate(z.object({ comment: text(2000, 3), fileId: z.number().int().positive().nullable() })),
  wrap(async (req) => { await exit.revoke(who(req), id(req.params['id']), req.body); return exit.one(who(req), id(req.params['id'])); }));
router.post('/exit/initiate', requireModule(X, 'update'), validate(z.object({ userId: z.number().int().positive(), reason: text(60, 2), lwd: date, remarks: text(2000) })), wrap((req) => exit.initiate(who(req), req.body)));
router.put('/exit/:id/checklist', requireModule(X, 'update'), validate(z.object({ checklist: z.record(z.string(), z.boolean()) })),
  wrap(async (req) => { await exit.saveChecklist(who(req), id(req.params['id']), req.body.checklist); return exit.one(who(req), id(req.params['id'])); }));
router.post('/exit/:id/complete', requireModule(X, 'update'), validate(z.object({ note: text(1000) })),
  wrap(async (req) => { await exit.complete(who(req), id(req.params['id']), req.body.note); return exit.one(who(req), id(req.params['id'])); }));

// ── Document Centre: Company Documents, Employee Documents, My Documents (each its own Access Management id) ──
const DC = docs.COMPANY, DE = docs.EMPLOYEE, DM = docs.MINE, DO = 'hub_hrms_onboarding';
const dateOrNull = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional();
router.get('/documents/company', requireModule(DC), wrap((req) => docs.companyPage(who(req))));
router.get('/documents/company/:id/acks', requireModule(DC, 'update'), wrap((req) => docs.companyAcks(who(req), id(req.params['id']))));
router.get('/documents/mine', requireModule(DM), wrap((req) => docs.minePage(who(req))));
router.get('/documents/my-requests', wrap((req) => docs.myOpenRequests(who(req))));
router.get('/documents/employee/:userId', requireModule(DE, 'update'), wrap((req) => docs.employeePage(who(req), id(req.params['userId']))));
router.get('/documents/audience', requireModule(DE, 'update'), wrap((req) => docs.audience(who(req))));
// add a document: company (managers), for one employee (HR), or an employee's upload for a request (My Documents create)
router.post('/documents', requireAnyModule([DC, DE, DM, DO], 'create'), validate(z.object({
  scope: z.enum(['COMPANY', 'EMPLOYEE']), userId: z.number().int().positive().nullable(), category: text(40, 2), title: text(200),
  fileId: z.number().int().positive().optional(), fileIds: z.array(z.number().int().positive()).max(20).optional(),
  ackRequired: z.boolean().optional(), instruction: text(1000).optional(), ackDeadline: dateOrNull,
  description: z.string().trim().max(500).optional(), publish: z.boolean().optional(), requestId: z.number().int().positive().optional(), signedCopy: z.boolean().optional(),
})), wrap((req) => docs.add(who(req), req.body)));
router.post('/documents/categories', requireModule(DE, 'update'), validate(z.object({ description: text(120, 2), employeeUpload: z.boolean().optional() })), wrap((req) => docs.addCategory(who(req), req.body.description, req.body.employeeUpload)));
router.delete('/documents/categories/:code', requireModule(DE, 'update'), wrap((req) => docs.removeCategory(who(req), String(req.params['code']))));
// HR asks one employee for a document; publish = false keeps the upload with the HR Team only
router.post('/documents/requests', requireModule(DE, 'update'), validate(z.object({
  userId: z.number().int().positive(), category: text(40, 2), title: z.string().trim().max(200).optional(), note: z.string().trim().max(1000).optional(), dueDate: dateOrNull, publish: z.boolean().optional(),
})), wrap(async (req) => { await docs.requestDoc(who(req), req.body); return { ok: true }; }));
router.delete('/documents/requests/:id', requireModule(DE, 'update'), wrap(async (req) => { await docs.cancelRequest(who(req), id(req.params['id'])); return { ok: true }; }));
// an employee replies to a document HR sent them, with a file
router.post('/documents/:id/reply', requireModule(DM), validate(z.object({ fileId: z.number().int().positive(), note: z.string().trim().max(500).optional() })), wrap(async (req) => { await docs.replyTo(who(req), id(req.params['id']), req.body.fileId, req.body.note ?? ''); return { ok: true }; }));
router.post('/documents/:id/publish', requireModule(DE, 'update'), wrap(async (req) => { await docs.publish(who(req), id(req.params['id'])); return { ok: true }; }));
// what the signed-in person must acknowledge (asked at sign-in); open to everyone, it only ever returns their own
router.get('/documents/pending-ack', wrap((req) => docs.pendingAcks(who(req).id)));
router.post('/documents/:id/acknowledge', wrap(async (req) => { await docs.acknowledge(who(req), id(req.params['id'])); return { ok: true }; }));
router.post('/documents/:id/verify', requireAnyModule([DE, DO], 'update'), validate(z.object({ ok: z.boolean(), remarks: text(500), publish: z.boolean().optional() })), wrap(async (req) => { await docs.verify(who(req), id(req.params['id']), req.body.ok, req.body.remarks, req.body.publish); return { ok: true }; }));
router.post('/documents/:id/reply/verify', requireModule(DE, 'update'), validate(z.object({ ok: z.boolean(), remarks: text(500), publish: z.boolean().optional() })), wrap(async (req) => { await docs.verifyReply(who(req), id(req.params['id']), req.body.ok, req.body.remarks, !!req.body.publish); return { ok: true }; }));
router.post('/documents/:id/reply/publish', requireModule(DE, 'update'), wrap(async (req) => { await docs.publishReply(who(req), id(req.params['id'])); return { ok: true }; }));
router.post('/documents/:id/unpublish', requireModule(DE, 'update'), wrap(async (req) => { await docs.unpublish(who(req), id(req.params['id'])); return { ok: true }; }));
// delete needs a reason (sent as JSON body); the Master Log keeps it with the document's name
router.delete('/documents/:id', requireAnyModule([DC, DE], 'update'), validate(z.object({ reason: text(500, 3) })), wrap(async (req, res) => {
  const d = await docs.remove(who(req), id(req.params['id']), req.body.reason);
  masterNote(res, `${d.title}${d.owner ? ` of ${d.owner}` : ' (company document)'} · Reason: ${req.body.reason}`);
  return { ok: true };
}));

// ── Onboarding (HR) ──
const O = 'hub_hrms_onboarding';
router.get('/onboarding', requireModule(O), wrap(async (req) => { await assertHr(who(req), O); return onb.list(); }));
router.get('/onboarding/:userId', requireModule(O), wrap(async (req) => { await assertHr(who(req), O); return onb.one(id(req.params['userId'])); }));
const opt = (max: number) => z.string().trim().max(max).nullish();
router.put('/onboarding/:userId/bio', requireModule(O, 'update'), validate(z.object({
  employmentType: opt(20), personalEmail: z.union([z.literal(''), z.string().trim().email('Enter a valid personal email')]).nullish(), phone: opt(30), dateOfBirth: date.nullish().or(z.literal('')),
  gender: opt(20), bloodGroup: opt(5), address: opt(500), emergencyName: opt(120), emergencyPhone: opt(30), workLocation: opt(120),
  joinedOn: date.nullish().or(z.literal('')), designation: opt(120), employeeId: opt(50),
})), wrap((req) => onb.saveBio(who(req), id(req.params['userId']), req.body)));
router.put('/onboarding/:userId/bgv', requireModule(O, 'update'), validate(z.object({ status: text(20), agency: text(120), checks: z.record(z.string(), z.string()), remarks: text(1000) })),
  wrap((req) => onb.saveBgv(who(req), id(req.params['userId']), req.body)));
router.put('/onboarding/:userId/status', requireModule(O, 'update'), validate(z.object({ status: z.enum(['IN_PROGRESS', 'COMPLETED']) })), wrap((req) => onb.setStatus(who(req), id(req.params['userId']), req.body.status)));
router.post('/onboarding/:userId/welcome', requireModule(O, 'update'), validate(z.object({ at: z.string().max(40).nullable(), note: text(2000) })),
  wrap((req) => onb.scheduleWelcome(who(req), id(req.params['userId']), req.body)));
router.post('/onboarding/:userId/welcome/preview', requireModule(O), validate(z.object({ note: text(2000) })), wrap((req) => onb.previewWelcome(id(req.params['userId']), req.body.note)));

// ── Team Change Request ──
const T = 'hub_hrms_team_change';
router.get('/team-change', requireModule(T), wrap((req) => people.teamChangePage(who(req))));
router.post('/team-change', requireModule(T, 'create'), validate(z.object({ fromId: z.number().int().positive(), toId: z.number().int().positive(), reason: text(1000, 5), effectiveDate: date })),
  wrap((req) => people.requestChange(who(req), req.body)));
router.post('/team-change/:id/cancel', requireModule(T), wrap(async (req) => { await people.cancelChange(who(req), id(req.params['id'])); return { ok: true }; }));
router.post('/team-change/:id/decide', requireModule(T), validate(decision), wrap(async (req) => { await people.decideChange(who(req), id(req.params['id']), req.body.approve, req.body.note ?? null); return { ok: true }; }));

// ── Org chart ──
router.get('/org-chart', requireModule('hub_hrms_org_chart'), wrap(() => people.orgChart()));

// ── Reports (HR) ──
router.get('/reports', requireModule('hub_hrms_reports'), wrap((req) => rep.report({
  from: date.parse(req.query['from']), to: date.parse(req.query['to']), departmentId: req.query['departmentId'] ? id(req.query['departmentId']) : null,
})));

// People list for HR pickers (apply on behalf, involuntary exit, start probation)
router.get('/people', wrap(async (req) => {
  const v = who(req);
  const hr = (await Promise.all([L, X, P, O, DE].map((m) => isHr(v, m)))).some(Boolean);
  if (!hr) throw AppError.forbidden('Only HR can list people');
  const list = await onb.list();
  return list.people.map((p) => ({ userId: p.userId, name: p.name, employeeId: p.employeeId, department: p.department, joinedOn: p.joinedOn }));
}));

export default router;
