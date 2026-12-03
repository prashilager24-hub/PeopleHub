/**
 * People Hub → PMS → Target & Goals (and the PMS Dashboard): the Performance Report figures for whoever the viewer may
 * see, plus adding entries and the managers' yearly PMS weight shift (Model X, modules/pms/pmsScore.ts).
 *
 *  - Employee: only their own data. Adds their own target entries (saved like Daily Activity → UserWorkData).
 *  - EL / FL / manager: themselves and their team by the Hierarchy (access/hierarchy.ts hierarchyTeamOf). Set the Goal /
 *    Target weightage of a teammate per quarter (Weightage tab; standard 60 / 40, PmsQuarterWeight, migration 058).
 *  - Goal entries are added by Admins only (role 1 / Super Admin), for anyone.
 *  - Admin / Super Admin (role 1): everyone.
 * Goal entries go to UserGoalData, as Daily Activity saves them. Weightage is kept in PmsQuarterWeight (migration 058).
 * Entries can also be added in bulk (rows read from the Excel template in the browser), and carry supporting documents
 * (PmsEntryDocument, migration 048; see entryDocuments.ts).
 */
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { refreshDailyEfficiency } from '../../jobs/efficiencyCalculation';
import { authenticate } from '../../middlewares/auth';
import { validate } from '../../middlewares/validate';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import { hierarchyTeamOf, teamOrCompany } from '../access/hierarchy';
import { can } from '../access/access.service';
import { requireModule } from '../../middlewares/permission';
import { bulkCreateUserWorkData, bulkUpsertUserGoalData } from '../form/form.service';
import { performanceReport, performanceReportOptions } from './performanceReport.service';
import {
  DOC_EXTS, DOC_MAX_FILES, DOC_MAX_MB, deleteDocument, documentCounts, documentPath, entryOwner, getDocument, listDocuments, saveDocuments,
  type EntryType,
} from './entryDocuments';

type DbRow = mysql.RowDataPacket;
const router = Router();
router.use(authenticate);

// Access Management: PMS → Target & Goals (hub_taskly_goals) and Dashboard → PMS Dashboard (hub_dashboard_pms)
const GOALS = 'hub_taskly_goals', DASH = 'hub_dashboard_pms', WEIGHT = 'hub_taskly_weightage';
const eitherPage = (req: Request, _res: Response, next: NextFunction) => {
  const userId = Number(req.user?.sub);
  Promise.all([can(userId, GOALS), can(userId, DASH)])
    .then(([a, b]) => (a || b ? next() : next(AppError.forbidden('You do not have access to Target & Goals or the PMS Dashboard'))))
    .catch(next);
};


type Kind = 'admin' | 'lead' | 'employee';
interface Viewer { id: number; role: number; kind: Kind; team: 'all' | Set<number>; /** an Admin / Super Admin, also while looking at "Team" */ admin: boolean }
/** `scope: 'team'` is an Admin looking only at the people under them by the Hierarchy (the Manager view); anyone else ignores it */
async function viewerOf(req: { user?: { sub?: string | number; role?: number } }, scope?: unknown): Promise<Viewer> {
  const id = Number(req.user?.sub), role = Number(req.user?.role);
  // the team comes from the Hierarchy (Access Management → Hierarchy): the people this person assesses, and below them
  const team = await hierarchyTeamOf(id, role);
  if (team === 'all' && scope === 'team') return { id, role, team: await teamOrCompany(id), kind: 'lead', admin: true };
  return { id, role, team, kind: team === 'all' ? 'admin' : team.size ? 'lead' : 'employee', admin: team === 'all' };
}
/** null = everyone; otherwise the viewer and their team */
const scopeFor = (v: Viewer): Set<number> | null => (v.team === 'all' ? null : new Set([v.id, ...v.team]));
/** May set this person's weight shift: Admin anyone, a leader their team (never themselves) */
const manages = (v: Viewer, userId: number) => v.team === 'all' || v.team.has(userId);

/** Rebuild the day rows so a new target entry shows in the figures now, not at the 6 AM run */
function refreshDayRows() {
  refreshDailyEfficiency();
}

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-01-31');

// ── who is looking, and the filter lists ──
router.get('/context', eitherPage, async (req, res, next) => {
  try {
    const from = String(req.query['from'] ?? ''), to = String(req.query['to'] ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw AppError.badRequest('from and to must be dates like 2026-01-31');
    const v = await viewerOf(req, req.query['scope']);
    const options = await performanceReportOptions(from, to, scopeFor(v));
    sendSuccess(res, { viewer: { id: v.id, kind: v.kind, admin: v.admin }, options });
  } catch (e) { next(e); }
});

// ── the figures (the Performance Report's, plus the PMS score) ──
const ReportSchema = z.object({
  from: ymd, to: ymd,
  departmentId: z.coerce.number().int().nullish(),
  subDepartmentId: z.coerce.number().int().positive().nullish(),
  userId: z.coerce.number().int().positive().nullish(),
  grain: z.enum(['day', 'month', 'quarter', 'year']),
  excludeZero: z.boolean().default(false),
  scope: z.enum(['team']).nullish(),
  quarters: z.array(z.coerce.number().int().min(1).max(4)).nullish(),
}).refine((f) => f.from <= f.to, { message: 'The start date must be on or before the end date', path: ['to'] });

router.post('/report', eitherPage, validate(ReportSchema), async (req, res, next) => {
  try {
    const v = await viewerOf(req, req.body.scope);
    const scope = scopeFor(v);
    // an employee always sees only themselves
    const body = v.kind === 'employee' ? { ...req.body, userId: v.id, departmentId: null, subDepartmentId: null } : req.body;
    if (scope && body.userId && !scope.has(body.userId)) throw AppError.forbidden('You can see only your own and your team’s performance');
    const report = await performanceReport(body, scope);
    const ids = [...new Set([...report.people.map((p) => p.userId), ...(body.userId ? [body.userId] : [])])];
    const editable = ids.filter((id) => id !== v.id && manages(v, id));
    const docs = await documentCounts(report.targetTable.map((t) => Number(t.id)), report.goalTable.map((g) => Number(g.id)));
    sendSuccess(res, { ...report, editable, docs });
  } catch (e) { next(e); }
});

// ── Weightage: how much of the PMS score comes from Goal % and from Target % (the two add up to 100), per person and quarter ──
const STD_GOAL_WEIGHT = 60;
const quarterRange = (year: number, quarter: number) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return { from: `${year}-${pad(quarter * 3 - 2)}-01`, to: `${year}-${pad(quarter * 3)}-${pad(new Date(year, quarter * 3, 0).getDate())}` };
};
const started = (year: number, quarter: number) => quarterRange(year, quarter).from <= today();
/** A quarter's weightage can be changed from its first day until 5 days after its last day; after that it is locked */
const BUFFER_DAYS = 5;
const MAX_MOVE = 5; // the Goal weight may be at most 5 points above or below the standard 60
const addDays = (ymd: string, n: number) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const openUntil = (year: number, quarter: number) => addDays(quarterRange(year, quarter).to, BUFFER_DAYS);
const isOpen = (year: number, quarter: number) => started(year, quarter) && today() <= openUntil(year, quarter);

/**
 * PMS Weightage is for Executive Leaders only: an EL sees themselves and their team and can change any of them (their own
 * too); a Super Admin sees everyone but cannot change anything; an Admin and every other type have no access.
 */
async function weightScope(req: { user?: { sub?: string | number; role?: number } }) {
  const v = await viewerOf(req);
  const [[r]] = await pool.query<DbRow[]>('SELECT r.UserType FROM Users u JOIN AMRole r ON r.RoleID = u.RoleID WHERE u.UserID = ?', [v.id]);
  const type = String(r?.['UserType'] ?? '');
  if (type === 'SUPER_ADMIN') return { v, access: 'view' as const, ids: null as Set<number> | null };
  if (type === 'EL' && v.team !== 'all') return { v, access: 'edit' as const, ids: new Set<number>([v.id, ...v.team]) as Set<number> | null };
  throw AppError.forbidden('PMS Weightage is for Executive Leaders (a Super Admin can view it)');
}

router.get('/weightage/context', requireModule(WEIGHT), async (req, res, next) => {
  try { const { v, access } = await weightScope(req); sendSuccess(res, { viewer: { id: v.id, access } }); } catch (e) { next(e); }
});

/** The people of a view with their figures for the quarter, their weightage and whether the viewer may change it */
router.post('/weightage', requireModule(WEIGHT), validate(z.object({
  year: z.coerce.number().int().min(2020).max(2100), quarter: z.coerce.number().int().min(1).max(4), view: z.enum(['mine', 'team', 'company']).default('mine'),
})), async (req, res, next) => {
  try {
    const { year, quarter } = req.body as { year: number; quarter: number };
    const { v, access, ids } = await weightScope(req);
    const { from, to } = quarterRange(year, quarter);
    const [report, [users], [saved]] = await Promise.all([
      performanceReport({ from, to, grain: 'quarter', excludeZero: false, userId: null }, ids ?? null),
      pool.query<DbRow[]>(
        `SELECT u.UserID, u.UserName, GROUP_CONCAT(DISTINCT d.DepartmentName ORDER BY d.DepartmentName SEPARATOR ', ') AS Subs
         FROM Users u LEFT JOIN DepartmentUser du ON du.UserID = u.UserID
         LEFT JOIN Department d ON d.DepartmentID = du.DepartmentID AND d.IsDepartmentArchived = 0
         WHERE u.IsUserArchived = 0 AND u.UserStatus = 1 ${ids ? 'AND u.UserID IN (?)' : ''}
         GROUP BY u.UserID, u.UserName ORDER BY u.UserName`, ids ? [[...ids].length ? [...ids] : [0]] : []),
      pool.query<DbRow[]>(
        `SELECT w.UserID, w.GoalWeight, w.Justification, w.SetAt, s.UserName AS SetByName FROM PmsQuarterWeight w LEFT JOIN Users s ON s.UserID = w.SetBy
         WHERE w.PeriodYear = ? AND w.Quarter = ?`, [year, quarter]),
    ]);
    const fig = new Map(report.people.map((p) => [p.userId, p.pms]));
    const mine = new Map(saved.map((r) => [Number(r['UserID']), r]));
    const people = users.map((u) => {
      const id = Number(u['UserID']), f = fig.get(id), w = mine.get(id);
      return {
        userId: id, name: String(u['UserName']), subDepartment: u['Subs'] ? String(u['Subs']) : '',
        goalPct: f?.goalPct ?? null, targetPct: f?.targetPct ?? null, score: f?.score ?? null,
        goalWeight: w ? Number(w['GoalWeight']) : STD_GOAL_WEIGHT, custom: !!w, justification: w?.['Justification'] ?? null, setBy: w?.['SetByName'] ?? null, setAt: w?.['SetAt'] ?? null,
        editable: access === 'edit' && (id === v.id || manages(v, id)) && isOpen(year, quarter),
      };
    });
    sendSuccess(res, {
      year, quarter, standard: STD_GOAL_WEIGHT, started: started(year, quarter), open: isOpen(year, quarter), openUntil: openUntil(year, quarter), maxMove: MAX_MOVE,
      cards: { goalPct: report.pms.goalPct, targetPct: report.pms.targetPct, score: report.pms.score, people: report.pms.people },
      people,
    });
  } catch (e) { next(e); }
});

/** Each person's figures for the whole year so far (Q1 to the last quarter that started), worked out like the PMS Dashboard does */
router.post('/weightage/year', requireModule(WEIGHT), validate(z.object({
  year: z.coerce.number().int().min(2020).max(2100), view: z.enum(['mine', 'team', 'company']).default('mine'),
})), async (req, res, next) => {
  try {
    const { year } = req.body as { year: number };
    const { ids } = await weightScope(req);
    const last = [4, 3, 2, 1].find((q) => started(year, q));
    if (!last) { sendSuccess(res, { year, people: [] }); return; }
    const report = await performanceReport({ from: `${year}-01-01`, to: quarterRange(year, last).to, grain: 'quarter', excludeZero: false, userId: null }, ids ?? null);
    sendSuccess(res, { year, people: report.people.map((p) => ({ userId: p.userId, goalPct: p.pms.goalPct, targetPct: p.pms.targetPct, score: p.pms.score })) });
  } catch (e) { next(e); }
});

/** Set (or, at the standard 60 / 40, clear) one person's weightage for one quarter. Target % = 100 − Goal %. */
router.put('/weightage/:userId/:year/:quarter', requireModule(WEIGHT), validate(z.object({
  goalWeight: z.coerce.number().min(0).max(100), justification: z.string().trim().max(500).nullish(),
})), async (req, res, next) => {
  try {
    const { v, access } = await weightScope(req);
    const userId = Number(req.params['userId']), year = Number(req.params['year']), quarter = Number(req.params['quarter']);
    if (!Number.isInteger(userId) || userId <= 0 || !Number.isInteger(year) || year < 2020 || year > 2100 || !Number.isInteger(quarter) || quarter < 1 || quarter > 4) throw AppError.badRequest('Pick a person and a quarter');
    if (access !== 'edit' || (userId !== v.id && !manages(v, userId))) throw AppError.forbidden('Only an Executive Leader can set the weightage of themselves and their team');
    if (!started(year, quarter)) throw AppError.badRequest('This quarter has not started yet');
    if (!isOpen(year, quarter)) throw AppError.badRequest(`Q${quarter} ${year} is locked: its weightage could be changed until ${openUntil(year, quarter)}, 5 days after the quarter ended`);
    const goal = Math.round(Number(req.body.goalWeight) * 100) / 100;
    if (Math.abs(goal - STD_GOAL_WEIGHT) > MAX_MOVE + 1e-9) throw AppError.badRequest(`The Goal weight can be ${STD_GOAL_WEIGHT - MAX_MOVE}% to ${STD_GOAL_WEIGHT + MAX_MOVE}% (up to ${MAX_MOVE} points either side of ${STD_GOAL_WEIGHT}%); the rest goes to Target`);
    if (Math.abs(goal - STD_GOAL_WEIGHT) < 0.005) {
      await pool.query('DELETE FROM PmsQuarterWeight WHERE UserID = ? AND PeriodYear = ? AND Quarter = ?', [userId, year, quarter]);
    } else {
      await pool.query(
        `INSERT INTO PmsQuarterWeight (UserID, PeriodYear, Quarter, GoalWeight, Justification, SetBy) VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE GoalWeight = VALUES(GoalWeight), Justification = VALUES(Justification), SetBy = VALUES(SetBy)`,
        [userId, year, quarter, goal, req.body.justification ?? null, v.id]);
    }
    sendSuccess(res, { userId, year, quarter, goalWeight: goal, targetWeight: Math.round((100 - goal) * 100) / 100 });
  } catch (e) { next(e); }
});

// ── lists for the Add forms: the viewer's own targets and goals (everyone adds their own, Admins too) ──
const PERIODS = ['DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'ANNUALLY'] as const;
const period = z.enum(PERIODS);
router.get('/add-options', requireModule(GOALS), async (req, res, next) => {
  try {
    const v = await viewerOf(req);
    const own = (table: 'DepartmentTarget' | 'DepartmentGoal', id: string, name: string) => pool.query<DbRow[]>(
      `SELECT t.${id}, t.${name}, t.Unit, t.Frequency, t.DepartmentID, d.DepartmentName
       FROM ${table} t JOIN DepartmentUser du ON du.DepartmentID = t.DepartmentID AND du.UserID = ?
       JOIN Department d ON d.DepartmentID = t.DepartmentID
       WHERE t.IsActive = 1 AND d.IsDepartmentArchived = 0 ${table === 'DepartmentGoal' ? 'AND t.DepartmentID <> 18' : ''} ORDER BY d.DepartmentName, t.${name}`, [v.id]);
    const [[targets], [goals]] = await Promise.all([own('DepartmentTarget', 'TargetID', 'TargetName'), own('DepartmentGoal', 'GoalID', 'GoalName')]);
    const [[me]] = await pool.query<DbRow[]>('SELECT UserName, EmployeeID FROM Users WHERE UserID = ?', [v.id]);
    const subs = [...new Set([...targets, ...goals].map((r) => Number(r['DepartmentID'])))];
    const item = (idKey: string, nameKey: string) => (r: DbRow) => ({
      id: Number(r[idKey]), name: String(r[nameKey]), unit: r['Unit'] == null || r['Unit'] === '' ? null : Number(r['Unit']),
      frequency: r['Frequency'] ?? null, subDepartmentId: Number(r['DepartmentID']), subDepartment: String(r['DepartmentName']),
    });
    sendSuccess(res, { canAddGoal: true, empId: me?.['EmployeeID'] ? String(me['EmployeeID']) : null, periods: PERIODS, targets: targets.map(item('TargetID', 'TargetName')), people: [{ id: v.id, name: String(me?.['UserName'] ?? ''), subDepartmentIds: subs }], goals: goals.map(item('GoalID', 'GoalName')) });
  } catch (e) { next(e); }
});

const num = z.coerce.number().min(0).max(1e9);
const remarkText = z.string().max(2000).nullish();
// ── everyone adds their own target entry; the entry is dated today, the period says what the figure covers ──
router.post('/target', requireModule(GOALS, 'create'), validate(z.object({ targetId: z.coerce.number().int().positive(), period, expected: num, achieved: num, remarks: remarkText })), async (req, res, next) => {
  try {
    const v = await viewerOf(req);
    const b = req.body as { targetId: number; period: string; expected: number; achieved: number; remarks?: string | null };
    const [rows] = await pool.query<DbRow[]>(
      `SELECT t.DepartmentID FROM DepartmentTarget t JOIN DepartmentUser du ON du.DepartmentID = t.DepartmentID AND du.UserID = ?
       WHERE t.TargetID = ? AND t.IsActive = 1 LIMIT 1`, [v.id, b.targetId]);
    if (!rows.length) throw AppError.badRequest('This target is not one of your sub department’s active targets');
    const [saved] = await bulkCreateUserWorkData([{
      taskID: 0, targetID: b.targetId, userID: v.id, workDate: today(), departmentID: Number(rows[0]!['DepartmentID']),
      units: b.expected, achivedUnits: b.achieved, isForTarget: true, remarks: b.remarks?.trim() || null, entryPeriod: b.period,
      totalTimePerSetup: 0, timeTakenToWork: 0,
    }]);
    refreshDayRows();
    sendSuccess(res, { ...(saved ?? {}), id: saved ? Number((saved as { dailyTaskLogID?: unknown }).dailyTaskLogID) : null }, 201);
  } catch (e) { next(e); }
});

// ── everyone adds their own goal entry too (the same goal and period on the same day replaces the earlier value) ──
router.post('/goal', requireModule(GOALS, 'create'), validate(z.object({ goalId: z.coerce.number().int().positive(), period, expected: num, achieved: num, comment: remarkText })), async (req, res, next) => {
  try {
    const v = await viewerOf(req);
    const b = req.body as { goalId: number; period: string; expected: number; achieved: number; comment?: string | null };
    const [rows] = await pool.query<DbRow[]>(
      `SELECT g.DepartmentID FROM DepartmentGoal g JOIN DepartmentUser du ON du.DepartmentID = g.DepartmentID AND du.UserID = ?
       WHERE g.GoalID = ? AND g.IsActive = 1 LIMIT 1`, [v.id, b.goalId]);
    if (!rows.length) throw AppError.badRequest('This goal is not an active goal of your sub department');
    const dept = Number(rows[0]!['DepartmentID']);
    if (dept === 18) throw AppError.badRequest('Goals of this sub department are logged elsewhere and cannot be added here');
    const day = today();
    await bulkUpsertUserGoalData([{ userID: v.id, goalID: b.goalId, departmentID: dept, workDate: day, fixedGoal: b.expected, achievedGoal: b.achieved, comment: b.comment?.trim() || null, entryPeriod: b.period }]);
    const [ids] = await pool.query<DbRow[]>(
      'SELECT UserGoalDataID FROM UserGoalData WHERE WorkDate = ? AND UserID = ? AND GoalID = ? AND GoalType IS NULL AND EntryPeriod = ? LIMIT 1', [day, v.id, b.goalId, b.period]);
    refreshDayRows();
    sendSuccess(res, { saved: true, id: ids.length ? Number(ids[0]!['UserGoalDataID']) : null }, 201);
  } catch (e) { next(e); }
});

// ── bulk upload: rows read from the Excel template in the browser. Every row is checked first; if any row is wrong,
// nothing is saved and the wrong rows are listed (row = the Excel row number) ──
const BULK_MAX = 1000;
type RowError = { row: number; message: string };
/** the signed-in person's Employee ID (null when none is set) */
async function ownEmpId(userId: number) { const [[u]] = await pool.query<DbRow[]>('SELECT EmployeeID FROM Users WHERE UserID = ?', [userId]); return u?.['EmployeeID'] ? String(u['EmployeeID']).trim() : null; }
/** a row's Emp ID must be the signed-in person's own (checked only when they have one) */
const checkEmpId = (given: string | null | undefined, own: string | null) => (own && (given ?? '').trim().toLowerCase() !== own.toLowerCase() ? `Emp ID ${given ? `"${given}"` : 'is missing'}: entries are saved for you, your Emp ID is ${own}` : null);
/** the Expected value must be the one Department Management stores for the target / goal, when it stores one */
const checkExpected = (given: number, stored: number | null, what: string) => (stored != null && Math.abs(given - stored) > 1e-9 ? `Expected ${given} does not match this ${what}'s Expected ${stored} in Department Management` : null);
const bulkFail = (res: Response, errors: RowError[]) =>
  res.status(400).json({ success: false, message: `${errors.length} row${errors.length === 1 ? '' : 's'} need fixing. Nothing was saved.`, errors: errors.slice(0, 200) });
function today() { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }

const empIdText = z.string().trim().max(40).nullish();
const BulkTargetRow = z.object({ row: z.number().int(), empId: empIdText, targetId: z.coerce.number().int().positive(), period, expected: num, achieved: num, remarks: remarkText });
router.post('/target/bulk', requireModule(GOALS, 'create'), validate(z.object({ rows: z.array(BulkTargetRow).min(1).max(BULK_MAX) })), async (req, res, next) => {
  try {
    const v = await viewerOf(req);
    const rows = req.body.rows as z.infer<typeof BulkTargetRow>[];
    const [mine] = await pool.query<DbRow[]>(
      `SELECT t.TargetID, t.DepartmentID, t.Unit, t.TargetName FROM DepartmentTarget t JOIN DepartmentUser du ON du.DepartmentID = t.DepartmentID AND du.UserID = ?
       WHERE t.IsActive = 1`, [v.id]);
    const deptOf = new Map(mine.map((r) => [Number(r['TargetID']), Number(r['DepartmentID'])]));
    const unitOf = new Map(mine.map((r) => [Number(r['TargetID']), r['Unit'] == null || r['Unit'] === '' ? null : Number(r['Unit'])]));
    const empId = await ownEmpId(v.id);
    const errors: RowError[] = [];
    for (const r of rows) {
      const bad = checkEmpId(r.empId, empId);
      if (bad) errors.push({ row: r.row, message: bad });
      else if (!deptOf.has(r.targetId)) errors.push({ row: r.row, message: `Target ID ${r.targetId} is not one of your sub department's active targets` });
      else { const m = checkExpected(r.expected, unitOf.get(r.targetId) ?? null, 'target'); if (m) errors.push({ row: r.row, message: m }); }
    }
    if (errors.length) { bulkFail(res, errors); return; }
    const saved = await bulkCreateUserWorkData(rows.map((r) => ({
      taskID: 0, targetID: r.targetId, userID: v.id, workDate: today(), departmentID: deptOf.get(r.targetId)!,
      units: r.expected, achivedUnits: r.achieved, isForTarget: true, remarks: r.remarks?.trim() || null, entryPeriod: r.period,
      totalTimePerSetup: 0, timeTakenToWork: 0,
    })));
    refreshDayRows();
    sendSuccess(res, { saved: saved.length }, 201);
  } catch (e) { next(e); }
});

const BulkGoalRow = z.object({ row: z.number().int(), empId: empIdText, goalId: z.coerce.number().int().positive(), period, expected: num, achieved: num, comment: remarkText });
router.post('/goal/bulk', requireModule(GOALS, 'create'), validate(z.object({ rows: z.array(BulkGoalRow).min(1).max(BULK_MAX) })), async (req, res, next) => {
  try {
    const v = await viewerOf(req);
    const rows = req.body.rows as z.infer<typeof BulkGoalRow>[];
    const [mine] = await pool.query<DbRow[]>(
      `SELECT g.GoalID, g.DepartmentID, g.Unit FROM DepartmentGoal g JOIN DepartmentUser du ON du.DepartmentID = g.DepartmentID AND du.UserID = ?
       WHERE g.IsActive = 1`, [v.id]);
    const deptOf = new Map(mine.map((r) => [Number(r['GoalID']), Number(r['DepartmentID'])]));
    const unitOf = new Map(mine.map((r) => [Number(r['GoalID']), r['Unit'] == null || r['Unit'] === '' ? null : Number(r['Unit'])]));
    const empId = await ownEmpId(v.id);
    const errors: RowError[] = [];
    for (const r of rows) {
      const dept = deptOf.get(r.goalId);
      const badId = checkEmpId(r.empId, empId), badExp = dept == null ? null : checkExpected(r.expected, unitOf.get(r.goalId) ?? null, 'goal');
      if (badId) errors.push({ row: r.row, message: badId });
      else if (badExp) errors.push({ row: r.row, message: badExp });
      else if (dept == null) errors.push({ row: r.row, message: `Goal ID ${r.goalId} is not an active goal of your sub department` });
      else if (dept === 18) errors.push({ row: r.row, message: 'Goals of this sub department are logged elsewhere and cannot be added here' });
    }
    if (errors.length) { bulkFail(res, errors); return; }
    await bulkUpsertUserGoalData(rows.map((r) => ({ userID: v.id, goalID: r.goalId, departmentID: deptOf.get(r.goalId)!, workDate: today(), fixedGoal: r.expected, achievedGoal: r.achieved, comment: r.comment?.trim() || null, entryPeriod: r.period })));
    refreshDayRows();
    sendSuccess(res, { saved: rows.length }, 201);
  } catch (e) { next(e); }
});

// ── supporting documents of an entry (PDF / Word / Excel / images / videos) ──
const docUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: DOC_MAX_MB * 1024 * 1024, files: DOC_MAX_FILES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (DOC_EXTS.includes(ext)) cb(null, true);
    else cb(new Error(`"${ext || file.originalname}" files are not accepted. Use PDF, Word, Excel, an image or a video.`));
  },
});
const takeFiles = (req: Request, res: Response, next: NextFunction) => {
  docUpload.array('files', DOC_MAX_FILES)(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const msg = err.code === 'LIMIT_FILE_SIZE' ? `A file is too large. Each file can be up to ${DOC_MAX_MB} MB.` : err.code === 'LIMIT_FILE_COUNT' ? `Up to ${DOC_MAX_FILES} files at a time.` : err.message;
      next(AppError.badRequest(msg)); return;
    }
    if (err) { next(AppError.badRequest((err as Error).message)); return; }
    next();
  });
};
const entryType = (x: unknown): EntryType => { const t = String(x ?? '').toUpperCase(); if (t !== 'TARGET' && t !== 'GOAL') throw AppError.badRequest('type must be TARGET or GOAL'); return t; };
const idOf = (x: unknown) => { const id = Number(x); if (!Number.isInteger(id) || id <= 0) throw AppError.badRequest('Pick an entry'); return id; };
/** may see an entry's documents: its owner, their leaders (the Hierarchy), Admins */
const maySee = (v: Viewer, owner: number) => owner === v.id || v.team === 'all' || v.team.has(owner);

router.get('/documents', eitherPage, async (req, res, next) => {
  try {
    const v = await viewerOf(req);
    const type = entryType(req.query['type']), entryId = idOf(req.query['entryId']);
    const owner = await entryOwner(type, entryId);
    if (owner == null) throw AppError.notFound('This entry no longer exists');
    if (!maySee(v, owner)) throw AppError.forbidden('You can see only your own and your team’s documents');
    const docs = await listDocuments(type, entryId);
    sendSuccess(res, { canUpload: owner === v.id || manages(v, owner), docs: docs.map((d) => ({ ...d, canDelete: d.uploadedById === v.id || v.kind === 'admin' })) });
  } catch (e) { next(e); }
});

router.post('/documents', requireModule(GOALS), takeFiles, async (req, res, next) => {
  try {
    const v = await viewerOf(req);
    const type = entryType(req.body?.type), entryId = idOf(req.body?.entryId);
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (!files.length) throw AppError.badRequest('Choose at least one file');
    const owner = await entryOwner(type, entryId);
    if (owner == null) throw AppError.notFound('This entry no longer exists');
    if (owner !== v.id && !manages(v, owner)) throw AppError.forbidden('You can attach documents only to your own or your team’s entries');
    await saveDocuments(type, entryId, owner, v.id, files);
    sendSuccess(res, { saved: files.length }, 201);
  } catch (e) { next(e); }
});

router.get('/documents/:id/file', eitherPage, async (req, res, next) => {
  try {
    const v = await viewerOf(req);
    const doc = await getDocument(idOf(req.params['id']));
    if (!doc) throw AppError.notFound('Document not found');
    if (!maySee(v, doc.userId)) throw AppError.forbidden('You can see only your own and your team’s documents');
    const file = documentPath(doc.storedName);
    if (!file || !fs.existsSync(file)) throw AppError.notFound('The file is missing on the server');
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    fs.createReadStream(file).on('error', next).pipe(res);
  } catch (e) { next(e); }
});

router.delete('/documents/:id', requireModule(GOALS), async (req, res, next) => {
  try {
    const v = await viewerOf(req);
    const doc = await getDocument(idOf(req.params['id']));
    if (!doc) throw AppError.notFound('Document not found');
    if (doc.uploadedById !== v.id && v.kind !== 'admin') throw AppError.forbidden('Only the person who uploaded it, or an Admin, can remove a document');
    await deleteDocument(doc.id, doc.storedName);
    sendSuccess(res, { deleted: doc.id });
  } catch (e) { next(e); }
});

export default router;
