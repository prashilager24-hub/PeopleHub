/**
 * HRMS → Reports (HR) and the HRMS Dashboard.
 * Reports: attendance, leaves, working hours and overtime for a date range (up to a year), by department, one line per person.
 * Dashboard: my snapshot for everyone; the company view for HR.
 */
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import { type Row, type Viewer, addDays, daysBetween, holidaysBetween, isHr, namesOf, setting, teamOf, today, ymd } from './hrms.common';
import { daysOf, summarize } from './attendance.service';
import { approvals as leaveApprovals, balances, types } from './leave.service';
import { regularizationApprovals } from './attendance.service';
import { openExits } from './exit.service';
import { openProbations } from './probation.service';

export async function report(input: { from: string; to: string; departmentId: number | null }) {
  if (input.to < input.from) throw AppError.badRequest('The end date is before the start date');
  if (daysBetween(input.from, input.to) > 366) throw AppError.badRequest('Pick up to one year');
  const [people] = await pool.query<Row[]>(
    `SELECT DISTINCT u.UserID, u.UserName, u.EmployeeID,
            (SELECT GROUP_CONCAT(d.DepartmentName ORDER BY d.DepartmentName SEPARATOR ', ') FROM DepartmentUser x JOIN Department d ON d.DepartmentID = x.DepartmentID WHERE x.UserID = u.UserID) AS departments
     FROM Users u ${input.departmentId ? 'JOIN DepartmentUser du ON du.UserID = u.UserID AND du.DepartmentID = ?' : ''}
     WHERE u.UserStatus = 1 AND u.RoleID <> 1 ORDER BY u.UserName`, input.departmentId ? [input.departmentId] : []);
  const ids = people.map((p) => Number(p['UserID']));
  const [all, dayMinutes, tps, [leaves]] = await Promise.all([
    daysOf(ids, input.from, input.to),
    setting('hrmsDayMinutes', 480),
    types(true),
    ids.length ? pool.query<Row[]>(
      `SELECT r.UserID, r.LeaveCode, r.Status, r.FromDate, r.ToDate, r.Days, r.Reason FROM HrmsLeaveRequest r
       WHERE r.UserID IN (?) AND r.Status IN ('APPROVED', 'PENDING') AND r.FromDate <= ? AND r.ToDate >= ? ORDER BY r.FromDate`, [ids, input.to, input.from]) : Promise.resolve([[] as Row[]]),
  ]);
  const rows = people.map((p) => {
    const id = Number(p['UserID']);
    const days = all.get(id) ?? [];
    const s = summarize(days, dayMinutes);
    const mine = (leaves as Row[]).filter((l) => Number(l['UserID']) === id);
    const byType = Object.fromEntries(tps.map((t) => [t.code, mine.filter((l) => l['LeaveCode'] === t.code && l['Status'] === 'APPROVED').reduce((x, l) => x + Number(l['Days']), 0)]));
    const worklogLeave = days.filter((d) => d.leave && d.leave.includes('(worklog)')).reduce((x, d) => x + (d.leave!.startsWith('Half') ? 0.5 : 1), 0);
    return {
      userId: id, name: String(p['UserName']), employeeId: p['EmployeeID'] ?? null, department: p['departments'] ?? '', ...s,
      overtimeDays: days.filter((d) => d.minutes > dayMinutes).length, leaveByType: byType, pendingLeave: mine.filter((l) => l['Status'] === 'PENDING').reduce((x, l) => x + Number(l['Days']), 0), worklogLeave,
    };
  });
  const names = await namesOf(ids);
  const leaveList = (leaves as Row[]).map((l) => ({ userId: Number(l['UserID']), name: names.get(Number(l['UserID'])) ?? '', code: String(l['LeaveCode']), status: String(l['Status']), from: ymd(l['FromDate'])!, to: ymd(l['ToDate'])!, days: Number(l['Days']), reason: String(l['Reason'] ?? '') }));
  const [depts] = await pool.query<Row[]>('SELECT DepartmentID, DepartmentName FROM Department WHERE IsDepartmentArchived = 0 ORDER BY DepartmentName');
  return {
    from: input.from, to: input.to, dayMinutes, types: tps.map((t) => ({ code: t.code, name: t.name })), rows, leaves: leaveList,
    departments: depts.map((d) => ({ id: Number(d['DepartmentID']), name: String(d['DepartmentName']) })),
  };
}

export async function dashboard(v: Viewer) {
  const t = today();
  const monthFrom = `${t.slice(0, 7)}-01`;
  const year = Number(t.slice(0, 4));
  const [bal, myDays, dayMinutes, lw, rw, hol, [[prob]], [[myExit]]] = await Promise.all([
    balances(v.id, year),
    daysOf([v.id], monthFrom, t),
    setting('hrmsDayMinutes', 480),
    leaveApprovals(v, false),
    regularizationApprovals(v, false),
    holidaysBetween(t, addDays(t, 120)),
    pool.query<Row[]>('SELECT Status, DecisionDue, StartDate FROM HrmsProbation WHERE UserID = ?', [v.id]),
    pool.query<Row[]>("SELECT Status, ApprovedLwd, RequestedLwd FROM HrmsExit WHERE UserID = ? AND Status IN ('PENDING', 'ACCEPTED') LIMIT 1", [v.id]),
  ]);
  const [[myPending]] = await pool.query<Row[]>(
    `SELECT (SELECT COUNT(*) FROM HrmsLeaveRequest WHERE UserID = ? AND Status = 'PENDING') AS myLeave, (SELECT COUNT(*) FROM HrmsRegularization WHERE UserID = ? AND Status = 'PENDING') AS myReg,
            (SELECT COUNT(*) FROM HrmsTeamChange WHERE UserID = ? AND Status = 'PENDING') AS myTeam, (SELECT COUNT(*) FROM HrmsTeamChange WHERE ApproverID = ? AND Status = 'PENDING') AS teamWaiting,
            (SELECT COUNT(*) FROM HrmsExit WHERE ApproverID = ? AND Status = 'PENDING') AS exitWaiting`, [v.id, v.id, v.id, v.id, v.id]);
  // team on leave today (managers)
  const team = await teamOf(v);
  let teamToday: { userId: number; name: string; code: string }[] = [];
  if (team === 'all' || team.size) {
    const [rows] = await pool.query<Row[]>(
      `SELECT r.UserID, r.LeaveCode FROM HrmsLeaveRequest r WHERE r.Status = 'APPROVED' AND r.FromDate <= ? AND r.ToDate >= ? ${team === 'all' ? '' : 'AND r.UserID IN (?)'}`, team === 'all' ? [t, t] : [t, t, [...team]]);
    const names = await namesOf(rows.map((r) => r['UserID']));
    teamToday = rows.map((r) => ({ userId: Number(r['UserID']), name: names.get(Number(r['UserID'])) ?? '', code: String(r['LeaveCode']) }));
  }
  const me = {
    balances: bal, month: summarize(myDays.get(v.id) ?? [], dayMinutes), holidays: hol.slice(0, 5),
    probation: prob ? { status: String(prob['Status']), decisionDue: ymd(prob['DecisionDue']), day: daysBetween(ymd(prob['StartDate'])!, t) + 1 } : null,
    exit: myExit ? { status: String(myExit['Status']), lwd: ymd(myExit['ApprovedLwd']) ?? ymd(myExit['RequestedLwd']) } : null,
    myPending: { leave: Number(myPending?.['myLeave'] ?? 0), regularization: Number(myPending?.['myReg'] ?? 0), teamChange: Number(myPending?.['myTeam'] ?? 0) },
    waiting: { leave: lw.length, regularization: rw.length, teamChange: Number(myPending?.['teamWaiting'] ?? 0), exit: Number(myPending?.['exitWaiting'] ?? 0) },
    teamOnLeaveToday: teamToday, hasTeam: team === 'all' || team.size > 0,
  };

  const hr = await isHr(v, 'hub_hrms_onboarding') || await isHr(v, 'hub_hrms_reports');
  if (!hr) return { hr: false, me };
  const [[c]] = await pool.query<Row[]>(
    `SELECT (SELECT COUNT(*) FROM Users WHERE UserStatus = 1 AND RoleID <> 1) AS headcount,
            (SELECT COUNT(*) FROM Users WHERE UserStatus = 1 AND DateOfJoining >= ?) AS joinedThisMonth,
            (SELECT COUNT(*) FROM HrmsLeaveRequest WHERE Status = 'APPROVED' AND FromDate <= ? AND ToDate >= ?) AS onLeaveToday,
            (SELECT COUNT(*) FROM HrmsLeaveRequest WHERE Status = 'PENDING') AS leavePending,
            (SELECT COUNT(*) FROM HrmsRegularization WHERE Status = 'PENDING') AS regPending,
            (SELECT COUNT(*) FROM HrmsDocument WHERE Scope = 'EMPLOYEE' AND Status = 'SUBMITTED' AND IsDeleted = 0) AS docsToVerify,
            (SELECT COUNT(*) FROM HrmsEmployee WHERE BgvStatus IN ('NOT_STARTED', 'IN_PROGRESS') AND OnboardingStatus <> 'COMPLETED') AS bgvOpen,
            (SELECT COUNT(*) FROM HrmsEmployee WHERE OnboardingStatus = 'IN_PROGRESS') AS onboarding,
            (SELECT COUNT(*) FROM HrmsTeamChange WHERE Status = 'PENDING') AS teamChanges`, [monthFrom, t, t]);
  const [probs, exits, [byType]] = await Promise.all([
    openProbations(), openExits(),
    pool.query<Row[]>(`SELECT LeaveCode, SUM(Days) AS d FROM HrmsLeaveRequest WHERE Status = 'APPROVED' AND YEAR(FromDate) = ? GROUP BY LeaveCode`, [year]),
  ]);
  // attendance this month across the company (worklog based), by working day
  const [byDay] = await pool.query<Row[]>(
    `SELECT WorkDate, COUNT(DISTINCT UserID) AS n FROM UserWorkData WHERE WorkDate BETWEEN ? AND ? AND COALESCE(TimeTakenToWork, 0) > 0 GROUP BY WorkDate ORDER BY WorkDate`, [addDays(t, -30), t]);
  return {
    hr: true, me,
    company: {
      headcount: Number(c?.['headcount'] ?? 0), joinedThisMonth: Number(c?.['joinedThisMonth'] ?? 0), onLeaveToday: Number(c?.['onLeaveToday'] ?? 0),
      leavePending: Number(c?.['leavePending'] ?? 0), regularizationPending: Number(c?.['regPending'] ?? 0), docsToVerify: Number(c?.['docsToVerify'] ?? 0),
      bgvOpen: Number(c?.['bgvOpen'] ?? 0), onboarding: Number(c?.['onboarding'] ?? 0), teamChanges: Number(c?.['teamChanges'] ?? 0),
      probations: probs.map((p) => ({ userId: p.userId, name: p.name, day: p.day, status: p.status, decisionDue: p.decisionDue, windowEnd: p.windowEnd, overdue: p.overdue, dueSoon: p.dueSoon })),
      exits: exits.map((e) => ({ id: e.id, name: e.person.name, type: e.type, reason: e.reason, status: e.status, lwd: e.approvedLwd ?? e.requestedLwd })),
      leaveByType: byType.map((r) => ({ code: String(r['LeaveCode']), days: Number(r['d']) })),
      presentByDay: byDay.map((r) => ({ date: ymd(r['WorkDate'])!, people: Number(r['n']) })),
    },
  };
}
