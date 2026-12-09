/**
 * HRMS → Document Centre and file uploads. Three pages, each its own Access Management id:
 *   Company Documents  (hub_hrms_documents_company)  everyone reads (and acknowledges); update = manage (Super Admin by default)
 *   Employee Documents (hub_hrms_documents_employee) one employee at a time: upload, request, approve, send back, publish
 *                                                    (Super Admin by default; employees always see "HR Team")
 *   My Documents       (hub_hrms_documents_mine)     own published documents, requests (upload several files), signed copies
 * Files are stored in the database (HrmsFile, up to 5 MB). A document can hold several files (HrmsDocumentFile).
 * Acknowledgement can have a deadline: told at publish, then reminded every day until done (jobs/hrmsJobs.ts).
 * A name is used once per place: once among company documents, once among each employee's documents.
 */
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import { can } from '../access/access.service';
import { type Row, type Viewer, namesOf, notify, personOf, today, ymd } from './hrms.common';
import { emailHtml } from '../notifications/notifications.service';
import { sendMail } from '../../utils/mailer';
import { logger } from '../../config/logger';

export const COMPANY = 'hub_hrms_documents_company';
export const EMPLOYEE = 'hub_hrms_documents_employee';
export const MINE = 'hub_hrms_documents_mine';
const ONBOARDING = 'hub_hrms_onboarding';

/** Who manages a page: the Super Admin, or whoever Access Management gives update on it. The Admin user type never does. */
async function manages(v: Viewer, module: string) {
  // the Admin user type also signs in with role 1, so the user type is checked first
  const [[t]] = await pool.execute<Row[]>('SELECT r.UserType FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID WHERE u.UserID = ?', [v.id]);
  if (t?.['UserType'] === 'ADMIN') return false;
  if (t?.['UserType'] === 'SUPER_ADMIN' || v.role === 1) return true;
  return can(v.id, module, 'update');
}
const companyHr = (v: Viewer) => manages(v, COMPANY);
/** Employee Documents work (Super Admin by default) */
const employeeHr = (v: Viewer) => manages(v, EMPLOYEE);
/** Onboarding HR handles only the joining documents (Onboarding → Document Collection), nothing else of a person's */
const onboardingHr = (v: Viewer) => manages(v, ONBOARDING);
const anyEmployeeHr = async (v: Viewer) => (await employeeHr(v)) || (await onboardingHr(v));
const isJoining = (category: unknown) => ONBOARDING_DOCS.some((d) => d.key === category);

export const MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = {
  pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain', gif: 'image/gif', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
};
export const COMPANY_CATEGORIES = ['Policy and Process', 'HandBook', 'Holiday Calendars', 'Others'];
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
/** Document Centre never names the person who sent, asked for or checked a document */
const HR_TEAM = 'HR Team';
const LINK_MINE = '/hub/hrms/documents/mine';
const LINK_COMPANY = '/hub/hrms/documents/company';
const linkEmployee = (userId: number) => `/hub/hrms/documents/employee?userId=${userId}`;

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

/** A file, if this viewer may open it: their own upload, a file of a document they can see, an exit attachment of theirs, or HR */
export async function readFile(v: Viewer, id: number) {
  const [[f]] = await pool.execute<Row[]>('SELECT * FROM HrmsFile WHERE FileID = ?', [id]);
  if (!f) throw AppError.notFound('File not found');
  let ok = Number(f['UploadedBy']) === v.id || v.role === 1;
  if (!ok) {
    // company documents, and a person's own documents once published (any of the document's files)
    const [[d]] = await pool.execute<Row[]>(
      `SELECT d.Scope, d.UserID FROM HrmsDocument d JOIN HrmsDocumentFile df ON df.DocumentID = d.DocumentID
        WHERE df.FileID = ? AND d.IsDeleted = 0 AND d.IsPublished = 1 AND (d.Scope = 'COMPANY' OR d.UserID = ?) LIMIT 1`, [id, v.id]);
    if (d) ok = true;
  }
  if (!ok) {
    const [[e]] = await pool.execute<Row[]>(
      'SELECT x.UserID, x.ApproverID FROM HrmsExit x LEFT JOIN HrmsExitEvent ev ON ev.ExitID = x.ExitID WHERE x.AttachmentFileID = ? OR ev.FileID = ? LIMIT 1', [id, id]);
    if (e && (Number(e['UserID']) === v.id || Number(e['ApproverID']) === v.id)) ok = true;
    if (e && !ok) ok = await manages(v, 'hub_hrms_exit');
  }
  if (!ok) ok = (await anyEmployeeHr(v)) || (await companyHr(v));
  if (!ok) throw AppError.forbidden('You cannot open this file');
  return { name: String(f['FileName']), mime: String(f['MimeType']), content: f['Content'] as Buffer };
}

/** Active people a company document is for (everyone but whoever posted it) */
async function companyAudience(uploadedBy: number) {
  const [rows] = await pool.query<Row[]>('SELECT UserID FROM Users WHERE IsUserArchived = 0 AND UserStatus = 1 AND UserID <> ?', [uploadedBy]);
  return rows.map((r) => Number(r['UserID']));
}

/** `ackUser`: whose acknowledgement company documents show (the viewer's); employee documents use their owner */
async function map(rows: Row[], ackUser?: number, ownerView = false) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r['DocumentID']);
  const names = await namesOf(rows.flatMap((r) => [r['UploadedBy'], r['VerifiedBy'], r['UserID']]));
  const [cats] = await pool.query<Row[]>('SELECT Code, Description FROM HrmsDocCategory');
  const catLabel = new Map(cats.map((c) => [String(c['Code']), String(c['Description'])]));
  const [replies] = await pool.query<Row[]>('SELECT DocumentID, FileID, Note, RepliedAt, Status, IsPublished, Remarks, VerifiedAt FROM HrmsDocumentReply WHERE DocumentID IN (?)', [ids]);
  const replyOf = new Map(replies.map((x) => [Number(x['DocumentID']), x]));
  // what the HR Team wrote when it asked for the document (an employee's upload for a request)
  const [asks] = await pool.query<Row[]>('SELECT DocumentID, Note FROM HrmsDocRequest WHERE DocumentID IN (?)', [ids]);
  const askNote = new Map(asks.map((a) => [Number(a['DocumentID']), String(a['Note'] ?? '')]));
  const [links] = await pool.query<Row[]>('SELECT DocumentID, FileID FROM HrmsDocumentFile WHERE DocumentID IN (?) ORDER BY SortOrder, FileID', [ids]);
  const fileIds = [...new Set([...rows.map((r) => r['FileID']), ...links.map((l) => l['FileID']), ...replies.map((x) => x['FileID'])])];
  const [files] = await pool.query<Row[]>('SELECT FileID, FileName, SizeBytes FROM HrmsFile WHERE FileID IN (?)', [fileIds]);
  const fm = new Map(files.map((f) => [Number(f['FileID']), f]));
  const fileOf = (fid: unknown) => { const f = fm.get(Number(fid)); return f ? { id: Number(fid), name: String(f['FileName']), size: Number(f['SizeBytes'] ?? 0) } : null; };
  const ackIds = rows.filter((r) => Number(r['AckRequired']) === 1).map((r) => r['DocumentID']);
  const [acks] = ackIds.length ? await pool.query<Row[]>('SELECT DocumentID, UserID, AckAt FROM HrmsDocumentAck WHERE DocumentID IN (?)', [ackIds]) : [[] as Row[]];
  const ackAt = new Map(acks.map((a) => [`${a['DocumentID']}:${a['UserID']}`, new Date(a['AckAt']).toISOString()]));
  const ackCount = new Map<number, number>();
  for (const a of acks) ackCount.set(Number(a['DocumentID']), (ackCount.get(Number(a['DocumentID'])) ?? 0) + 1);
  const [[people]] = await pool.query<Row[]>('SELECT COUNT(*) AS n FROM Users WHERE IsUserArchived = 0 AND UserStatus = 1');
  return rows.map((r) => {
    const id = Number(r['DocumentID']);
    const own = links.filter((l) => Number(l['DocumentID']) === id).map((l) => fileOf(l['FileID'])).filter((f): f is NonNullable<typeof f> => !!f);
    const main = fileOf(r['FileID']) ?? { id: Number(r['FileID']), name: '', size: 0 };
    const x = replyOf.get(id);
    const company = r['UserID'] == null;
    return {
      id, scope: String(r['Scope']), userId: company ? null : Number(r['UserID']), owner: company ? null : names.get(Number(r['UserID'])) ?? '',
      category: String(r['Category']), categoryLabel: catLabel.get(String(r['Category'])) ?? LABEL[String(r['Category'])] ?? String(r['Category']), title: String(r['Title']),
      description: r['Description'] ?? '', requestNote: askNote.get(id) ?? '', file: main, files: own.length ? own : [main],
      status: String(r['Status']), remarks: r['Remarks'] ?? '',
      uploadedById: Number(r['UploadedBy']), uploadedBy: !company && Number(r['UploadedBy']) === Number(r['UserID']) ? names.get(Number(r['UploadedBy'])) ?? '' : HR_TEAM,
      byEmployee: !company && Number(r['UploadedBy']) === Number(r['UserID']), uploadedAt: new Date(r['UploadedAt']).toISOString(),
      verifiedBy: r['VerifiedBy'] ? HR_TEAM : null, verifiedAt: r['VerifiedAt'] ? new Date(r['VerifiedAt']).toISOString() : null,
      published: Number(r['IsPublished']) === 1, publishedAt: r['PublishedAt'] ? new Date(r['PublishedAt']).toISOString() : null,
      signedCopyRequired: Number(r['SignedCopyRequired'] ?? 0) === 1,
      ackRequired: Number(r['AckRequired']) === 1, instruction: r['Instruction'] ?? '', ackDeadline: ymd(r['AckDeadline']),
      acknowledgedAt: ackAt.get(`${id}:${r['UserID'] ?? ackUser}`) ?? null,
      ackCount: company ? ackCount.get(id) ?? 0 : null, ackTotal: company ? Math.max(0, Number(people?.['n'] ?? 0) - 1) : null,
      reply: x ? {
        // once approved, the employee keeps seeing their signed copy only if it was published to the portal
        file: Number(x['FileID']) && (!ownerView || x['Status'] !== 'VERIFIED' || Number(x['IsPublished']) === 1) ? fileOf(x['FileID']) : null,
        note: x['Note'] ?? '', at: new Date(x['RepliedAt']).toISOString(), status: String(x['Status'] ?? 'SUBMITTED'), published: Number(x['IsPublished']) === 1, verifiedAt: x['VerifiedAt'] ? new Date(x['VerifiedAt']).toISOString() : null, remarks: x['Remarks'] ?? '',
      } : null,
    };
  });
}

// ── Company Documents ───────────────────────────────────────────────────────────────────────────

export async function companyPage(v: Viewer) {
  const manage = await companyHr(v);
  const [rows] = await pool.query<Row[]>("SELECT * FROM HrmsDocument WHERE Scope = 'COMPANY' AND IsDeleted = 0 ORDER BY UploadedAt DESC, DocumentID DESC");
  return { manage, rows: await map(rows, v.id), categories: COMPANY_CATEGORIES };
}
/** Who acknowledged a company document and who has not yet (the managers' view) */
export async function companyAcks(v: Viewer, id: number) {
  if (!(await companyHr(v))) throw AppError.forbidden('Only the HR Team sees who acknowledged');
  const [[d]] = await pool.execute<Row[]>("SELECT Title, UploadedBy, AckRequired, AckDeadline FROM HrmsDocument WHERE DocumentID = ? AND Scope = 'COMPANY' AND IsDeleted = 0", [id]);
  if (!d) throw AppError.notFound('Document not found');
  const [people] = await pool.query<Row[]>(
    `SELECT u.UserID, u.UserName, u.EmployeeID, a.AckAt,
            (SELECT GROUP_CONCAT(x.DepartmentName ORDER BY x.DepartmentName SEPARATOR ', ') FROM DepartmentUser du JOIN Department x ON x.DepartmentID = du.DepartmentID WHERE du.UserID = u.UserID) AS Dept
       FROM Users u LEFT JOIN HrmsDocumentAck a ON a.DocumentID = ? AND a.UserID = u.UserID
      WHERE u.IsUserArchived = 0 AND u.UserStatus = 1 AND u.UserID <> ? ORDER BY u.UserName`, [id, d['UploadedBy']]);
  const shape = (p: Row) => ({ userId: Number(p['UserID']), name: String(p['UserName']), employeeId: p['EmployeeID'] ?? null, department: p['Dept'] ?? '', at: p['AckAt'] ? new Date(p['AckAt']).toISOString() : null });
  return {
    title: String(d['Title']), deadline: ymd(d['AckDeadline']),
    acknowledged: people.filter((p) => p['AckAt']).map(shape).sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '')),
    pending: people.filter((p) => !p['AckAt']).map(shape),
  };
}

// ── Document log ────────────────────────────────────────────────────────────────────────────────

type LogKind = 'REQUESTED' | 'CANCELLED' | 'UPLOADED_HR' | 'UPLOADED_HR_SIGN' | 'UPLOADED_EMP' | 'APPROVED' | 'SENT_BACK' | 'REPLY_SENT' | 'REPLY_APPROVED' | 'REPLY_SENT_BACK' | 'PUBLISHED' | 'UNPUBLISHED' | 'ACKNOWLEDGED';
/** Files as they are now, for the log (name and size kept even after the file is removed) */
async function filesJson(fileIds: number[]) {
  if (!fileIds.length) return null;
  const [f] = await pool.query<Row[]>('SELECT FileID, FileName, SizeBytes FROM HrmsFile WHERE FileID IN (?)', [fileIds]);
  const by = new Map(f.map((x) => [Number(x['FileID']), x]));
  return JSON.stringify(fileIds.filter((i) => by.has(i)).map((i) => ({ id: i, name: String(by.get(i)!['FileName']), size: Number(by.get(i)!['SizeBytes'] ?? 0) })));
}
/** One step in a document's log */
async function logStep(e: { doc?: number | null; request?: number | null; kind: LogKind; actor: number | null; note?: string | null; files?: number[]; detail?: string | null }) {
  try {
    await pool.execute('INSERT INTO HrmsDocumentEvent (DocumentID, RequestID, Kind, ActorID, Note, Files, Detail) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [e.doc ?? null, e.request ?? null, e.kind, e.actor, (e.note ?? '').trim() || null, e.files ? await filesJson(e.files) : null, e.detail ?? null]);
  } catch (err) { logger.warn({ err }, 'document log: could not save a step'); }
}
const requestOfDoc = async (id: number) => {
  const [[k]] = await pool.query<Row[]>('SELECT RequestID FROM HrmsDocRequest WHERE DocumentID = ? LIMIT 1', [id]);
  return k ? Number(k['RequestID']) : null;
};

/**
 * Everything that happened to one employee document, oldest first, for the Document log conversation: the HR Team's
 * request, every upload and signed copy with its files and note, approvals, send-backs, publishing and the
 * acknowledgement. The employee sees the log of documents in their My Documents (the HR Team shows as "HR Team");
 * the HR Team sees any, with names.
 */
export async function documentLog(v: Viewer, id: number) {
  const [[d]] = await pool.execute<Row[]>("SELECT DocumentID, UserID, Title, Category, IsPublished FROM HrmsDocument WHERE DocumentID = ? AND Scope = 'EMPLOYEE' AND IsDeleted = 0", [id]);
  if (!d) throw AppError.notFound('Document not found');
  const owner = Number(d['UserID']);
  const hr = (await employeeHr(v)) || (isJoining(d['Category']) && await onboardingHr(v));
  if (!hr) {
    const [[hidden]] = await pool.execute<Row[]>("SELECT 1 AS x FROM HrmsDocumentReply WHERE DocumentID = ? AND Status = 'VERIFIED' AND IsPublished = 0", [id]);
    if (owner !== v.id || Number(d['IsPublished']) !== 1 || hidden) throw AppError.notFound('Document not found');
  }
  const [reqs] = await pool.query<Row[]>('SELECT RequestID FROM HrmsDocRequest WHERE DocumentID = ? UNION SELECT RequestID FROM HrmsDocumentEvent WHERE DocumentID = ? AND RequestID IS NOT NULL', [id, id]);
  const reqIds = reqs.map((r) => Number(r['RequestID']));
  const [rows] = await pool.query<Row[]>(`SELECT * FROM HrmsDocumentEvent WHERE DocumentID = ? ${reqIds.length ? 'OR RequestID IN (?)' : ''} ORDER BY At, EventID`, reqIds.length ? [id, reqIds] : [id]);
  const names = await namesOf([owner, ...rows.map((r) => r['ActorID'])]);
  const parsed = rows.map((r) => { try { return JSON.parse(String(r['Files'] ?? '[]')) as { id: number; name: string; size: number }[]; } catch { return []; } });
  const allIds = [...new Set(parsed.flat().map((f) => f.id))];
  const [live] = allIds.length ? await pool.query<Row[]>('SELECT FileID FROM HrmsFile WHERE FileID IN (?)', [allIds]) : [[] as Row[]];
  const exists = new Set(live.map((f) => Number(f['FileID'])));
  return {
    title: String(d['Title']), owner: names.get(owner) ?? '',
    events: rows.map((r, i) => {
      const actor = r['ActorID'] == null ? null : Number(r['ActorID']);
      const side = actor === owner ? 'employee' : 'hr';
      return {
        id: Number(r['EventID']), kind: String(r['Kind']), side, at: new Date(r['At']).toISOString(), note: r['Note'] ?? '', detail: r['Detail'] ?? null,
        who: side === 'employee' ? (actor === v.id ? 'You' : names.get(owner) ?? 'Employee') : (hr ? `${names.get(actor ?? 0) ?? HR_TEAM} · ${HR_TEAM}` : HR_TEAM),
        files: parsed[i].map((f) => ({ ...f, removed: !exists.has(f.id) })),
      };
    }),
  };
}

// ── My Documents ────────────────────────────────────────────────────────────────────────────────

/** A person's documents; HR (opening someone else's) also sees the ones not published yet */
export async function ofPerson(userId: number, withDrafts = false) {
  const [rows] = await pool.query<Row[]>(`SELECT * FROM HrmsDocument WHERE Scope = 'EMPLOYEE' AND UserID = ? AND IsDeleted = 0 ${withDrafts ? '' : 'AND IsPublished = 1'} ORDER BY UploadedAt DESC, DocumentID DESC`, [userId]);
  const docs = await map(rows, undefined, !withDrafts);
  // the employee's own view: a document whose signed copy the HR Team approved but kept for itself leaves their portal
  return withDrafts ? docs : docs.filter((d) => !(d.reply?.status === 'VERIFIED' && !d.reply.published));
}
export async function minePage(v: Viewer) {
  return { person: await personOf(v.id), rows: await ofPerson(v.id), requests: await requestsOf(v.id), categories: await categories() };
}
/** Open requests of the signed-in person (the reminder shown at sign-in) */
export async function myOpenRequests(v: Viewer) {
  return (await requestsOf(v.id)).filter((r) => r.status === 'OPEN');
}

// ── Employee Documents (one employee at a time) ─────────────────────────────────────────────────

export async function employeePage(v: Viewer, userId: number) {
  if (!(await employeeHr(v))) throw AppError.forbidden('Only the HR Team sees employee documents');
  return { person: await personOf(userId), rows: await ofPerson(userId, true), requests: await requestsOf(userId), categories: await categories() };
}

/** No two documents with the same name in one place (company-wide, or one employee's) */
async function assertNewName(scope: 'COMPANY' | 'EMPLOYEE', userId: number | null, title: string) {
  const [[dup]] = await pool.query<Row[]>(
    `SELECT Title FROM HrmsDocument WHERE Scope = ? AND IsDeleted = 0 AND ${scope === 'COMPANY' ? 'UserID IS NULL' : 'UserID = ?'} AND LOWER(TRIM(Title)) = LOWER(?) LIMIT 1`,
    scope === 'COMPANY' ? [scope, title.trim()] : [scope, userId, title.trim()]);
  if (dup) throw AppError.badRequest(`A document named "${dup['Title']}" already exists${scope === 'COMPANY' ? '' : ' for this employee'}. Use another name.`);
}
const validDeadline = (s?: string | null) => {
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw AppError.badRequest('Pick a valid acknowledgement deadline');
  if (s < today()) throw AppError.badRequest('The acknowledgement deadline cannot be in the past');
  return s;
};

export interface AddInput {
  requestId?: number; scope: 'COMPANY' | 'EMPLOYEE'; userId: number | null; category: string; title: string; description?: string; publish?: boolean;
  fileId?: number; fileIds?: number[]; ackRequired?: boolean; instruction?: string; ackDeadline?: string | null; signedCopy?: boolean;
}
export async function add(v: Viewer, input: AddInput) {
  const fileIds = [...new Set([...(input.fileIds ?? []), ...(input.fileId ? [input.fileId] : [])])];
  if (!fileIds.length) throw AppError.badRequest('Attach the file');
  if (fileIds.length > 20) throw AppError.badRequest('Attach up to 20 files at a time');
  const userId = input.scope === 'EMPLOYEE' ? (input.userId ?? v.id) : null;
  const forOther = input.scope === 'EMPLOYEE' && userId !== v.id;
  if (input.scope === 'COMPANY' && !(await companyHr(v))) throw AppError.forbidden('Only the HR Team adds company documents');
  if (forOther && !(await employeeHr(v)) && !(isJoining(input.category) && await onboardingHr(v))) throw AppError.forbidden('You can add only your own documents');
  const [files] = await pool.query<Row[]>('SELECT FileID, UploadedBy, FileName FROM HrmsFile WHERE FileID IN (?)', [fileIds]);
  if (files.length !== fileIds.length || files.some((f) => Number(f['UploadedBy']) !== v.id)) throw AppError.badRequest('Upload the file first');
  // an employee uploads what the HR Team asked for: through the request
  let request: Row | undefined;
  if (input.scope === 'EMPLOYEE' && !forOther) {
    if (!input.requestId) throw AppError.forbidden('Upload a document when the HR Team asks for it: use Upload on the request in My Documents');
    [[request]] = await pool.execute<Row[]>("SELECT * FROM HrmsDocRequest WHERE RequestID = ? AND Status = 'OPEN'", [input.requestId]);
    if (!request || Number(request['UserID']) !== v.id) throw AppError.badRequest('This request is not open for you');
    input = { ...input, category: String(request['Category']), title: String(request['Title']) };
  }
  const joining = !!userId && ONBOARDING_DOCS.some((d) => d.key === input.category);
  const title = (input.title.trim() || LABEL[input.category] || input.category).slice(0, 200);
  if (!joining && title.length < 2) throw AppError.badRequest('Name the document');
  if (input.scope === 'COMPANY') {
    if (!COMPANY_CATEGORIES.includes(input.category)) throw AppError.badRequest(`Pick a type: ${COMPANY_CATEGORIES.join(', ')}`);
    if (files.some((f) => !DOC_EXTS.includes(String(f['FileName']).split('.').pop()?.toLowerCase() ?? ''))) throw AppError.badRequest('The document must be a PDF or Word file (pdf, doc, docx)');
  } else if (!(await categoryOk(input.category))) throw AppError.badRequest('Pick a category from the list');
  const ack = !!input.ackRequired && (input.scope === 'COMPANY' || forOther);
  const instruction = (input.instruction ?? '').trim().slice(0, 1000) || null;
  if (ack && !instruction) throw AppError.badRequest('Write the instructions for employees: what they should read and agree to');
  const deadline = ack ? validDeadline(input.ackDeadline) : null;
  // one current copy of each joining document: a new upload replaces the old one
  if (userId && joining) await pool.execute("UPDATE HrmsDocument SET IsDeleted = 1 WHERE Scope = 'EMPLOYEE' AND UserID = ? AND Category = ? AND IsDeleted = 0", [userId, input.category]);
  else await assertNewName(input.scope, userId, title);
  // published: company documents always; HR's upload for a person when ticked; an employee's upload as the request says
  const live = input.scope === 'COMPANY' ? true : forOther ? (joining || !!input.publish) : Number(request?.['Publish'] ?? 1) === 1;
  const byHr = input.scope === 'COMPANY' || forOther;
  const [r] = await pool.execute<ResultSetHeader>(
    `INSERT INTO HrmsDocument (Scope, UserID, Category, Title, Description, FileID, Status, UploadedBy, VerifiedBy, VerifiedAt, IsPublished, PublishedAt, AckRequired, Instruction, AckDeadline, SignedCopyRequired)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [input.scope, userId, input.category, title, (input.description ?? '').trim().slice(0, 500) || null, fileIds[0], byHr ? 'VERIFIED' : 'SUBMITTED', v.id, byHr ? v.id : null, byHr ? new Date() : null,
      live ? 1 : 0, live ? new Date() : null, ack ? 1 : 0, ack ? instruction : null, deadline, forOther && !joining && input.signedCopy ? 1 : 0]);
  for (const [i, fid] of fileIds.entries()) await pool.execute('INSERT IGNORE INTO HrmsDocumentFile (DocumentID, FileID, SortOrder) VALUES (?, ?, ?)', [r.insertId, fid, i]);
  if (input.scope === 'EMPLOYEE') await logStep({ doc: r.insertId, request: request ? Number(request['RequestID']) : null, kind: byHr ? (forOther && !joining && input.signedCopy ? 'UPLOADED_HR_SIGN' : 'UPLOADED_HR') : 'UPLOADED_EMP', actor: v.id, note: input.description, files: fileIds, detail: byHr ? (live ? 'PUBLISHED' : 'KEPT') : null });
  if (input.scope === 'COMPANY' && ack) await announce(await companyAudience(v.id), title, true, v.id, deadline, LINK_COMPANY);
  if (forOther && live && userId && !joining) await announce([userId], title, ack, v.id, deadline);
  if (request) {
    await pool.execute("UPDATE HrmsDocRequest SET Status = 'FULFILLED', DocumentID = ?, FulfilledAt = NOW() WHERE RequestID = ?", [r.insertId, request['RequestID']]);
    const [[u]] = await pool.execute<Row[]>('SELECT UserName FROM Users WHERE UserID = ?', [v.id]);
    await tell([Number(request['RequestedBy'])], `${u?.['UserName'] ?? 'An employee'} uploaded: ${title}`, `${u?.['UserName'] ?? 'The employee'} uploaded the document you asked for (${title}). Please verify it.`, v.id, 'success', linkEmployee(v.id));
  }
  return { id: r.insertId, published: live };
}

/** HR publishes a document to the employee: it joins their My Documents, and they are told */
export async function publish(v: Viewer, id: number) {
  if (!(await employeeHr(v))) throw AppError.forbidden('Only the HR Team publishes documents');
  const [[d]] = await pool.execute<Row[]>("SELECT UserID, Title, AckRequired, AckDeadline, IsPublished FROM HrmsDocument WHERE DocumentID = ? AND Scope = 'EMPLOYEE' AND IsDeleted = 0", [id]);
  if (!d) throw AppError.notFound('Document not found');
  if (Number(d['IsPublished']) === 1) throw AppError.badRequest('This document is already published');
  await pool.execute('UPDATE HrmsDocument SET IsPublished = 1, PublishedAt = NOW() WHERE DocumentID = ?', [id]);
  await logStep({ doc: id, kind: 'PUBLISHED', actor: v.id });
  await announce([Number(d['UserID'])], String(d['Title']), Number(d['AckRequired']) === 1, v.id, ymd(d['AckDeadline']));
}

/** People are told a document is there for them (bell + one email each); it asks for acknowledgement (by a date) when required */
async function announce(userIds: number[], title: string, ack: boolean, actor: number, deadline: string | null, link = LINK_MINE) {
  const by = deadline ? ` by ${dayText(deadline)}` : '';
  const head = ack ? `Please acknowledge${by}: ${title}` : `New document for you: ${title}`;
  const body = ack ? `${title} needs your acknowledgement${by}. You will be asked when you sign in.` : `${title} is in your My Documents.`;
  await tell(userIds, head, body, actor, ack ? 'warning' : 'info', link);
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayText = (s: string) => `${s.slice(8, 10)} ${MON[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`;

/** bell + one email per person */
async function tell(userIds: number[], head: string, body: string, actor: number | null, level: 'info' | 'success' | 'warning', link = LINK_MINE) {
  if (!userIds.length) return;
  await notify(userIds, head, body, link, actor, level);
  const [people] = await pool.query<Row[]>("SELECT UserEmail FROM Users WHERE UserID IN (?) AND UserID <> ? AND UserEmail IS NOT NULL AND UserEmail <> ''", [userIds, actor ?? 0]);
  const html = emailHtml(head, body, link);
  for (const p of people) {
    try { await sendMail({ to: [String(p['UserEmail'])], subject: head, html }); }
    catch (err) { logger.error({ err, to: p['UserEmail'] }, 'Document email failed'); }
  }
}

/**
 * Daily: everyone who still has to acknowledge a document with a deadline is reminded (bell + email), every day until
 * they do, the deadline day and after it included. Once a day per document (AckRemindedOn), never on the day it went out.
 */
export async function remindAcks() {
  const day = today();
  const [docs] = await pool.query<Row[]>(
    `SELECT DocumentID, Scope, UserID, Title, AckDeadline, UploadedBy FROM HrmsDocument
      WHERE AckRequired = 1 AND IsPublished = 1 AND IsDeleted = 0 AND AckDeadline IS NOT NULL
        AND (AckRemindedOn IS NULL OR AckRemindedOn < ?) AND DATE(COALESCE(PublishedAt, UploadedAt)) < ?`, [day, day]);
  let sent = 0;
  for (const d of docs) {
    const id = Number(d['DocumentID']);
    const owners = d['Scope'] === 'COMPANY' ? await companyAudience(Number(d['UploadedBy'])) : [Number(d['UserID'])];
    const [done] = await pool.query<Row[]>('SELECT UserID FROM HrmsDocumentAck WHERE DocumentID = ?', [id]);
    const acked = new Set(done.map((a) => Number(a['UserID'])));
    const due = owners.filter((u) => !acked.has(u));
    await pool.execute('UPDATE HrmsDocument SET AckRemindedOn = ? WHERE DocumentID = ?', [day, id]);
    if (!due.length) continue;
    const deadline = ymd(d['AckDeadline'])!;
    const late = deadline < day;
    const head = late ? `Overdue: please acknowledge ${d['Title']}` : `Reminder: acknowledge ${d['Title']} by ${dayText(deadline)}`;
    const body = late ? `The deadline was ${dayText(deadline)}. Please read and acknowledge ${d['Title']} now.` : `${d['Title']} needs your acknowledgement by ${dayText(deadline)}. You will be asked when you sign in.`;
    await tell(due, head, body, null, 'warning', d['Scope'] === 'COMPANY' ? LINK_COMPANY : LINK_MINE);
    sent += due.length;
  }
  return sent;
}

// ── Categories HR files employee documents under ──
export async function categories() {
  const [rows] = await pool.query<Row[]>('SELECT Code, Description, EmployeeUpload FROM HrmsDocCategory WHERE IsActive = 1 ORDER BY SortOrder, Description');
  return rows.map((c) => ({ key: String(c['Code']), label: String(c['Description']), employeeUpload: Number(c['EmployeeUpload']) === 1 }));
}
async function categoryOk(code: string) {
  const [[c]] = await pool.query<Row[]>('SELECT 1 AS ok FROM HrmsDocCategory WHERE Code = ? AND IsActive = 1', [code]);
  return !!c;
}
export async function addCategory(v: Viewer, description: string, employeeUpload = false) {
  if (!(await employeeHr(v))) throw AppError.forbidden('Only the HR Team manages the categories');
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
  if (!(await employeeHr(v))) throw AppError.forbidden('Only the HR Team manages the categories');
  await pool.query('UPDATE HrmsDocCategory SET IsActive = 0 WHERE Code = ? AND Code <> ?', [code, 'OTHER']);
  return categories();
}

// ── Document requests: HR asks one employee for a document ──
async function reqRows(where: string, params: unknown[]) {
  const [rows] = await pool.query<Row[]>(`SELECT * FROM HrmsDocRequest WHERE ${where} ORDER BY RequestedAt DESC, RequestID DESC LIMIT 3000`, params);
  const names = await namesOf(rows.map((x) => x['UserID']));
  const [cats] = await pool.query<Row[]>('SELECT Code, Description FROM HrmsDocCategory');
  const cl = new Map(cats.map((c) => [String(c['Code']), String(c['Description'])]));
  const day = today();
  return rows.map((x) => {
    const due = ymd(x['DueDate']);
    return {
      id: Number(x['RequestID']), userId: Number(x['UserID']), employee: names.get(Number(x['UserID'])) ?? '',
      category: String(x['Category']), categoryLabel: cl.get(String(x['Category'])) ?? String(x['Category']), title: String(x['Title']), note: x['Note'] ?? '',
      dueDate: due, overdue: String(x['Status']) === 'OPEN' && !!due && due < day, publish: Number(x['Publish'] ?? 1) === 1,
      requestedBy: HR_TEAM, requestedAt: new Date(x['RequestedAt']).toISOString(), status: String(x['Status']),
      documentId: x['DocumentID'] == null ? null : Number(x['DocumentID']), fulfilledAt: x['FulfilledAt'] ? new Date(x['FulfilledAt']).toISOString() : null,
    };
  });
}
export const requestsOf = (userId: number) => reqRows('UserID = ?', [userId]);

export async function requestDoc(v: Viewer, input: { userId: number; category: string; title?: string; note?: string; dueDate?: string | null; publish?: boolean }) {
  if (!(await employeeHr(v))) throw AppError.forbidden('Only the HR Team requests documents');
  const [[cat]] = await pool.query<Row[]>('SELECT Description FROM HrmsDocCategory WHERE Code = ? AND IsActive = 1', [input.category]);
  if (!cat) throw AppError.badRequest('Pick a category from the list');
  const title = ((input.title ?? '').trim() || String(cat['Description'])).slice(0, 200);
  const note = (input.note ?? '').trim().slice(0, 1000) || null;
  const due = input.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) ? input.dueDate : null;
  const [[u]] = await pool.query<Row[]>('SELECT UserID FROM Users WHERE UserID = ? AND IsUserArchived = 0 AND UserStatus = 1', [input.userId]);
  if (!u) throw AppError.badRequest('This employee is not available');
  await assertNewName('EMPLOYEE', input.userId, title);
  const [[open]] = await pool.query<Row[]>("SELECT 1 AS x FROM HrmsDocRequest WHERE UserID = ? AND Status = 'OPEN' AND LOWER(TRIM(Title)) = LOWER(?)", [input.userId, title]);
  if (open) throw AppError.badRequest(`"${title}" is already requested from this employee`);
  const [ins] = await pool.query<ResultSetHeader>('INSERT INTO HrmsDocRequest (UserID, Category, Title, Note, DueDate, Publish, RequestedBy) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [input.userId, input.category, title, note, due, input.publish === false ? 0 : 1, v.id]);
  await logStep({ request: ins.insertId, kind: 'REQUESTED', actor: v.id, note, detail: due });
  await tell([input.userId], `Please upload: ${title}`, `The HR Team needs this document from you${due ? ` by ${dayText(due)}` : ''}.${note ? `\n${note}` : ''}\nUpload it in My Documents.`, v.id, 'warning');
}
export async function cancelRequest(v: Viewer, id: number) {
  if (!(await employeeHr(v))) throw AppError.forbidden('Only the HR Team cancels a request');
  const [[r]] = await pool.execute<Row[]>("SELECT UserID, Title FROM HrmsDocRequest WHERE RequestID = ? AND Status = 'OPEN'", [id]);
  if (!r) throw AppError.notFound('This request is no longer open');
  await pool.query("UPDATE HrmsDocRequest SET Status = 'CANCELLED' WHERE RequestID = ? AND Status = 'OPEN'", [id]);
  await logStep({ request: id, kind: 'CANCELLED', actor: v.id });
  await tell([Number(r['UserID'])], `No longer needed: ${r['Title']}`, 'The HR Team cancelled this request. You do not need to upload it.', v.id, 'info');
}

/** An employee replies to a document HR sent them (for example the signed copy); HR is told */
export async function replyTo(v: Viewer, id: number, fileId: number, note: string) {
  const [[d]] = await pool.execute<Row[]>("SELECT UserID, Title, UploadedBy, SignedCopyRequired FROM HrmsDocument WHERE DocumentID = ? AND Scope = 'EMPLOYEE' AND IsPublished = 1 AND IsDeleted = 0", [id]);
  if (!d || Number(d['UserID']) !== v.id || Number(d['UploadedBy']) === v.id) throw AppError.notFound('You can reply only to a document the HR Team sent you');
  if (Number(d['SignedCopyRequired']) !== 1) throw AppError.badRequest('The HR Team did not ask for a signed copy of this document');
  const [[f]] = await pool.execute<Row[]>('SELECT UploadedBy FROM HrmsFile WHERE FileID = ?', [fileId]);
  if (!f || Number(f['UploadedBy']) !== v.id) throw AppError.badRequest('Upload the file first');
  const [[had]] = await pool.execute<Row[]>('SELECT Status FROM HrmsDocumentReply WHERE DocumentID = ? AND UserID = ?', [id, v.id]);
  if (had && had['Status'] !== 'REJECTED') throw AppError.badRequest('You already sent your file for this document. It cannot be replaced.');
  await pool.execute("REPLACE INTO HrmsDocumentReply (DocumentID, UserID, FileID, Note, Status) VALUES (?, ?, ?, ?, 'SUBMITTED')", [id, v.id, fileId, note.trim().slice(0, 500) || null]);
  await logStep({ doc: id, kind: 'REPLY_SENT', actor: v.id, note, files: [fileId] });
  const [[u]] = await pool.execute<Row[]>('SELECT UserName FROM Users WHERE UserID = ?', [v.id]);
  await tell([Number(d['UploadedBy'])], `${u?.['UserName'] ?? 'An employee'} replied: ${d['Title']}`, `${u?.['UserName'] ?? 'The employee'} sent the signed copy of ${d['Title']}. Please verify it.`, v.id, 'info', linkEmployee(v.id));
}

/** Who HR can pick: departments, their sub departments and the people in each */
export async function audience(v: Viewer) {
  if (!(await employeeHr(v))) throw AppError.forbidden('Only the HR Team can choose employees');
  const [deps] = await pool.query<Row[]>('SELECT PrimaryDepartmentId, PrimaryDepartmentName FROM PrimaryDepartment WHERE IsActive = 1 ORDER BY PrimaryDepartmentName');
  const [subs] = await pool.query<Row[]>('SELECT DepartmentID, DepartmentName, PrimaryDepartmentId FROM Department WHERE IsDepartmentArchived = 0 ORDER BY DepartmentName');
  const [people] = await pool.query<Row[]>(
    `SELECT u.UserID, u.UserName, u.EmployeeID, u.DateOfJoining, GROUP_CONCAT(du.DepartmentID) AS Subs FROM Users u LEFT JOIN DepartmentUser du ON du.UserID = u.UserID
      WHERE u.IsUserArchived = 0 AND u.UserStatus = 1 GROUP BY u.UserID, u.UserName, u.EmployeeID, u.DateOfJoining ORDER BY u.UserName`);
  return {
    departments: deps.map((d) => ({ id: Number(d['PrimaryDepartmentId']), name: String(d['PrimaryDepartmentName']) })),
    subDepartments: subs.map((d) => ({ id: Number(d['DepartmentID']), name: String(d['DepartmentName']), departmentId: d['PrimaryDepartmentId'] == null ? null : Number(d['PrimaryDepartmentId']) })),
    people: people.map((p) => ({
      userId: Number(p['UserID']), name: String(p['UserName']), employeeId: p['EmployeeID'] ?? null, joinedOn: ymd(p['DateOfJoining']),
      subDepartmentIds: p['Subs'] ? String(p['Subs']).split(',').map(Number) : [],
    })),
  };
}

/** Documents the signed-in person must acknowledge (asked at sign-in, until done): their own published ones, and company ones */
export async function pendingAcks(userId: number) {
  const [own] = await pool.query<Row[]>(
    `SELECT d.* FROM HrmsDocument d LEFT JOIN HrmsDocumentAck a ON a.DocumentID = d.DocumentID AND a.UserID = d.UserID
      WHERE d.Scope = 'EMPLOYEE' AND d.UserID = ? AND d.IsDeleted = 0 AND d.IsPublished = 1 AND d.AckRequired = 1 AND a.DocumentID IS NULL
        AND NOT EXISTS (SELECT 1 FROM HrmsDocumentReply r WHERE r.DocumentID = d.DocumentID AND r.Status = 'VERIFIED' AND r.IsPublished = 0)
      ORDER BY d.PublishedAt, d.DocumentID`, [userId]);
  // company documents: not the ones this person posted themselves
  const [comp] = await pool.query<Row[]>(
    `SELECT d.* FROM HrmsDocument d LEFT JOIN HrmsDocumentAck a ON a.DocumentID = d.DocumentID AND a.UserID = ?
      WHERE d.Scope = 'COMPANY' AND d.IsDeleted = 0 AND d.AckRequired = 1 AND d.UploadedBy <> ? AND a.DocumentID IS NULL ORDER BY d.UploadedAt, d.DocumentID`, [userId, userId]);
  return map([...own, ...comp], userId);
}
export async function acknowledge(v: Viewer, id: number) {
  const [[d]] = await pool.execute<Row[]>('SELECT Scope, UserID, Title, AckRequired, UploadedBy FROM HrmsDocument WHERE DocumentID = ? AND IsPublished = 1 AND IsDeleted = 0', [id]);
  if (!d || Number(d['AckRequired']) !== 1) throw AppError.notFound('Nothing to acknowledge here');
  if (d['Scope'] === 'EMPLOYEE' ? Number(d['UserID']) !== v.id : Number(d['UploadedBy']) === v.id) throw AppError.notFound('Nothing to acknowledge here');
  const [ackIns] = await pool.execute<ResultSetHeader>('INSERT IGNORE INTO HrmsDocumentAck (DocumentID, UserID) VALUES (?, ?)', [id, v.id]);
  if (d['Scope'] === 'EMPLOYEE' && ackIns.affectedRows) await logStep({ doc: id, kind: 'ACKNOWLEDGED', actor: v.id });
  const [[u]] = await pool.execute<Row[]>('SELECT UserName FROM Users WHERE UserID = ?', [v.id]);
  if (d['Scope'] === 'EMPLOYEE') await notify([Number(d['UploadedBy'])], `${u?.['UserName'] ?? 'An employee'} acknowledged a document`, `${d['Title']} was acknowledged.`, linkEmployee(v.id), v.id, 'success');
}

/** Files of a document, removed for good (a sent-back upload: the old copy must not stay) */
async function dropFiles(documentId: number) {
  const [links] = await pool.query<Row[]>('SELECT FileID FROM HrmsDocumentFile WHERE DocumentID = ?', [documentId]);
  const ids = links.map((l) => Number(l['FileID']));
  await pool.execute('DELETE FROM HrmsDocumentFile WHERE DocumentID = ?', [documentId]);
  if (ids.length) await pool.query('DELETE FROM HrmsFile WHERE FileID IN (?)', [ids]);
}

/**
 * HR approves an employee's upload (and says whether it goes on the employee's portal), or sends it back: the old
 * upload is removed for good and the request opens again with the reason.
 */
export async function verify(v: Viewer, id: number, ok: boolean, remarks: string, publishIt?: boolean) {
  if (!ok && !remarks.trim()) throw AppError.badRequest('Say what is wrong so they can upload it again');
  const [[d]] = await pool.execute<Row[]>("SELECT UserID, Title, Category, Status, IsPublished FROM HrmsDocument WHERE DocumentID = ? AND Scope = 'EMPLOYEE' AND IsDeleted = 0", [id]);
  if (!d) throw AppError.notFound('Document not found');
  if (!(await employeeHr(v)) && !(isJoining(d['Category']) && await onboardingHr(v))) throw AppError.forbidden('Only the HR Team verifies documents');
  if (ok) {
    const live = publishIt === undefined ? Number(d['IsPublished']) === 1 : publishIt;
    await pool.execute('UPDATE HrmsDocument SET Status = ?, Remarks = ?, VerifiedBy = ?, VerifiedAt = NOW(), IsPublished = ?, PublishedAt = IF(? = 1, COALESCE(PublishedAt, NOW()), NULL) WHERE DocumentID = ?',
      ['VERIFIED', remarks.trim() || null, v.id, live ? 1 : 0, live ? 1 : 0, id]);
    await logStep({ doc: id, request: await requestOfDoc(id), kind: 'APPROVED', actor: v.id, note: remarks, detail: live ? 'PUBLISHED' : 'KEPT' });
    await tell([Number(d['UserID'])], `Approved: ${d['Title']}`, live ? `The HR Team approved ${d['Title']}. It is in your My Documents.` : `The HR Team approved ${d['Title']}.`, v.id, 'success');
    return;
  }
  // joining documents (Onboarding checklist) stay as "sent back" until the new one replaces them; any other upload goes for good
  const joining = isJoining(d['Category']);
  await logStep({ doc: id, request: await requestOfDoc(id), kind: 'SENT_BACK', actor: v.id, note: remarks });
  await pool.execute("UPDATE HrmsDocument SET Status = 'REJECTED', Remarks = ?, VerifiedBy = ?, VerifiedAt = NOW(), IsDeleted = ? WHERE DocumentID = ?", [remarks.trim(), v.id, joining ? 0 : 1, id]);
  if (!joining) await dropFiles(id);
  await pool.execute("UPDATE HrmsDocRequest SET Status = 'OPEN', DocumentID = NULL, FulfilledAt = NULL, Note = ? WHERE DocumentID = ?", [`Sent back: ${remarks.trim()}`.slice(0, 1000), id]);
  await tell([Number(d['UserID'])], `Please upload ${d['Title']} again`, `${remarks.trim().slice(0, 300)}\nUpload it again on the request in My Documents.`, v.id, 'warning');
}

/** HR approves or sends back the signed copy an employee sent; a sent-back copy is removed for good */
export async function verifyReply(v: Viewer, id: number, ok: boolean, remarks: string, publishIt = false) {
  if (!(await employeeHr(v))) throw AppError.forbidden('Only the HR Team verifies documents');
  if (!ok && !remarks.trim()) throw AppError.badRequest('Say what is wrong so they can send it again');
  const [[x]] = await pool.execute<Row[]>('SELECT r.UserID, r.Status, r.FileID, d.Title FROM HrmsDocumentReply r JOIN HrmsDocument d ON d.DocumentID = r.DocumentID WHERE r.DocumentID = ? AND d.IsDeleted = 0', [id]);
  if (!x) throw AppError.notFound('There is no reply to verify');
  if (x['Status'] !== 'SUBMITTED') throw AppError.badRequest('This reply was already checked');
  await pool.execute('UPDATE HrmsDocumentReply SET Status = ?, IsPublished = ?, Remarks = ?, VerifiedBy = ?, VerifiedAt = NOW() WHERE DocumentID = ?', [ok ? 'VERIFIED' : 'REJECTED', ok && publishIt ? 1 : 0, remarks.trim() || null, v.id, id]);
  await logStep({ doc: id, kind: ok ? 'REPLY_APPROVED' : 'REPLY_SENT_BACK', actor: v.id, note: remarks, detail: ok ? (publishIt ? 'PUBLISHED' : 'KEPT') : null });
  if (ok) await tell([Number(x['UserID'])], `Approved: ${x['Title']}`, publishIt ? 'The HR Team approved the signed copy you sent. It is now in My Documents.' : 'The HR Team approved the signed copy you sent and keeps it on file.', v.id, 'success');
  else {
    await pool.execute('DELETE FROM HrmsFile WHERE FileID = ?', [x['FileID']]);
    await tell([Number(x['UserID'])], `Please send ${x['Title']} again`, `${remarks.trim().slice(0, 300)}\nSend the signed copy again from My Documents.`, v.id, 'warning');
  }
}

/** Put an approved signed copy on the employee portal later */
export async function publishReply(v: Viewer, id: number) {
  if (!(await employeeHr(v))) throw AppError.forbidden('Only the HR Team publishes documents');
  const [[x]] = await pool.execute<Row[]>('SELECT r.UserID, r.Status, r.IsPublished, d.Title FROM HrmsDocumentReply r JOIN HrmsDocument d ON d.DocumentID = r.DocumentID WHERE r.DocumentID = ? AND d.IsDeleted = 0', [id]);
  if (!x) throw AppError.notFound('There is no signed copy');
  if (x['Status'] !== 'VERIFIED') throw AppError.badRequest('Approve the signed copy first');
  if (Number(x['IsPublished']) === 1) return;
  await pool.execute('UPDATE HrmsDocumentReply SET IsPublished = 1 WHERE DocumentID = ?', [id]);
  await logStep({ doc: id, kind: 'PUBLISHED', actor: v.id });
  await tell([Number(x['UserID'])], `Signed copy published: ${x['Title']}`, 'The document and your approved signed copy are now in My Documents.', v.id, 'info');
}

/**
 * HR takes a document off the employee's My Documents again (no notice to them). With an approved signed copy the
 * copy is unpublished, which hides the whole document; otherwise the document itself goes back to the HR Team only.
 * Nothing waiting for approval can be unpublished: the approval decides that.
 */
export async function unpublish(v: Viewer, id: number) {
  if (!(await employeeHr(v))) throw AppError.forbidden('Only the HR Team publishes documents');
  const [[d]] = await pool.execute<Row[]>("SELECT d.IsPublished, d.Status, d.UploadedBy, d.UserID, r.Status AS ReplyStatus FROM HrmsDocument d LEFT JOIN HrmsDocumentReply r ON r.DocumentID = d.DocumentID WHERE d.DocumentID = ? AND d.Scope = 'EMPLOYEE' AND d.IsDeleted = 0", [id]);
  if (!d) throw AppError.notFound('Document not found');
  if (d['Status'] === 'SUBMITTED' || d['ReplyStatus'] === 'SUBMITTED') throw AppError.badRequest('Approve or send it back first');
  if (d['ReplyStatus'] === 'VERIFIED') await pool.execute('UPDATE HrmsDocumentReply SET IsPublished = 0 WHERE DocumentID = ?', [id]);
  else await pool.execute('UPDATE HrmsDocument SET IsPublished = 0 WHERE DocumentID = ?', [id]);
  await logStep({ doc: id, kind: 'UNPUBLISHED', actor: v.id });
}

export async function remove(v: Viewer, id: number) {
  const [[d]] = await pool.execute<Row[]>('SELECT Scope FROM HrmsDocument WHERE DocumentID = ? AND IsDeleted = 0', [id]);
  if (!d) throw AppError.notFound('Document not found');
  if (!(await (d['Scope'] === 'COMPANY' ? companyHr(v) : employeeHr(v)))) throw AppError.forbidden('A document you sent cannot be removed or replaced. The HR Team sends it back if it needs changing.');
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

