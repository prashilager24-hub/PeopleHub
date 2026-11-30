/**
 * HRMS → Team Change Request and Org Chart.
 * Team change: the person picks one of their teams (sub departments) and the team they want to move to, with a reason
 * and a date. Only the new team's EL approves (Department.ExecutiveLeaderID; HR when the team has no EL). On approval
 * the person moves in DepartmentUser (their Taskly department). Their reporting manager stays as it is: HR changes it in
 * Access Management if needed.
 * Org chart: from each active person's reporting manager (Users.ReportingManagerID).
 */
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import { type Row, type Viewer, hrPeople, isHr, namesOf, notify, personOf, today, ymd } from './hrms.common';

const MOD = 'hub_hrms_team_change';
const LINK = '/hub/hrms/team-change';

async function departments() {
  const [rows] = await pool.query<Row[]>(
    `SELECT d.DepartmentID, d.DepartmentName, d.ExecutiveLeaderID, p.PrimaryDepartmentName, u.UserName AS el
     FROM Department d LEFT JOIN PrimaryDepartment p ON p.PrimaryDepartmentId = d.PrimaryDepartmentId LEFT JOIN Users u ON u.UserID = d.ExecutiveLeaderID
     WHERE d.IsDepartmentArchived = 0 AND COALESCE(d.DepartmentStatus, 1) = 1 ORDER BY p.PrimaryDepartmentName, d.DepartmentName`);
  return rows.map((r) => ({ id: Number(r['DepartmentID']), name: String(r['DepartmentName']), group: r['PrimaryDepartmentName'] ?? null, el: r['ExecutiveLeaderID'] ? { userId: Number(r['ExecutiveLeaderID']), name: String(r['el'] ?? '') } : null }));
}

async function mapChanges(rows: Row[]) {
  const depts = new Map((await departments()).map((d) => [d.id, d]));
  const [allD] = rows.length ? await pool.query<Row[]>('SELECT DepartmentID, DepartmentName FROM Department WHERE DepartmentID IN (?)', [rows.flatMap((r) => [r['FromDepartmentID'], r['ToDepartmentID']])]) : [[] as Row[]];
  const dn = new Map(allD.map((d) => [Number(d['DepartmentID']), String(d['DepartmentName'])]));
  const names = await namesOf(rows.flatMap((r) => [r['UserID'], r['ApproverID'], r['ActedBy']]));
  return rows.map((r) => ({
    id: Number(r['ChangeID']), userId: Number(r['UserID']), name: names.get(Number(r['UserID'])) ?? '',
    from: { id: Number(r['FromDepartmentID']), name: dn.get(Number(r['FromDepartmentID'])) ?? '' }, to: { id: Number(r['ToDepartmentID']), name: dn.get(Number(r['ToDepartmentID'])) ?? '', group: depts.get(Number(r['ToDepartmentID']))?.group ?? null },
    reason: String(r['Reason']), effectiveDate: ymd(r['EffectiveDate'])!, status: String(r['Status']),
    approver: r['ApproverID'] ? { userId: Number(r['ApproverID']), name: names.get(Number(r['ApproverID'])) ?? '' } : null,
    actedBy: r['ActedBy'] ? names.get(Number(r['ActedBy'])) ?? null : null, actedAt: r['ActedAt'] ? new Date(r['ActedAt']).toISOString() : null, note: r['ActionNote'] ?? null,
    createdAt: new Date(r['CreatedAt']).toISOString(),
  }));
}

export async function teamChangePage(v: Viewer) {
  const hr = await isHr(v, MOD);
  const [[mineRows], [waiting], [all], [myDepts]] = await Promise.all([
    pool.query<Row[]>('SELECT * FROM HrmsTeamChange WHERE UserID = ? ORDER BY CreatedAt DESC', [v.id]),
    pool.query<Row[]>("SELECT * FROM HrmsTeamChange WHERE Status = 'PENDING' AND ApproverID = ? ORDER BY CreatedAt", [v.id]),
    hr ? pool.query<Row[]>('SELECT * FROM HrmsTeamChange ORDER BY FIELD(Status, \'PENDING\') DESC, CreatedAt DESC LIMIT 500') : Promise.resolve([[] as Row[]]),
    pool.query<Row[]>('SELECT d.DepartmentID, d.DepartmentName FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID WHERE du.UserID = ? ORDER BY d.DepartmentName', [v.id]),
  ]);
  return {
    hr, mine: await mapChanges(mineRows), waiting: await mapChanges(waiting), all: await mapChanges(all as Row[]),
    myTeams: myDepts.map((d) => ({ id: Number(d['DepartmentID']), name: String(d['DepartmentName']) })), teams: await departments(),
  };
}

export async function requestChange(v: Viewer, input: { fromId: number; toId: number; reason: string; effectiveDate: string }) {
  if (input.fromId === input.toId) throw AppError.badRequest('Pick a different team');
  const [[inFrom]] = await pool.execute<Row[]>('SELECT 1 FROM DepartmentUser WHERE UserID = ? AND DepartmentID = ?', [v.id, input.fromId]);
  if (!inFrom) throw AppError.badRequest('You are not in that team');
  const [[already]] = await pool.execute<Row[]>('SELECT 1 FROM DepartmentUser WHERE UserID = ? AND DepartmentID = ?', [v.id, input.toId]);
  if (already) throw AppError.badRequest('You are already in that team');
  const [open] = await pool.query<Row[]>("SELECT ChangeID FROM HrmsTeamChange WHERE UserID = ? AND Status = 'PENDING'", [v.id]);
  if (open.length) throw AppError.conflict('You already have a team change request waiting');
  if (input.effectiveDate < today()) throw AppError.badRequest('The date cannot be in the past');
  const to = (await departments()).find((d) => d.id === input.toId);
  if (!to) throw AppError.badRequest('Pick a team');
  const approver = to.el && to.el.userId !== v.id ? to.el.userId : null;
  const [r] = await pool.execute<ResultSetHeader>('INSERT INTO HrmsTeamChange (UserID, FromDepartmentID, ToDepartmentID, Reason, EffectiveDate, ApproverID) VALUES (?, ?, ?, ?, ?, ?)',
    [v.id, input.fromId, input.toId, input.reason.trim(), input.effectiveDate, approver]);
  const me = await personOf(v.id);
  await notify(approver ? [approver] : await hrPeople(), `Team change request from ${me.name}`, `Wants to move to ${to.name} from ${input.effectiveDate}. "${input.reason.trim().slice(0, 120)}"`, LINK, v.id);
  return { id: r.insertId, approver: to.el };
}

export async function cancelChange(v: Viewer, id: number) {
  const [res] = await pool.execute<ResultSetHeader>("UPDATE HrmsTeamChange SET Status = 'CANCELLED', ActedBy = ?, ActedAt = NOW() WHERE ChangeID = ? AND UserID = ? AND Status = 'PENDING'", [v.id, id, v.id]);
  if (!res.affectedRows) throw AppError.badRequest('Only your own waiting request can be cancelled');
}

export async function decideChange(v: Viewer, id: number, approve: boolean, note: string | null) {
  const [[r]] = await pool.execute<Row[]>('SELECT * FROM HrmsTeamChange WHERE ChangeID = ?', [id]);
  if (!r) throw AppError.notFound('Request not found');
  if (r['Status'] !== 'PENDING') throw AppError.badRequest('This request is already decided');
  const hr = await isHr(v, MOD);
  if (Number(r['ApproverID']) !== v.id && !(hr && !r['ApproverID']) && !hr) throw AppError.forbidden('Only the new team’s EL approves this');
  if (Number(r['UserID']) === v.id) throw AppError.forbidden('You cannot approve your own request');
  if (!approve && !note?.trim()) throw AppError.badRequest('Say why you are rejecting it');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute('UPDATE HrmsTeamChange SET Status = ?, ActedBy = ?, ActedAt = NOW(), ActionNote = ? WHERE ChangeID = ?', [approve ? 'APPROVED' : 'REJECTED', v.id, note?.trim() || null, id]);
    if (approve) {
      await conn.execute('DELETE FROM DepartmentUser WHERE UserID = ? AND DepartmentID = ?', [r['UserID'], r['FromDepartmentID']]);
      await conn.execute('INSERT IGNORE INTO DepartmentUser (DepartmentID, UserID) VALUES (?, ?)', [r['ToDepartmentID'], r['UserID']]);
    }
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  const p = await personOf(Number(r['UserID']));
  await notify([r['UserID']], approve ? 'Your team change is approved' : 'Your team change was not approved', note?.trim() ? `"${note.trim().slice(0, 150)}"` : approve ? `You are now in ${p.department}.` : '', LINK, v.id, approve ? 'success' : 'warning');
  if (approve) await notify(await hrPeople(), `Team changed: ${p.name}`, `Now in ${p.department}. Check the reporting manager in Access Management.`, LINK, v.id);
}

// ── Org chart ──
export async function orgChart() {
  const [rows] = await pool.query<Row[]>(
    `SELECT u.UserID, u.UserName, u.Designation, u.EmployeeID, u.ReportingManagerID, r.RoleName,
            (SELECT GROUP_CONCAT(d.DepartmentName ORDER BY d.DepartmentName SEPARATOR ', ') FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID WHERE du.UserID = u.UserID) AS departments
     FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID WHERE u.UserStatus = 1 AND COALESCE(u.IsUserArchived, 0) = 0`);
  const active = new Set(rows.map((r) => Number(r['UserID'])));
  const people = rows.map((r) => {
    const m = r['ReportingManagerID'] == null ? null : Number(r['ReportingManagerID']);
    return {
      userId: Number(r['UserID']), name: String(r['UserName']), designation: r['Designation'] ?? null, employeeId: r['EmployeeID'] ?? null, role: r['RoleName'] ?? null,
      department: r['departments'] ?? '', managerId: m && m !== Number(r['UserID']) && active.has(m) ? m : null,
    };
  });
  // break loops (A reports to B, B to A): the person where the loop closes becomes a top-level person
  const byId = new Map(people.map((p) => [p.userId, p]));
  for (const p of people) {
    const seen = new Set<number>([p.userId]);
    let m = p.managerId;
    while (m != null) {
      if (seen.has(m)) { byId.get(m)!.managerId = null; break; } // cut the loop where it closes
      seen.add(m); m = byId.get(m)?.managerId ?? null;
    }
  }
  return { people };
}
