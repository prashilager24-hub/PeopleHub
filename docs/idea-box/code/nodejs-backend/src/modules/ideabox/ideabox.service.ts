/**
 * People Hub → Idea Box. Self-contained: one table (IdeaBoxIdea), no other module reads or writes it.
 * Anyone submits an idea (a title and a description of more than 75 characters, their name always shown). My Ideas lists their own only; All Ideas lists everyone's
 * and is read by the Super Admin and the HR Operations department; an Executive Leader sees and reviews only the ideas of
 * their own team (the Admin user type is refused).
 * Supporting files (table IdeaBoxAttachment, migration 068) live in uploads/ideabox under a random name and are read
 * only through GET /ideabox/files/:id (the author, or whoever may read All Ideas).
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import { can } from '../access/access.service';
import { teamOf } from '../access/team';
import { UPLOADS_DIR } from '../talent/localUpload';
import { emailHtml } from '../notifications/notifications.service';
import { sendMail } from '../../utils/mailer';
import { logger } from '../../config/logger';

type Row = mysql.RowDataPacket;

/** the description: more than 75 characters */
export const IDEA_MIN = 76;
export const IDEA_MAX = 2000;
export const TITLE_MIN = 3;
export const TITLE_MAX = 80;

const DIR = path.join(UPLOADS_DIR, 'ideabox');
export const FILE_MAX = 5;
export const FILE_MAX_MB = 25;
/** PDF, Word, Excel / CSV, PowerPoint, text, images, videos */
export const FILE_EXTS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.ppt', '.pptx', '.txt', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.mp4', '.mov', '.webm'];

export type IdeaStatus = 'SUBMITTED' | 'IN_REVIEW' | 'IMPLEMENTED' | 'REJECTED';
export const REVIEW_STATUSES: IdeaStatus[] = ['IN_REVIEW', 'IMPLEMENTED', 'REJECTED'];
const STATUS_WORD: Record<IdeaStatus, string> = { SUBMITTED: 'Submitted', IN_REVIEW: 'In review', IMPLEMENTED: 'Implemented', REJECTED: 'Rejected' };
export const REASON_MIN = 5;
export const REASON_MAX = 1000;
export const LIMIT_DEFAULT = 5;

export interface IdeaFile { id: number; name: string; mime: string | null; size: number }
export interface Idea {
  id: number;
  title: string;
  /** the description */
  text: string;
  createdAt: string;
  by: { userId: number; name: string; photo: string | null; department: string };
  files: IdeaFile[];
  status: IdeaStatus;
  /** why it was implemented or rejected */
  reason: string | null;
  statusBy: string | null;
  statusAt: string | null;
}

const SELECT = `
  SELECT i.IdeaID, i.Title, i.IdeaText, DATE_FORMAT(i.CreatedAt, '%Y-%m-%dT%H:%i:%s') AS At, u.UserID, u.UserName, u.ProfilePhoto,
         i.Status, i.StatusReason, DATE_FORMAT(i.StatusAt, '%Y-%m-%dT%H:%i:%s') AS StatusAtText, sb.UserName AS StatusByName,
         (SELECT d.DepartmentName FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID
           WHERE du.UserID = u.UserID ORDER BY du.DepartmentID LIMIT 1) AS Dept
  FROM IdeaBoxIdea i JOIN Users u ON u.UserID = i.UserID LEFT JOIN Users sb ON sb.UserID = i.StatusBy`;

const toIdea = (r: Row): Idea => ({
  id: Number(r['IdeaID']),
  title: String(r['Title'] ?? ''),
  text: String(r['IdeaText']),
  createdAt: String(r['At']),
  by: { userId: Number(r['UserID']), name: String(r['UserName'] ?? ''), photo: r['ProfilePhoto'] ?? null, department: r['Dept'] ? String(r['Dept']) : '' },
  files: [],
  status: String(r['Status'] ?? 'SUBMITTED') as IdeaStatus,
  reason: r['StatusReason'] ?? null,
  statusBy: r['StatusByName'] ?? null,
  statusAt: r['StatusAtText'] ?? null,
});

/** Fills in each idea's attached files */
async function withFiles(ideas: Idea[]): Promise<Idea[]> {
  if (!ideas.length) return ideas;
  const byId = new Map(ideas.map((i) => [i.id, i]));
  const [rows] = await pool.query<Row[]>(
    'SELECT AttachmentID, IdeaID, FileName, MimeType, SizeBytes FROM IdeaBoxAttachment WHERE IdeaID IN (?) ORDER BY AttachmentID', [[...byId.keys()]]);
  for (const r of rows) byId.get(Number(r['IdeaID']))?.files.push({ id: Number(r['AttachmentID']), name: String(r['FileName']), mime: r['MimeType'] ?? null, size: Number(r['SizeBytes']) });
  return ideas;
}

/** Spaces tidied; the length is checked again here so the rule holds whoever calls it */
export function cleanText(raw: string): string {
  const text = raw.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (text.length < IDEA_MIN) throw AppError.badRequest(`The description must be more than ${IDEA_MIN - 1} characters (now ${text.length}).`);
  if (text.length > IDEA_MAX) throw AppError.badRequest(`The description can have at most ${IDEA_MAX} characters.`);
  return text;
}

export async function submit(userId: number, rawTitle: string, raw: string, files: Express.Multer.File[] = []): Promise<Idea> {
  if (files.length > FILE_MAX) throw AppError.badRequest(`Up to ${FILE_MAX} files can be attached.`);
  const title = String(rawTitle ?? '').replace(/\s+/g, ' ').trim();
  if (title.length < TITLE_MIN) throw AppError.badRequest('Give your idea a title.');
  if (title.length > TITLE_MAX) throw AppError.badRequest(`The title can have at most ${TITLE_MAX} characters.`);
  const text = cleanText(raw);
  const q = await quota(userId);
  if (q.left <= 0) throw AppError.badRequest(`You have used all ${q.limit} ideas for this month. You can drop new ones from next month.`);
  // the same idea sent twice in a row (double click, resend) is kept once
  const [[dup]] = await pool.query<Row[]>(
    'SELECT IdeaID FROM IdeaBoxIdea WHERE UserID = ? AND IdeaText = ? AND CreatedAt > NOW() - INTERVAL 1 MINUTE LIMIT 1', [userId, text]);
  if (dup) throw AppError.badRequest('You just submitted this idea.');
  const [res] = await pool.query<mysql.ResultSetHeader>('INSERT INTO IdeaBoxIdea (UserID, Title, IdeaText) VALUES (?, ?, ?)', [userId, title, text]);
  await pool.query("INSERT INTO IdeaBoxEvent (IdeaID, Status, ActorID) VALUES (?, 'SUBMITTED', ?)", [res.insertId, userId]);
  if (files.length) {
    if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
    for (const f of files) {
      const ext = path.extname(f.originalname).toLowerCase();
      const stored = `${crypto.randomBytes(16).toString('hex')}${ext}`;
      fs.writeFileSync(path.join(DIR, stored), f.buffer);
      const name = path.basename(f.originalname).replace(/[\r\n"]/g, '').slice(0, 255) || `file${ext}`;
      await pool.query('INSERT INTO IdeaBoxAttachment (IdeaID, FileName, StoredName, MimeType, SizeBytes) VALUES (?, ?, ?, ?, ?)',
        [res.insertId, name, stored, f.mimetype?.slice(0, 150) || null, f.size]);
    }
  }
  const [[row]] = await pool.query<Row[]>(`${SELECT} WHERE i.IdeaID = ?`, [res.insertId]);
  const idea = (await withFiles([toIdea(row!)]))[0]!;
  // the Executive Leaders and HR are told (bell + email); a failure here never loses the idea
  void notify(await reviewersOf(userId), `New idea from ${idea.by.name}`, `${idea.by.name}${idea.by.department ? ` (${idea.by.department})` : ''} dropped an idea in the Idea Box:\n\n"${idea.title}"`,
    '/hub/ideabox/all', userId, 'info').catch((err) => logger.error({ err }, 'Idea Box: new-idea notification failed'));
  return idea;
}

/** A first line of the idea for a notification */
const headline = (t: string) => { const l = t.split('\n').map((x) => x.trim()).find(Boolean) ?? ''; return l.length > 140 ? `${l.slice(0, 137)}...` : l; };

// ── Monthly limit (a setting) ───────────────────────────────────────────────────────────────────

export async function getLimit(): Promise<number> {
  const [[r]] = await pool.query<Row[]>("SELECT SettingValue FROM AppSetting WHERE SettingKey = 'ideabox.monthlyLimit'");
  const n = Number(r?.['SettingValue']);
  return Number.isInteger(n) && n >= 1 ? n : LIMIT_DEFAULT;
}
/** Ideas a person may still drop this month */
export async function quota(userId: number) {
  const [limit, [[u]]] = await Promise.all([getLimit(),
    pool.query<Row[]>("SELECT COUNT(*) AS n FROM IdeaBoxIdea WHERE UserID = ? AND CreatedAt >= DATE_FORMAT(NOW(), '%Y-%m-01')", [userId])]);
  const used = Number(u?.['n'] ?? 0);
  return { limit, used, left: Math.max(0, limit - used) };
}

// ── Review: In review / Implemented / Rejected ──────────────────────────────────────────────────

export async function setStatus(actor: number, id: number, status: string, reasonRaw: unknown) {
  if (!REVIEW_STATUSES.includes(status as IdeaStatus)) throw AppError.badRequest('Pick In review, Implemented or Rejected.');
  const reason = String(reasonRaw ?? '').replace(/\s+/g, ' ').trim();
  if (status !== 'IN_REVIEW') {
    if (reason.length < REASON_MIN) throw AppError.badRequest(`Give a reason (at least ${REASON_MIN} characters) for ${status === 'IMPLEMENTED' ? 'implementing' : 'rejecting'} this idea.`);
    if (reason.length > REASON_MAX) throw AppError.badRequest(`The reason can have at most ${REASON_MAX} characters.`);
  }
  const [[cur]] = await pool.query<Row[]>('SELECT UserID, Title, IdeaText, Status FROM IdeaBoxIdea WHERE IdeaID = ?', [id]);
  if (!cur) throw AppError.notFound('Idea not found');
  // Implemented and Rejected are final: nothing moves the idea after them
  if (cur['Status'] === 'IMPLEMENTED' || cur['Status'] === 'REJECTED') throw AppError.badRequest(`This idea is already ${STATUS_WORD[cur['Status'] as IdeaStatus].toLowerCase()}. That is its final stage.`);
  if (!(await maySeeIdea(actor, Number(cur['UserID'])))) throw AppError.forbidden('You can review only the ideas of your own team');
  if (cur['Status'] === status && status === 'IN_REVIEW') throw AppError.badRequest('This idea is already in review.');
  await pool.query('UPDATE IdeaBoxIdea SET Status = ?, StatusReason = ?, StatusBy = ?, StatusAt = NOW() WHERE IdeaID = ?', [status, status === 'IN_REVIEW' ? null : reason, actor, id]);
  await pool.query('INSERT INTO IdeaBoxEvent (IdeaID, Status, Reason, ActorID) VALUES (?, ?, ?, ?)', [id, status, status === 'IN_REVIEW' ? null : reason, actor]);
  const [[row]] = await pool.query<Row[]>(`${SELECT} WHERE i.IdeaID = ?`, [id]);
  const idea = (await withFiles([toIdea(row!)]))[0]!;
  const [[a]] = await pool.query<Row[]>('SELECT UserName FROM Users WHERE UserID = ?', [actor]);
  const by = String(a?.['UserName'] ?? 'A leader');
  const word = STATUS_WORD[status as IdeaStatus];
  const level = status === 'IMPLEMENTED' ? 'success' : status === 'REJECTED' ? 'warning' : 'info';
  const tail = status === 'IN_REVIEW' ? 'It is being looked at now.' : `Reason: ${reason}`;
  // the author is told; HR also hears when an idea is implemented
  void notify([Number(cur['UserID'])], `Your idea is ${word.toLowerCase()}`, `${by} marked your idea "${String(cur['Title'] || headline(String(cur['IdeaText'])))}" as ${word.toLowerCase()}.\n${tail}`,
    '/hub/ideabox/my', actor, level).catch((err) => logger.error({ err }, 'Idea Box: status notification failed'));
  if (status === 'IMPLEMENTED') {
    void notify(await hrPeople(), `Idea implemented: ${idea.by.name}`, `${by} marked ${idea.by.name}'s idea "${idea.title}" as implemented.\nReason: ${reason}`,
      '/hub/ideabox/all', actor, 'success').catch((err) => logger.error({ err }, 'Idea Box: implemented notification failed'));
  }
  return idea;
}

// ── Who is told ─────────────────────────────────────────────────────────────────────────────────

async function peopleWhere(where: string): Promise<number[]> {
  const [rows] = await pool.query<Row[]>(
    `SELECT DISTINCT u.UserID FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID
       LEFT JOIN DepartmentUser du ON du.UserID = u.UserID LEFT JOIN Department d ON d.DepartmentID = du.DepartmentID
      WHERE u.UserStatus = 1 AND u.IsUserArchived = 0 AND (${where})`);
  return rows.map((r) => Number(r['UserID']));
}
const hrPeople = () => peopleWhere("r.RoleName = 'HR' OR d.DepartmentName = 'HR Operations'");
/** The Executive Leaders who lead a person: their EL manager, the managers above them and the leaders of their departments */
async function elsOf(userId: number): Promise<number[]> {
  const [rows] = await pool.query<Row[]>(
    `WITH RECURSIVE up AS (
       SELECT ReportingManagerID AS UserID FROM Users WHERE UserID = ? AND ReportingManagerID IS NOT NULL
       UNION SELECT u.ReportingManagerID FROM Users u JOIN up ON u.UserID = up.UserID WHERE u.ReportingManagerID IS NOT NULL
     )
     SELECT UserID FROM up
     UNION SELECT ELManagerID FROM Users WHERE UserID = ? AND ELManagerID IS NOT NULL
     UNION SELECT d.ExecutiveLeaderID FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID WHERE du.UserID = ? AND d.IsDepartmentArchived = 0 AND d.ExecutiveLeaderID IS NOT NULL
     UNION SELECT d.FunctionalLeaderID FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID WHERE du.UserID = ? AND d.IsDepartmentArchived = 0 AND d.FunctionalLeaderID IS NOT NULL`,
    [userId, userId, userId, userId]);
  const ids = rows.map((x) => Number(x['UserID'])).filter((x) => x && x !== userId);
  if (!ids.length) return [];
  const [els] = await pool.query<Row[]>(
    "SELECT u.UserID FROM Users u JOIN AMRole r ON r.RoleID = u.RoleID WHERE u.UserID IN (?) AND r.UserType = 'EL' AND u.UserStatus = 1 AND u.IsUserArchived = 0", [ids]);
  return els.map((x) => Number(x['UserID']));
}
/** Who hears about a new idea: HR and the author's own Executive Leaders */
const reviewersOf = async (author: number) => [...new Set([...(await elsOf(author)), ...(await hrPeople())])];

/**
 * Whose ideas a person may read and review: everyone's for the Super Admin and HR; for an Executive Leader only their team
 * (below them in the reporting line, their EL-managed people, and the departments they lead); the Admin type: none.
 */
async function scopeOf(userId: number): Promise<'all' | Set<number> | 'none'> {
  const [[u]] = await pool.query<Row[]>('SELECT u.RoleID, r.UserType FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID WHERE u.UserID = ?', [userId]);
  const type = String(u?.['UserType'] ?? '');
  if (type === 'ADMIN') return 'none';
  if (type !== 'EL' || (await hrPeople()).includes(userId)) return 'all';
  const team = await teamOf(userId, Number(u?.['RoleID'] ?? 0));
  const set = team === 'all' ? new Set<number>() : new Set(team);
  const [mine] = await pool.query<Row[]>('SELECT UserID FROM Users WHERE ELManagerID = ? AND IsUserArchived = 0', [userId]);
  for (const x of mine) set.add(Number(x['UserID']));
  set.delete(userId);
  return set;
}
/** May this person read and review this author's idea (their own team only, for an Executive Leader) */
async function maySeeIdea(userId: number, author: number): Promise<boolean> {
  const sc = await scopeOf(userId);
  return sc === 'all' || (sc !== 'none' && sc.has(author));
}

/** A bell notification and an email for each person (never to the one who acted) */
async function notify(users: number[], title: string, body: string, link: string, actor: number | null, level: 'info' | 'success' | 'warning') {
  const ids = [...new Set(users)].filter((u) => u && u !== actor);
  if (!ids.length) return;
  await pool.query(
    "INSERT INTO Notification (Title, Body, Level, LinkUrl, Audience, ExpiresAt, IsActive, CreatedBy, CreatedAt, Source, DeliveredAt) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, 'IDEABOX', ?)",
    [title.slice(0, 200), body.slice(0, 1000), level, link, JSON.stringify({ all: false, departments: [], roles: [], users: ids }), new Date(Date.now() + 30 * 86_400_000), actor ?? 1, new Date(), new Date()]);
  const [people] = await pool.query<Row[]>("SELECT UserEmail FROM Users WHERE UserID IN (?) AND UserEmail IS NOT NULL AND UserEmail <> ''", [ids]);
  const html = emailHtml(title, body, link);
  // one email per person, so nobody sees the others' addresses
  for (const p of people) {
    try { await sendMail({ to: [String(p['UserEmail'])], subject: title, html }); }
    catch (err) { logger.error({ err, to: p['UserEmail'] }, 'Idea Box email failed'); }
  }
}

export async function mine(userId: number): Promise<Idea[]> {
  const [rows] = await pool.query<Row[]>(`${SELECT} WHERE i.UserID = ? ORDER BY i.CreatedAt DESC, i.IdeaID DESC`, [userId]);
  return withFiles(rows.map(toIdea));
}

export async function all(viewer: number): Promise<Idea[]> {
  const sc = await scopeOf(viewer);
  if (sc === 'none' || (sc !== 'all' && sc.size === 0)) return [];
  const [rows] = await pool.query<Row[]>(
    `${SELECT} WHERE u.IsUserArchived = 0 ${sc === 'all' ? '' : 'AND i.UserID IN (?)'} ORDER BY i.CreatedAt DESC, i.IdeaID DESC LIMIT 2000`, sc === 'all' ? [] : [[...sc]]);
  return withFiles(rows.map(toIdea));
}


/** Every active department, for the All Ideas filter (not only those that already have an idea) */
export async function departments(): Promise<string[]> {
  const [rows] = await pool.query<Row[]>("SELECT DISTINCT DepartmentName FROM Department WHERE IsDepartmentArchived = 0 AND DepartmentName <> '' ORDER BY DepartmentName");
  return rows.map((r) => String(r['DepartmentName']));
}

/** All Ideas: Super Admin or HR Operations (through Access Management); the Admin user type never */
export async function assertAllIdeas(userId: number) {
  const [[r]] = await pool.query<Row[]>('SELECT r.UserType FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID WHERE u.UserID = ?', [userId]);
  if (String(r?.['UserType'] ?? '') === 'ADMIN') throw AppError.forbidden('All Ideas is for the Super Admin and HR');
}

/** May read every idea (and so every attached file): All Ideas access, never the Admin user type */
export async function maySeeAll(userId: number): Promise<boolean> {
  const [[r]] = await pool.query<Row[]>('SELECT r.UserType FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID WHERE u.UserID = ?', [userId]);
  if (String(r?.['UserType'] ?? '') === 'ADMIN') return false;
  return can(userId, 'hub_ideabox_all');
}

/** An attached file for a viewer: its author, or whoever may read All Ideas */
export async function fileFor(userId: number, id: number): Promise<{ name: string; mime: string | null; path: string }> {
  const [[r]] = await pool.query<Row[]>(
    'SELECT a.FileName, a.StoredName, a.MimeType, i.UserID FROM IdeaBoxAttachment a JOIN IdeaBoxIdea i ON i.IdeaID = a.IdeaID WHERE a.AttachmentID = ?', [id]);
  if (!r) throw AppError.notFound('File not found');
  if (Number(r['UserID']) !== userId && !((await maySeeAll(userId)) && (await maySeeIdea(userId, Number(r['UserID']))))) throw AppError.forbidden('You can open only your own files and your team’s');
  const stored = String(r['StoredName']);
  const full = path.join(DIR, stored);
  if (!/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/.test(stored) || !full.startsWith(DIR + path.sep) || !fs.existsSync(full)) throw AppError.notFound('The file is missing on the server');
  return { name: String(r['FileName']), mime: r['MimeType'] ?? null, path: full };
}

// ── Activity log (Super Admin): every step of an idea, oldest first ─────────────────────────────

export async function assertSuperAdmin(userId: number) {
  const [[u]] = await pool.query<Row[]>('SELECT r.UserType FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID WHERE u.UserID = ?', [userId]);
  if (u?.['UserType'] !== 'SUPER_ADMIN') throw AppError.forbidden('Only the Super Admin sees the activity log');
}
export async function activity(id: number) {
  const [[i]] = await pool.query<Row[]>(`${SELECT} WHERE i.IdeaID = ?`, [id]);
  if (!i) throw AppError.notFound('Idea not found');
  const [rows] = await pool.query<Row[]>(
    `SELECT e.EventID, e.Status, e.Reason, DATE_FORMAT(e.At, '%Y-%m-%dT%H:%i:%s') AS At, u.UserName, r.UserType
       FROM IdeaBoxEvent e LEFT JOIN Users u ON u.UserID = e.ActorID LEFT JOIN AMRole r ON r.RoleID = u.RoleID
      WHERE e.IdeaID = ? ORDER BY e.At, e.EventID`, [id]);
  return {
    idea: toIdea(i),
    events: rows.map((r) => ({
      id: Number(r['EventID']), status: String(r['Status']) as IdeaStatus, reason: r['Reason'] ?? null, at: String(r['At']),
      by: String(r['UserName'] ?? ''), role: r['UserType'] === 'EL' ? 'Executive Leader' : r['UserType'] === 'SUPER_ADMIN' ? 'Super Admin' : null,
    })),
  };
}
