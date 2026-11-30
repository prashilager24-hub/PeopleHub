/** /t2.0/authentificationUtilization/access — Access Management (roles, departments, users, two-factor) */
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/auth';
import { requireModule } from '../../middlewares/permission';
import { validate } from '../../middlewares/validate';
import { pool } from '../../config/db';
import type mysql from 'mysql2/promise';
import * as svc from './access.service';
import { teamOf } from './team';
import * as hier from './hierarchy';
import { USER_TYPES } from './userTypes';
import { sendInvitations } from './invite.service';

const router = Router();
router.use(authenticate);

const actor = (req: { user?: { sub: string } }) => Number(req.user?.sub);
const read = requireModule('accessmgmt', 'read');
const write = requireModule('accessmgmt', 'update');
const ok = (res: { json: (b: unknown) => unknown }, data: unknown) => res.json({ status: true, statusCode: 200, response: data });

// The signed-in person's team (reporting line below them, sub departments they lead); everyone for Admin / Super Admin
router.get('/team', async (req, res, next) => {
  try {
    const team = await teamOf(actor(req), Number((req as { user?: { role?: number } }).user?.role));
    ok(res, team === 'all' ? { all: true, userIds: [] } : { all: false, userIds: [...team] });
  } catch (e) { next(e); }
});

// People Hub: the signed-in person's team by the Hierarchy (who they assess, and below them); everyone for Admin
router.get('/hierarchy-team', async (req, res, next) => {
  try {
    const team = await hier.hierarchyTeamOf(actor(req), Number((req as { user?: { role?: number } }).user?.role));
    ok(res, team === 'all' ? { all: true, userIds: [] } : { all: false, userIds: [...team] });
  } catch (e) { next(e); }
});

// What the signed-in person can open. The frontend stores this and builds the menu and route guards from it.
router.get('/me', async (req, res, next) => {
  try {
    const userId = actor(req);
    const [privileges, isSuperAdmin] = await Promise.all([svc.effectivePrivileges(userId), svc.isSuperAdmin(userId)]);
    const [[u]] = await pool.execute<mysql.RowDataPacket[]>('SELECT r.RoleName, u.UserCreateTime, u.IsNewJoiner, u.MustChangePassword FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID WHERE u.UserID = ?', [userId]);
    ok(res, { roleName: u?.['RoleName'] ?? null, joinedAt: u?.['UserCreateTime'] ?? null, isNewJoiner: !!u?.['IsNewJoiner'], mustChangePassword: Number(u?.['MustChangePassword']) === 1, rolePrivileges: JSON.stringify(privileges), privileges, isSuperAdmin });
  } catch (e) { next(e); }
});

router.get('/catalog', (_req, res) => ok(res, svc.catalog()));

// ── Roles
router.get('/roles', read, async (_req, res, next) => { try { ok(res, await svc.listRoles()); } catch (e) { next(e); } });

const RoleBody = z.object({ roleName: z.string().min(2), userType: z.enum(USER_TYPES).nullable().optional(), description: z.string().optional(), active: z.boolean().optional(), privileges: z.record(z.array(z.string())) });
router.post('/roles', requireModule('accessmgmt', 'create'), validate(RoleBody), async (req, res, next) => {
  try { ok(res, { roleId: await svc.saveRole(actor(req), req.body) }); } catch (e) { next(e); }
});
router.put('/roles/:id', write, validate(RoleBody), async (req, res, next) => {
  try { ok(res, { roleId: await svc.saveRole(actor(req), { ...req.body, roleId: Number(req.params['id']) }) }); } catch (e) { next(e); }
});
router.delete('/roles/:id', requireModule('accessmgmt', 'delete'), async (req, res, next) => {
  try { await svc.archiveRole(actor(req), Number(req.params['id'])); ok(res, { removed: true }); } catch (e) { next(e); }
});

// ── Departments
router.get('/departments', read, async (_req, res, next) => { try { ok(res, await svc.listDepartments()); } catch (e) { next(e); } });
router.put('/departments/:id', write, validate(z.object({ privileges: z.record(z.array(z.string())) })), async (req, res, next) => {
  try { await svc.setDepartmentAccess(actor(req), Number(req.params['id']), req.body.privileges); ok(res, { saved: true }); } catch (e) { next(e); }
});

// ── Users
router.get('/users', read, async (_req, res, next) => { try { ok(res, await svc.listUsers()); } catch (e) { next(e); } });
// People Hub invitations: a new temporary password by email for each chosen person (never the sender themselves)
router.post('/users/invite', write, validate(z.object({ userIds: z.array(z.number().int().positive()).min(1).max(500) })), async (req, res, next) => {
  try { ok(res, await sendInvitations(actor(req), req.body.userIds)); } catch (e) { next(e); }
});
router.put('/users/two-factor', write, validate(z.object({ userIds: z.array(z.number().int()).min(1), value: z.enum(['default', 'on', 'off']) })), async (req, res, next) => {
  try { await svc.setUserTwoFactor(actor(req), req.body.userIds, req.body.value); ok(res, { saved: true }); } catch (e) { next(e); }
});

router.get('/users/:id', read, async (req, res, next) => { try { ok(res, await svc.explainUser(Number(req.params['id']))); } catch (e) { next(e); } });
router.put('/users/:id', write, validate(z.object({ grants: z.record(z.array(z.string())).optional(), denies: z.record(z.array(z.string())).optional() })), async (req, res, next) => {
  try { await svc.setUserAccess(actor(req), Number(req.params['id']), req.body); ok(res, await svc.explainUser(Number(req.params['id']))); } catch (e) { next(e); }
});
// ── Hierarchy: the reporting ladder and each person's assessors
router.get('/hierarchy', read, async (_req, res, next) => { try { ok(res, await hier.hierarchy()); } catch (e) { next(e); } });
router.put('/hierarchy/ceo', write, validate(z.object({ userId: z.number().int() })), async (req, res, next) => {
  try { await hier.setCeo(actor(req), req.body.userId); ok(res, await hier.hierarchy()); } catch (e) { next(e); }
});
// Who reviews this person (used by the review screens; any signed-in person may ask)
router.get('/assessors/:userId', async (req, res, next) => { try { ok(res, await hier.assessorsOf(Number(req.params['userId']))); } catch (e) { next(e); } });

// ── Security
router.get('/security', read, async (_req, res, next) => { try { ok(res, await svc.security()); } catch (e) { next(e); } });
router.put('/security', write, validate(z.object({ twoFactorDefault: z.enum(['on', 'off']) })), async (req, res, next) => {
  try { await svc.setTwoFactorDefault(actor(req), req.body.twoFactorDefault); ok(res, await svc.security()); } catch (e) { next(e); }
});
router.get('/log', read, async (_req, res, next) => { try { ok(res, await svc.listLog()); } catch (e) { next(e); } });

export default router;
