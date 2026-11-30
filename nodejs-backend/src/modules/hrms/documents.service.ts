/**
 * HRMS → Document Centre and file uploads.
 * Files are stored in the database (HrmsFile, up to 5 MB) so the server needs no upload folder.
 * Company documents: HR uploads (policies, handbook, forms, holiday list); everyone can read them.
 * Employee documents: each person's own (the onboarding checklist + letters HR uploads); HR verifies or rejects.
 */
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import { type Row, type Viewer, isHr, namesOf, notify, personOf } from './hrms.common';

const MOD = 'hub_hrms_documents';
export const MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = {
  pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
};
export const COMPANY_CATEGORIES = ['Policy', 'Handbook', 'Form', 'Holiday List', 'Announcement', 'Other'];
/** What every new joiner hands in (Onboarding → Document Collection) */
export const ONBOARDING_DOCS = [
  { key: 'PHOTO', label: 'Passport-size photo', required: true },
  { key: 'PAN', label: 'PAN card', required: true },
  { key: 'AADHAAR', label: 'Aadhaar card', required: true },
  { key: 'ADDRESS', label: 'Address proof', required: true },
  { key: 'EDUCATION', label: 'Highest education certificate', required: true },
  { key: 'RELIEVING', label: 'Relieving / experience letter (last job)', required: false },
  { key: 'PAYSLIPS', label: 'Last 3 payslips (last job)', required: false },
  { key: 'BANK', label: 'Bank details / cancelled cheque', required: true },
];
export const LETTER_CATEGORIES = ['OFFER_LETTER', 'APPOINTMENT_LETTER', 'CONFIRMATION_LETTER', 'RELIEVING_LETTER', 'OTHER'];
const LABEL: Record<string, string> = {
  ...Object.fromEntries(ONBOARDING_DOCS.map((d) => [d.key, d.label])), OFFER_LETTER: 'Offer letter', APPOINTMENT_LETTER: 'Appointment letter',
  CONFIRMATION_LETTER: 'Confirmation letter', RELIEVING_LETTER: 'Relieving letter', OTHER: 'Other',
};

export async function saveFile(v: Viewer, name: string, body: Buffer) {
  const clean = name.replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(-200) || 'file';
  const ext = clean.split('.').pop()?.toLowerCase() ?? '';
  const mime = TYPES[ext];
  if (!mime) throw AppError.badRequest('Allowed files: pdf, doc, docx, xls, xlsx, ppt, pptx, txt, jpg, jpeg, png');
  if (!body.length) throw AppError.badRequest('The file is empty');
  if (body.length > MAX_BYTES) throw AppError.badRequest('Files can be up to 5 MB');
  const [r] = await pool.execute<ResultSetHeader>('INSERT INTO HrmsFile (FileName, MimeType, SizeBytes, Content, UploadedBy) VALUES (?, ?, ?, ?, ?)', [clean, mime, body.length, body, v.id]);
  return { id: r.insertId, name: clean, size: body.length };
}

/** A file, if this viewer may open it: their own upload, an attachment of something they can see, a company document, or HR */
export async function readFile(v: Viewer, id: number) {
  const [[f]] = await pool.execute<Row[]>('SELECT * FROM HrmsFile WHERE FileID = ?', [id]);
  if (!f) throw AppError.notFound('File not found');
  let ok = Number(f['UploadedBy']) === v.id || v.role === 1;
  if (!ok) {
    const [[d]] = await pool.execute<Row[]>('SELECT Scope, UserID FROM HrmsDocument WHERE FileID = ? AND IsDeleted = 0 LIMIT 1', [id]);
    if (d && (d['Scope'] === 'COMPANY' || Number(d['UserID']) === v.id)) ok = true;
  }
  if (!ok) {
    const [[e]] = await pool.execute<Row[]>(
      'SELECT x.UserID, x.ApproverID FROM HrmsExit x LEFT JOIN HrmsExitEvent ev ON ev.ExitID = x.ExitID WHERE x.AttachmentFileID = ? OR ev.FileID = ? LIMIT 1', [id, id]);
    if (e && (Number(e['UserID']) === v.id || Number(e['ApproverID']) === v.id)) ok = true;
    if (e && !ok) ok = await isHr(v, 'hub_hrms_exit');
  }
  if (!ok) ok = (await isHr(v, MOD)) || (await isHr(v, 'hub_hrms_onboarding'));
  if (!ok) throw AppError.forbidden('You cannot open this file');
  return { name: String(f['FileName']), mime: String(f['MimeType']), content: f['Content'] as Buffer };
}

async function map(rows: Row[]) {
  const names = await namesOf(rows.flatMap((r) => [r['UploadedBy'], r['VerifiedBy'], r['UserID']]));
  const [files] = rows.length ? await pool.query<Row[]>('SELECT FileID, FileName, SizeBytes FROM HrmsFile WHERE FileID IN (?)', [rows.map((r) => r['FileID'])]) : [[] as Row[]];
  const fm = new Map(files.map((f) => [Number(f['FileID']), f]));
  return rows.map((r) => ({
    id: Number(r['DocumentID']), scope: String(r['Scope']), userId: r['UserID'] == null ? null : Number(r['UserID']), owner: r['UserID'] ? names.get(Number(r['UserID'])) ?? '' : null,
    category: String(r['Category']), categoryLabel: LABEL[String(r['Category'])] ?? String(r['Category']), title: String(r['Title']),
    file: { id: Number(r['FileID']), name: String(fm.get(Number(r['FileID']))?.['FileName'] ?? ''), size: Number(fm.get(Number(r['FileID']))?.['SizeBytes'] ?? 0) },
    status: String(r['Status']), remarks: r['Remarks'] ?? '', uploadedBy: names.get(Number(r['UploadedBy'])) ?? '', uploadedAt: new Date(r['UploadedAt']).toISOString(),
    verifiedBy: r['VerifiedBy'] ? names.get(Number(r['VerifiedBy'])) ?? '' : null, verifiedAt: r['VerifiedAt'] ? new Date(r['VerifiedAt']).toISOString() : null,
  }));
}

export async function company() {
  const [rows] = await pool.query<Row[]>("SELECT * FROM HrmsDocument WHERE Scope = 'COMPANY' AND IsDeleted = 0 ORDER BY Category, Title");
  return map(rows);
}
export async function ofPerson(userId: number) {
  const [rows] = await pool.query<Row[]>("SELECT * FROM HrmsDocument WHERE Scope = 'EMPLOYEE' AND UserID = ? AND IsDeleted = 0 ORDER BY UploadedAt DESC", [userId]);
  return map(rows);
}

/** The Document Centre page */
export async function page(v: Viewer, userId: number | null) {
  const hr = await isHr(v, MOD);
  const target = userId && userId !== v.id ? userId : v.id;
  if (target !== v.id && !hr) throw AppError.forbidden('You can see only your own documents');
  return {
    hr, company: await company(), person: await personOf(target), documents: await ofPerson(target),
    checklist: ONBOARDING_DOCS, companyCategories: COMPANY_CATEGORIES, letterCategories: LETTER_CATEGORIES.map((k) => ({ key: k, label: LABEL[k] })),
  };
}

export async function add(v: Viewer, input: { scope: 'COMPANY' | 'EMPLOYEE'; userId: number | null; category: string; title: string; fileId: number }) {
  const hr = await isHr(v, MOD) || await isHr(v, 'hub_hrms_onboarding');
  if (input.scope === 'COMPANY' && !hr) throw AppError.forbidden('Only HR adds company documents');
  const userId = input.scope === 'EMPLOYEE' ? (input.userId ?? v.id) : null;
  if (userId && userId !== v.id && !hr) throw AppError.forbidden('You can add only your own documents');
  const [[f]] = await pool.execute<Row[]>('SELECT UploadedBy FROM HrmsFile WHERE FileID = ?', [input.fileId]);
  if (!f || Number(f['UploadedBy']) !== v.id) throw AppError.badRequest('Upload the file first');
  // one current copy of each onboarding document: a new upload replaces the old one
  if (userId && ONBOARDING_DOCS.some((d) => d.key === input.category)) {
    await pool.execute("UPDATE HrmsDocument SET IsDeleted = 1 WHERE Scope = 'EMPLOYEE' AND UserID = ? AND Category = ? AND IsDeleted = 0", [userId, input.category]);
  }
  const byHr = hr && (input.scope === 'COMPANY' || userId !== v.id);
  const [r] = await pool.execute<ResultSetHeader>(
    'INSERT INTO HrmsDocument (Scope, UserID, Category, Title, FileID, Status, UploadedBy, VerifiedBy, VerifiedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [input.scope, userId, input.category, input.title.trim() || LABEL[input.category] || input.category, input.fileId, byHr ? 'VERIFIED' : 'SUBMITTED', v.id, byHr ? v.id : null, byHr ? new Date() : null]);
  if (userId && userId !== v.id) await notify([userId], 'A document was added for you', `${input.title.trim() || LABEL[input.category]} is in your Document Centre.`, '/hub/hrms/documents', v.id);
  return { id: r.insertId };
}

export async function verify(v: Viewer, id: number, ok: boolean, remarks: string) {
  if (!(await isHr(v, MOD)) && !(await isHr(v, 'hub_hrms_onboarding'))) throw AppError.forbidden('Only HR verifies documents');
  if (!ok && !remarks.trim()) throw AppError.badRequest('Say what is wrong so they can upload it again');
  const [[d]] = await pool.execute<Row[]>("SELECT UserID, Title FROM HrmsDocument WHERE DocumentID = ? AND Scope = 'EMPLOYEE'", [id]);
  if (!d) throw AppError.notFound('Document not found');
  await pool.execute('UPDATE HrmsDocument SET Status = ?, Remarks = ?, VerifiedBy = ?, VerifiedAt = NOW() WHERE DocumentID = ?', [ok ? 'VERIFIED' : 'REJECTED', remarks.trim() || null, v.id, id]);
  if (!ok) await notify([d['UserID']], `Please upload ${d['Title']} again`, remarks.trim().slice(0, 200), '/hub/hrms/documents', v.id, 'warning');
}

export async function remove(v: Viewer, id: number) {
  const [[d]] = await pool.execute<Row[]>('SELECT Scope, UserID, UploadedBy, Status FROM HrmsDocument WHERE DocumentID = ? AND IsDeleted = 0', [id]);
  if (!d) throw AppError.notFound('Document not found');
  const hr = await isHr(v, MOD);
  const own = d['Scope'] === 'EMPLOYEE' && Number(d['UserID']) === v.id && Number(d['UploadedBy']) === v.id && d['Status'] !== 'VERIFIED';
  if (!hr && !own) throw AppError.forbidden('You cannot remove this document');
  await pool.execute('UPDATE HrmsDocument SET IsDeleted = 1 WHERE DocumentID = ?', [id]);
}

/** Onboarding checklist progress for many people: verified / submitted of the required ones */
export async function checklistProgress(userIds: number[]) {
  if (!userIds.length) return new Map<number, { verified: number; submitted: number; rejected: number; required: number }>();
  const [rows] = await pool.query<Row[]>(
    "SELECT UserID, Category, Status FROM HrmsDocument WHERE Scope = 'EMPLOYEE' AND IsDeleted = 0 AND UserID IN (?) AND Category IN (?)", [userIds, ONBOARDING_DOCS.filter((d) => d.required).map((d) => d.key)]);
  const required = ONBOARDING_DOCS.filter((d) => d.required).length;
  const out = new Map<number, { verified: number; submitted: number; rejected: number; required: number }>();
  for (const id of userIds) {
    const mine = rows.filter((r) => Number(r['UserID']) === id);
    out.set(id, { verified: mine.filter((r) => r['Status'] === 'VERIFIED').length, submitted: mine.filter((r) => r['Status'] === 'SUBMITTED').length, rejected: mine.filter((r) => r['Status'] === 'REJECTED').length, required });
  }
  return out;
}
