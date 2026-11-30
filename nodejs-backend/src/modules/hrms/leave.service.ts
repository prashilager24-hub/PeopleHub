/**
 * HRMS → Leave. Leave year = calendar year (Jan–Dec). Weekends and company holidays are not counted.
 * Balance per type = granted (MONTHLY: quota / 12 for each month started, YEARLY: the quota on 1 Jan; both from the
 * joining month for people who joined this year; MANUAL: only HR grants) + HR adjustments − approved days − pending days.
 * Requests go to accessor 1 (the manager in the Access Management hierarchy); HR can act on any.
 */
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import {
  type Row, type Viewer, addDays, approverOf, holidaysBetween, isHr, isWeekend, namesOf, notify, personOf, teamOf, today, workingDays, ymd,
} from './hrms.common';

const MOD = 'hub_hrms_leave';
const LINK = '/hub/hrms/leave';

export interface LeaveType { code: string; name: string; yearlyQuota: number | null; accrual: 'MONTHLY' | 'YEARLY' | 'MANUAL' | 'NONE'; isPaid: boolean; countsAsWorking: boolean; color: string; active: boolean }

export async function types(all = false): Promise<LeaveType[]> {
  const [rows] = await pool.query<Row[]>(`SELECT * FROM HrmsLeaveType ${all ? '' : 'WHERE IsActive = 1'} ORDER BY SortOrder, Code`);
  return rows.map((r) => ({
    code: String(r['Code']), name: String(r['Name']), yearlyQuota: r['YearlyQuota'] == null ? null : Number(r['YearlyQuota']),
    accrual: r['Accrual'], isPaid: !!r['IsPaid'], countsAsWorking: !!r['CountsAsWorking'], color: String(r['Color']), active: !!r['IsActive'],
  }));
}

export async function saveType(t: LeaveType & { sortOrder?: number }) {
  await pool.execute(
    `INSERT INTO HrmsLeaveType (Code, Name, YearlyQuota, Accrual, IsPaid, CountsAsWorking, Color, SortOrder, IsActive) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE Name = VALUES(Name), YearlyQuota = VALUES(YearlyQuota), Accrual = VALUES(Accrual), IsPaid = VALUES(IsPaid),
       CountsAsWorking = VALUES(CountsAsWorking), Color = VALUES(Color), IsActive = VALUES(IsActive)`,
    [t.code.toUpperCase(), t.name, t.accrual === 'NONE' || t.accrual === 'MANUAL' ? null : t.yearlyQuota, t.accrual, t.isPaid ? 1 : 0, t.countsAsWorking ? 1 : 0, t.color || 'brand', t.sortOrder ?? 50, t.active ? 1 : 0]);
  return types(true);
}

// ── Holidays ──
export const holidays = (year: number) => holidaysBetween(`${year}-01-01`, `${year}-12-31`);
export async function saveHoliday(h: { date: string; name: string; optional: boolean }) {
  await pool.execute('INSERT INTO HrmsHoliday (HolidayDate, Name, IsOptional) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE Name = VALUES(Name), IsOptional = VALUES(IsOptional)', [h.date, h.name, h.optional ? 1 : 0]);
}
export async function deleteHoliday(date: string) { await pool.execute('DELETE FROM HrmsHoliday WHERE HolidayDate = ?', [date]); }

// ── Balances ──
export interface Balance { code: string; name: string; color: string; limited: boolean; granted: number; adjusted: number; availed: number; pending: number; balance: number | null; byMonth: number[] }

/** Months credited in the leave year so far: from Jan (or the joining month) to this month, or all 12 for a past year */
function monthsCredited(year: number, joinedOn: string | null, asOf = today()) {
  const nowY = Number(asOf.slice(0, 4)), nowM = Number(asOf.slice(5, 7));
  const last = year < nowY ? 12 : year > nowY ? 0 : nowM;
  let first = 1;
  if (joinedOn && Number(joinedOn.slice(0, 4)) === year) first = Number(joinedOn.slice(5, 7));
  if (joinedOn && Number(joinedOn.slice(0, 4)) > year) return 0;
  return Math.max(0, last - first + 1);
}

export async function balances(userId: number, year: number): Promise<Balance[]> {
  const [tps, person, [reqs], [adj]] = await Promise.all([
    types(),
    personOf(userId),
    pool.query<Row[]>(`SELECT LeaveCode, Status, Days, FromDate FROM HrmsLeaveRequest WHERE UserID = ? AND Status IN ('APPROVED', 'PENDING') AND YEAR(FromDate) = ?`, [userId, year]),
    pool.query<Row[]>('SELECT LeaveCode, SUM(Days) AS d FROM HrmsLeaveAdjustment WHERE UserID = ? AND LeaveYear = ? GROUP BY LeaveCode', [userId, year]),
  ]);
  const adjOf = new Map(adj.map((a) => [String(a['LeaveCode']), Number(a['d'])]));
  return tps.map((t) => {
    const mine = reqs.filter((r) => r['LeaveCode'] === t.code);
    const availed = mine.filter((r) => r['Status'] === 'APPROVED').reduce((s, r) => s + Number(r['Days']), 0);
    const pending = mine.filter((r) => r['Status'] === 'PENDING').reduce((s, r) => s + Number(r['Days']), 0);
    const byMonth = Array.from({ length: 12 }, (_, m) => mine.filter((r) => r['Status'] === 'APPROVED' && Number(ymd(r['FromDate'])!.slice(5, 7)) === m + 1).reduce((s, r) => s + Number(r['Days']), 0));
    const months = monthsCredited(year, person.joinedOn);
    const q = t.yearlyQuota ?? 0;
    const granted = t.accrual === 'MONTHLY' ? Math.round(((q / 12) * months) * 2) / 2 : t.accrual === 'YEARLY' ? (months ? Math.round(((q * (person.joinedOn && Number(person.joinedOn.slice(0, 4)) === year ? (13 - Number(person.joinedOn.slice(5, 7))) / 12 : 1))) * 2) / 2 : 0) : 0;
    const adjusted = adjOf.get(t.code) ?? 0;
    const limited = t.accrual !== 'NONE';
    return { code: t.code, name: t.name, color: t.color, limited, granted, adjusted, availed, pending, balance: limited ? granted + adjusted - availed - pending : null, byMonth };
  });
}

// ── Requests ──
export interface LeaveRequest {
  id: number; userId: number; name: string; code: string; typeName: string; from: string; to: string; session: string; days: number; reason: string;
  status: string; approver: { userId: number; name: string } | null; actedBy: string | null; actedAt: string | null; note: string | null; appliedAt: string; onBehalf: boolean;
}

async function mapRequests(rows: Row[]): Promise<LeaveRequest[]> {
  const names = await namesOf(rows.flatMap((r) => [r['UserID'], r['ApproverID'], r['ActedBy']]));
  const tn = new Map((await types(true)).map((t) => [t.code, t.name]));
  return rows.map((r) => ({
    id: Number(r['RequestID']), userId: Number(r['UserID']), name: names.get(Number(r['UserID'])) ?? '', code: String(r['LeaveCode']), typeName: tn.get(String(r['LeaveCode'])) ?? String(r['LeaveCode']),
    from: ymd(r['FromDate'])!, to: ymd(r['ToDate'])!, session: String(r['Session']), days: Number(r['Days']), reason: String(r['Reason'] ?? ''), status: String(r['Status']),
    approver: r['ApproverID'] ? { userId: Number(r['ApproverID']), name: names.get(Number(r['ApproverID'])) ?? '' } : null,
    actedBy: r['ActedBy'] ? names.get(Number(r['ActedBy'])) ?? null : null, actedAt: r['ActedAt'] ? new Date(r['ActedAt']).toISOString() : null, note: r['ActionNote'] ?? null,
    appliedAt: new Date(r['CreatedAt']).toISOString(), onBehalf: Number(r['AppliedBy']) !== Number(r['UserID']),
  }));
}

export async function myRequests(userId: number) {
  const [rows] = await pool.query<Row[]>('SELECT * FROM HrmsLeaveRequest WHERE UserID = ? ORDER BY FromDate DESC, RequestID DESC LIMIT 300', [userId]);
  return mapRequests(rows);
}

/** Days a request takes: working days in the range, or half a day */
export async function countDays(from: string, to: string, session: string) {
  if (to < from) throw AppError.badRequest('The end date is before the start date');
  if (session !== 'FULL' && from !== to) throw AppError.badRequest('A half day is for one day only');
  const days = await workingDays(from, to);
  if (!days.length) throw AppError.badRequest('These dates are all weekends or company holidays');
  return { days: session === 'FULL' ? days.length : 0.5, dates: days };
}

export async function apply(v: Viewer, input: { userId?: number; code: string; from: string; to: string; session: string; reason: string }) {
  const userId = input.userId ?? v.id;
  const onBehalf = userId !== v.id;
  if (onBehalf && !(await isHr(v, MOD))) throw AppError.forbidden('Only HR can apply on behalf of someone');
  const t = (await types()).find((x) => x.code === input.code);
  if (!t) throw AppError.badRequest('Pick a leave type');
  const { days } = await countDays(input.from, input.to, input.session);
  const [clash] = await pool.query<Row[]>(
    "SELECT RequestID FROM HrmsLeaveRequest WHERE UserID = ? AND Status IN ('PENDING', 'APPROVED') AND FromDate <= ? AND ToDate >= ? LIMIT 1", [userId, input.to, input.from]);
  if (clash.length) throw AppError.conflict('You already have leave on some of these days');
  if (t.accrual !== 'NONE') {
    const b = (await balances(userId, Number(input.from.slice(0, 4)))).find((x) => x.code === t.code);
    if (b && b.balance != null && b.balance < days) throw AppError.badRequest(`Not enough ${t.name}: ${b.balance} day(s) left, this needs ${days}. Use Loss of Pay for the rest.`);
  }
  const approver = await approverOf(userId);
  // HR adding leave for someone approves it; otherwise it waits for accessor 1 (or HR when nobody is named)
  const status = onBehalf ? 'APPROVED' : 'PENDING';
  const [r] = await pool.execute<ResultSetHeader>(
    `INSERT INTO HrmsLeaveRequest (UserID, LeaveCode, FromDate, ToDate, Session, Days, Reason, Status, ApproverID, AppliedBy, ActedBy, ActedAt, ActionNote)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [userId, t.code, input.from, input.to, input.session, days, input.reason.trim(), status, approver?.userId ?? null, v.id,
      onBehalf ? v.id : null, onBehalf ? new Date() : null, onBehalf ? 'Applied by HR on behalf' : null]);
  const me = await personOf(userId);
  if (onBehalf) await notify([userId], 'Leave added for you', `HR added ${t.name} for ${days} day(s) from ${input.from}.`, LINK, v.id);
  else await notify([approver?.userId], `Leave request from ${me.name}`, `${t.name}: ${days} day(s) from ${input.from} to ${input.to}. "${input.reason.trim().slice(0, 120)}"`, `${LINK}?tab=approvals`, v.id);
  return { id: r.insertId, days, status, approver };
}

export async function cancel(v: Viewer, id: number) {
  const [[r]] = await pool.execute<Row[]>('SELECT * FROM HrmsLeaveRequest WHERE RequestID = ?', [id]);
  if (!r) throw AppError.notFound('Leave request not found');
  const hr = await isHr(v, MOD);
  if (Number(r['UserID']) !== v.id && !hr) throw AppError.forbidden('You can cancel only your own leave');
  if (r['Status'] === 'APPROVED' && ymd(r['FromDate'])! <= today() && !hr) throw AppError.badRequest('This leave has started; ask HR to cancel it');
  if (!['PENDING', 'APPROVED'].includes(String(r['Status']))) throw AppError.badRequest('This leave is already closed');
  await pool.execute("UPDATE HrmsLeaveRequest SET Status = 'CANCELLED', ActedBy = ?, ActedAt = NOW(), ActionNote = 'Cancelled' WHERE RequestID = ?", [v.id, id]);
  if (r['Status'] === 'APPROVED') await notify([r['ApproverID']], 'Leave cancelled', `${(await personOf(Number(r['UserID']))).name} cancelled leave from ${ymd(r['FromDate'])}.`, LINK, v.id);
}

/** Requests waiting for this viewer (accessor 1), or every pending one for HR */
export async function approvals(v: Viewer, all: boolean) {
  const hr = all && (await isHr(v, MOD));
  const [rows] = await pool.query<Row[]>(
    `SELECT * FROM HrmsLeaveRequest WHERE Status = 'PENDING' ${hr ? '' : 'AND ApproverID = ?'} ORDER BY FromDate`, hr ? [] : [v.id]);
  return mapRequests(rows);
}

export async function decide(v: Viewer, id: number, approve: boolean, note: string | null) {
  const [[r]] = await pool.execute<Row[]>('SELECT * FROM HrmsLeaveRequest WHERE RequestID = ?', [id]);
  if (!r) throw AppError.notFound('Leave request not found');
  if (r['Status'] !== 'PENDING') throw AppError.badRequest('This request is already decided');
  if (Number(r['ApproverID']) !== v.id && !(await isHr(v, MOD))) throw AppError.forbidden('This request is not waiting for you');
  if (Number(r['UserID']) === v.id) throw AppError.forbidden('You cannot approve your own leave');
  if (!approve && !note?.trim()) throw AppError.badRequest('Say why you are rejecting it');
  await pool.execute('UPDATE HrmsLeaveRequest SET Status = ?, ActedBy = ?, ActedAt = NOW(), ActionNote = ? WHERE RequestID = ?', [approve ? 'APPROVED' : 'REJECTED', v.id, note?.trim() || null, id]);
  await notify([r['UserID']], approve ? 'Your leave is approved' : 'Your leave was rejected',
    `${ymd(r['FromDate'])} to ${ymd(r['ToDate'])} (${Number(r['Days'])} day(s))${note?.trim() ? `: "${note.trim().slice(0, 150)}"` : ''}`, LINK, v.id, approve ? 'success' : 'warning');
}

/** Team on leave (managers: their hierarchy team; HR: everyone) between two dates */
export async function teamOnLeave(v: Viewer, from: string, to: string) {
  const team = (await isHr(v, MOD)) ? 'all' : await teamOf(v);
  if (team !== 'all' && !team.size) return { people: [], requests: [], holidays: await holidaysBetween(from, to) };
  const ids = team === 'all' ? null : [...team];
  const [rows] = await pool.query<Row[]>(
    `SELECT * FROM HrmsLeaveRequest WHERE Status IN ('APPROVED', 'PENDING') AND FromDate <= ? AND ToDate >= ? ${ids ? 'AND UserID IN (?)' : ''} ORDER BY FromDate`,
    ids ? [to, from, ids] : [to, from]);
  // the Taskly worklog's own leave marks count too (people who marked leave in the daily log)
  const [wl] = await pool.query<Row[]>(
    `SELECT UserID, WorkDate, MAX(LeaveType) AS lt FROM UserWorkData WHERE LeaveType IN ('HALF_DAY', 'FULL_DAY') AND WorkDate BETWEEN ? AND ? ${ids ? 'AND UserID IN (?)' : ''} GROUP BY UserID, WorkDate`,
    ids ? [from, to, ids] : [from, to]);
  const reqs = await mapRequests(rows);
  const names = await namesOf(wl.map((w) => w['UserID']));
  const worklog = wl.map((w) => ({ userId: Number(w['UserID']), name: names.get(Number(w['UserID'])) ?? '', date: ymd(w['WorkDate'])!, half: w['lt'] === 'HALF_DAY' }));
  return { requests: reqs, worklog, holidays: await holidaysBetween(from, to), size: team === 'all' ? null : team.size };
}

/** HR: leave transactions (grant comp-off / extra days, or deduct) */
export async function adjust(v: Viewer, input: { userId: number; code: string; year: number; days: number; note: string }) {
  if (!input.days) throw AppError.badRequest('Enter the number of days (minus to deduct)');
  await pool.execute('INSERT INTO HrmsLeaveAdjustment (UserID, LeaveCode, LeaveYear, Days, Note, CreatedBy) VALUES (?, ?, ?, ?, ?, ?)',
    [input.userId, input.code, input.year, input.days, input.note.trim(), v.id]);
  await notify([input.userId], input.days > 0 ? 'Leave granted' : 'Leave deducted', `${Math.abs(input.days)} day(s) of ${input.code}: ${input.note.trim().slice(0, 150)}`, LINK, v.id);
}

/** A person's whole year: balances, requests and HR transactions (the Leave page for one person) */
export async function ledger(userId: number, year: number) {
  const [bal, reqs, [adj]] = await Promise.all([
    balances(userId, year),
    myRequests(userId),
    pool.query<Row[]>('SELECT a.*, u.UserName FROM HrmsLeaveAdjustment a LEFT JOIN Users u ON u.UserID = a.CreatedBy WHERE a.UserID = ? AND a.LeaveYear = ? ORDER BY a.CreatedAt DESC', [userId, year]),
  ]);
  return {
    person: await personOf(userId), year, balances: bal,
    requests: reqs.filter((r) => r.from.startsWith(String(year)) || r.to.startsWith(String(year))),
    adjustments: adj.map((a) => ({ id: Number(a['AdjustmentID']), code: String(a['LeaveCode']), days: Number(a['Days']), note: String(a['Note']), by: a['UserName'] ?? '', at: new Date(a['CreatedAt']).toISOString() })),
  };
}

/** Approved leave days of these people in a range, day by day (attendance and reports) */
export async function approvedDays(userIds: number[] | null, from: string, to: string) {
  const [rows] = await pool.query<Row[]>(
    `SELECT r.UserID, r.FromDate, r.ToDate, r.Session, r.LeaveCode, t.CountsAsWorking, t.IsPaid FROM HrmsLeaveRequest r JOIN HrmsLeaveType t ON t.Code = r.LeaveCode
     WHERE r.Status = 'APPROVED' AND r.FromDate <= ? AND r.ToDate >= ? ${userIds ? 'AND r.UserID IN (?)' : ''}`,
    userIds ? [to, from, userIds.length ? userIds : [0]] : [to, from]);
  const off = new Set((await holidaysBetween(from, to)).filter((h) => !h.optional).map((h) => h.date));
  const out = new Map<string, { code: string; half: boolean; working: boolean; paid: boolean }>(); // key `${userId}|${date}`
  for (const r of rows) {
    const a = ymd(r['FromDate'])!, b = ymd(r['ToDate'])!;
    for (let d = a < from ? from : a; d <= (b > to ? to : b); d = addDays(d, 1)) {
      if (isWeekend(d) || off.has(d)) continue;
      out.set(`${r['UserID']}|${d}`, { code: String(r['LeaveCode']), half: r['Session'] !== 'FULL', working: !!r['CountsAsWorking'], paid: !!r['IsPaid'] });
    }
  }
  return out;
}
