/**
 * People Hub → PMS → Daily Tasks (from the old Daily Activity → Task entry). Everyone logs the tasks of every sub
 * department they are in. Entries are UserWorkData rows (IsForTarget = 0), the same ones Daily Activity writes, so Logs
 * Approval, User Logs, Attendance and the reports pick them up. Rules kept from Daily Activity:
 *  - planned minutes (AllocatedTime) = standard minutes × task count; a dynamic task has no standard, so = time taken
 *  - "Fixed" tasks always count 1; a description and the time taken are required
 *  - Admin Operations (42): a task's ticked sub tasks give the time, and the remark is "complete" or "pending"
 *  - half day leave marks the day's entries; a full day leave is one row and needs no tasks
 * Who: everyone their own; a leader reads their team (Hierarchy); an Admin reads and logs for anyone.
 */
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { refreshDailyEfficiency } from '../../jobs/efficiencyCalculation';
import { AppError } from '../../utils/AppError';
import { hierarchyTeamOf } from '../access/hierarchy';

type Row = mysql.RowDataPacket;
export const PAGE = 'hub_taskly_daily_tasks';
const IT_DEPT = 42;
export const TECH_DEPT = 24; // logs sprints in Daily Activity → Weekly Pulse as well

/** Admin Operations sub tasks (TaskMeta holds the ticked ids) */
export const SUB_TASKS: Record<number, { id: number; name: string; time: number }[]> = {
  552: [{ id: 1, name: 'Asset Issuance', time: 30 }, { id: 2, name: 'Office Tour', time: 20 }, { id: 3, name: 'HR Session Meeting Arrangement', time: 20 }, { id: 4, name: 'Biometric Registration', time: 20 }, { id: 5, name: 'ID Card / Business Card', time: 10080 }, { id: 6, name: 'Insurance Card', time: 21600 }],
  545: [{ id: 7, name: 'Gmail Configuration', time: 20 }, { id: 8, name: 'MS Office Activation', time: 30 }, { id: 9, name: 'Gmail Creation', time: 20 }, { id: 10, name: 'Apps Download (Teams, GChat, Surfshark, etc.)', time: 20 }, { id: 11, name: 'User Creation & Password Setup', time: 30 }],
  547: [{ id: 12, name: 'Password Resetting', time: 15 }, { id: 13, name: 'Collection of all IT Assets', time: 30 }, { id: 14, name: 'Deletion of Apps/Gmail', time: 20 }, { id: 15, name: 'Deletion of Account & Email Forwarding', time: 30 }, { id: 16, name: 'Biometric Registration Deletion', time: 20 }, { id: 17, name: 'Deletion of Insurance Card', time: 30 }],
  544: [{ id: 18, name: 'Office Administration & Facility Management', time: 60 }],
  546: [{ id: 19, name: 'IT Support & Issue Resolution', time: 2880 }],
  548: [{ id: 20, name: 'Vendor Management & Procurement', time: 0 }],
  549: [{ id: 21, name: 'Compliance & Documentation', time: 15 }],
  550: [{ id: 22, name: 'HR Event Support & Coordination', time: 180 }],
  551: [{ id: 23, name: 'Travel Booking & Coordination', time: 30 }],
};

export interface Viewer { id: number; admin: boolean; team: 'all' | Set<number> }
export async function viewerOf(req: { user?: { sub?: string | number; role?: number } }): Promise<Viewer> {
  const id = Number(req.user?.sub);
  const team = await hierarchyTeamOf(id, Number(req.user?.role));
  return { id, admin: team === 'all', team };
}
export function assertRead(v: Viewer, userId: number) {
  if (userId !== v.id && v.team !== 'all' && !v.team.has(userId)) throw AppError.forbidden('You can see only your own and your team’s tasks');
}
export function assertWrite(v: Viewer, userId: number) {
  if (userId !== v.id && !v.admin) throw AppError.forbidden('You can log only your own tasks');
}

const pad = (x: number) => String(x).padStart(2, '0');
export const today = () => { const t = new Date(); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
const n = (v: unknown) => (v == null ? null : Number(v));

export interface Task { id: number; name: string; departmentId: number; subDepartment: string; department: string; frequency: string | null; timingType: string | null; standardMins: number; dynamic: boolean; fixed: boolean; description: string; subTasks: { id: number; name: string; time: number }[] }

/** Every active task of every sub department the person is in */
export async function tasksOf(userId: number): Promise<Task[]> {
  const [rows] = await pool.query<Row[]>(
    `SELECT t.TaskID, t.TaskName, t.DepartmentID, d.DepartmentName, p.PrimaryDepartmentName, t.Frequency, t.TimingType, t.StandardTimeMins, t.IsDynamic, t.Description
     FROM (SELECT DISTINCT DepartmentID FROM DepartmentUser WHERE UserID = ?) du
     JOIN Department d ON d.DepartmentID = du.DepartmentID AND d.IsDepartmentArchived = 0
     JOIN DepartmentTask t ON t.DepartmentID = d.DepartmentID AND t.IsActive = 1
     LEFT JOIN PrimaryDepartment p ON p.PrimaryDepartmentId = d.PrimaryDepartmentId
     ORDER BY d.DepartmentName, t.TaskName`, [userId]);
  return rows.map((r) => ({
    id: Number(r['TaskID']), name: String(r['TaskName']).trim(), departmentId: Number(r['DepartmentID']), subDepartment: String(r['DepartmentName']), department: String(r['PrimaryDepartmentName'] ?? ''),
    frequency: r['Frequency'] ?? null, timingType: r['TimingType'] ?? null, standardMins: Number(r['StandardTimeMins'] ?? 0), dynamic: Number(r['IsDynamic']) === 1, fixed: r['TimingType'] === 'Fixed',
    description: String(r['Description'] ?? ''), subTasks: Number(r['DepartmentID']) === IT_DEPT ? SUB_TASKS[Number(r['TaskID'])] ?? [] : [],
  }));
}

/** A person's sub departments (also those without tasks) */
export async function subDepartmentsOf(userId: number) {
  const [rows] = await pool.query<Row[]>(
    `SELECT DISTINCT d.DepartmentID, d.DepartmentName FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID AND d.IsDepartmentArchived = 0
     WHERE du.UserID = ? ORDER BY d.DepartmentName`, [userId]);
  return rows.map((r) => ({ id: Number(r['DepartmentID']), name: String(r['DepartmentName']) }));
}

const parse = (v: unknown): number[] => { try { const x = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(x) ? x.map(Number) : []; } catch { return []; } };
export async function entries(userId: number, from: string, to: string) {
  const [rows] = await pool.query<Row[]>(
    `SELECT w.DailyTaskLogID, DATE_FORMAT(w.WorkDate, '%Y-%m-%d') AS D, w.TaskID, t.TaskName, t.StandardTimeMins, t.IsDynamic, t.TimingType, w.DepartmentID, d.DepartmentName,
            w.AllocatedTime, w.TimeTakenToWork, w.Remarks, w.LeaveType, w.ApprovedByEL, w.CommentForRejection, w.TaskMeta
     FROM UserWorkData w LEFT JOIN DepartmentTask t ON t.TaskID = w.TaskID LEFT JOIN Department d ON d.DepartmentID = w.DepartmentID
     WHERE w.UserID = ? AND COALESCE(w.IsForTarget, 0) = 0 AND w.WorkDate BETWEEN ? AND ? ORDER BY w.WorkDate DESC, w.DailyTaskLogID DESC`, [userId, from, to]);
  return rows.map((r) => {
    const leave = String(r['LeaveType'] ?? 'NONE'), std = Number(r['StandardTimeMins'] ?? 0), planned = Number(r['AllocatedTime'] ?? 0), approved = Number(r['ApprovedByEL']) === 1;
    const note = r['CommentForRejection'] ? String(r['CommentForRejection']) : null;
    return {
      id: Number(r['DailyTaskLogID']), date: String(r['D']), taskId: n(r['TaskID']), task: leave === 'FULL_DAY' ? 'Full day leave' : String(r['TaskName'] ?? 'Task no longer listed'),
      departmentId: n(r['DepartmentID']), subDepartment: String(r['DepartmentName'] ?? ''), planned, taken: Number(r['TimeTakenToWork'] ?? 0),
      count: Number(r['IsDynamic']) === 1 || !std || !planned ? 1 : Math.max(1, Math.round(planned / std)),
      remarks: String(r['Remarks'] ?? ''), leave, subTasks: parse(r['TaskMeta']), subTaskOptions: Number(r['DepartmentID']) === IT_DEPT ? SUB_TASKS[Number(r['TaskID'])] ?? [] : [], dynamic: Number(r['IsDynamic']) === 1, fixed: r['TimingType'] === 'Fixed', standardMins: std,
      status: approved ? 'APPROVED' as const : note ? 'REJECTED' as const : 'PENDING' as const, rejectedWhy: approved ? null : note,
    };
  });
}

export interface LogRow { row?: number | null; taskId: number; workDate: string; count?: number | null; taken: number | null; remarks?: string | null; subTasks?: number[] | null }
/** Checks one row against the person's own tasks and works out what is saved; a string = what is wrong */
function work(t: Task | undefined, r: Omit<LogRow, 'row'>): string | { planned: number; taken: number; remarks: string; meta: number[] | null } {
  if (!t) return `Task ID ${r.taskId} is not an active task of this person’s sub departments`;
  if (r.workDate > today()) return 'The date cannot be in the future';
  const given = r.remarks?.trim() ?? '';
  if (t.subTasks.length) {
    const ticked = t.subTasks.filter((s) => r.subTasks?.includes(s.id));
    if (!ticked.length) return `${t.name}: tick the sub tasks you did`;
    const done = ticked.reduce((a, s) => a + s.time, 0), all = t.subTasks.reduce((a, s) => a + s.time, 0);
    return { planned: all, taken: r.taken ?? done, remarks: given || (done === all ? 'complete' : 'pending'), meta: ticked.map((s) => s.id) };
  }
  if (r.taken == null || !(r.taken > 0)) return `${t.name}: enter the time taken in minutes`;
  if (r.taken > 1440) return `${t.name}: a day has 1,440 minutes`;
  if (!given) return `${t.name}: write what you did`;
  const count = t.fixed ? 1 : Math.min(150, Math.max(1, Math.trunc(r.count ?? 1)));
  return { planned: t.dynamic ? r.taken : t.standardMins * count, taken: r.taken, remarks: given, meta: t.departmentId === IT_DEPT ? [] : null };
}

/** New entries show in the reports now, not at the 6 AM run */
const refresh = refreshDailyEfficiency;

export type RowError = { row: number; message: string };
/** Saves everything or nothing. Returns the rows that are wrong, if any */
export async function save(userId: number, input: { leave: 'NONE' | 'HALF_DAY' | 'FULL_DAY'; workDate: string; rows: LogRow[] }): Promise<{ saved: number; errors: RowError[] }> {
  if (input.workDate > today()) throw AppError.badRequest('The date cannot be in the future');
  const [[u]] = await pool.query<Row[]>('SELECT UserID FROM Users WHERE UserID = ? AND IsUserArchived = 0 AND UserStatus = 1', [userId]);
  if (!u) throw AppError.notFound('User not found or inactive');
  const subs = await subDepartmentsOf(userId);
  if (!subs.length) throw AppError.badRequest('This person is not in a sub department yet, so there are no tasks to log. An Admin adds them in Department Management.');

  const full = input.leave === 'FULL_DAY';
  const days = full ? [input.workDate] : [...new Set(input.rows.map((r) => r.workDate))];
  const [has] = days.length ? await pool.query<Row[]>(
    `SELECT DATE_FORMAT(WorkDate, '%Y-%m-%d') AS D, MAX(LeaveType = 'FULL_DAY') AS Leave_, MAX(COALESCE(IsForTarget, 0) = 0 AND LeaveType <> 'FULL_DAY') AS Task_
     FROM UserWorkData WHERE UserID = ? AND WorkDate IN (?) GROUP BY WorkDate`, [userId, days]) : [[] as Row[]];
  const onLeave = new Set(has.filter((x) => Number(x['Leave_'])).map((x) => String(x['D'])));
  if (full) {
    if (onLeave.size) throw AppError.conflict('Full day leave is already marked for this date');
    if (has.some((x) => Number(x['Task_']))) throw AppError.conflict('This date already has task entries, so it cannot be a full day leave');
    await pool.execute(
      `INSERT INTO UserWorkData (TaskID, UserID, WorkDate, AllocatedTime, TimeTakenToWork, AchivedUnits, Units, IsForTarget, LeaveType, DepartmentID, CreatedAt, UpdatedAt)
       VALUES (NULL, ?, ?, 0, 0, 0, 0, 0, 'FULL_DAY', ?, NOW(), NOW())`, [userId, input.workDate, subs[0]!.id]);
    refresh();
    return { saved: 1, errors: [] };
  }
  if (!input.rows.length) throw AppError.badRequest('Add at least one task');
  const mine = new Map((await tasksOf(userId)).map((t) => [t.id, t]));
  const errors: RowError[] = [], ready: { t: Task; r: LogRow; w: Exclude<ReturnType<typeof work>, string> }[] = [];
  input.rows.forEach((r, i) => {
    const t = mine.get(r.taskId), w = onLeave.has(r.workDate) ? `${r.workDate} is marked as full day leave` : work(t, r);
    if (typeof w === 'string') errors.push({ row: r.row ?? i + 1, message: w }); else ready.push({ t: t!, r, w });
  });
  if (errors.length) return { saved: 0, errors };
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const { t, r, w } of ready) {
      await conn.execute(
        `INSERT INTO UserWorkData (TaskID, UserID, WorkDate, AllocatedTime, TimeTakenToWork, AchivedUnits, Units, IsForTarget, LeaveType, DepartmentID, Remarks, TaskMeta, CreatedAt, UpdatedAt)
         VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?, ?, NOW(), NOW())`,
        [t.id, userId, r.workDate, w.planned, w.taken, r.workDate === input.workDate ? input.leave : 'NONE', t.departmentId, w.remarks, w.meta ? JSON.stringify(w.meta) : null]);
    }
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  refresh();
  return { saved: ready.length, errors: [] };
}

/** Change an entry that is not approved yet; a rejected one goes back to pending */
export async function update(v: Viewer, id: number, input: { count?: number | null; taken: number | null; remarks?: string | null; subTasks?: number[] | null }) {
  const [[w]] = await pool.query<Row[]>("SELECT UserID, TaskID, DepartmentID, DATE_FORMAT(WorkDate, '%Y-%m-%d') AS D, ApprovedByEL, IsForTarget, LeaveType FROM UserWorkData WHERE DailyTaskLogID = ?", [id]);
  if (!w || Number(w['IsForTarget']) === 1) throw AppError.notFound('Entry not found');
  assertWrite(v, Number(w['UserID']));
  if (Number(w['ApprovedByEL']) === 1) throw AppError.conflict('This entry is approved, so it can no longer be changed');
  if (w['LeaveType'] === 'FULL_DAY') throw AppError.badRequest('A leave entry has nothing to change');
  // the task itself, also if it was switched off or the person has moved since
  const [[t]] = await pool.query<Row[]>('SELECT TaskID, TaskName, DepartmentID, TimingType, StandardTimeMins, IsDynamic FROM DepartmentTask WHERE TaskID = ?', [w['TaskID']]);
  if (!t) throw AppError.badRequest('The task of this entry no longer exists');
  const task = { id: Number(t['TaskID']), name: String(t['TaskName']), departmentId: Number(t['DepartmentID']), standardMins: Number(t['StandardTimeMins'] ?? 0), dynamic: Number(t['IsDynamic']) === 1, fixed: t['TimingType'] === 'Fixed',
    subTasks: Number(t['DepartmentID']) === IT_DEPT ? SUB_TASKS[Number(t['TaskID'])] ?? [] : [] } as Task;
  const x = work(task, { taskId: task.id, workDate: String(w['D']), ...input });
  if (typeof x === 'string') throw AppError.badRequest(x);
  await pool.execute(`UPDATE UserWorkData SET AllocatedTime = ?, TimeTakenToWork = ?, Remarks = ?, TaskMeta = COALESCE(?, TaskMeta), CommentForRejection = NULL, UpdatedAt = NOW() WHERE DailyTaskLogID = ?`,
    [x.planned, x.taken, x.remarks, x.meta ? JSON.stringify(x.meta) : null, id]);
  refresh();
  return { saved: true };
}

/** Everyone the viewer may look at, with what they logged on a day */
export async function team(v: Viewer, date: string) {
  if (v.team !== 'all' && !v.team.size) return [];
  const ids = v.team === 'all' ? null : [...v.team];
  const [rows] = await pool.query<Row[]>(
    `SELECT u.UserID, u.UserName,
       (SELECT GROUP_CONCAT(DISTINCT d.DepartmentName ORDER BY d.DepartmentName SEPARATOR ', ') FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID AND d.IsDepartmentArchived = 0 WHERE du.UserID = u.UserID) AS Subs,
       (SELECT COUNT(DISTINCT t.TaskID) FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID AND d.IsDepartmentArchived = 0 JOIN DepartmentTask t ON t.DepartmentID = du.DepartmentID AND t.IsActive = 1 WHERE du.UserID = u.UserID) AS Tasks,
       w.N, w.Planned, w.Taken, w.Leave_, w.Pending, w.Rejected
     FROM Users u LEFT JOIN (
       SELECT UserID, SUM(LeaveType <> 'FULL_DAY') AS N, SUM(COALESCE(AllocatedTime, 0)) AS Planned, SUM(COALESCE(TimeTakenToWork, 0)) AS Taken,
              MAX(CASE LeaveType WHEN 'FULL_DAY' THEN 2 WHEN 'HALF_DAY' THEN 1 ELSE 0 END) AS Leave_,
              SUM(LeaveType <> 'FULL_DAY' AND COALESCE(ApprovedByEL, 0) = 0 AND CommentForRejection IS NULL) AS Pending,
              SUM(COALESCE(ApprovedByEL, 0) = 0 AND CommentForRejection IS NOT NULL) AS Rejected
       FROM UserWorkData WHERE WorkDate = ? AND COALESCE(IsForTarget, 0) = 0 GROUP BY UserID) w ON w.UserID = u.UserID
     WHERE u.IsUserArchived = 0 AND u.UserStatus = 1 AND u.UserID <> ? ${ids ? 'AND u.UserID IN (?)' : ''} ORDER BY u.UserName`, ids ? [date, v.id, ids] : [date, v.id]);
  return rows.map((r) => ({
    id: Number(r['UserID']), name: String(r['UserName']).trim(), subDepartment: String(r['Subs'] ?? ''), tasks: Number(r['Tasks']), logged: Number(r['N'] ?? 0), planned: Number(r['Planned'] ?? 0), taken: Number(r['Taken'] ?? 0),
    leave: (['NONE', 'HALF_DAY', 'FULL_DAY'] as const)[Number(r['Leave_'] ?? 0)]!, pending: Number(r['Pending'] ?? 0), rejected: Number(r['Rejected'] ?? 0),
  }));
}
