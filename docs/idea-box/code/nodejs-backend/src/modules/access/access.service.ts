/**
 * Access Management. What a person can open is:
 *   role access  +  access of their departments  +  their own grants  −  their own denies
 * Super Admin (role 1) always has everything, so nobody can lock the last admin out.
 */
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import { ACTIONS, CATALOG, FULL_ACCESS, MODULE_IDS, normalize, type Privileges } from './catalog';

type Row = mysql.RowDataPacket;

const parse = (text: unknown, implyRead = true): Privileges => {
  if (typeof text !== 'string' || !text) return {};
  try { return normalize(JSON.parse(text), implyRead); } catch { return {}; }
};

/** a ∪ b */
const union = (...list: Privileges[]): Privileges => {
  const out: Record<string, Set<string>> = {};
  for (const p of list) for (const [m, acts] of Object.entries(p)) { const s = (out[m] ??= new Set()); for (const a of acts as string[]) s.add(a); }
  return normalize(Object.fromEntries(Object.entries(out).map(([m, s]) => [m, [...s]])));
};

/** a − b (action by action; a module with no actions left is removed) */
const minus = (a: Privileges, b: Privileges): Privileges => {
  const out: Record<string, string[]> = {};
  for (const [m, acts] of Object.entries(a)) {
    if ((b[m] as string[] | undefined)?.includes('read')) continue; // taking away View takes away the whole module
    const left = (acts as string[]).filter((x) => !(b[m] as string[] | undefined)?.includes(x));
    if (left.length) out[m] = left;
  }
  return normalize(out);
};

export async function logChange(actor: number | null, target: 'role' | 'department' | 'user' | 'security', targetId: number | null, summary: string) {
  await pool.execute('INSERT INTO AccessLog (ActorID, Target, TargetID, Summary) VALUES (?, ?, ?, ?)', [actor, target, targetId, summary.slice(0, 500)]);
}

export async function listLog(limit = 30) {
  const [rows] = await pool.query<Row[]>(
    `SELECT l.LogID, l.Target, l.TargetID, l.Summary, l.CreatedAt, u.UserName AS actor
     FROM AccessLog l LEFT JOIN Users u ON u.UserID = l.ActorID ORDER BY l.LogID DESC LIMIT ?`, [limit]);
  return rows.map((r) => ({ id: r['LogID'], target: r['Target'], targetId: r['TargetID'], summary: r['Summary'], at: r['CreatedAt'], actor: r['actor'] ?? 'System' }));
}

// ── Roles ────────────────────────────────────────────────────────────────────

export async function listRoles() {
  const [rows] = await pool.query<Row[]>(
    `SELECT r.RoleID, r.RoleName, r.RoleDescription, r.RolePrivileges, r.RoleStatus, r.UserType,
            (SELECT COUNT(*) FROM Users u WHERE (u.RoleID = r.RoleID OR u.SecondaryRoleID = r.RoleID) AND u.IsUserArchived = 0) AS userCount
     FROM AMRole r WHERE r.IsRoleArchived = 0 ORDER BY r.RoleID`);
  return rows.map((r) => ({
    roleId: r['RoleID'], roleName: r['RoleName'], userType: r['UserType'] ?? null, description: r['RoleDescription'] ?? '', active: r['RoleStatus'] === 1,
    userCount: Number(r['userCount']), system: r['RoleID'] === 1 || r['UserType'] === 'SUPER_ADMIN', privileges: r['RoleID'] === 1 || r['UserType'] === 'SUPER_ADMIN' ? FULL_ACCESS : parse(r['RolePrivileges']),
  }));
}

export async function saveRole(actor: number, input: { roleId?: number; roleName: string; userType?: string | null; description?: string; active?: boolean; privileges: unknown }) {
  const name = input.roleName.trim();
  if (name.length < 2) throw AppError.badRequest('Give the role a name');
  const privileges = JSON.stringify(normalize(input.privileges));
  const [dupe] = await pool.execute<Row[]>('SELECT RoleID FROM AMRole WHERE RoleName = ? AND IsRoleArchived = 0 AND RoleID <> ?', [name, input.roleId ?? 0]);
  if (dupe.length) throw AppError.conflict('A role with this name already exists');

  // a removed role keeps its name (names are unique): a new role with that name brings it back; renaming onto it is refused
  const [removed] = await pool.execute<Row[]>('SELECT RoleID FROM AMRole WHERE RoleName = ? AND IsRoleArchived = 1 AND RoleID <> ?', [name, input.roleId ?? 0]);

  if (input.roleId) {
    if (input.roleId === 1) throw AppError.forbidden('Super Admin always has full access and cannot be changed');
    if (removed.length) throw AppError.conflict('A removed role still uses this name; pick another name');
    const [res] = await pool.execute<mysql.ResultSetHeader>(
      'UPDATE AMRole SET RoleName = ?, UserType = ?, RoleDescription = ?, RolePrivileges = ?, RoleStatus = ?, RoleModifyTime = NOW() WHERE RoleID = ? AND IsRoleArchived = 0',
      [name, input.userType ?? null, input.description ?? null, privileges, input.active === false ? 0 : 1, input.roleId]);
    if (!res.affectedRows) throw AppError.notFound('Role not found');
    await logChange(actor, 'role', input.roleId, `Updated role "${name}"`);
    return input.roleId;
  }
  if (removed.length) {
    const roleId = removed[0]!['RoleID'] as number;
    await pool.execute(
      'UPDATE AMRole SET IsRoleArchived = 0, UserType = ?, RoleDescription = ?, RolePrivileges = ?, RoleStatus = 1, RoleModifyTime = NOW() WHERE RoleID = ?',
      [input.userType ?? null, input.description ?? null, privileges, roleId]);
    await logChange(actor, 'role', roleId, `Created role "${name}" (brought back the removed role with this name)`);
    return roleId;
  }
  const [res] = await pool.execute<mysql.ResultSetHeader>(
    'INSERT INTO AMRole (RoleName, UserType, RoleDescription, RolePrivileges, RoleStatus, IsRoleArchived, RoleCreateTime, RoleModifyTime) VALUES (?, ?, ?, ?, 1, 0, NOW(), NOW())',
    [name, input.userType ?? null, input.description ?? null, privileges]);
  await logChange(actor, 'role', res.insertId, `Created role "${name}"`);
  return res.insertId;
}

export async function archiveRole(actor: number, roleId: number) {
  if (roleId === 1) throw AppError.forbidden('Super Admin cannot be removed');
  const [[inUse]] = await pool.execute<Row[]>('SELECT COUNT(*) AS n FROM Users WHERE (RoleID = ? OR SecondaryRoleID = ?) AND IsUserArchived = 0', [roleId, roleId]);
  if (Number(inUse!['n']) > 0) throw AppError.conflict(`${inUse!['n']} user(s) still have this role. Move them to another role first.`);
  const [[role]] = await pool.execute<Row[]>('SELECT RoleName FROM AMRole WHERE RoleID = ?', [roleId]);
  await pool.execute('UPDATE AMRole SET IsRoleArchived = 1, RoleStatus = 0 WHERE RoleID = ?', [roleId]);
  await logChange(actor, 'role', roleId, `Removed role "${role?.['RoleName'] ?? roleId}"`);
}

// ── Departments ──────────────────────────────────────────────────────────────

export async function listDepartments() {
  const [rows] = await pool.query<Row[]>(
    `SELECT d.DepartmentID, d.DepartmentName, a.Privileges,
            (SELECT COUNT(*) FROM DepartmentUser du JOIN Users u ON u.UserID = du.UserID WHERE du.DepartmentID = d.DepartmentID AND u.IsUserArchived = 0) AS memberCount
     FROM Department d LEFT JOIN DepartmentAccess a ON a.DepartmentID = d.DepartmentID
     WHERE d.IsDepartmentArchived = 0 AND d.DepartmentStatus = 1 ORDER BY d.DepartmentName`);
  return rows.map((r) => ({ departmentId: r['DepartmentID'], name: r['DepartmentName'], memberCount: Number(r['memberCount']), privileges: parse(r['Privileges']) }));
}

export async function setDepartmentAccess(actor: number, departmentId: number, privileges: unknown) {
  const [[d]] = await pool.execute<Row[]>('SELECT DepartmentName FROM Department WHERE DepartmentID = ?', [departmentId]);
  if (!d) throw AppError.notFound('Department not found');
  const clean = normalize(privileges);
  await pool.execute(
    'INSERT INTO DepartmentAccess (DepartmentID, Privileges, UpdatedBy) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE Privileges = VALUES(Privileges), UpdatedBy = VALUES(UpdatedBy)',
    [departmentId, JSON.stringify(clean), actor]);
  await logChange(actor, 'department', departmentId, `Updated department access for "${d['DepartmentName']}" (${Object.keys(clean).length} modules)`);
}

// ── Effective access ─────────────────────────────────────────────────────────

interface Layers { roleIds: number[]; roleNames: string[]; role: Privileges; departments: { id: number; name: string }[]; department: Privileges; grants: Privileges; denies: Privileges; isSuperAdmin: boolean }

// What the HR and L&D team get on top of their role, so a new HR member can manage survey templates straight away.
// It sits in the role layer: Access Management shows it there and a personal removal still takes it away.
const HR_TEAM_DEFAULTS: Privileges = {
  hr_onb_templates: [...ACTIONS], hr_eng_templates: [...ACTIONS],
};

// Appraisal duties that come from a department rather than a role; in the role layer too, so a personal removal takes them away.
// The Finance Head is the EL of Strategic Financial Management; everyone in HR Operations works as HR in the appraisal.
const FINANCE_HEAD_DEPT = 'Strategic Financial Management';
const HR_DEPT = 'HR Operations';
const FINANCE_HEAD_DEFAULTS: Privileges = { appraisal: ['read'], appr_overview: ['read'], appr_departments: [...ACTIONS],
  hubg_variable_pay: ['read'], hub_variable_pay_finance: [...ACTIONS], hub_variable_pay_eligibility: ['read'] };
const HR_DEPT_DEFAULTS: Privileges = { appraisal: ['read'], appr_hr: [...ACTIONS], appr_setup: ['read', 'update'],
  hubg_variable_pay: ['read'], hub_variable_pay_eligibility: ['read', 'update'],
  // EPA Review: HR Operations opens everyone's and writes the HR feedback
  hubg_pms: ['read'], hub_taskly_epa_review: ['read', 'update'],
  // HRMS: HR Operations runs onboarding, probation decisions, exits, leave / attendance for everyone, documents and reports
  hubg_dashboard: ['read'], hub_dashboard_hrms: ['read'], hubg_hrms: ['read'],
  hub_hrms_onboarding: [...ACTIONS], hub_hrms_probation: [...ACTIONS], hub_hrms_exit: [...ACTIONS], hub_hrms_leave: [...ACTIONS],
  hub_hrms_attendance: [...ACTIONS], hub_hrms_team_change: [...ACTIONS], hub_hrms_documents_company: ['read'], hub_hrms_documents_mine: ['read', 'create'], hub_hrms_org_chart: ['read'], hub_hrms_reports: ['read'],
  // Idea Box: All Ideas is read by HR Operations (and the Super Admin, and Executive Leaders who also review); Settings is HR Operations'
  hubg_idea_box: ['read'], hub_ideabox_all: ['read'] };

async function layersOf(userId: number): Promise<Layers> {
  const [[u]] = await pool.execute<Row[]>('SELECT RoleID, SecondaryRoleID, FeedbackResolverTeam FROM Users WHERE UserID = ?', [userId]);
  if (!u) throw AppError.notFound('User not found');
  const roleIds = [u['RoleID'], u['SecondaryRoleID']].filter((x): x is number => !!x);
  const [roles] = await pool.query<Row[]>('SELECT RoleID, RoleName, RolePrivileges, UserType FROM AMRole WHERE RoleID IN (?) AND IsRoleArchived = 0 AND RoleStatus = 1', [roleIds.length ? roleIds : [0]]);
  const [depts] = await pool.query<Row[]>(
    `SELECT DISTINCT d.DepartmentID, d.DepartmentName, d.ExecutiveLeaderID, a.Privileges,
            d.DepartmentID IN (SELECT DepartmentID FROM DepartmentUser WHERE UserID = ?) AS isMember FROM Department d
     LEFT JOIN DepartmentAccess a ON a.DepartmentID = d.DepartmentID
     WHERE d.IsDepartmentArchived = 0 AND d.DepartmentStatus = 1
       AND (d.DepartmentID IN (SELECT DepartmentID FROM DepartmentUser WHERE UserID = ?) OR d.ExecutiveLeaderID = ? OR d.FunctionalLeaderID = ?)`, [userId, userId, userId, userId]);
  const [[o]] = await pool.execute<Row[]>('SELECT Grants, Denies FROM UserAccess WHERE UserID = ?', [userId]);
  const financeHead = depts.some((d) => d['DepartmentName'] === FINANCE_HEAD_DEPT && d['ExecutiveLeaderID'] === userId);
  const hrTeam = depts.some((d) => d['DepartmentName'] === HR_DEPT && Number(d['isMember']) === 1);
  return {
    roleIds, roleNames: roles.map((r) => r['RoleName']),
    role: union(...roles.map((r) => parse(r['RolePrivileges'])), ...(['HR', 'L_D'].includes(String(u['FeedbackResolverTeam'] ?? '')) ? [HR_TEAM_DEFAULTS] : []),
      ...(financeHead ? [FINANCE_HEAD_DEFAULTS] : []), ...(hrTeam ? [HR_DEPT_DEFAULTS] : [])),
    departments: depts.map((d) => ({ id: d['DepartmentID'], name: d['DepartmentName'] })), department: union(...depts.map((d) => parse(d['Privileges']))),
    grants: parse(o?.['Grants']), denies: parse(o?.['Denies'], false), isSuperAdmin: roleIds.includes(1) || roles.some((r) => r['UserType'] === 'SUPER_ADMIN'),
  };
}

// After HR completes an exit (HRMS), the person keeps only their payslips, leave and attendance (read only) until
// HrmsEmployee.AccessUntil (last working day + 60 days); a nightly job then switches the account off.
const EXITED_KEEP: Privileges = { hubg_hrms: ['read'], hub_hrms_salary_slips: ['read'], hub_hrms_leave: ['read'], hub_hrms_attendance: ['read'] };
async function hasExited(userId: number) {
  try {
    const [[r]] = await pool.execute<Row[]>('SELECT 1 FROM HrmsEmployee WHERE UserID = ? AND ExitedOn IS NOT NULL AND ExitedOn < CURDATE()', [userId]);
    return !!r;
  } catch { return false; } // before migration 030
}

/** Admin (RoleID 1) or a Super Administrator role: full access, and every module shows in their menu */
export async function isSuperAdmin(userId: number) {
  return (await layersOf(userId)).isSuperAdmin;
}

export async function effectivePrivileges(userId: number): Promise<Privileges> {
  const l = await layersOf(userId);
  if (l.isSuperAdmin) return FULL_ACCESS;
  if (await hasExited(userId)) return EXITED_KEEP;
  return minus(union(l.role, l.department, l.grants), l.denies);
}

/** Everything the Access screen needs to show why a person can (or cannot) open each module */
export async function explainUser(userId: number) {
  const l = await layersOf(userId);
  const effective = l.isSuperAdmin ? FULL_ACCESS : minus(union(l.role, l.department, l.grants), l.denies);
  const modules = MODULE_IDS.map((id) => ({
    id, role: l.isSuperAdmin ? (FULL_ACCESS[id] ?? []) : (l.role[id] ?? []), department: l.department[id] ?? [], grants: l.grants[id] ?? [], denies: l.denies[id] ?? [], effective: effective[id] ?? [],
  }));
  return { roleNames: l.roleNames, departments: l.departments, isSuperAdmin: l.isSuperAdmin, grants: l.grants, denies: l.denies, effective, modules };
}

export async function setUserAccess(actor: number, userId: number, input: { grants?: unknown; denies?: unknown }) {
  const [[u]] = await pool.execute<Row[]>('SELECT UserName, RoleID FROM Users WHERE UserID = ?', [userId]);
  if (!u) throw AppError.notFound('User not found');
  if (u['RoleID'] === 1) throw AppError.forbidden('Super Admin always has full access');
  const grants = normalize(input.grants), denies = normalize(input.denies, false);
  await pool.execute(
    'INSERT INTO UserAccess (UserID, Grants, Denies, UpdatedBy) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE Grants = VALUES(Grants), Denies = VALUES(Denies), UpdatedBy = VALUES(UpdatedBy)',
    [userId, JSON.stringify(grants), JSON.stringify(denies), actor]);
  await logChange(actor, 'user', userId, `Updated access for ${u['UserName']} (${Object.keys(grants).length} extra, ${Object.keys(denies).length} removed)`);
}

/** Does this person hold `action` on `module`? */
export async function can(userId: number, module: string, action: (typeof ACTIONS)[number] = 'read') {
  return !!(await effectivePrivileges(userId))[module]?.includes(action);
}

// ── Users overview ───────────────────────────────────────────────────────────

export async function listUsers() {
  const [rows] = await pool.query<Row[]>(
    `SELECT u.UserID, u.UserName, u.UserEmail, u.EmployeeID, u.RoleID, u.SecondaryRoleID, u.UserStatus, u.TwoFactor, u.UserRole, u.MustChangePassword, u.InvitedAt,
            r.RoleName, r.UserType, r2.RoleName AS SecondaryRoleName,
            (SELECT GROUP_CONCAT(d.DepartmentName ORDER BY d.DepartmentName SEPARATOR '||') FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID WHERE du.UserID = u.UserID) AS departments,
            (a.UserID IS NOT NULL AND (a.Grants NOT IN ('{}', 'null') OR a.Denies NOT IN ('{}', 'null'))) AS hasOverrides
     FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID LEFT JOIN AMRole r2 ON r2.RoleID = u.SecondaryRoleID LEFT JOIN UserAccess a ON a.UserID = u.UserID
     WHERE u.IsUserArchived = 0 ORDER BY u.UserName`);
  const def = await twoFactorDefault();
  return rows.map((r) => ({
    userId: r['UserID'], name: r['UserName'], email: r['UserEmail'], employeeId: r['EmployeeID'], roleId: r['RoleID'], roleName: r['RoleName'] ?? 'No role',
    userType: r['UserType'] ?? null, userRole: r['UserRole'] ?? null,
    secondaryRoleId: r['SecondaryRoleID'] ?? null, secondaryRoleName: r['SecondaryRoleName'] ?? null, active: r['UserStatus'] === 1,
    departments: r['departments'] ? String(r['departments']).split('||') : [],
    twoFactor: r['TwoFactor'] === null ? 'default' : r['TwoFactor'] ? 'on' : 'off',
    twoFactorEffective: r['TwoFactor'] === null ? def : !!r['TwoFactor'],
    hasOverrides: !!Number(r['hasOverrides']),
    // People Hub invitation: when it was last sent, and whether they still have to set their own password
    invitedAt: r['InvitedAt'] ?? null, mustChangePassword: Number(r['MustChangePassword']) === 1,
  }));
}

// ── Two-factor ───────────────────────────────────────────────────────────────

export async function twoFactorDefault(): Promise<boolean> {
  const [[r]] = await pool.execute<Row[]>("SELECT SettingValue FROM AppSetting WHERE SettingKey = 'twoFactorDefault'");
  return (r?.['SettingValue'] ?? 'on') !== 'off';
}

/** Is a sign-in code required for this person? */
export async function twoFactorRequired(user: { UserID: number; TwoFactor?: number | null }): Promise<boolean> {
  if (user.TwoFactor === 1) return true;
  if (user.TwoFactor === 0) return false;
  return twoFactorDefault();
}

export async function security() {
  const users = await listUsers();
  return {
    twoFactorDefault: (await twoFactorDefault()) ? 'on' : 'off',
    totals: { users: users.length, withTwoFactor: users.filter((u) => u.twoFactorEffective).length, withoutTwoFactor: users.filter((u) => !u.twoFactorEffective).length },
  };
}

export async function setTwoFactorDefault(actor: number, value: 'on' | 'off') {
  await pool.execute("INSERT INTO AppSetting (SettingKey, SettingValue) VALUES ('twoFactorDefault', ?) ON DUPLICATE KEY UPDATE SettingValue = VALUES(SettingValue)", [value]);
  await logChange(actor, 'security', null, `Two-factor sign-in turned ${value} by default`);
}

export async function setUserTwoFactor(actor: number, userIds: number[], value: 'default' | 'on' | 'off') {
  if (!userIds.length) return;
  await pool.query('UPDATE Users SET TwoFactor = ? WHERE UserID IN (?)', [value === 'default' ? null : value === 'on' ? 1 : 0, userIds]);
  await logChange(actor, 'security', userIds.length === 1 ? userIds[0]! : null, `Two-factor set to "${value}" for ${userIds.length} user(s)`);
}

export const catalog = () => CATALOG;
