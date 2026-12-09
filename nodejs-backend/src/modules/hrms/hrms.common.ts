/** Shared pieces for People Hub → HRMS (see hrms.routes.ts) */
import type { NextFunction, Request, Response } from 'express';
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import { can } from '../access/access.service';
import { assessorsOf, hierarchyTeamOf } from '../access/hierarchy';

export type Row = mysql.RowDataPacket;
export interface Viewer { id: number; role: number }

export const who = (req: Request): Viewer => ({ id: Number(req.user?.sub), role: Number(req.user?.role) });
export const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => {
  fn(req, res).then((d) => sendSuccess(res, d)).catch(next);
};

/** HR on a page = update access on it (HR role, HR Operations, Admin) */
export const isHr = (v: Viewer, module: string) => (v.role === 1 ? Promise.resolve(true) : can(v.id, module, 'update'));
export async function assertHr(v: Viewer, module: string, what = 'Only HR can do this') {
  if (!(await isHr(v, module))) throw AppError.forbidden(what);
}

/** The person's accessor 1 (their manager by the Access Management hierarchy); approves leave, regularization and resignation */
export async function approverOf(userId: number): Promise<{ userId: number; name: string } | null> {
  try {
    const a = await assessorsOf(userId);
    return a.accessor1 ? { userId: a.accessor1.userId, name: a.accessor1.name } : null;
  } catch { return null; }
}

/** People whose requests this viewer may see as a manager (the hierarchy team), or 'all' */
export const teamOf = (v: Viewer) => hierarchyTeamOf(v.id, v.role);

// ── Dates (all as YYYY-MM-DD strings, no time zones) ──
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => iso(new Date());
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y!, m! - 1, d!); };
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000);
/** A DATE column as YYYY-MM-DD (mysql2 gives a local-midnight Date) */
export const ymd = (v: unknown): string | null => (v == null ? null : v instanceof Date ? iso(v) : String(v).slice(0, 10));
export const isWeekend = (s: string) => { const g = parse(s).getDay(); return g === 0 || g === 6; };

/** Company holidays between two dates (optional ones flagged) */
export async function holidaysBetween(from: string, to: string, db: mysql.Pool | mysql.PoolConnection = pool) {
  const [rows] = await db.query<Row[]>('SELECT HolidayDate, Name, IsOptional FROM HrmsHoliday WHERE HolidayDate BETWEEN ? AND ? ORDER BY HolidayDate', [from, to]);
  return rows.map((r) => ({ date: ymd(r['HolidayDate'])!, name: String(r['Name']), optional: !!r['IsOptional'] }));
}

/** Working days in a range: no weekends, no (non-optional) company holidays */
export async function workingDays(from: string, to: string) {
  const off = new Set((await holidaysBetween(from, to)).filter((h) => !h.optional).map((h) => h.date));
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (!isWeekend(d) && !off.has(d)) out.push(d);
  return out;
}

export async function setting(key: string, fallback: number) {
  const [[r]] = await pool.execute<Row[]>('SELECT SettingValue FROM AppSetting WHERE SettingKey = ?', [key]);
  const n = Number(r?.['SettingValue']);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export async function personOf(userId: number) {
  const [[u]] = await pool.execute<Row[]>(
    `SELECT u.UserID, u.UserName, u.UserEmail, u.EmployeeID, u.Designation, u.DateOfJoining, u.RoleID, u.UserStatus, r.RoleName,
            (SELECT GROUP_CONCAT(d.DepartmentName ORDER BY d.DepartmentName SEPARATOR ', ') FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID WHERE du.UserID = u.UserID) AS departments
     FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID WHERE u.UserID = ?`, [userId]);
  if (!u) throw AppError.notFound('Person not found');
  return {
    userId: Number(u['UserID']), name: String(u['UserName']), email: String(u['UserEmail'] ?? ''), employeeId: u['EmployeeID'] ?? null,
    designation: u['Designation'] ?? null, joinedOn: ymd(u['DateOfJoining']), role: u['RoleName'] ?? null, department: u['departments'] ?? '', active: u['UserStatus'] === 1,
  };
}

/** Names for many user ids */
export async function namesOf(ids: (number | null | undefined)[]) {
  const list = [...new Set(ids.filter((x): x is number => !!x))];
  if (!list.length) return new Map<number, string>();
  const [rows] = await pool.query<Row[]>('SELECT UserID, UserName FROM Users WHERE UserID IN (?)', [list]);
  return new Map(rows.map((r) => [Number(r['UserID']), String(r['UserName'])]));
}

/** People who do HR work on a page: the HR role and HR Operations members (for notifications) */
export async function hrPeople(): Promise<number[]> {
  const [rows] = await pool.query<Row[]>(
    `SELECT DISTINCT u.UserID FROM Users u
       LEFT JOIN AMRole r ON r.RoleID = u.RoleID
       LEFT JOIN DepartmentUser du ON du.UserID = u.UserID LEFT JOIN Department d ON d.DepartmentID = du.DepartmentID
     WHERE u.UserStatus = 1 AND (r.RoleName = 'HR' OR d.DepartmentName = 'HR Operations')`);
  return rows.map((r) => Number(r['UserID']));
}
export async function adminPeople(): Promise<number[]> {
  const [rows] = await pool.query<Row[]>("SELECT UserID FROM Users WHERE UserStatus = 1 AND RoleID = 1");
  return rows.map((r) => Number(r['UserID']));
}

/** A bell notification (Source HRMS) */
export async function notify(users: (number | null | undefined)[], title: string, body: string, link: string, actor: number | null, level: 'info' | 'success' | 'warning' = 'info') {
  const ids = [...new Set(users.filter((u): u is number => !!u && u !== actor))];
  if (!ids.length) return;
  await pool.execute(
    "INSERT INTO Notification (Title, Body, Level, LinkUrl, Audience, ExpiresAt, IsActive, CreatedBy, CreatedAt, Source, DeliveredAt) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, 'HRMS', ?)",
    [title.slice(0, 200), body.slice(0, 1000), level, link, JSON.stringify({ all: false, departments: [], roles: [], users: ids }), new Date(Date.now() + 30 * 86_400_000), actor ?? 1, new Date(), new Date()]);
}

export const json = <T>(v: unknown, fallback: T): T => { try { return v == null ? fallback : (typeof v === 'string' ? JSON.parse(v) : v) as T; } catch { return fallback; } };
