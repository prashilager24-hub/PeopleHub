/**
 * HRMS → Probation. Starts on the date of joining (HR can set another start). Checkpoints at day 30, 60 and 90: the
 * manager (accessor 1) gives feedback with a confirmation % the employee sees, and the employee gives their own.
 * The decision (confirm / extend / reject) is due on day 105; the window closes on day 115. The employee can appeal an
 * extension or rejection inside the window. HR can move the dates by hand (with a reason).
 */
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import {
  type Row, type Viewer, addDays, approverOf, daysBetween, hrPeople, isHr, json, namesOf, notify, personOf, teamOf, today, ymd,
} from './hrms.common';

const MOD = 'hub_hrms_probation';
const LINK = '/hub/hrms/probation';
export const CHECKPOINTS = [30, 60, 90] as const;
const LENGTH = 90, DUE = 105, WINDOW = 115;

/** The template (until HR shares its own): rated 1–5 */
export const QUESTIONS = [
  { key: 'role', label: 'Understands the role and what is expected' },
  { key: 'quality', label: 'Quality of work' },
  { key: 'ownership', label: 'Ownership and reliability' },
  { key: 'communication', label: 'Communication' },
  { key: 'team', label: 'Works well with the team' },
  { key: 'learning', label: 'Learns and picks things up' },
];
export const EMPLOYEE_QUESTIONS = [
  { key: 'clarity', label: 'My role and goals are clear to me' },
  { key: 'support', label: 'I get the support I need from my manager' },
  { key: 'onboarding', label: 'Onboarding helped me settle in' },
  { key: 'tools', label: 'I have the tools and access I need' },
  { key: 'belonging', label: 'I feel part of the team' },
];

interface Feedback { checkpoint: number; author: 'MANAGER' | 'EMPLOYEE'; by: string; ratings: Record<string, number>; strengths: string; improve: string; comments: string; confirmPct: number | null; at: string }

function view(r: Row, fb: Feedback[], names: Map<number, string>, now = today()) {
  const start = ymd(r['StartDate'])!;
  const day = daysBetween(start, now) + 1;
  const status = String(r['Status']);
  const open = ['ON_PROBATION', 'EXTENDED', 'APPEALED'].includes(status);
  const due = ymd(r['DecisionDue'])!, windowEnd = ymd(r['WindowEnd'])!;
  return {
    userId: Number(r['UserID']), name: names.get(Number(r['UserID'])) ?? '', start, end: ymd(r['EndDate'])!, decisionDue: due, windowEnd, day, status, open,
    overdue: open && now > windowEnd, dueSoon: open && now >= addDays(due, -7) && now <= windowEnd,
    checkpoints: CHECKPOINTS.map((c) => ({
      day: c, date: addDays(start, c - 1), reached: day >= c,
      manager: fb.find((f) => f.checkpoint === c && f.author === 'MANAGER') ?? null, employee: fb.find((f) => f.checkpoint === c && f.author === 'EMPLOYEE') ?? null,
    })),
    latestConfirmPct: [...fb].filter((f) => f.author === 'MANAGER' && f.confirmPct != null).sort((a, b) => b.checkpoint - a.checkpoint)[0]?.confirmPct ?? null,
    decisionNote: r['DecisionNote'] ?? null, decidedBy: r['DecidedBy'] ? names.get(Number(r['DecidedBy'])) ?? null : null, decidedAt: r['DecidedAt'] ? new Date(r['DecidedAt']).toISOString() : null,
    appealNote: r['AppealNote'] ?? null, appealedAt: r['AppealedAt'] ? new Date(r['AppealedAt']).toISOString() : null, overrideNote: r['OverrideNote'] ?? null,
  };
}
export type ProbationView = ReturnType<typeof view> & { manager?: { userId: number; name: string } | null; department?: string };

async function feedbackOf(userIds: number[]) {
  if (!userIds.length) return new Map<number, Feedback[]>();
  const [rows] = await pool.query<Row[]>('SELECT * FROM HrmsProbationFeedback WHERE UserID IN (?)', [userIds]);
  const names = await namesOf(rows.map((r) => r['AuthorID']));
  const out = new Map<number, Feedback[]>();
  for (const r of rows) {
    const f: Feedback = {
      checkpoint: Number(r['Checkpoint']), author: r['Author'], by: names.get(Number(r['AuthorID'])) ?? '', ratings: json(r['Ratings'], {}),
      strengths: r['Strengths'] ?? '', improve: r['Improve'] ?? '', comments: r['Comments'] ?? '', confirmPct: r['ConfirmPct'] == null ? null : Number(r['ConfirmPct']), at: new Date(r['SubmittedAt']).toISOString(),
    };
    out.set(Number(r['UserID']), [...(out.get(Number(r['UserID'])) ?? []), f]);
  }
  return out;
}

async function load(userIds: number[] | null, openOnly = false) {
  const [rows] = await pool.query<Row[]>(
    `SELECT p.* FROM HrmsProbation p JOIN Users u ON u.UserID = p.UserID WHERE 1 = 1 ${userIds ? 'AND p.UserID IN (?)' : ''} ${openOnly ? "AND p.Status IN ('ON_PROBATION', 'EXTENDED', 'APPEALED')" : ''} ORDER BY p.DecisionDue`,
    userIds ? [userIds.length ? userIds : [0]] : []);
  const ids = rows.map((r) => Number(r['UserID']));
  const [fb, names] = await Promise.all([feedbackOf(ids), namesOf(rows.flatMap((r) => [r['UserID'], r['DecidedBy']]))]);
  return rows.map((r) => view(r, fb.get(Number(r['UserID'])) ?? [], names));
}

/** The page: my probation, the team's (as manager) and everyone's (HR) */
export async function page(v: Viewer) {
  const hr = await isHr(v, MOD);
  const mine = (await load([v.id]))[0] ?? null;
  // as a manager: people whose accessor 1 is me
  const team = await teamOf(v);
  const teamIds = team === 'all' ? null : [...team];
  const candidates = (await load(teamIds, true)).filter((p) => p.userId !== v.id);
  const managed: ProbationView[] = [];
  for (const p of candidates) {
    const a = await approverOf(p.userId);
    if (a?.userId === v.id) managed.push({ ...p, manager: a });
  }
  let everyone: ProbationView[] = [];
  if (hr) {
    const all = await load(null);
    everyone = await Promise.all(all.map(async (p) => ({ ...p, manager: await approverOf(p.userId), department: (await personOf(p.userId)).department })));
  }
  return { hr, mine, managed, everyone, questions: QUESTIONS, employeeQuestions: EMPLOYEE_QUESTIONS, rules: { length: LENGTH, due: DUE, window: WINDOW } };
}

/** HR: put someone on probation (start = date of joining, or the given date) */
export async function start(v: Viewer, userId: number, startDate: string | null) {
  const p = await personOf(userId);
  const s = startDate ?? p.joinedOn;
  if (!s) throw AppError.badRequest('This person has no date of joining; set it in Onboarding → Employee Bio, or give a start date');
  await pool.execute(
    `INSERT INTO HrmsProbation (UserID, StartDate, EndDate, DecisionDue, WindowEnd, Status, CreatedBy) VALUES (?, ?, ?, ?, ?, 'ON_PROBATION', ?)
     ON DUPLICATE KEY UPDATE StartDate = VALUES(StartDate), EndDate = VALUES(EndDate), DecisionDue = VALUES(DecisionDue), WindowEnd = VALUES(WindowEnd), Status = 'ON_PROBATION',
       DecisionNote = NULL, DecidedBy = NULL, DecidedAt = NULL, AppealNote = NULL, AppealedAt = NULL`,
    [userId, s, addDays(s, LENGTH - 1), addDays(s, DUE - 1), addDays(s, WINDOW - 1), v.id]);
  const m = await approverOf(userId);
  await notify([userId, m?.userId], 'Probation started', `${p.name}: probation from ${s}. Feedback at day 30, 60 and 90; decision by day ${DUE}.`, LINK, v.id);
}

async function row(userId: number) {
  const [[r]] = await pool.execute<Row[]>('SELECT * FROM HrmsProbation WHERE UserID = ?', [userId]);
  if (!r) throw AppError.notFound('This person is not on probation');
  return r;
}

export async function giveFeedback(v: Viewer, userId: number, input: { checkpoint: number; ratings: Record<string, number>; strengths: string; improve: string; comments: string; confirmPct: number | null }) {
  const r = await row(userId);
  if (!['ON_PROBATION', 'EXTENDED', 'APPEALED'].includes(String(r['Status']))) throw AppError.badRequest('This probation is already decided');
  if (!(CHECKPOINTS as readonly number[]).includes(input.checkpoint)) throw AppError.badRequest('Pick day 30, 60 or 90');
  const day = daysBetween(ymd(r['StartDate'])!, today()) + 1;
  if (day < input.checkpoint) throw AppError.badRequest(`Day ${input.checkpoint} has not come yet (today is day ${day})`);
  const self = userId === v.id;
  let author: 'MANAGER' | 'EMPLOYEE' = 'EMPLOYEE';
  if (!self) {
    const m = await approverOf(userId);
    if (m?.userId !== v.id && !(await isHr(v, MOD))) throw AppError.forbidden('Only their manager gives this feedback');
    author = 'MANAGER';
    if (input.confirmPct == null) throw AppError.badRequest('Give the confirmation %');
  }
  const keys = (author === 'MANAGER' ? QUESTIONS : EMPLOYEE_QUESTIONS).map((q) => q.key);
  for (const k of keys) { const x = input.ratings[k]; if (!x || x < 1 || x > 5) throw AppError.badRequest('Rate every point from 1 to 5'); }
  await pool.execute(
    `INSERT INTO HrmsProbationFeedback (UserID, Checkpoint, Author, AuthorID, Ratings, Strengths, Improve, Comments, ConfirmPct) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE AuthorID = VALUES(AuthorID), Ratings = VALUES(Ratings), Strengths = VALUES(Strengths), Improve = VALUES(Improve), Comments = VALUES(Comments),
       ConfirmPct = VALUES(ConfirmPct), SubmittedAt = NOW()`,
    [userId, input.checkpoint, author, v.id, JSON.stringify(Object.fromEntries(keys.map((k) => [k, input.ratings[k]]))), input.strengths.trim() || null,
      input.improve.trim() || null, input.comments.trim() || null, author === 'MANAGER' ? input.confirmPct : null]);
  const p = await personOf(userId);
  if (author === 'MANAGER') await notify([userId], `Your day ${input.checkpoint} probation feedback is ready`, `Confirmation outlook: ${input.confirmPct}%. Open Probation to read it.`, LINK, v.id);
  else { const m = await approverOf(userId); await notify([m?.userId], `${p.name} shared day ${input.checkpoint} feedback`, 'Their own probation feedback is on the Probation page.', LINK, v.id); }
}

export async function decide(v: Viewer, userId: number, input: { decision: 'CONFIRMED' | 'EXTENDED' | 'REJECTED'; note: string; extendDays?: number | null }) {
  const r = await row(userId);
  if (!['ON_PROBATION', 'EXTENDED', 'APPEALED'].includes(String(r['Status']))) throw AppError.badRequest('This probation is already decided');
  if (!input.note.trim()) throw AppError.badRequest('Add a note for the decision');
  const p = await personOf(userId);
  const m = await approverOf(userId);
  if (input.decision === 'EXTENDED') {
    const n = input.extendDays ?? 0;
    if (n < 7 || n > 180) throw AppError.badRequest('Extend by 7 to 180 days');
    const end = addDays(ymd(r['EndDate'])!, n);
    await pool.execute(
      "UPDATE HrmsProbation SET Status = 'EXTENDED', EndDate = ?, DecisionDue = ?, WindowEnd = ?, DecisionNote = ?, DecidedBy = ?, DecidedAt = NOW() WHERE UserID = ?",
      [end, addDays(end, DUE - LENGTH), addDays(end, WINDOW - LENGTH), input.note.trim(), v.id, userId]);
    await notify([userId, m?.userId], 'Probation extended', `${p.name}: extended by ${n} days to ${end}. "${input.note.trim().slice(0, 150)}"`, LINK, v.id, 'warning');
    return;
  }
  await pool.execute('UPDATE HrmsProbation SET Status = ?, DecisionNote = ?, DecidedBy = ?, DecidedAt = NOW() WHERE UserID = ?', [input.decision, input.note.trim(), v.id, userId]);
  await notify([userId, m?.userId], input.decision === 'CONFIRMED' ? 'Confirmed — congratulations!' : 'Probation not confirmed',
    `${p.name}: ${input.decision === 'CONFIRMED' ? 'your employment is confirmed' : 'not confirmed'}. "${input.note.trim().slice(0, 150)}"`, LINK, v.id, input.decision === 'CONFIRMED' ? 'success' : 'warning');
}

/** The employee appeals an extension or a rejection, inside the window */
export async function appeal(v: Viewer, note: string) {
  const r = await row(v.id);
  if (!['EXTENDED', 'REJECTED'].includes(String(r['Status'])) || !r['DecidedAt']) throw AppError.badRequest('You can appeal only an extension or a rejection');
  if (today() > ymd(r['WindowEnd'])!) throw AppError.badRequest('The appeal window has closed; talk to HR');
  if (r['AppealedAt']) throw AppError.conflict('You have already appealed');
  await pool.execute("UPDATE HrmsProbation SET Status = 'APPEALED', AppealNote = ?, AppealedAt = NOW() WHERE UserID = ?", [note.trim(), v.id]);
  const p = await personOf(v.id);
  await notify(await hrPeople(), `Probation appeal from ${p.name}`, note.trim().slice(0, 200), LINK, v.id, 'warning');
}

/** HR override: move the dates by hand (extension of date / manual override on the timelapse) */
export async function override(v: Viewer, userId: number, input: { end: string; decisionDue: string; windowEnd: string; note: string }) {
  await row(userId);
  if (!(input.end <= input.decisionDue && input.decisionDue <= input.windowEnd)) throw AppError.badRequest('Keep the order: end ≤ decision due ≤ window end');
  await pool.execute('UPDATE HrmsProbation SET EndDate = ?, DecisionDue = ?, WindowEnd = ?, OverrideNote = ? WHERE UserID = ?', [input.end, input.decisionDue, input.windowEnd, input.note.trim(), userId]);
  const m = await approverOf(userId);
  await notify([userId, m?.userId], 'Probation dates changed', `Decision now due ${input.decisionDue} (window to ${input.windowEnd}). "${input.note.trim().slice(0, 150)}"`, LINK, v.id);
}

/** Open probations (HRMS dashboard) */
export const openProbations = () => load(null, true);
