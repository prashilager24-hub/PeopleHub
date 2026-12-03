/**
 * PMS → EPA Review (table EpaReview, migration 049).
 * Per person and quarter: Avg Goal %, Avg Target % and PMS Score (worked out from Target & Goals exactly like the PMS
 * Dashboard), plus the employee's self comments / biggest achievement / biggest failure, the manager's feedback and
 * HR's feedback.
 * Who:
 *  - everyone: their own EPA; writes their own self comments.
 *  - a leader (Access Management → Hierarchy): their team, and writes the Manager feedback.
 *  - HR (Admin / Super Admin, or a role with "update" on EPA Review in Access Management): everyone, and writes the
 *    HR feedback.
 */
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import { can } from '../access/access.service';
import { hierarchyTeamOf } from '../access/hierarchy';
import { performanceReport } from '../reports/performanceReport.service';

type DbRow = mysql.RowDataPacket;
export const EPA_PAGE = 'hub_taskly_epa_review';

export interface Viewer { id: number; role: number; team: 'all' | Set<number>; hr: boolean }
export async function viewerOf(req: { user?: { sub?: string | number; role?: number } }): Promise<Viewer> {
  const id = Number(req.user?.sub), role = Number(req.user?.role);
  const [team, upd] = await Promise.all([hierarchyTeamOf(id, role), role === 1 ? Promise.resolve(true) : can(id, EPA_PAGE, 'update')]);
  return { id, role, team, hr: role === 1 || team === 'all' || upd };
}
const leads = (v: Viewer, userId: number) => v.team !== 'all' && v.team.has(userId);
const maySee = (v: Viewer, userId: number) => userId === v.id || v.hr || leads(v, userId);

/** Who the viewer can open in "Team EPA Review": HR everyone, a leader their team (never themselves) */
export async function teamList(v: Viewer) {
  if (!v.hr && (v.team === 'all' || !v.team.size)) return [];
  const ids = v.hr ? null : [...(v.team as Set<number>)];
  const [rows] = await pool.query<DbRow[]>(
    `SELECT u.UserID, u.UserName, GROUP_CONCAT(DISTINCT d.DepartmentName ORDER BY d.DepartmentName SEPARATOR ', ') AS Subs
     FROM Users u
     LEFT JOIN DepartmentUser du ON du.UserID = u.UserID
     LEFT JOIN Department d ON d.DepartmentID = du.DepartmentID AND d.IsDepartmentArchived = 0
     WHERE u.IsUserArchived = 0 AND u.UserStatus = 1 AND u.UserID <> ? ${ids ? 'AND u.UserID IN (?)' : ''}
     GROUP BY u.UserID, u.UserName ORDER BY u.UserName`, ids ? [v.id, ids] : [v.id]);
  return rows.map((r) => ({ id: Number(r['UserID']), name: String(r['UserName']), subDepartment: r['Subs'] ? String(r['Subs']) : '' }));
}

/**
 * Team EPA Review for one quarter: every person the viewer can open, with their figures, what they wrote, and whether
 * the Self review, the Manager feedback and the HR feedback are done. One report for the whole team, not one per person.
 */
export async function teamQuarter(v: Viewer, year: number, quarter: number) {
  const people = await teamList(v);
  if (!people.length || !quartersOf(year).includes(quarter)) return [];
  const ids = people.map((p) => p.id);
  const pad = (n: number) => String(n).padStart(2, '0');
  const from = `${year}-${pad(quarter * 3 - 2)}-01`, to = `${year}-${pad(quarter * 3)}-${pad(new Date(year, quarter * 3, 0).getDate())}`;
  const [report, [saved]] = await Promise.all([
    performanceReport({ from, to, grain: 'quarter', excludeZero: false }, v.hr ? null : new Set(ids)),
    pool.query<DbRow[]>(
      `SELECT e.*, m.UserName AS ManagerName, h.UserName AS HrName FROM EpaReview e
       LEFT JOIN Users m ON m.UserID = e.ManagerBy LEFT JOIN Users h ON h.UserID = e.HrBy
       WHERE e.PeriodYear = ? AND e.Quarter = ? AND e.UserID IN (?)`, [year, quarter, ids]),
  ]);
  const fig = new Map(report.people.map((p) => [p.userId, p.pms]));
  const mine = new Map(saved.map((r) => [Number(r['UserID']), r]));
  const text = (r: DbRow | undefined, k: string) => (r?.[k] == null ? '' : String(r[k]).trim());
  return people.map((p) => {
    const f = fig.get(p.id), r = mine.get(p.id);
    const row = {
      ...p, year, quarter,
      goalPct: f?.goalPct ?? null, targetPct: f?.targetPct ?? null, score: f?.score ?? null,
      selfComments: text(r, 'SelfComments'), biggestAchievement: text(r, 'BiggestAchievement'), biggestFailure: text(r, 'BiggestFailure'),
      managerFeedback: text(r, 'ManagerFeedback'), hrFeedback: text(r, 'HrFeedback'),
    };
    return {
      ...row,
      done: { self: !!(row.selfComments && row.biggestAchievement && row.biggestFailure), manager: !!row.managerFeedback, hr: !!row.hrFeedback },
      can: { manager: leads(v, p.id), hr: v.hr },
    };
  });
}

/** Quarters of a year that have started (the current year stops at the current quarter) */
function quartersOf(year: number): number[] {
  const now = new Date(), y = now.getFullYear(), q = Math.ceil((now.getMonth() + 1) / 3);
  if (year > y) return [];
  return [1, 2, 3, 4].filter((x) => year < y || x <= q);
}

/**
 * EPA rows for the given quarters of one person, in the order given: the PMS figures and what was written.
 * Also used by Appraisal and Variable Pay ("Goals and targets by quarter"), which check access themselves.
 */
export async function epaRows(userId: number, list: { year: number; quarter: number }[]) {
  const years = [...new Set(list.map((x) => x.year))];
  const fig = new Map<string, { goalPct: number | null; targetPct: number | null; score: number | null }>();
  for (const y of years) {
    const report = await performanceReport({ from: `${y}-01-01`, to: `${y}-12-31`, grain: 'quarter', userId, excludeZero: false }, null);
    for (const c of report.pms.charts) fig.set(c.period, c);
  }
  const [rows] = years.length ? await pool.query<DbRow[]>(
    `SELECT e.*, m.UserName AS ManagerName, h.UserName AS HrName FROM EpaReview e
     LEFT JOIN Users m ON m.UserID = e.ManagerBy LEFT JOIN Users h ON h.UserID = e.HrBy
     WHERE e.UserID = ? AND e.PeriodYear IN (?)`, [userId, years]) : [[] as DbRow[]];
  const saved = new Map(rows.map((r) => [`${r['PeriodYear']}-Q${r['Quarter']}`, r]));
  const text = (r: DbRow | undefined, k: string) => (r?.[k] == null ? '' : String(r[k]));
  return list.map(({ year, quarter: q }) => {
    const f = fig.get(`${year}-Q${q}`), r = saved.get(`${year}-Q${q}`);
    return {
      year, quarter: q, label: `Q${q} ${year}`,
      goalPct: f?.goalPct ?? null, targetPct: f?.targetPct ?? null, score: f?.score ?? null,
      selfComments: text(r, 'SelfComments'), biggestAchievement: text(r, 'BiggestAchievement'), biggestFailure: text(r, 'BiggestFailure'), selfUpdatedAt: r?.['SelfUpdatedAt'] ?? null,
      managerFeedback: text(r, 'ManagerFeedback'), managerBy: r?.['ManagerName'] ?? null, managerAt: r?.['ManagerAt'] ?? null,
      hrFeedback: text(r, 'HrFeedback'), hrBy: r?.['HrName'] ?? null, hrAt: r?.['HrAt'] ?? null,
    };
  });
}
/**
 * The total of several quarters, worked out the way the PMS Dashboard does it: one PMS Score from the Goal % and Target %
 * of the whole period (and the average of the quarters' weights) - never an average of the quarters' scores.
 */
export async function epaTotal(userId: number, list: { year: number; quarter: number }[]) {
  if (!list.length) return null;
  const key = (x: { year: number; quarter: number }) => x.year * 10 + x.quarter;
  const sorted = [...list].sort((a, b) => key(a) - key(b));
  const first = sorted[0], last = sorted[sorted.length - 1];
  const from = `${first.year}-${String((first.quarter - 1) * 3 + 1).padStart(2, '0')}-01`;
  const endMonth = last.quarter * 3;
  const to = `${last.year}-${String(endMonth).padStart(2, '0')}-${endMonth === 6 || endMonth === 9 ? '30' : '31'}`;
  const report = await performanceReport({ from, to, grain: 'quarter', userId, excludeZero: false }, null);
  const { goalPct, targetPct, score } = report.pms;
  return { goalPct: goalPct ?? null, targetPct: targetPct ?? null, score: score ?? null };
}
/** "Q3" / 2026 → { year, quarter } (appraisal and variable pay slots) */
export const slotQuarter = (s: { quarter: string; year: number }) => ({ year: s.year, quarter: Number(String(s.quarter).replace(/\D/g, '')) });

/** A person's EPA for a year: one row per quarter, newest first, with what the viewer may change */
export async function personYear(v: Viewer, userId: number, year: number) {
  if (!maySee(v, userId)) throw AppError.forbidden('You can see only your own and your team’s EPA reviews');
  const [[person]] = await pool.query<DbRow[]>('SELECT UserID, UserName FROM Users WHERE UserID = ? LIMIT 1', [userId]);
  if (!person) throw AppError.notFound('This person was not found');
  const quarters = await epaRows(userId, [...quartersOf(year)].reverse().map((quarter) => ({ year, quarter })));
  return {
    person: { id: userId, name: String(person['UserName']) },
    year, quarters,
    can: { self: userId === v.id, manager: userId !== v.id && leads(v, userId), hr: userId !== v.id && v.hr },
  };
}

function checkQuarter(year: number, quarter: number) {
  if (!quartersOf(year).includes(quarter)) throw AppError.badRequest('This quarter has not started yet');
}
const clean = (s: unknown) => { const t = String(s ?? '').trim(); return t ? t.slice(0, 5000) : null; };

export async function saveSelf(v: Viewer, userId: number, year: number, quarter: number, b: { selfComments?: string | null; biggestAchievement?: string | null; biggestFailure?: string | null }) {
  if (userId !== v.id) throw AppError.forbidden('Only the employee writes their own comments');
  checkQuarter(year, quarter);
  const [fig] = await epaRows(userId, [{ year, quarter }]);
  if (!fig || fig.goalPct == null || fig.targetPct == null || fig.score == null) throw AppError.badRequest('Your Goal %, Target % and PMS Score for this quarter are not ready yet, so it cannot be updated');
  await pool.query(
    `INSERT INTO EpaReview (UserID, PeriodYear, Quarter, SelfComments, BiggestAchievement, BiggestFailure, SelfUpdatedAt) VALUES (?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE SelfComments = VALUES(SelfComments), BiggestAchievement = VALUES(BiggestAchievement), BiggestFailure = VALUES(BiggestFailure), SelfUpdatedAt = NOW()`,
    [userId, year, quarter, clean(b.selfComments), clean(b.biggestAchievement), clean(b.biggestFailure)]);
}

export async function saveFeedback(v: Viewer, who: 'manager' | 'hr', userId: number, year: number, quarter: number, feedback: string | null | undefined) {
  if (userId === v.id) throw AppError.forbidden('You cannot give feedback on your own EPA');
  if (who === 'manager' && !leads(v, userId)) throw AppError.forbidden('Only this person’s manager can give manager feedback');
  if (who === 'hr' && !v.hr) throw AppError.forbidden('Only HR can give HR feedback');
  checkQuarter(year, quarter);
  const [col, by, at] = who === 'manager' ? ['ManagerFeedback', 'ManagerBy', 'ManagerAt'] : ['HrFeedback', 'HrBy', 'HrAt'];
  await pool.query(
    `INSERT INTO EpaReview (UserID, PeriodYear, Quarter, ${col}, ${by}, ${at}) VALUES (?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE ${col} = VALUES(${col}), ${by} = VALUES(${by}), ${at} = NOW()`,
    [userId, year, quarter, clean(feedback), v.id]);
}
