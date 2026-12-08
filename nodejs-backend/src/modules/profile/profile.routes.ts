import express, { Router } from 'express';
import { authenticate } from '../../middlewares/auth';
import { AppError } from '../../utils/AppError';
import { can } from '../access/access.service';
import * as svc from './profile.service';
import * as sheet from './details.service';

const router = Router();
router.use(authenticate);

// the signed-in person, or (for Access Management admins) someone else
function target(req: { user?: { sub?: string }; params: Record<string, string | undefined> }) {
  const me = Number(req.user?.sub);
  if (!me) throw AppError.unauthorized('Please sign in');
  const id = req.params['userId'] ? Number(req.params['userId']) : me;
  if (!Number.isInteger(id) || id <= 0) throw AppError.badRequest('Invalid user');
  return { me, id };
}

// GET /profile/activity?days=90  and  /profile/:userId/activity?days=90
// (registered before /:userId, which would otherwise take "activity" as a user id)
router.get(['/activity', '/:userId/activity'], async (req, res, next) => {
  try {
    const { me, id } = target(req);
    await svc.assertCanView(me, id);
    res.json(await svc.getActivity(id, Number(req.query['days'] ?? 90)));
  } catch (e) { next(e); }
});

// The Employee Master Information Sheet: GET the whole sheet (+ whether this viewer may edit it), PUT one section
router.get(['/details', '/:userId/details'], async (req, res, next) => {
  try {
    const { me, id } = target(req);
    await svc.assertCanView(me, id);
    res.json({ ...(await sheet.getDetails(id)), ...(await sheet.access(me, id)) });
  } catch (e) { next(e); }
});
// HR opens or locks editing for an employee: { open: true | false }
router.put('/:userId/edit-access', async (req, res, next) => {
  try {
    const { me, id } = target(req);
    if (typeof req.body?.open !== 'boolean') throw AppError.badRequest('Send { open: true | false }');
    res.json(await sheet.setEditOpen(me, id, req.body.open));
  } catch (e) { next(e); }
});
router.put(['/details/:section', '/:userId/details/:section'], async (req, res, next) => {
  try {
    const { me, id } = target(req);
    if (!(await sheet.canEdit(me, id))) throw AppError.forbidden(me === id ? 'Your profile is locked. Ask the HR Team to open it for editing.' : 'You can change only your own details.');
    res.json({ ...(await sheet.saveSection(id, String(req.params['section']), req.body ?? {}, me)), ...(await sheet.access(me, id)) });
  } catch (e) { next(e); }
});
// Mandatory documents and other verified documents (from Document Centre)
router.get(['/documents', '/:userId/documents'], async (req, res, next) => {
  try {
    const { me, id } = target(req);
    await svc.assertCanView(me, id);
    res.json(await sheet.getDocuments(id));
  } catch (e) { next(e); }
});

// Profile photo: raw JPEG / PNG / WebP body. Your own, or (Access Management → update) anyone's, e.g. when adding a user.
const image = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '3mb' });
async function mayChange(me: number, id: number) {
  if (me !== id && !(await can(me, 'accessmgmt', 'update'))) throw AppError.forbidden('You can change only your own photo.');
}
router.post(['/photo', '/:userId/photo'], image, async (req, res, next) => {
  try { const { me, id } = target(req); await mayChange(me, id); res.json({ status: true, response: { photo: await svc.savePhoto(id, req.body) } }); } catch (e) { next(e); }
});
router.delete(['/photo', '/:userId/photo'], async (req, res, next) => {
  try { const { me, id } = target(req); await mayChange(me, id); await svc.removePhoto(id); res.json({ status: true, response: { photo: null } }); } catch (e) { next(e); }
});

// GET /profile  and  /profile/:userId
router.get(['/', '/:userId'], async (req, res, next) => {
  try {
    const { me, id } = target(req);
    await svc.assertCanView(me, id);
    res.json(await svc.getProfile(id));
  } catch (e) { next(e); }
});

export default router;
