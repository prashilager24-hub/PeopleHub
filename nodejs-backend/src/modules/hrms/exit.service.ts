/**
 * HRMS → Exit (F&F).
 * Resignation (VOLUNTARY): the employee applies (required last working day, reason, alternate email / mobile, remarks,
 * attachment). LWD as per policy = submission date + notice period (hrmsNoticeDays, 60); shortfall = policy LWD −
 * required LWD. It goes to accessor 1, who accepts (with the approved LWD and remarks for the employee / manager) or
 * revokes it (retains the employee). A copy goes to the employee's personal email. The employee can withdraw while pending.
 * Involuntary exit: HR starts it (absconding, death, laid-off, retirement, restructuring, termination); HR and Admins are told.
 * HR then completes the exit with the F&F checklist: the person keeps payslips / leave / attendance for 60 days.
 */
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import { sendMail } from '../../utils/mailer';
import {
  type Row, type Viewer, addDays, adminPeople, approverOf, daysBetween, hrPeople, isHr, json, namesOf, notify, personOf, setting, today, ymd,
} from './hrms.common';

const MOD = 'hub_hrms_exit';
const LINK = '/hub/hrms/exit';
export const RESIGN_REASONS = ['Appraisals', 'Better Job Prospect', 'Health Issues', 'Issue working with Manager', 'Marriage', 'Maternity Leave', 'Policies and Procedures', 'Relocation', 'Higher Studies', 'Others'];
export const INVOLUNTARY_REASONS = ['Absconding', 'Death', 'Laid-off', 'Retirement', 'Restructuring', 'Termination'];
export const CHECKLIST = [
  { key: 'handover', label: 'Knowledge transfer / handover done' },
  { key: 'assets', label: 'Laptop, ID card and other assets returned' },
  { key: 'access', label: 'Email and tool access removed' },
  { key: 'dues', label: 'Loans, advances and dues cleared' },
  { key: 'fnf', label: 'Full & final settlement processed' },
  { key: 'letters', label: 'Relieving and experience letters issued' },
];
const OPEN = ['PENDING', 'ACCEPTED'];
const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function toView(rows: Row[]) {
  if (!rows.length) return [];
  const ids = rows.map((r) => Number(r['ExitID']));
  const [ev] = await pool.query<Row[]>('SELECT e.*, f.FileName FROM HrmsExitEvent e LEFT JOIN HrmsFile f ON f.FileID = e.FileID WHERE e.ExitID IN (?) ORDER BY e.At', [ids]);
  const [files] = await pool.query<Row[]>('SELECT FileID, FileName FROM HrmsFile WHERE FileID IN (?)', [rows.map((r) => r['AttachmentFileID'] ?? 0)]);
  const fname = new Map(files.map((f) => [Number(f['FileID']), String(f['FileName'])]));
  const names = await namesOf([...rows.flatMap((r) => [r['UserID'], r['ApproverID'], r['CreatedBy']]), ...ev.map((e) => e['ActorID'])]);
  const people = new Map<number, Awaited<ReturnType<typeof personOf>>>();
  for (const id of new Set(rows.map((r) => Number(r['UserID'])))) people.set(id, await personOf(id));
  return rows.map((r) => {
    const policy = ymd(r['PolicyLwd'])!, req = ymd(r['RequestedLwd'])!, appr = ymd(r['ApprovedLwd']);
    return {
      id: Number(r['ExitID']), userId: Number(r['UserID']), person: people.get(Number(r['UserID']))!, type: String(r['ExitType']), reason: String(r['Reason']),
      submittedOn: ymd(r['SubmissionDate'])!, requestedLwd: req, policyLwd: policy, approvedLwd: appr, noticeDays: Number(r['NoticeDays']),
      shortfallDays: Math.max(0, daysBetween(req, policy)), revisedShortfallDays: appr ? Math.max(0, daysBetween(appr, policy)) : null,
      altEmail: r['AltEmail'] ?? '', altPhone: r['AltPhone'] ?? '', remarks: r['Remarks'] ?? '', discussedWith: r['DiscussedWith'] ?? null,
      attachment: r['AttachmentFileID'] ? { id: Number(r['AttachmentFileID']), name: fname.get(Number(r['AttachmentFileID'])) ?? 'Attachment' } : null,
      approver: r['ApproverID'] ? { userId: Number(r['ApproverID']), name: names.get(Number(r['ApproverID'])) ?? '' } : null,
      status: String(r['Status']), remarksForEmployee: r['RemarksForEmployee'] ?? '', remarksForManager: r['RemarksForManager'] ?? '',
      checklist: json<Record<string, boolean>>(r['Checklist'], {}), createdBy: names.get(Number(r['CreatedBy'])) ?? '', createdAt: new Date(r['CreatedAt']).toISOString(),
      timeline: ev.filter((e) => Number(e['ExitID']) === Number(r['ExitID'])).map((e) => ({
        action: String(e['Action']), by: names.get(Number(e['ActorID'])) ?? '', comment: e['Comment'] ?? '', at: new Date(e['At']).toISOString(),
        file: e['FileID'] ? { id: Number(e['FileID']), name: String(e['FileName'] ?? 'File') } : null,
      })),
    };
  });
}
export type ExitView = Awaited<ReturnType<typeof toView>>[number];

async function event(exitId: number, actor: number, action: string, comment: string | null, fileId: number | null = null) {
  await pool.execute('INSERT INTO HrmsExitEvent (ExitID, ActorID, Action, Comment, FileID) VALUES (?, ?, ?, ?, ?)', [exitId, actor, action, comment, fileId]);
}
async function getExit(id: number) {
  const [[r]] = await pool.execute<Row[]>('SELECT * FROM HrmsExit WHERE ExitID = ?', [id]);
  if (!r) throw AppError.notFound('Exit not found');
  return r;
}

/** The employee's own side: policy figures for the form, the pending one and the history */
export async function mine(userId: number) {
  const [rows] = await pool.query<Row[]>('SELECT * FROM HrmsExit WHERE UserID = ? ORDER BY CreatedAt DESC', [userId]);
  const all = await toView(rows);
  const notice = await setting('hrmsNoticeDays', 60);
  return {
    noticeDays: notice, policyLwd: addDays(today(), notice), approver: await approverOf(userId), person: await personOf(userId),
    reasons: RESIGN_REASONS, pending: all.find((x) => OPEN.includes(x.status)) ?? null, history: all.filter((x) => !OPEN.includes(x.status)),
  };
}

export async function resign(v: Viewer, input: { requestedLwd: string; reason: string; altEmail: string; altPhone: string; remarks: string; discussedWith: string | null; attachmentFileId: number | null }) {
  const [open] = await pool.query<Row[]>(`SELECT ExitID FROM HrmsExit WHERE UserID = ? AND Status IN ('PENDING', 'ACCEPTED')`, [v.id]);
  if (open.length) throw AppError.conflict('You already have a resignation in progress');
  if (!RESIGN_REASONS.includes(input.reason)) throw AppError.badRequest('Pick a reason');
  const sub = today();
  if (input.requestedLwd < sub) throw AppError.badRequest('The last working day cannot be in the past');
  const notice = await setting('hrmsNoticeDays', 60);
  const approver = await approverOf(v.id);
  const [r] = await pool.execute<ResultSetHeader>(
    `INSERT INTO HrmsExit (UserID, ExitType, Reason, SubmissionDate, RequestedLwd, NoticeDays, PolicyLwd, AltEmail, AltPhone, Remarks, DiscussedWith, AttachmentFileID, ApproverID, Status, CreatedBy)
     VALUES (?, 'VOLUNTARY', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
    [v.id, input.reason, sub, input.requestedLwd, notice, addDays(sub, notice), input.altEmail.trim(), input.altPhone.trim(), input.remarks.trim() || null,
      input.discussedWith, input.attachmentFileId, approver?.userId ?? null, v.id]);
  await event(r.insertId, v.id, 'SUBMITTED', 'Submitted the application');
  const me = await personOf(v.id);
  await notify([approver?.userId, ...(await hrPeople())], `Resignation from ${me.name}`, `Reason: ${input.reason}. Requested last day ${input.requestedLwd} (policy ${addDays(sub, notice)}).`, `${LINK}?id=${r.insertId}`, v.id, 'warning');
  // a copy to the personal email (the work account closes after the exit)
  await sendMail({
    to: [input.altEmail.trim()], subject: 'Your resignation has been submitted',
    html: `<p>Hi ${esc(me.name)},</p><p>Your resignation was submitted on ${sub}. Requested last working day: <b>${input.requestedLwd}</b>; as per the ${notice}-day notice policy it is <b>${addDays(sub, notice)}</b>.</p>
           <p>It is with ${esc(approver?.name ?? 'HR')} now. You will hear back here and in People Hub.</p><p>People Hub</p>`,
  }).catch(() => false);
  return { id: r.insertId };
}

export async function withdraw(v: Viewer, id: number, comment: string) {
  const r = await getExit(id);
  if (Number(r['UserID']) !== v.id) throw AppError.forbidden('This is not your resignation');
  if (r['Status'] !== 'PENDING') throw AppError.badRequest('Only a pending resignation can be withdrawn; talk to your manager or HR');
  await pool.execute("UPDATE HrmsExit SET Status = 'WITHDRAWN' WHERE ExitID = ?", [id]);
  await event(id, v.id, 'WITHDRAWN', comment.trim() || 'Withdrew the application');
  await notify([r['ApproverID'], ...(await hrPeople())], 'Resignation withdrawn', `${(await personOf(v.id)).name} withdrew their resignation.`, `${LINK}?id=${id}`, v.id);
}

/** Exits this viewer handles: as accessor 1, or all for HR */
export async function list(v: Viewer) {
  const hr = await isHr(v, MOD);
  const [rows] = await pool.query<Row[]>(`SELECT * FROM HrmsExit WHERE ${hr ? '1 = 1' : 'ApproverID = ?'} ORDER BY FIELD(Status, 'ACCEPTED', 'PENDING') DESC, CreatedAt DESC LIMIT 500`, hr ? [] : [v.id]);
  return { hr, exits: await toView(rows), checklist: CHECKLIST, involuntaryReasons: INVOLUNTARY_REASONS, noticeDays: await setting('hrmsNoticeDays', 60) };
}

export async function one(v: Viewer, id: number) {
  const r = await getExit(id);
  if (Number(r['UserID']) !== v.id && Number(r['ApproverID']) !== v.id && !(await isHr(v, MOD))) throw AppError.forbidden('You cannot open this exit');
  return (await toView([r]))[0]!;
}

async function canAct(v: Viewer, r: Row) {
  if (Number(r['UserID']) === v.id) throw AppError.forbidden('You cannot act on your own exit');
  if (Number(r['ApproverID']) !== v.id && !(await isHr(v, MOD))) throw AppError.forbidden('This exit is not waiting for you');
}

export async function comment(v: Viewer, id: number, text: string) {
  const r = await getExit(id);
  if (Number(r['UserID']) !== v.id) await canAct(v, r);
  await event(id, v.id, 'COMMENT', text.trim());
  await notify([r['UserID'], r['ApproverID']], 'New comment on a resignation', text.trim().slice(0, 150), `${LINK}?id=${id}`, v.id);
}

export async function accept(v: Viewer, id: number, input: { approvedLwd: string; remarksForEmployee: string; remarksForManager: string }) {
  const r = await getExit(id);
  await canAct(v, r);
  if (r['Status'] !== 'PENDING') throw AppError.badRequest('This resignation is already decided');
  if (input.approvedLwd < ymd(r['SubmissionDate'])!) throw AppError.badRequest('The approved last day is before the submission date');
  await pool.execute("UPDATE HrmsExit SET Status = 'ACCEPTED', ApprovedLwd = ?, RemarksForEmployee = ?, RemarksForManager = ? WHERE ExitID = ?",
    [input.approvedLwd, input.remarksForEmployee.trim() || null, input.remarksForManager.trim() || null, id]);
  const shortfall = Math.max(0, daysBetween(input.approvedLwd, ymd(r['PolicyLwd'])!));
  await event(id, v.id, 'ACCEPTED', `Approved last working day ${input.approvedLwd} (shortfall ${shortfall} day(s))${input.remarksForEmployee.trim() ? `. ${input.remarksForEmployee.trim()}` : ''}`);
  const p = await personOf(Number(r['UserID']));
  await notify([r['UserID']], 'Your resignation is accepted', `Last working day: ${input.approvedLwd}.${input.remarksForEmployee.trim() ? ` "${input.remarksForEmployee.trim().slice(0, 120)}"` : ''}`, LINK, v.id);
  await notify([...(await hrPeople()), ...(await adminPeople()), r['ApproverID']], `Resignation accepted: ${p.name}`, `Last working day ${input.approvedLwd}. Complete the exit (F&F) on Exit.`, `${LINK}?id=${id}`, v.id);
}

/** Retain the employee: reverses the resignation */
export async function revoke(v: Viewer, id: number, input: { comment: string; fileId: number | null }) {
  const r = await getExit(id);
  await canAct(v, r);
  if (!OPEN.includes(String(r['Status']))) throw AppError.badRequest('This exit is already closed');
  await pool.execute("UPDATE HrmsExit SET Status = 'REVOKED' WHERE ExitID = ?", [id]);
  await event(id, v.id, 'REVOKED', input.comment.trim(), input.fileId);
  await notify([r['UserID'], ...(await hrPeople())], 'Resignation revoked', `${(await personOf(Number(r['UserID']))).name} is retained. "${input.comment.trim().slice(0, 150)}"`, `${LINK}?id=${id}`, v.id);
}

/** HR: an involuntary exit (no acceptance step) */
export async function initiate(v: Viewer, input: { userId: number; reason: string; lwd: string; remarks: string }) {
  if (!INVOLUNTARY_REASONS.includes(input.reason)) throw AppError.badRequest('Pick a reason');
  const [open] = await pool.query<Row[]>(`SELECT ExitID FROM HrmsExit WHERE UserID = ? AND Status IN ('PENDING', 'ACCEPTED')`, [input.userId]);
  if (open.length) throw AppError.conflict('This person already has an exit in progress');
  const sub = today();
  const manager = await approverOf(input.userId);
  const [r] = await pool.execute<ResultSetHeader>(
    `INSERT INTO HrmsExit (UserID, ExitType, Reason, SubmissionDate, RequestedLwd, NoticeDays, PolicyLwd, ApprovedLwd, Remarks, ApproverID, Status, CreatedBy)
     VALUES (?, 'INVOLUNTARY', ?, ?, ?, 0, ?, ?, ?, ?, 'ACCEPTED', ?)`,
    [input.userId, input.reason, sub, input.lwd, input.lwd, input.lwd, input.remarks.trim() || null, manager?.userId ?? null, v.id]);
  await event(r.insertId, v.id, 'INITIATED', `Involuntary exit: ${input.reason}. Last working day ${input.lwd}.${input.remarks.trim() ? ` ${input.remarks.trim()}` : ''}`);
  const p = await personOf(input.userId);
  await notify([...(await hrPeople()), ...(await adminPeople()), manager?.userId], `Exit started: ${p.name}`, `${input.reason}. Last working day ${input.lwd}. Please complete and accept the exit (F&F).`, `${LINK}?id=${r.insertId}`, v.id, 'warning');
  return { id: r.insertId };
}

export async function saveChecklist(v: Viewer, id: number, checklist: Record<string, boolean>) {
  const r = await getExit(id);
  if (r['Status'] !== 'ACCEPTED') throw AppError.badRequest('The checklist is for an accepted exit');
  const clean = Object.fromEntries(CHECKLIST.map((c) => [c.key, !!checklist[c.key]]));
  await pool.execute('UPDATE HrmsExit SET Checklist = ? WHERE ExitID = ?', [JSON.stringify(clean), id]);
  await event(id, v.id, 'CHECKLIST', `${Object.values(clean).filter(Boolean).length} of ${CHECKLIST.length} done`);
}

/** HR completes the exit: the person keeps payslips / leave / attendance for 60 days after the last day */
export async function complete(v: Viewer, id: number, note: string) {
  const r = await getExit(id);
  if (r['Status'] !== 'ACCEPTED') throw AppError.badRequest('Only an accepted exit can be completed');
  const done = json<Record<string, boolean>>(r['Checklist'], {});
  const missing = CHECKLIST.filter((c) => !done[c.key]);
  if (missing.length) throw AppError.badRequest(`Finish the F&F checklist first: ${missing.map((m) => m.label).join('; ')}`);
  const lwd = ymd(r['ApprovedLwd']) ?? ymd(r['RequestedLwd'])!;
  await pool.execute("UPDATE HrmsExit SET Status = 'COMPLETED' WHERE ExitID = ?", [id]);
  await pool.execute(
    `INSERT INTO HrmsEmployee (UserID, ExitedOn, AccessUntil, UpdatedBy) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE ExitedOn = VALUES(ExitedOn), AccessUntil = VALUES(AccessUntil), UpdatedBy = VALUES(UpdatedBy)`, [r['UserID'], lwd, addDays(lwd, 60), v.id]);
  await event(id, v.id, 'COMPLETED', note.trim() || `Exit completed. Access to payslips, leave and attendance until ${addDays(lwd, 60)}.`);
  await notify([r['UserID']], 'Your exit is complete', `Thank you for your time with us. After ${lwd} you can still see your payslips, leave and attendance until ${addDays(lwd, 60)}.`, '/hub/hrms/leave', v.id);
}

/** Nightly: switch off accounts whose 60 days after the exit are over */
export async function closeExpiredAccess() {
  const [r] = await pool.execute<ResultSetHeader>(
    'UPDATE Users u JOIN HrmsEmployee e ON e.UserID = u.UserID SET u.UserStatus = 0 WHERE e.AccessUntil IS NOT NULL AND e.AccessUntil < CURDATE() AND u.UserStatus = 1');
  return r.affectedRows;
}

/** Open exits (HRMS dashboard) */
export async function openExits() {
  const [rows] = await pool.query<Row[]>("SELECT * FROM HrmsExit WHERE Status IN ('PENDING', 'ACCEPTED') ORDER BY RequestedLwd");
  return toView(rows);
}
