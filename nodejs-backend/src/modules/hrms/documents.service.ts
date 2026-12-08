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
import { emailHtml } from '../notifications/notifications.service';
import { sendMail } from '../../utils/mailer';
import { logger } from '../../config/logger';

const MOD = 'hub_hrms_documents';
/** HR in the Document Centre: HR (update access) and the Super Admin. The Admin user type only reads, like any employee. */
async function docHr(v: Viewer, module = MOD) {
  const [[t]] = await pool.execute<Row[]>('SELECT r.UserType FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID WHERE u.UserID = ?', [v.id]);
  if (t?.['UserType'] === 'ADMIN') return false;
  return isHr(v, module);
}
export const MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = {
  pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain', gif: 'image/gif', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
};
export const COMPANY_CATEGORIES = ['Policy and Process', 'HandBook', 'Holiday Calendars', 'Others'];
/** Who a company document can be shown to (HrmsEmployee.EmploymentType) */
export const EMPLOYEE_TYPES: Record<string, string> = {
  INTERN: 'Intern', FT_PERMANENT: 'Full-time permanent', FT_CONTRACT: 'Full-time contract', FT_CONSULTANT: 'Full-time consultant', PT_CONSULTANT: 'Part-time consultant',
};
/** Company and HR-added documents are PDF or Word only (joining documents also take photos) */
const DOC_EXTS = ['pdf', 'doc', 'docx'];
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
const LABEL: Record<string, string> = {
  ...Object.fromEntries(ONBOARDING_DOCS.map((d) => [d.key, d.label])), OFFER_LETTER: 'Offer letter', APPOINTMENT_LETTER: 'Appointment letter',
  CONFIRMATION_LETTER: 'Confirmation letter', RELIEVING_LETTER: 'Relieving letter', OTHER: 'Other',
};

export async function saveFile(v: Viewer, name: string, body: Buffer) {
  const clean = name.replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(-200) || 'file';
  const ext = clean.split('.').pop()?.toLowerCase() ?? '';
  const mime = TYPES[ext];
  if (!mime) throw AppError.badRequest('Allowed files: pdf, xls, xlsx, doc, docx, txt, ppt, pptx, gif, jpg, jpeg, png');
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
    // company documents, and a person's own documents once HR has published them
    const [[d]] = await pool.execute<Row[]>('SELECT Scope, UserID, IsPublished FROM HrmsDocument WHERE FileID = ? AND IsDeleted = 0 AND IsPublished = 1 LIMIT 1', [id]);
    if (d && (d['Scope'] === 'COMPANY' || Number(d['UserID']) === v.id)) ok = true;
  }
  if (!ok) {
    const [[e]] = await pool.execute<Row[]>(
      'SELECT x.UserID, x.ApproverID FROM HrmsExit x LEFT JOIN HrmsExitEvent ev ON ev.ExitID = x.ExitID WHERE x.AttachmentFileID = ? OR ev.FileID = ? LIMIT 1', [id, id]);
    if (e && (Number(e['UserID']) === v.id || Number(e['ApproverID']) === v.id)) ok = true;
    if (e && !ok) ok = await isHr(v, 'hub_hrms_exit');
  }
  if (!ok) ok = (await docHr(v)) || (await docHr(v, 'hub_hrms_onboarding'));
  if (!ok) throw AppError.forbidden('You cannot open this file');
  return { name: String(f['FileName']), mime: String(f['MimeType']), content: f['Content'] as Buffer };
}

/** Document Centre never names the HR person who sent, asked for or checked a document */
const HR_TEAM = 'HR Team';

/** `ackUser`: whose acknowledgement company documents show (the viewer's); employee documents use their owner */
async function map(rows: Row[], ackUser?: number) {
  const names = await namesOf(rows.flatMap((r) => [r['UploadedBy'], r['VerifiedBy'], r['UserID']]));
  const [cats] = await pool.query<Row[]>('SELECT Code, Description FROM HrmsDocCategory');
  const catLabel = new Map(cats.map((c) => [String(c['Code']), String(c['Description'])]));
  const owners = [...new Set(rows.map((r) => r['UserID']).filter(Boolean))];
  const [deps] = owners.length ? await pool.query<Row[]>("SELECT du.UserID, GROUP_CONCAT(CONCAT_WS(' · ', pd.PrimaryDepartmentName, d.DepartmentName) ORDER BY d.DepartmentName SEPARATOR ', ') AS Dept FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID LEFT JOIN PrimaryDepartment pd ON pd.PrimaryDepartmentId = d.PrimaryDepartmentId WHERE du.UserID IN (?) GROUP BY du.UserID", [owners]) : [[] as Row[]];
  const deptOfUser = new Map(deps.map((x) => [Number(x['UserID']), String(x['Dept'] ?? '')]));
  const [replies] = rows.length ? await pool.query<Row[]>('SELECT DocumentID, FileID, Note, RepliedAt, Status, Remarks FROM HrmsDocumentReply WHERE DocumentID IN (?)', [rows.map((r) => r['DocumentID'])]) : [[] as Row[]];
  const replyOf = new Map(replies.map((x) => [Number(x['DocumentID']), x]));
  const [files] = rows.length ? await pool.query<Row[]>('SELECT FileID, FileName, SizeBytes FROM HrmsFile WHERE FileID IN (?)', [[...rows.map((r) => r['FileID']), ...replies.map((x) => x['FileID'])]]) : [[] as Row[]];
  const fm = new Map(files.map((f) => [Number(f['FileID']), f]));
  const ackIds = rows.filter((r) => Number(r['AckRequired']) === 1).map((r) => r['DocumentID']);
  const [acks] = ackIds.length ? await pool.query<Row[]>('SELECT DocumentID, UserID, AckAt FROM HrmsDocumentAck WHERE DocumentID IN (?)', [ackIds]) : [[] as Row[]];
  const ackAt = new Map(acks.map((a) => [`${a['DocumentID']}:${a['UserID']}`, new Date(a['AckAt']).toISOString()]));
  const ackCount = new Map<number, number>();
  for (const a of acks) ackCount.set(Number(a['DocumentID']), (ackCount.get(Number(a['DocumentID'])) ?? 0) + 1);
  return rows.map((r) => ({
    published: Number(r['IsPublished']) === 1, publishedAt: r['PublishedAt'] ? new Date(r['PublishedAt']).toISOString() : null,
    ackRequired: Number(r['AckRequired']) === 1, instruction: r['Instruction'] ?? '', acknowledgedAt: ackAt.get(`${r['DocumentID']}:${r['UserID'] ?? ackUser}`) ?? null, ackCount: r['UserID'] == null ? ackCount.get(Number(r['DocumentID'])) ?? 0 : null,
    employeeTypes: r['EmployeeTypes'] ? String(r['EmployeeTypes']).split(',') : [],
    id: Number(r['DocumentID']), scope: String(r['Scope']), userId: r['UserID'] == null ? null : Number(r['UserID']), owner: r['UserID'] ? names.get(Number(r['UserID'])) ?? '' : null,
    category: String(r['Category']), categoryLabel: catLabel.get(String(r['Category'])) ?? LABEL[String(r['Category'])] ?? String(r['Category']), title: String(r['Title']),
    uploadedById: Number(r['UploadedBy']),
    reply: (() => {
      const x = replyOf.get(Number(r['DocumentID']));
      if (!x) return null;
      const f = fm.get(Number(x['FileID']));
      return { file: { id: Number(x['FileID']), name: String(f?.['FileName'] ?? ''), size: Number(f?.['SizeBytes'] ?? 0) }, note: x['Note'] ?? '', at: new Date(x['RepliedAt']).toISOString(), status: String(x['Status'] ?? 'SUBMITTED'), remarks: x['Remarks'] ?? '' };
    })(),
    description: r['Description'] ?? '', department: r['UserID'] ? deptOfUser.get(Number(r['UserID'])) ?? '' : '',
    file: { id: Number(r['FileID']), name: String(fm.get(Number(r['FileID']))?.['FileName'] ?? ''), size: Number(fm.get(Number(r['FileID']))?.['SizeBytes'] ?? 0) },
    status: String(r['Status']), remarks: r['Remarks'] ?? '', uploadedBy: r['UserID'] != null && Number(r['UploadedBy']) === Number(r['UserID']) ? names.get(Number(r['UploadedBy'])) ?? '' : HR_TEAM, uploadedAt: new Date(r['UploadedAt']).toISOString(),
    verifiedBy: r['VerifiedBy'] ? HR_TEAM : null, verifiedAt: r['VerifiedAt'] ? new Date(r['VerifiedAt']).toISOString() : null,
  }));
}

/** Company documents: HR sees all; everyone else only those meant for their employee type (or for everyone) */
export async function company(viewer?: { hr: boolean; userId: number }) {
  const [rows] = await pool.query<Row[]>("SELECT * FROM HrmsDocument WHERE Scope = 'COMPANY' AND IsDeleted = 0 ORDER BY Category, Title");
  if (!viewer || viewer.hr) return map(rows, viewer?.userId);
  const [[e]] = await pool.query<Row[]>('SELECT EmploymentType FROM HrmsEmployee WHERE UserID = ?', [viewer.userId]);
  const type = String(e?.['EmploymentType'] ?? '');
  return map(rows.filter((r) => !r['EmployeeTypes'] || (type && String(r['EmployeeTypes']).split(',').includes(type))), viewer.userId);
}
/** A person's documents; HR (opening someone else's) also sees the ones not published yet */
export async function ofPerson(userId: number, withDrafts = false) {
  const [rows] = await pool.query<Row[]>(`SELECT * FROM HrmsDocument WHERE Scope = 'EMPLOYEE' AND UserID = ? AND IsDeleted = 0 ${withDrafts ? '' : 'AND IsPublished = 1'} ORDER BY UploadedAt DESC`, [userId]);
  return map(rows);
}

/** The Document Centre page */
export async function page(v: Viewer, userId: number | null) {
  const hr = await docHr(v);
  const target = userId && userId !== v.id ? userId : v.id;
  if (target !== v.id && !hr) throw AppError.forbidden('You can see only your own documents');
  return {
    hr, company: await company({ hr, userId: v.id }), person: await personOf(target), documents: await ofPerson(target, hr && target !== v.id),
    checklist: ONBOARDING_DOCS, companyCategories: COMPANY_CATEGORIES, employeeTypes: Object.entries(EMPLOYEE_TYPES).map(([key, label]) => ({ key, label })), categories: await categories(), requests: await requestsOf(target),
  };
}

export interface AddInput { requestId?: number; scope: 'COMPANY' | 'EMPLOYEE'; userId: number | null; category: string; title: string; description?: string; publish?: boolean; fileId: number; ackRequired?: boolean; instruction?: string; employeeTypes?: string[] }
export async function add(v: Viewer, input: AddInput) {
  const hr = await docHr(v) || await docHr(v, 'hub_hrms_onboarding');
  if (input.scope === 'COMPANY' && !hr) throw AppError.forbidden('Only HR adds company documents');
  const userId = input.scope === 'EMPLOYEE' ? (input.userId ?? v.id) : null;
  if (userId && userId !== v.id && !hr) throw AppError.forbidden('You can add only your own documents');
  // an employee uploads only what HR asked for: through the request, never on their own
  if (userId === v.id && !hr && !input.requestId) throw AppError.forbidden('Upload a document when HR asks for it: use Upload on the request in My Documents');
  const [[f]] = await pool.execute<Row[]>('SELECT UploadedBy, FileName FROM HrmsFile WHERE FileID = ?', [input.fileId]);
  if (!f || Number(f['UploadedBy']) !== v.id) throw AppError.badRequest('Upload the file first');
  // answering an HR request: the request decides the category
  let request: Row | undefined;
  if (input.requestId) {
    [[request]] = await pool.execute<Row[]>("SELECT * FROM HrmsDocRequest WHERE RequestID = ? AND Status = 'OPEN'", [input.requestId]);
    if (!request || Number(request['UserID']) !== v.id || userId !== v.id) throw AppError.badRequest('This request is not open for you');
    input = { ...input, category: String(request['Category']) };
  }
  const joining = !!userId && ONBOARDING_DOCS.some((d) => d.key === input.category);
  const title = input.title.trim();
  if (!joining) {
    if (title.length < 2) throw AppError.badRequest('Name the document');
    const ext = String(f['FileName']).split('.').pop()?.toLowerCase() ?? '';
    // company documents are PDF or Word; a person's documents take any of the usual office files and images
    if (input.scope === 'COMPANY' && !DOC_EXTS.includes(ext)) throw AppError.badRequest('The document must be a PDF or Word file (pdf, doc, docx)');
  }
  if (input.scope === 'EMPLOYEE') {
    if (!(await categoryOk(input.category))) throw AppError.badRequest('Pick a category from the list');
  }
  if (input.scope === 'COMPANY' && !COMPANY_CATEGORIES.includes(input.category)) throw AppError.badRequest(`Pick a type: ${COMPANY_CATEGORIES.join(', ')}`);
  // company documents are for everyone (no employee-type choice any more)
  const types: string[] = [];
  const ack = !!input.ackRequired && (input.scope === 'COMPANY' || userId !== v.id);
  const instruction = (input.instruction ?? '').trim().slice(0, 1000) || null;
  if (ack && !instruction) throw AppError.badRequest('Write the instructions for employees: what they should read and agree to');
  // one current copy of each onboarding document: a new upload replaces the old one
  if (userId && joining) {
    await pool.execute("UPDATE HrmsDocument SET IsDeleted = 1 WHERE Scope = 'EMPLOYEE' AND UserID = ? AND Category = ? AND IsDeleted = 0", [userId, input.category]);
  }
  const byHr = hr && (input.scope === 'COMPANY' || userId !== v.id);
  // what HR adds for another person waits (not published) until HR presses Publish; the person's own uploads and company documents are live
  const forOther = input.scope === 'EMPLOYEE' && !!userId && userId !== v.id && !joining;
  const live = !forOther || !!input.publish;
  const [r] = await pool.execute<ResultSetHeader>(
    `INSERT INTO HrmsDocument (Scope, UserID, Category, Title, Description, FileID, Status, UploadedBy, VerifiedBy, VerifiedAt, IsPublished, PublishedAt, AckRequired, Instruction, EmployeeTypes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [input.scope, userId, input.category, title || LABEL[input.category] || input.category, (input.description ?? '').trim().slice(0, 500) || null, input.fileId, byHr ? 'VERIFIED' : 'SUBMITTED', v.id, byHr ? v.id : null, byHr ? new Date() : null,
      live ? 1 : 0, live ? new Date() : null, ack ? 1 : 0, ack ? instruction : null, input.scope === 'COMPANY' && types.length ? types.join(',') : null]);
  // HR published it for a person: they are told in the application and by email
  if (forOther && live && userId) await announce([userId], title || LABEL[input.category] || input.category, ack, v.id);
  if (request) {
    await pool.execute("UPDATE HrmsDocRequest SET Status = 'FULFILLED', DocumentID = ?, FulfilledAt = NOW() WHERE RequestID = ?", [r.insertId, request['RequestID']]);
    const [[u]] = await pool.execute<Row[]>('SELECT UserName FROM Users WHERE UserID = ?', [v.id]);
    await tell([Number(request['RequestedBy'])], `${u?.['UserName'] ?? 'An employee'} uploaded: ${request['Title']}`, `${u?.['UserName'] ?? 'The employee'} uploaded the document you asked for (${request['Title']}). Please verify it.`, v.id, 'success', FOR_HR_VERIFY);
  }
  return { id: r.insertId, published: live };
}

/** HR publishes a document to the employee: it joins their My Documents, and they are told (and must acknowledge it when it asks) */
export async function publish(v: Viewer, id: number) {
  if (!(await docHr(v)) && !(await docHr(v, 'hub_hrms_onboarding'))) throw AppError.forbidden('Only HR publishes documents');
  const [[d]] = await pool.execute<Row[]>("SELECT UserID, Title, AckRequired, IsPublished FROM HrmsDocument WHERE DocumentID = ? AND Scope = 'EMPLOYEE' AND IsDeleted = 0", [id]);
  if (!d) throw AppError.notFound('Document not found');
  if (Number(d['IsPublished']) === 1) throw AppError.badRequest('This document is already published');
  await pool.execute('UPDATE HrmsDocument SET IsPublished = 1, PublishedAt = NOW() WHERE DocumentID = ?', [id]);
  const ack = Number(d['AckRequired']) === 1;
  await announce([Number(d['UserID'])], String(d['Title']), ack, v.id);
}

/** People are told a document is in their My Documents (bell + one email each); it asks for acknowledgement when required */
async function announce(userIds: number[], title: string, ack: boolean, actor: number) {
  const head = ack ? `Please acknowledge: ${title}` : `New document for you: ${title}`;
  const body = ack ? `${title} needs your acknowledgement. You will be asked when you sign in.` : `${title} is in your My Documents.`;
  await tell(userIds, head, body, actor, ack ? 'warning' : 'info');
}
/** A bell notification and one email per person */
const FOR_EMPLOYEE = '/hub/hrms/documents?tab=mine';
const FOR_HR = '/hub/hrms/documents?tab=employee';
const FOR_HR_VERIFY = '/hub/hrms/documents?tab=employee&folder=s:verify';
/** bell + email; the link opens the right tab (My Documents for the employee, Employee Documents for HR) */
async function tell(userIds: number[], head: string, body: string, actor: number, level: 'info' | 'success' | 'warning', link = FOR_EMPLOYEE) {
  await notify(userIds, head, body, link, actor, level);
  const [people] = await pool.query<Row[]>("SELECT UserEmail FROM Users WHERE UserID IN (?) AND UserID <> ? AND UserEmail IS NOT NULL AND UserEmail <> ''", [userIds, actor]);
  const html = emailHtml(head, body, link);
  for (const p of people) {
    try { await sendMail({ to: [String(p['UserEmail'])], subject: head, html }); }
    catch (err) { logger.error({ err, to: p['UserEmail'] }, 'Document email failed'); }
  }
}

// ── Categories HR files employee documents under ──
export async function categories() {
  const [rows] = await pool.query<Row[]>('SELECT Code, Description, EmployeeUpload FROM HrmsDocCategory WHERE IsActive = 1 ORDER BY SortOrder, Description');
  return rows.map((c) => ({ key: String(c['Code']), label: String(c['Description']), employeeUpload: Number(c['EmployeeUpload']) === 1 }));
}
/** `mineOnly`: the category must be one HR opened for employees to upload themselves */
async function categoryOk(code: string, mineOnly = false) {
  const [[c]] = await pool.query<Row[]>(`SELECT 1 AS ok FROM HrmsDocCategory WHERE Code = ? AND IsActive = 1 ${mineOnly ? 'AND EmployeeUpload = 1' : ''}`, [code]);
  return !!c;
}
/** HR decides whether employees may upload a category themselves */
export async function setCategoryUpload(v: Viewer, code: string, on: boolean) {
  if (!(await docHr(v))) throw AppError.forbidden('Only HR manages the categories');
  await pool.query('UPDATE HrmsDocCategory SET EmployeeUpload = ? WHERE Code = ?', [on ? 1 : 0, code]);
  return categories();
}
export async function addCategory(v: Viewer, description: string, employeeUpload = false) {
  if (!(await docHr(v))) throw AppError.forbidden('Only HR manages the categories');
  const label = description.replace(/\s+/g, ' ').trim();
  if (label.length < 2) throw AppError.badRequest('Name the category');
  const code = label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
  if (!code) throw AppError.badRequest('Name the category with letters or numbers');
  const [[dup]] = await pool.query<Row[]>('SELECT Code, IsActive FROM HrmsDocCategory WHERE Code = ? OR Description = ?', [code, label]);
  if (dup && Number(dup['IsActive']) === 1) throw AppError.badRequest('That category already exists');
  if (dup) await pool.query('UPDATE HrmsDocCategory SET IsActive = 1, EmployeeUpload = ? WHERE Code = ?', [employeeUpload ? 1 : 0, dup['Code']]);
  else await pool.query('INSERT INTO HrmsDocCategory (Code, Description, EmployeeUpload, SortOrder) VALUES (?, ?, ?, 50)', [code, label, employeeUpload ? 1 : 0]);
  return categories();
}
/** A removed category leaves the list; documents already filed under it keep their name */
export async function removeCategory(v: Viewer, code: string) {
  if (!(await docHr(v))) throw AppError.forbidden('Only HR manages the categories');
  await pool.query('UPDATE HrmsDocCategory SET IsActive = 0 WHERE Code = ? AND Code <> ?', [code, 'OTHER']);
  return categories();
}

/** HR uploads one document for many people at once (each gets their own copy; unpublished ones stay with HR and the Super Admin) */
export async function addMany(v: Viewer, input: Omit<AddInput, 'scope' | 'userId'> & { userIds: number[] }) {
  if (!(await docHr(v)) && !(await docHr(v, 'hub_hrms_onboarding'))) throw AppError.forbidden('Only HR uploads documents for employees');
  const ids = [...new Set(input.userIds)];
  if (!ids.length) throw AppError.badRequest('Choose at least one employee');
  if (ids.length > 2000) throw AppError.badRequest('Choose up to 2000 employees at a time');
  const [ok] = await pool.query<Row[]>('SELECT UserID FROM Users WHERE UserID IN (?) AND IsUserArchived = 0', [ids]);
  if (ok.length !== ids.length) throw AppError.badRequest('One of the chosen employees is not available');
  for (const userId of ids) await add(v, { ...input, scope: 'EMPLOYEE', userId });
  return { count: ids.length, published: !!input.publish };
}

/** Employee Documents (HR): every employee's documents, uploaded by them or by HR */
export async function allEmployeeDocs(v: Viewer) {
  if (!(await docHr(v))) throw AppError.forbidden('Only HR can see every employee\'s documents');
  const [rows] = await pool.query<Row[]>("SELECT * FROM HrmsDocument WHERE Scope = 'EMPLOYEE' AND IsDeleted = 0 ORDER BY UploadedAt DESC, DocumentID DESC LIMIT 5000");
  return map(rows);
}

// ── Document requests: HR asks an employee for a document ──
async function reqRows(where: string, params: unknown[]) {
  const [rows] = await pool.query<Row[]>(`SELECT * FROM HrmsDocRequest WHERE ${where} ORDER BY RequestedAt DESC, RequestID DESC LIMIT 3000`, params);
  const names = await namesOf(rows.flatMap((x) => [x['UserID'], x['RequestedBy']]));
  const [cats] = await pool.query<Row[]>('SELECT Code, Description FROM HrmsDocCategory');
  const cl = new Map(cats.map((c) => [String(c['Code']), String(c['Description'])]));
  const users = [...new Set(rows.map((x) => x['UserID']))];
  const [deps] = users.length ? await pool.query<Row[]>("SELECT du.UserID, GROUP_CONCAT(CONCAT_WS(' · ', pd.PrimaryDepartmentName, d.DepartmentName) ORDER BY d.DepartmentName SEPARATOR ', ') AS Dept FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID LEFT JOIN PrimaryDepartment pd ON pd.PrimaryDepartmentId = d.PrimaryDepartmentId WHERE du.UserID IN (?) GROUP BY du.UserID", [users]) : [[] as Row[]];
  const dm = new Map(deps.map((x) => [Number(x['UserID']), String(x['Dept'] ?? '')]));
  const today = new Date().toISOString().slice(0, 10);
  return rows.map((x) => {
    const due = x['DueDate'] ? new Date(x['DueDate']).toISOString().slice(0, 10) : null;
    return {
      id: Number(x['RequestID']), userId: Number(x['UserID']), employee: names.get(Number(x['UserID'])) ?? '', department: dm.get(Number(x['UserID'])) ?? '',
      category: String(x['Category']), categoryLabel: cl.get(String(x['Category'])) ?? String(x['Category']), title: String(x['Title']), note: x['Note'] ?? '',
      dueDate: due, overdue: String(x['Status']) === 'OPEN' && !!due && due < today,
      requestedBy: HR_TEAM, requestedAt: new Date(x['RequestedAt']).toISOString(), status: String(x['Status']),
      documentId: x['DocumentID'] == null ? null : Number(x['DocumentID']), fulfilledAt: x['FulfilledAt'] ? new Date(x['FulfilledAt']).toISOString() : null,
    };
  });
}
/** My requests (open ones first) */
export const requestsOf = (userId: number) => reqRows('UserID = ?', [userId]);
/** HR: every request, to track who has uploaded */
export async function allRequests(v: Viewer) {
  if (!(await docHr(v))) throw AppError.forbidden('Only HR can see the requests');
  return reqRows('1 = 1', []);
}
export async function requestDocs(v: Viewer, input: { userIds: number[]; category: string; title?: string; note?: string; dueDate?: string | null }) {
  if (!(await docHr(v)) && !(await docHr(v, 'hub_hrms_onboarding'))) throw AppError.forbidden('Only HR requests documents');
  const ids = [...new Set(input.userIds)];
  if (!ids.length) throw AppError.badRequest('Choose at least one employee');
  if (ids.length > 2000) throw AppError.badRequest('Choose up to 2000 employees at a time');
  const [[cat]] = await pool.query<Row[]>('SELECT Description FROM HrmsDocCategory WHERE Code = ? AND IsActive = 1', [input.category]);
  if (!cat) throw AppError.badRequest('Pick a category from the list');
  const title = (input.title ?? '').trim() || String(cat['Description']);
  const note = (input.note ?? '').trim().slice(0, 1000) || null;
  const due = input.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) ? input.dueDate : null;
  const [ok] = await pool.query<Row[]>('SELECT UserID FROM Users WHERE UserID IN (?) AND IsUserArchived = 0 AND UserStatus = 1', [ids]);
  if (ok.length !== ids.length) throw AppError.badRequest('One of the chosen employees is not available');
  for (const userId of ids) {
    // one open request per person and category: asking again does not pile up
    const [[open]] = await pool.query<Row[]>("SELECT RequestID FROM HrmsDocRequest WHERE UserID = ? AND Category = ? AND Status = 'OPEN'", [userId, input.category]);
    if (open) { await pool.query('UPDATE HrmsDocRequest SET Title = ?, Note = ?, DueDate = ?, RequestedBy = ?, RequestedAt = NOW() WHERE RequestID = ?', [title, note, due, v.id, open['RequestID']]); continue; }
    await pool.query('INSERT INTO HrmsDocRequest (UserID, Category, Title, Note, DueDate, RequestedBy) VALUES (?, ?, ?, ?, ?, ?)', [userId, input.category, title, note, due, v.id]);
  }
  await tell(ids, `Please upload: ${title}`, `HR needs this document from you${due ? ` by ${due}` : ''}.${note ? `\n${note}` : ''}\nUpload it in My Documents.`, v.id, 'warning');
  return { count: ids.length };
}
export async function cancelRequest(v: Viewer, id: number) {
  if (!(await docHr(v))) throw AppError.forbidden('Only HR cancels a request');
  const [[r]] = await pool.execute<Row[]>("SELECT UserID, Title FROM HrmsDocRequest WHERE RequestID = ? AND Status = 'OPEN'", [id]);
  if (!r) throw AppError.notFound('This request is no longer open');
  await pool.query("UPDATE HrmsDocRequest SET Status = 'CANCELLED' WHERE RequestID = ? AND Status = 'OPEN'", [id]);
  // the employee is told it is not needed any more (bell + email)
  await tell([Number(r['UserID'])], `No longer needed: ${r['Title']}`, 'HR cancelled this request. You do not need to upload it.', v.id, 'info');
}

/** An employee replies to a document HR sent them (for example the signed copy); HR is told */
export async function replyTo(v: Viewer, id: number, fileId: number, note: string) {
  const [[d]] = await pool.execute<Row[]>("SELECT UserID, Title, UploadedBy FROM HrmsDocument WHERE DocumentID = ? AND Scope = 'EMPLOYEE' AND IsPublished = 1 AND IsDeleted = 0", [id]);
  if (!d || Number(d['UserID']) !== v.id || Number(d['UploadedBy']) === v.id) throw AppError.notFound('You can reply only to a document HR sent you');
  const [[f]] = await pool.execute<Row[]>('SELECT UploadedBy FROM HrmsFile WHERE FileID = ?', [fileId]);
  if (!f || Number(f['UploadedBy']) !== v.id) throw AppError.badRequest('Upload the file first');
  const [[had]] = await pool.execute<Row[]>('SELECT Status FROM HrmsDocumentReply WHERE DocumentID = ? AND UserID = ?', [id, v.id]);
  if (had && had['Status'] !== 'REJECTED') throw AppError.badRequest('You already sent your file for this document. It cannot be replaced.');
  await pool.execute("REPLACE INTO HrmsDocumentReply (DocumentID, UserID, FileID, Note, Status) VALUES (?, ?, ?, ?, 'SUBMITTED')", [id, v.id, fileId, note.trim().slice(0, 500) || null]);
  const [[u]] = await pool.execute<Row[]>('SELECT UserName FROM Users WHERE UserID = ?', [v.id]);
  await tell([Number(d['UploadedBy'])], `${u?.['UserName'] ?? 'An employee'} replied: ${d['Title']}`, `${u?.['UserName'] ?? 'The employee'} sent the signed copy of ${d['Title']}. Please verify it.`, v.id, 'info', FOR_HR_VERIFY);
}

/** Who HR can send to: departments with their sub departments and the people in each */
export async function audience(v: Viewer) {
  if (!(await docHr(v))) throw AppError.forbidden('Only HR can choose employees');
  const [deps] = await pool.query<Row[]>('SELECT PrimaryDepartmentId, PrimaryDepartmentName FROM PrimaryDepartment WHERE IsActive = 1 ORDER BY PrimaryDepartmentName');
  const [subs] = await pool.query<Row[]>('SELECT DepartmentID, DepartmentName, PrimaryDepartmentId FROM Department WHERE IsDepartmentArchived = 0 ORDER BY DepartmentName');
  const [people] = await pool.query<Row[]>(
    `SELECT u.UserID, u.UserName, u.EmployeeID, du.DepartmentID FROM Users u LEFT JOIN DepartmentUser du ON du.UserID = u.UserID
      WHERE u.IsUserArchived = 0 AND u.UserStatus = 1 ORDER BY u.UserName`);
  const seen = new Set<number>();
  return {
    departments: deps.map((d) => ({ id: Number(d['PrimaryDepartmentId']), name: String(d['PrimaryDepartmentName']) })),
    subDepartments: subs.map((d) => ({ id: Number(d['DepartmentID']), name: String(d['DepartmentName']), departmentId: d['PrimaryDepartmentId'] == null ? null : Number(d['PrimaryDepartmentId']) })),
    people: people.filter((p) => !seen.has(Number(p['UserID'])) && seen.add(Number(p['UserID']))).map((p) => ({ userId: Number(p['UserID']), name: String(p['UserName']), employeeId: p['EmployeeID'] ?? null, subDepartmentId: p['DepartmentID'] == null ? null : Number(p['DepartmentID']) })),
  };
}

/** Documents the signed-in person must acknowledge (asked at sign-in, until done): their own published ones, and company documents meant for them */
export async function pendingAcks(userId: number) {
  const [own] = await pool.query<Row[]>(
    `SELECT d.* FROM HrmsDocument d LEFT JOIN HrmsDocumentAck a ON a.DocumentID = d.DocumentID AND a.UserID = d.UserID
      WHERE d.Scope = 'EMPLOYEE' AND d.UserID = ? AND d.IsDeleted = 0 AND d.IsPublished = 1 AND d.AckRequired = 1 AND a.DocumentID IS NULL ORDER BY d.PublishedAt, d.DocumentID`, [userId]);
  // company documents: not the ones this person posted themselves
  const [comp] = await pool.query<Row[]>(
    `SELECT d.* FROM HrmsDocument d LEFT JOIN HrmsDocumentAck a ON a.DocumentID = d.DocumentID AND a.UserID = ?
      WHERE d.Scope = 'COMPANY' AND d.IsDeleted = 0 AND d.AckRequired = 1 AND d.UploadedBy <> ? AND a.DocumentID IS NULL ORDER BY d.UploadedAt, d.DocumentID`, [userId, userId]);
  const [[e]] = await pool.query<Row[]>('SELECT EmploymentType FROM HrmsEmployee WHERE UserID = ?', [userId]);
  const type = String(e?.['EmploymentType'] ?? '');
  const mine = comp.filter((r) => !r['EmployeeTypes'] || (type && String(r['EmployeeTypes']).split(',').includes(type)));
  return map([...own, ...mine], userId);
}
export async function acknowledge(v: Viewer, id: number) {
  const [[d]] = await pool.execute<Row[]>("SELECT Scope, UserID, Title, AckRequired, UploadedBy, EmployeeTypes FROM HrmsDocument WHERE DocumentID = ? AND IsPublished = 1 AND IsDeleted = 0", [id]);
  if (!d || Number(d['AckRequired']) !== 1) throw AppError.notFound('Nothing to acknowledge here');
  if (d['Scope'] === 'EMPLOYEE' ? Number(d['UserID']) !== v.id : !(await pendingAcks(v.id)).some((x) => x.id === id)) throw AppError.notFound('Nothing to acknowledge here');
  await pool.execute('INSERT IGNORE INTO HrmsDocumentAck (DocumentID, UserID) VALUES (?, ?)', [id, v.id]);
  const [[u]] = await pool.execute<Row[]>('SELECT UserName FROM Users WHERE UserID = ?', [v.id]);
  // HR is told for a document sent to one person; a company document has its own count in the table
  if (d['Scope'] === 'EMPLOYEE') await notify([Number(d['UploadedBy'])], `${u?.['UserName'] ?? 'An employee'} acknowledged a document`, `${d['Title']} was acknowledged.`, FOR_HR, v.id, 'success');
}

export async function verify(v: Viewer, id: number, ok: boolean, remarks: string) {
  if (!(await docHr(v)) && !(await docHr(v, 'hub_hrms_onboarding'))) throw AppError.forbidden('Only HR verifies documents');
  if (!ok && !remarks.trim()) throw AppError.badRequest('Say what is wrong so they can upload it again');
  const [[d]] = await pool.execute<Row[]>("SELECT UserID, Title FROM HrmsDocument WHERE DocumentID = ? AND Scope = 'EMPLOYEE'", [id]);
  if (!d) throw AppError.notFound('Document not found');
  await pool.execute('UPDATE HrmsDocument SET Status = ?, Remarks = ?, VerifiedBy = ?, VerifiedAt = NOW() WHERE DocumentID = ?', [ok ? 'VERIFIED' : 'REJECTED', remarks.trim() || null, v.id, id]);
  if (!ok) {
    // it came for a request: the request opens again, with HR's reason, so the employee can upload it again
    await pool.execute("UPDATE HrmsDocRequest SET Status = 'OPEN', DocumentID = NULL, FulfilledAt = NULL, Note = ? WHERE DocumentID = ?", [`Sent back: ${remarks.trim()}`.slice(0, 1000), id]);
    await tell([Number(d['UserID'])], `Please upload ${d['Title']} again`, `${remarks.trim().slice(0, 300)}
Upload it again on the request in My Documents.`, v.id, 'warning');
  }
}

/** HR approves or sends back the signed copy an employee sent for a document; only an approved one is final */
export async function verifyReply(v: Viewer, id: number, ok: boolean, remarks: string) {
  if (!(await docHr(v)) && !(await docHr(v, 'hub_hrms_onboarding'))) throw AppError.forbidden('Only HR verifies documents');
  if (!ok && !remarks.trim()) throw AppError.badRequest('Say what is wrong so they can send it again');
  const [[x]] = await pool.execute<Row[]>("SELECT r.UserID, r.Status, d.Title FROM HrmsDocumentReply r JOIN HrmsDocument d ON d.DocumentID = r.DocumentID WHERE r.DocumentID = ? AND d.IsDeleted = 0", [id]);
  if (!x) throw AppError.notFound('There is no reply to verify');
  if (x['Status'] !== 'SUBMITTED') throw AppError.badRequest('This reply was already checked');
  await pool.execute('UPDATE HrmsDocumentReply SET Status = ?, Remarks = ?, VerifiedBy = ?, VerifiedAt = NOW() WHERE DocumentID = ?', [ok ? 'VERIFIED' : 'REJECTED', remarks.trim() || null, v.id, id]);
  if (ok) await tell([Number(x['UserID'])], `Approved: ${x['Title']}`, `HR approved the signed copy you sent. It is now in your profile.`, v.id, 'success');
  else await tell([Number(x['UserID'])], `Please send ${x['Title']} again`, `${remarks.trim().slice(0, 300)}
Send the signed copy again from My Documents.`, v.id, 'warning');
}

export async function remove(v: Viewer, id: number) {
  const [[d]] = await pool.execute<Row[]>('SELECT Scope, UserID, UploadedBy, Status FROM HrmsDocument WHERE DocumentID = ? AND IsDeleted = 0', [id]);
  if (!d) throw AppError.notFound('Document not found');
  const hr = await docHr(v);
  if (!hr) throw AppError.forbidden('A document you sent cannot be removed or replaced. HR sends it back if it needs changing.');
  await pool.execute('UPDATE HrmsDocument SET IsDeleted = 1 WHERE DocumentID = ?', [id]);
  // an upload made for a request: the request is open again
  await pool.execute("UPDATE HrmsDocRequest SET Status = 'OPEN', DocumentID = NULL, FulfilledAt = NULL WHERE DocumentID = ?", [id]);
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
