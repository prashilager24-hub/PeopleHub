/**
 * Admin → Master Log (migration 082): every change anyone makes, one row per request. The middleware
 * (middlewares/masterLog.ts) calls record() when a response is sent; describe() turns the address into a module and a
 * plain action ("Deleted a document"); list() / filters() feed the page.
 * Reads (GET) are not logged, except opening a file. Read-only POSTs (lists, dashboards, reports) are skipped too.
 */
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { logger } from '../../config/logger';

type Row = mysql.RowDataPacket;
export const BASE = '/t2.0/authentificationUtilization';

// ── what an address means ───────────────────────────────────────────────────────────────────────

const MODULES: Record<string, string> = {
  access: 'Access Management', 'dept-mgmt': 'Department Management', notifications: 'Notifications', appraisal: 'Appraisal',
  profile: 'Profile', department: 'Departments', primarydepartment: 'Departments', departmenttasks: 'Task Management',
  departmentgoals: 'Goal Management', departmenttargets: 'Target Management', 'monthly-targets': 'Targets', form: 'Daily Activity',
  usergoaldata: 'Daily Activity', tech: 'Tech Sprints', 'monthly-reviews': 'PMS', 'quarterly-review': 'PMS', 'quarterly-reviews': 'PMS',
  'quarter-reflection': 'PMS', 'goal-efficiency': 'PMS', 'pms-overview': 'PMS', hrfeedback: 'HR Experience & Support', sales: 'Sales',
  ta: 'Sales', tam: 'Sales', admintickets: 'Admin Tickets', positions: 'Positions', 'target-goals': 'Target & Goals',
  'daily-tasks': 'Daily Tasks', epa: 'EPA Review', activity: 'User Locations', 'variable-pay': 'Variable Pay', ideabox: 'Idea Box',
  'open-roles': 'Talent', applications: 'Talent', 'offer-letter': 'Talent', 'new-hire-notifications': 'Talent', talent: 'Talent',
  apply: 'Talent', 'master-log': 'Master Log', push: 'Notifications',
};
const HRMS: Record<string, string> = {
  documents: 'Document Centre', files: 'Document Centre', leave: 'Leave', attendance: 'Attendance', probation: 'Probation', exit: 'Exit',
  onboarding: 'Onboarding', 'team-change': 'Team Change', people: 'Employees', reports: 'HRMS Reports', home: 'My Space',
};
const SIGN_IN: Record<string, string> = {
  authenticate: 'Entered the password to sign in', 'authenticate/verify-otp': 'Signed in', 'authenticate/resend-otp': 'Asked for a new sign-in code',
  logout: 'Signed out', forgotpassword: 'Asked to reset the password', resetpassword: 'Reset the password', 'user/change-password': 'Changed the password',
  'user/switch': 'Switched to another user', 'user/theme': 'Changed the theme',
};
const ACCESS_USERS: Record<string, string> = {
  'user/create': 'Created a user', 'user/update': 'Changed a user', updateuserstatus: 'Changed a user\'s status', usersarchive: 'Archived users',
  'users/invite': 'Invited users', sendmailbulk: 'Sent bulk emails',
};

/** Exact actions for the pages people use most; everything else gets a generic "Added / Changed / Deleted …" */
const EXACT: [RegExp, string | ((b: any) => string)][] = [
  [/^POST hrms\/files$/, 'Uploaded a file'],
  [/^GET hrms\/files\/:id$/, 'Opened a file'],
  [/^POST hrms\/documents$/, 'Uploaded a document'],
  [/^POST hrms\/documents\/requests$/, 'Requested a document'],
  [/^DELETE hrms\/documents\/requests\/:id$/, 'Cancelled a document request'],
  [/^POST hrms\/documents\/categories$/, 'Added a document category'],
  [/^DELETE hrms\/documents\/categories\/:id$/, 'Removed a document category'],
  [/^POST hrms\/documents\/:id\/reply$/, 'Sent a signed copy'],
  [/^POST hrms\/documents\/:id\/reply\/verify$/, (b) => (b?.ok ? 'Approved a signed copy' : 'Sent back a signed copy')],
  [/^POST hrms\/documents\/:id\/reply\/publish$/, 'Published a signed copy to the employee'],
  [/^POST hrms\/documents\/:id\/verify$/, (b) => (b?.ok ? 'Approved a document' : 'Sent back a document')],
  [/^POST hrms\/documents\/:id\/publish$/, 'Published a document to the employee'],
  [/^POST hrms\/documents\/:id\/unpublish$/, 'Unpublished a document'],
  [/^POST hrms\/documents\/:id\/acknowledge$/, 'Acknowledged a document'],
  [/^DELETE hrms\/documents\/:id$/, 'Deleted a document'],
  [/^POST hrms\/leave$/, 'Applied for leave'],
  [/^POST hrms\/leave\/:id\/cancel$/, 'Cancelled a leave'],
  [/^POST hrms\/leave\/:id\/decide$/, (b) => (b?.approve ? 'Approved a leave' : 'Rejected a leave')],
  [/^POST hrms\/leave\/adjust$/, 'Adjusted a leave balance'],
  [/^POST hrms\/attendance\/regularize$/, 'Asked for attendance regularization'],
  [/^POST hrms\/attendance\/regularize\/:id\/decide$/, (b) => (b?.approve ? 'Approved a regularization' : 'Rejected a regularization')],
  [/^POST hrms\/exit\/resign$/, 'Resigned'],
  [/^POST ideabox$/, 'Shared an idea'],
  [/^PATCH ideabox\/:id\/status$/, (b) => `Changed an idea's status${b?.status ? ` to ${String(b.status).toLowerCase().replace(/_/g, ' ')}` : ''}`],
  [/^POST notifications$/, 'Sent a notification'],
  [/^POST notifications\/:id\/read$/, 'Marked a notification as seen'],
  [/^POST notifications\/:id\/dismiss$/, 'Dismissed a notification'],
  [/^POST notifications\/(read-all|dismiss-all)$/, 'Cleared the notifications'],
];

/** Read-only POSTs (old Java style list / report calls): not actions, not logged */
const READ_POST = /^(dashboard\w*|list[\w-]*|read|get\w*|download[\w-]*|performance-report|report|review-status|count|preview|ping|reach)$/i;

const words = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').toLowerCase();
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const VERB: Record<string, string> = {
  approve: 'Approved', reject: 'Rejected', decide: 'Decided', cancel: 'Cancelled', withdraw: 'Withdrew', revoke: 'Revoked', accept: 'Accepted',
  complete: 'Completed', comment: 'Commented on', submit: 'Submitted', send: 'Sent', publish: 'Published', unpublish: 'Unpublished',
  acknowledge: 'Acknowledged', archive: 'Archived', restore: 'Restored', dismiss: 'Dismissed', upload: 'Uploaded', respond: 'Responded to',
  assign: 'Assigned', invite: 'Invited', generate: 'Generated', broadcast: 'Broadcast', subscribe: 'Subscribed to', unsubscribe: 'Unsubscribed from',
  initiate: 'Started', start: 'Started', paid: 'Marked paid', return: 'Returned', override: 'Overrode', appeal: 'Appealed', feedback: 'Gave feedback on',
  verify: 'Verified', create: 'Created', update: 'Changed', delete: 'Deleted', bulk: 'Added in bulk', welcome: 'Sent a welcome to',
};

export interface Described { module: string; action: string; route: string; entity: string | null; skip: boolean }

/** "/t2.0/…/hrms/documents/312/verify" → module Document Centre, action "Approved a document", entity 312 */
export function describe(method: string, url: string, body: unknown): Described {
  const path = url.split('?')[0]!.replace(BASE, '').replace(/^\/api\//, '/');
  const raw = path.split('/').filter(Boolean);
  const ids = raw.filter((s) => /^\d+$/.test(s));
  const segs = raw.map((s) => (/^\d+$/.test(s) ? ':id' : s));
  const route = segs.join('/');
  const lower = route.toLowerCase();
  const named = segs.filter((s) => s !== ':id');
  const last = named[named.length - 1] ?? '';
  const entity = ids.length ? ids[ids.length - 1]! : null;
  const key = `${method} ${route}`;

  if (method === 'GET' && !/^GET hrms\/files\/:id$/.test(key)) return { module: '', action: '', route, entity, skip: true };
  if (method === 'POST' && READ_POST.test(last) && !(last === 'read' && segs[segs.length - 2] === ':id')) return { module: '', action: '', route, entity, skip: true };
  if (/^activity\/ping$/.test(route)) return { module: '', action: '', route, entity, skip: true };

  if (SIGN_IN[lower]) return { module: 'Sign-in', action: SIGN_IN[lower]!, route, entity, skip: false };
  if (ACCESS_USERS[lower]) return { module: 'Access Management', action: ACCESS_USERS[lower]!, route, entity, skip: false };

  const top = (named[0] ?? '').toLowerCase();
  const module = top === 'hrms' ? HRMS[(named[1] ?? '').toLowerCase()] ?? 'HRMS' : MODULES[top] ?? (top ? cap(words(named[0]!)) : 'Other');
  for (const [re, label] of EXACT) if (re.test(key)) return { module, action: typeof label === 'string' ? label : label(body), route, entity, skip: false };

  // generic: "Approved · leave" / "Added · ideas" / "Deleted · document categories"
  const what = named.slice(1).map(words);
  const verb = VERB[last.toLowerCase()];
  const thing = (verb ? what.slice(0, -1) : what).join(' › ') || words(named[0] ?? 'item');
  const action = `${verb ?? (method === 'DELETE' ? 'Deleted' : method === 'POST' ? 'Added' : 'Changed')} · ${thing}`;
  return { module, action, route, entity, skip: false };
}

// ── writing ─────────────────────────────────────────────────────────────────────────────────────

const SECRET = /pass(word)?|otp|^code$|token|secret|challenge|content|base64|signature/i;
/** The request body for the log: secrets hidden, long text cut, files described, at most 4000 characters */
export function cleanBody(body: unknown, fileName?: string | null): string | null {
  if (Buffer.isBuffer(body)) return JSON.stringify({ file: fileName ?? 'file', bytes: body.length });
  if (body == null || typeof body !== 'object' || !Object.keys(body as object).length) return fileName ? JSON.stringify({ file: fileName }) : null;
  const walk = (v: unknown, depth: number): unknown => {
    if (depth > 4) return '…';
    if (Array.isArray(v)) return v.length > 30 ? [...v.slice(0, 30).map((x) => walk(x, depth + 1)), `… ${v.length - 30} more`] : v.map((x) => walk(x, depth + 1));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, SECRET.test(k) ? '•••' : walk(x, depth + 1)]));
    if (typeof v === 'string' && v.length > 400) return `${v.slice(0, 400)}…`;
    return v;
  };
  const s = JSON.stringify(walk(body, 0));
  return s.length > 4000 ? `${s.slice(0, 3990)}…` : s;
}

export interface Entry {
  userId: number | null; who: string | null; module: string; action: string; method: string; path: string; entity: string | null;
  note: string | null; detail: string | null; status: number; error: string | null; ip: string | null; userAgent: string | null; ms: number;
}
export function record(e: Entry) {
  pool.execute(
    `INSERT INTO MasterLog (UserID, Who, Module, Action, Method, Path, EntityID, Note, Detail, Status, Ok, Error, IP, UserAgent, DurationMs)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [e.userId, e.who?.slice(0, 190) ?? null, e.module.slice(0, 80), e.action.slice(0, 200), e.method, e.path.slice(0, 300), e.entity, e.note?.slice(0, 1000) ?? null,
      e.detail, e.status, e.status < 400 ? 1 : 0, e.error?.slice(0, 500) ?? null, e.ip, e.userAgent?.slice(0, 300) ?? null, e.ms],
  ).catch((err) => logger.warn({ err }, 'master log: could not write'));
}

// ── reading (the Admin page) ────────────────────────────────────────────────────────────────────

export interface Query { from?: string; to?: string; userId?: number; module?: string; outcome?: 'ok' | 'failed'; q?: string; page?: number; size?: number }

export async function list(f: Query) {
  const where: string[] = [];
  const args: unknown[] = [];
  // from / to are instants (the page sends the start of its local days); the table keeps UTC like every other one
  if (f.from) { where.push('l.At >= ?'); args.push(new Date(f.from)); }
  if (f.to) { where.push('l.At < ?'); args.push(new Date(f.to)); }
  if (f.userId) { where.push('l.UserID = ?'); args.push(f.userId); }
  if (f.module) { where.push('l.Module = ?'); args.push(f.module); }
  if (f.outcome) { where.push('l.Ok = ?'); args.push(f.outcome === 'ok' ? 1 : 0); }
  if (f.q) {
    const like = `%${f.q}%`;
    where.push('(l.Action LIKE ? OR l.Note LIKE ? OR l.Detail LIKE ? OR l.Path LIKE ? OR l.Who LIKE ? OR u.UserName LIKE ? OR l.IP LIKE ? OR l.EntityID = ?)');
    args.push(like, like, like, like, like, like, like, f.q);
  }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const size = Math.min(Math.max(f.size ?? 50, 1), 5000);
  const page = Math.max(f.page ?? 1, 1);
  const [[c]] = await pool.query<Row[]>(`SELECT COUNT(*) AS n FROM MasterLog l LEFT JOIN Users u ON u.UserID = l.UserID ${w}`, args);
  const [rows] = await pool.query<Row[]>(
    `SELECT l.*, u.UserName, u.UserEmail, u.EmployeeID
       FROM MasterLog l LEFT JOIN Users u ON u.UserID = l.UserID ${w}
      ORDER BY l.At DESC, l.LogID DESC LIMIT ? OFFSET ?`, [...args, size, (page - 1) * size]);
  return {
    total: Number(c?.['n'] ?? 0), page, size,
    rows: rows.map((r) => ({
      id: Number(r['LogID']), at: new Date(r['At']).toISOString(), userId: r['UserID'] == null ? null : Number(r['UserID']),
      name: r['UserName'] ?? null, email: r['UserEmail'] ?? r['Who'] ?? null, employeeId: r['EmployeeID'] ?? null,
      module: String(r['Module']), action: String(r['Action']), method: String(r['Method']), path: String(r['Path']), entity: r['EntityID'] ?? null,
      note: r['Note'] ?? null, detail: r['Detail'] ?? null, status: Number(r['Status']), ok: Number(r['Ok']) === 1, error: r['Error'] ?? null,
      ip: r['IP'] ?? null, userAgent: r['UserAgent'] ?? null, ms: r['DurationMs'] == null ? null : Number(r['DurationMs']),
    })),
  };
}

/** The filter lists and today's numbers (`since`: the start of the viewer's today) */
export async function filters(since: Date) {
  const [mods] = await pool.query<Row[]>('SELECT DISTINCT Module FROM MasterLog ORDER BY Module');
  const [people] = await pool.query<Row[]>(
    `SELECT u.UserID, u.UserName, u.EmployeeID FROM Users u WHERE u.UserID IN (SELECT DISTINCT UserID FROM MasterLog WHERE UserID IS NOT NULL) ORDER BY u.UserName`);
  const [[t]] = await pool.query<Row[]>(
    `SELECT COUNT(*) AS actions, COUNT(DISTINCT UserID) AS people, COALESCE(SUM(Ok = 0), 0) AS failed,
            COALESCE(SUM(Action = 'Signed in'), 0) AS signIns, COALESCE(SUM(Method = 'DELETE' OR Action LIKE 'Deleted%'), 0) AS deletes
       FROM MasterLog WHERE At >= ?`, [since]);
  return {
    modules: mods.map((m) => String(m['Module'])),
    people: people.map((p) => ({ userId: Number(p['UserID']), name: String(p['UserName']), employeeId: p['EmployeeID'] ?? null })),
    today: { actions: Number(t?.['actions'] ?? 0), people: Number(t?.['people'] ?? 0), failed: Number(t?.['failed'] ?? 0), signIns: Number(t?.['signIns'] ?? 0), deletes: Number(t?.['deletes'] ?? 0) },
  };
}
