/**
 * Switch User: every active person with the user types they are shown under, highest first. Finance and HR follow the
 * app's own rules: Finance = everyone in Strategic Financial Management (its EL is the Finance Head), HR = everyone in
 * HR Operations. Those people are also listed under their level (EL, Manager …).
 */
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import { levelOf } from '../access/hierarchy';

export const SWITCH_TYPES = ['SUPER_ADMIN', 'ADMIN', 'FINANCE', 'HR', 'EL', 'FL', 'MANAGER', 'LEAD', 'EMPLOYEE', 'INTERN'] as const;
type SwitchType = (typeof SWITCH_TYPES)[number];
const FINANCE_DEPT = 'Strategic Financial Management', HR_DEPT = 'HR Operations';

/** Switch User is for the Super Admin user type only (not the Admin role) */
export async function assertSuperAdmin(userId: number) {
  const [rows] = await pool.query<mysql.RowDataPacket[]>('SELECT r.UserType FROM Users u JOIN AMRole r ON r.RoleID = u.RoleID WHERE u.UserID = ?', [userId]);
  if (rows[0]?.['UserType'] !== 'SUPER_ADMIN') throw AppError.forbidden('Only a Super Admin can switch users');
}

export async function switchOptions(userId: number) {
  await assertSuperAdmin(userId);
  const [rows] = await pool.query<mysql.RowDataPacket[]>(
    `SELECT u.UserID, u.UserName, u.UserEmail, u.RoleID, r.RoleName, r.UserType,
            (SELECT GROUP_CONCAT(DISTINCT d.DepartmentName ORDER BY d.DepartmentName SEPARATOR ', ') FROM DepartmentUser du
              JOIN Department d ON d.DepartmentID = du.DepartmentID AND d.IsDepartmentArchived = 0 WHERE du.UserID = u.UserID) AS Subs,
            EXISTS (SELECT 1 FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID AND d.IsDepartmentArchived = 0 WHERE du.UserID = u.UserID AND d.DepartmentName = ?) AS InHr,
            EXISTS (SELECT 1 FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID AND d.IsDepartmentArchived = 0 WHERE du.UserID = u.UserID AND d.DepartmentName = ?) AS InFinance,
            EXISTS (SELECT 1 FROM Department d WHERE d.IsDepartmentArchived = 0 AND d.DepartmentName = ? AND d.ExecutiveLeaderID = u.UserID) AS FinanceHead
     FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID
     WHERE u.IsUserArchived = 0 AND u.UserStatus = 1 ORDER BY u.UserName`, [HR_DEPT, FINANCE_DEPT, FINANCE_DEPT]);
  const LEVEL: Record<string, SwitchType> = { EL: 'EL', FL: 'FL', MANAGER: 'MANAGER', LEAD: 'LEAD', ASSOCIATE: 'EMPLOYEE', INTERN: 'INTERN' };
  return rows.map((r) => {
    const types = new Set<SwitchType>();
    const roleId = Number(r['RoleID']), type = String(r['UserType'] ?? ''), roleName = String(r['RoleName'] ?? '');
    if (type === 'SUPER_ADMIN' || (roleId === 1 && /^superadmin/i.test(String(r['UserEmail'])))) types.add('SUPER_ADMIN');
    else if (roleId === 1) types.add('ADMIN');
    if (Number(r['FinanceHead']) || Number(r['InFinance']) || /^finance$/i.test(roleName)) types.add('FINANCE');
    if (Number(r['InHr']) || /^hr$/i.test(roleName)) types.add('HR');
    // the level the role gives; an ADMIN type role that is not the Admin role itself (Finance, HR) has no level
    if (LEVEL[type]) types.add(LEVEL[type]!);
    else if (!types.size) types.add(type === 'ADMIN' ? 'ADMIN' : ({ el: 'EL', fl: 'FL', intern: 'INTERN', admin: 'ADMIN', employee: 'EMPLOYEE' } as const)[levelOf(roleId)]);
    return {
      id: Number(r['UserID']), name: String(r['UserName']).trim(), email: String(r['UserEmail']), role: roleName, subDepartment: String(r['Subs'] ?? ''),
      financeHead: !!Number(r['FinanceHead']), types: SWITCH_TYPES.filter((t) => types.has(t)),
    };
  });
}
