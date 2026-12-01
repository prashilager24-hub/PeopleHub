/**
 * User (read-only) API routes
 *
 * Port of Java UserController  → /api/users
 *
 * GET /api/users       — list all active, non-archived users with manager data
 * GET /api/users/:id   — get one user by ID
 *
 * Note: User creation / update / delete is owned by the existing
 * user-management module — NOT exposed here.
 */
import { Router } from 'express';
import { authenticate } from '../../middlewares/auth';
import { sendSuccess } from '../../utils/response';
import { AppError } from '../../utils/AppError';
import { pool } from '../../config/db';
import type mysql from 'mysql2/promise';

const router = Router();
router.use(authenticate);

interface UserRow extends mysql.RowDataPacket {
  UserID: number;
  RoleID: number | null;
  Name: string;
  UserEmail: string | null;
  EmployeeID: string | null;
  Designation: string | null;
  DateOfJoining: string | null;
  Band: string | null;
  EmployeeLevel: string | null;
  AppraisalCycle: string | null;
  FeedbackResolverTeam: string | null;
  ReportingManagerId: number | null;
  ReportingManagerName: string | null;
  ElManagerId: number | null;
  ElManagerName: string | null;
  Department: string | null;
}

/**
 * Mirrors Java UserService.findAllActive()
 * Optional ?primaryDepartment=<name> — returns only users whose sub-department belongs
 * to the named PrimaryDepartment (e.g. "Talent Acquisition").
 */
async function findAllActiveUsers(primaryDept?: string): Promise<UserRow[]> {
  if (primaryDept) {
    // Look up the PrimaryDepartment by name, get its sub-department IDs, then
    // return only users assigned to one of those sub-departments via DepartmentUser.
    const [deptRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT d.DepartmentID
         FROM Department d
         JOIN PrimaryDepartment pd ON pd.PrimaryDepartmentId = d.PrimaryDepartmentId
        WHERE pd.PrimaryDepartmentName LIKE ?
          AND (d.DepartmentStatus = 1 OR d.DepartmentStatus IS NULL)`,
      [`%${primaryDept}%`],
    );
    const subIds = deptRows.map((r) => r['DepartmentID'] as number);
    if (!subIds.length) return [];

    const [rows] = await pool.query<UserRow[]>(
      `SELECT DISTINCT
         u.UserID,
         u.RoleID,
         u.UserName       AS Name,
         u.UserEmail,
         u.EmployeeID,
         u.Designation,
         u.DateOfJoining,
         u.Band,
         u.EmployeeLevel,
         u.AppraisalCycle,
         u.FeedbackResolverTeam,
         rm.UserID        AS ReportingManagerId,
         rm.UserName      AS ReportingManagerName,
         el.UserID        AS ElManagerId,
         el.UserName      AS ElManagerName,
         pd.PrimaryDepartmentName AS Department
       FROM DepartmentUser du
       JOIN Users u ON u.UserID = du.UserID
         AND (u.UserStatus = 1 OR u.UserStatus IS NULL)
         AND (u.IsUserArchived = 0 OR u.IsUserArchived IS NULL)
       JOIN Department d ON d.DepartmentID = du.DepartmentID
       JOIN PrimaryDepartment pd ON pd.PrimaryDepartmentId = d.PrimaryDepartmentId
       LEFT JOIN Users rm ON rm.UserID = u.ReportingManagerID
       LEFT JOIN Users el ON el.UserID = u.ElManagerID
       WHERE du.DepartmentID IN (?)
       ORDER BY u.UserName ASC`,
      [subIds],
    );
    return rows;
  }

  const [rows] = await pool.query<UserRow[]>(
    `SELECT
       u.UserID,
       u.RoleID,
       u.UserName       AS Name,
       u.UserEmail,
       u.EmployeeID,
       u.Designation,
       u.DateOfJoining,
       u.Band,
       u.EmployeeLevel,
       u.AppraisalCycle,
       u.FeedbackResolverTeam,
       rm.UserID        AS ReportingManagerId,
       rm.UserName      AS ReportingManagerName,
       el.UserID        AS ElManagerId,
       el.UserName      AS ElManagerName,
       pd.PrimaryDepartmentName AS Department
     FROM Users u
     LEFT JOIN Users rm ON rm.UserID = u.ReportingManagerID
     LEFT JOIN Users el ON el.UserID = u.ElManagerID
     LEFT JOIN DepartmentUser du ON du.UserID = u.UserID
     LEFT JOIN Department d ON d.DepartmentID = du.DepartmentID
     LEFT JOIN PrimaryDepartment pd ON pd.PrimaryDepartmentId = d.PrimaryDepartmentId
     WHERE (u.UserStatus = 1 OR u.UserStatus IS NULL)
       AND (u.IsUserArchived = 0 OR u.IsUserArchived IS NULL)
     ORDER BY u.UserName ASC`,
  );
  return rows;
}

// GET /api/users
router.get('/', async (req, res, next) => {
  try {
    const dept = typeof req.query['primaryDepartment'] === 'string' ? req.query['primaryDepartment'] : undefined;
    sendSuccess(res, await findAllActiveUsers(dept));
  } catch (e) { next(e); }
});

// GET /api/users/:id
router.get('/:id', async (req, res, next) => {
  try {
    const userId = Number(req.params['id']);
    const users  = await findAllActiveUsers();
    const user   = users.find((u) => u.UserID === userId);
    if (!user) throw AppError.notFound(`Active user not found with id: ${userId}`);
    sendSuccess(res, user);
  } catch (e) { next(e); }
});

export default router;
