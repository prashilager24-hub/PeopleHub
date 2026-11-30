/**
 * HRMS → Attendance. There is no biometric data: a working day is PRESENT when the person logged work in the Taskly
 * daily worklog (UserWorkData), with the hours they logged. Approved HRMS leave, the worklog's own half / full day leave
 * marks, company holidays and weekends are shown as such. A past working day with nothing is ABSENT until it is
 * regularized (accessor 1 approves). A standard day is hrmsDayMinutes (8 h); time beyond it is overtime.
 */
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import {
  type Row, type Viewer, addDays, approverOf, holidaysBetween, isHr, isWeekend, namesOf, notify, personOf, setting, teamOf, today, ymd,
} from './hrms.common';
import { approvedDays } from './leave.service';

const MOD = 'hub_hrms_attendance';
const LINK = '/hub/hrms/attendance';

export type DayStatus = 'PRESENT' | 'HALF_DAY' | 'LEAVE' | 'WFH' | 'HOLIDAY' | 'WEEKEND' | 'ABSENT' | 'REGULARIZED' | 'FUTURE' | 'NOT_JOINED';
export interface Day { date: string; status: DayStatus; minutes: number; leave: string | null; holiday: string | null; regularization: { id: number; status: string } | null }
export interface Summary { workingDays: number; present: number; leave: number; absent: number; regularized: number; holidays: number; minutes: number; overtimeMinutes: number; avgMinutes: number; pendingRegularizations: number }

/** Attendance day by day for these people in a range (one read of each source) */
export async function daysOf(userIds: number[], from: string, to: string) {
  if (!userIds.length) return new Map<number, Day[]>();
  const end = to > today() ? today() : to;
  const [[wl], [regs], leave, hol, [joined]] = await Promise.all([
    pool.query<Row[]>(
      `SELECT UserID, WorkDate, SUM(COALESCE(TimeTakenToWork, 0)) AS m, MAX(LeaveType) AS lt FROM UserWorkData
       WHERE UserID IN (?) AND WorkDate BETWEEN ? AND ? GROUP BY UserID, WorkDate`, [userIds, from, end]),
    pool.query<Row[]>('SELECT RegularizationID, UserID, WorkDate, Status, Minutes FROM HrmsRegularization WHERE UserID IN (?) AND WorkDate BETWEEN ? AND ? AND Status IN (\'PENDING\', \'APPROVED\')', [userIds, from, to]),
    approvedDays(userIds, from, to),
    holidaysBetween(from, to),
    pool.query<Row[]>('SELECT UserID, DateOfJoining FROM Users WHERE UserID IN (?)', [userIds]),
  ]);
  const holiday = new Map(hol.filter((h) => !h.optional).map((h) => [h.date, h.name]));
  const work = new Map(wl.map((w) => [`${w['UserID']}|${ymd(w['WorkDate'])}`, { m: Number(w['m']), lt: String(w['lt'] ?? 'NONE') }]));
  const reg = new Map(regs.map((r) => [`${r['UserID']}|${ymd(r['WorkDate'])}`, { id: Number(r['RegularizationID']), status: String(r['Status']), m: Number(r['Minutes'] ?? 0) }]));
  const doj = new Map(joined.map((j) => [Number(j['UserID']), ymd(j['DateOfJoining'])]));
  const now = today();
  const out = new Map<number, Day[]>();
  for (const u of userIds) {
    const list: Day[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const k = `${u}|${d}`, w = work.get(k), l = leave.get(k), r = reg.get(k) ?? null;
      const day: Day = { date: d, status: 'ABSENT', minutes: w?.m ?? 0, leave: l?.code ?? null, holiday: holiday.get(d) ?? null, regularization: r ? { id: r.id, status: r.status } : null };
      const j = doj.get(u);
      if (j && d < j) day.status = 'NOT_JOINED';
      else if (isWeekend(d)) day.status = w && w.m > 0 ? 'PRESENT' : 'WEEKEND';
      else if (holiday.has(d)) day.status = w && w.m > 0 ? 'PRESENT' : 'HOLIDAY';
      else if (l && !l.working && !l.half) day.status = 'LEAVE';
      else if (l?.working) day.status = 'WFH';
      else if (w && w.lt === 'FULL_DAY') day.status = 'LEAVE';
      else if ((l?.half || w?.lt === 'HALF_DAY')) day.status = 'HALF_DAY';
      else if (w && w.m > 0) day.status = 'PRESENT';
      else if (r?.status === 'APPROVED') { day.status = 'REGULARIZED'; day.minutes = r.m; }
      else if (d > now) day.status = 'FUTURE';
      else if (d === now) day.status = 'FUTURE'; // today is still open
      if (w && w.lt !== 'NONE' && !day.leave) day.leave = w.lt === 'FULL_DAY' ? 'Leave (worklog)' : 'Half day (worklog)';
      list.push(day);
    }
    out.set(u, list);
  }
  return out;
}

export function summarize(days: Day[], dayMinutes: number, pending = 0): Summary {
  const working = days.filter((d) => !['WEEKEND', 'HOLIDAY', 'FUTURE', 'NOT_JOINED'].includes(d.status));
  const present = days.filter((d) => ['PRESENT', 'WFH', 'REGULARIZED'].includes(d.status)).length + days.filter((d) => d.status === 'HALF_DAY').length * 0.5;
  const leave = days.filter((d) => d.status === 'LEAVE').length + days.filter((d) => d.status === 'HALF_DAY').length * 0.5;
  const worked = days.filter((d) => d.minutes > 0);
  const minutes = worked.reduce((s, d) => s + d.minutes, 0);
  return {
    workingDays: working.length, present, leave, absent: days.filter((d) => d.status === 'ABSENT').length, regularized: days.filter((d) => d.status === 'REGULARIZED').length,
    holidays: days.filter((d) => d.status === 'HOLIDAY').length, minutes, overtimeMinutes: worked.reduce((s, d) => s + Math.max(0, d.minutes - dayMinutes), 0),
    avgMinutes: worked.length ? Math.round(minutes / worked.length) : 0, pendingRegularizations: pending,
  };
}

const monthRange = (month: string) => { const from = `${month}-01`; const d = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0); return { from, to: `${month}-${String(d.getDate()).padStart(2, '0')}` }; };

/** One person's month (self, their manager or HR) */
export async function month(v: Viewer, userId: number, monthKey: string) {
  if (userId !== v.id && !(await isHr(v, MOD))) {
    const team = await teamOf(v);
    if (team !== 'all' && !team.has(userId)) throw AppError.forbidden('You can see attendance for yourself and your team only');
  }
  const { from, to } = monthRange(monthKey);
  const days = (await daysOf([userId], from, to)).get(userId) ?? [];
  const [[p]] = await pool.execute<Row[]>("SELECT COUNT(*) AS n FROM HrmsRegularization WHERE UserID = ? AND Status = 'PENDING'", [userId]);
  const dayMinutes = await setting('hrmsDayMinutes', 480);
  return { person: await personOf(userId), month: monthKey, dayMinutes, regularizeDays: await setting('hrmsRegularizeDays', 30), days, summary: summarize(days, dayMinutes, Number(p?.['n'] ?? 0)) };
}

/** Managers / HR: everyone in the team for a month, one line each */
export async function teamMonth(v: Viewer, monthKey: string) {
  const hr = await isHr(v, MOD);
  const team = hr ? 'all' : await teamOf(v);
  let ids: number[];
  if (team === 'all') { const [r] = await pool.query<Row[]>('SELECT UserID FROM Users WHERE UserStatus = 1 AND RoleID <> 1'); ids = r.map((x) => Number(x['UserID'])); }
  else ids = [...team];
  const { from, to } = monthRange(monthKey);
  const [all, dayMinutes, names] = await Promise.all([daysOf(ids, from, to), setting('hrmsDayMinutes', 480), namesOf(ids)]);
  return {
    month: monthKey, dayMinutes,
    people: ids.map((id) => ({ userId: id, name: names.get(id) ?? '', days: all.get(id) ?? [], summary: summarize(all.get(id) ?? [], dayMinutes) })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

// ── Regularization ──
const KINDS: Record<string, string> = { FORGOT_TO_LOG: 'Forgot to log work', ON_DUTY: 'On duty / travel', CLIENT_VISIT: 'Client visit', SYSTEM_ISSUE: 'System / login issue', OTHER: 'Other' };

async function mapRegs(rows: Row[]) {
  const names = await namesOf(rows.flatMap((r) => [r['UserID'], r['ApproverID'], r['ActedBy']]));
  return rows.map((r) => ({
    id: Number(r['RegularizationID']), userId: Number(r['UserID']), name: names.get(Number(r['UserID'])) ?? '', date: ymd(r['WorkDate'])!, kind: String(r['Kind']), kindLabel: KINDS[String(r['Kind'])] ?? String(r['Kind']),
    minutes: r['Minutes'] == null ? null : Number(r['Minutes']), reason: String(r['Reason']), status: String(r['Status']),
    approver: r['ApproverID'] ? { userId: Number(r['ApproverID']), name: names.get(Number(r['ApproverID'])) ?? '' } : null,
    actedBy: r['ActedBy'] ? names.get(Number(r['ActedBy'])) ?? null : null, actedAt: r['ActedAt'] ? new Date(r['ActedAt']).toISOString() : null, note: r['ActionNote'] ?? null,
    appliedAt: new Date(r['CreatedAt']).toISOString(),
  }));
}

export async function myRegularizations(userId: number) {
  const [rows] = await pool.query<Row[]>('SELECT * FROM HrmsRegularization WHERE UserID = ? ORDER BY WorkDate DESC LIMIT 200', [userId]);
  return mapRegs(rows);
}

export async function regularize(v: Viewer, input: { date: string; kind: string; minutes: number | null; reason: string }) {
  if (!KINDS[input.kind]) throw AppError.badRequest('Pick a reason type');
  const back = await setting('hrmsRegularizeDays', 30);
  if (input.date >= today()) throw AppError.badRequest('Only past days can be regularized');
  if (input.date < addDays(today(), -back)) throw AppError.badRequest(`Only the last ${back} days can be regularized; ask HR for older days`);
  const day = ((await daysOf([v.id], input.date, input.date)).get(v.id) ?? [])[0];
  if (!day || day.status !== 'ABSENT') throw AppError.badRequest('Only a working day marked absent can be regularized');
  if (day.regularization) throw AppError.conflict('This day already has a regularization request');
  const approver = await approverOf(v.id);
  const [r] = await pool.execute<ResultSetHeader>(
    'INSERT INTO HrmsRegularization (UserID, WorkDate, Kind, Minutes, Reason, ApproverID) VALUES (?, ?, ?, ?, ?, ?)',
    [v.id, input.date, input.kind, input.minutes, input.reason.trim(), approver?.userId ?? null]);
  const me = await personOf(v.id);
  await notify([approver?.userId], `Attendance regularization from ${me.name}`, `${input.date}: ${KINDS[input.kind]}. "${input.reason.trim().slice(0, 120)}"`, `${LINK}?tab=approvals`, v.id);
  return { id: r.insertId, approver };
}

export async function cancelRegularization(v: Viewer, id: number) {
  const [res] = await pool.execute<ResultSetHeader>("UPDATE HrmsRegularization SET Status = 'CANCELLED', ActedBy = ?, ActedAt = NOW() WHERE RegularizationID = ? AND UserID = ? AND Status = 'PENDING'", [v.id, id, v.id]);
  if (!res.affectedRows) throw AppError.badRequest('Only your own pending request can be cancelled');
}

export async function regularizationApprovals(v: Viewer, all: boolean) {
  const hr = all && (await isHr(v, MOD));
  const [rows] = await pool.query<Row[]>(`SELECT * FROM HrmsRegularization WHERE Status = 'PENDING' ${hr ? '' : 'AND ApproverID = ?'} ORDER BY WorkDate`, hr ? [] : [v.id]);
  return mapRegs(rows);
}

export async function decideRegularization(v: Viewer, id: number, approve: boolean, note: string | null) {
  const [[r]] = await pool.execute<Row[]>('SELECT * FROM HrmsRegularization WHERE RegularizationID = ?', [id]);
  if (!r) throw AppError.notFound('Request not found');
  if (r['Status'] !== 'PENDING') throw AppError.badRequest('This request is already decided');
  if (Number(r['ApproverID']) !== v.id && !(await isHr(v, MOD))) throw AppError.forbidden('This request is not waiting for you');
  if (Number(r['UserID']) === v.id) throw AppError.forbidden('You cannot approve your own request');
  if (!approve && !note?.trim()) throw AppError.badRequest('Say why you are rejecting it');
  await pool.execute('UPDATE HrmsRegularization SET Status = ?, ActedBy = ?, ActedAt = NOW(), ActionNote = ? WHERE RegularizationID = ?', [approve ? 'APPROVED' : 'REJECTED', v.id, note?.trim() || null, id]);
  await notify([r['UserID']], approve ? 'Attendance regularized' : 'Regularization rejected', `${ymd(r['WorkDate'])}${note?.trim() ? `: "${note.trim().slice(0, 150)}"` : ''}`, LINK, v.id, approve ? 'success' : 'warning');
}

export { KINDS as REGULARIZATION_KINDS };
