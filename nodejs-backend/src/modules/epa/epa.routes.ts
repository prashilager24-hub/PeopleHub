/**
 * /t2.0/authentificationUtilization/epa — People Hub → PMS → EPA Review (Access Management page hub_taskly_epa_review).
 * Upload: raw .xlsx body with the file name in X-File-Name; ?dryRun=1 only checks the file.
 */
import express, { Router } from 'express';
import { authenticate } from '../../middlewares/auth';
import { requireModule } from '../../middlewares/permission';
import { AppError } from '../../utils/AppError';
import { who, wrap } from '../hrms/hrms.common';
import * as epa from './epa.service';

const router = Router();
router.use(authenticate, requireModule(epa.EPA_MODULE));

const idOf = (v: unknown, fallback?: number) => {
  if ((v === undefined || v === '') && fallback) return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw AppError.badRequest('Bad id');
  return n;
};

router.get('/', wrap((req) => epa.page(who(req), idOf(req.query['userId'], who(req).id))));
router.get('/people', wrap((req) => epa.people(who(req))));
router.post('/upload', express.raw({ type: () => true, limit: '6mb' }), wrap((req) => {
  if (!Buffer.isBuffer(req.body)) throw AppError.badRequest('Send the Excel file as the request body');
  const name = decodeURIComponent(String(req.header('x-file-name') ?? ''));
  return epa.upload(who(req), idOf(req.query['userId'], who(req).id), name, req.body, req.query['dryRun'] === '1');
}));
router.delete('/:userId/:key', wrap(async (req) => { await epa.removeQuarter(who(req), idOf(req.params['userId']), String(req.params['key'])); return { removed: true }; }));
router.get('/file/:uploadId', (req, res, next) => {
  epa.file(who(req), idOf(req.params['uploadId'])).then((f) => {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`);
    res.send(f.content);
  }).catch(next);
});

export default router;
