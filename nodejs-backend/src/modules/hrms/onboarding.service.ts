/**
 * HRMS → Onboarding (HR): Employee Bio, Document Collection, Background Verification, Welcome email (scheduled).
 * People come from Access Management → Users (accounts are created and invited there). Date of joining, designation
 * and employee ID are saved on the user record; everything else in HrmsEmployee.
 */
import { pool } from '../../config/db';
import { logger } from '../../config/logger';
import { AppError } from '../../utils/AppError';
import { sendMail } from '../../utils/mailer';
import { type Row, type Viewer, approverOf, json, notify, personOf, ymd } from './hrms.common';
import { checklistProgress, ofPerson, ONBOARDING_DOCS } from './documents.service';

export const EMPLOYMENT_TYPES = [
  { key: 'INTERN', label: 'Intern' },
  { key: 'FT_PERMANENT', label: 'Full-time Employee (Permanent)' },
  { key: 'FT_CONTRACT', label: 'Full-time Employee (Temp / Contractual)' },
  { key: 'FT_CONSULTANT', label: 'Full-time Consultant' },
  { key: 'PT_CONSULTANT', label: 'Part-time Consultant' },
];
export const BGV_CHECKS = [
  { key: 'identity', label: 'Identity' }, { key: 'address', label: 'Address' }, { key: 'education', label: 'Education' },
  { key: 'employment', label: 'Previous employment' }, { key: 'criminal', label: 'Criminal record' },
];
const BIO_FIELDS = ['employmentType', 'personalEmail', 'phone', 'dateOfBirth', 'gender', 'bloodGroup', 'address', 'emergencyName', 'emergencyPhone', 'workLocation'] as const;

function bioOf(r: Row | undefined) {
  return {
    employmentType: r?.['EmploymentType'] ?? null, personalEmail: r?.['PersonalEmail'] ?? '', phone: r?.['Phone'] ?? '', dateOfBirth: ymd(r?.['DateOfBirth']),
    gender: r?.['Gender'] ?? '', bloodGroup: r?.['BloodGroup'] ?? '', address: r?.['Address'] ?? '', emergencyName: r?.['EmergencyName'] ?? '',
    emergencyPhone: r?.['EmergencyPhone'] ?? '', workLocation: r?.['WorkLocation'] ?? '',
  };
}
const bioDone = (b: ReturnType<typeof bioOf>, joinedOn: string | null) => {
  const need = [b.employmentType, b.personalEmail, b.phone, b.dateOfBirth, b.address, b.emergencyName, b.emergencyPhone, joinedOn];
  return Math.round((need.filter((x) => !!x).length / need.length) * 100);
};

/** Everyone active, newest joiners first, with their onboarding progress */
export async function list() {
  const [rows] = await pool.query<Row[]>(
    `SELECT u.UserID, u.UserName, u.UserEmail, u.EmployeeID, u.Designation, u.DateOfJoining, u.InvitedAt, r.RoleName, e.*,
            (SELECT GROUP_CONCAT(d.DepartmentName ORDER BY d.DepartmentName SEPARATOR ', ') FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID WHERE du.UserID = u.UserID) AS departments
     FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID LEFT JOIN HrmsEmployee e ON e.UserID = u.UserID
     WHERE u.UserStatus = 1 AND u.RoleID <> 1 ORDER BY u.DateOfJoining IS NULL, u.DateOfJoining DESC, u.UserCreateTime DESC`);
  const ids = rows.map((r) => Number(r['UserID']));
  const docs = await checklistProgress(ids);
  return {
    people: rows.map((r) => {
      const b = bioOf(r['EmploymentType'] !== undefined && r['CreatedAt'] ? r : undefined);
      const joinedOn = ymd(r['DateOfJoining']);
      const d = docs.get(Number(r['UserID']))!;
      return {
        userId: Number(r['UserID']), name: String(r['UserName']), email: String(r['UserEmail'] ?? ''), employeeId: r['EmployeeID'] ?? null, designation: r['Designation'] ?? null,
        role: r['RoleName'] ?? null, department: r['departments'] ?? '', joinedOn, employmentType: b.employmentType,
        status: r['OnboardingStatus'] ?? 'NOT_STARTED', bioPct: bioDone(b, joinedOn), docs: d, bgv: r['BgvStatus'] ?? 'NOT_STARTED',
        welcome: r?.['WelcomeSentAt'] ? 'SENT' : r?.['WelcomeAt'] ? 'SCHEDULED' : 'NONE', welcomeAt: r['WelcomeAt'] ? new Date(r['WelcomeAt']).toISOString() : null,
        invitedAt: r['InvitedAt'] ? new Date(r['InvitedAt']).toISOString() : null,
      };
    }),
    employmentTypes: EMPLOYMENT_TYPES,
  };
}

export async function one(userId: number) {
  const [[e]] = await pool.execute<Row[]>('SELECT * FROM HrmsEmployee WHERE UserID = ?', [userId]);
  const p = await personOf(userId);
  const bio = bioOf(e);
  return {
    person: p, bio, bioPct: bioDone(bio, p.joinedOn), status: e?.['OnboardingStatus'] ?? 'NOT_STARTED', manager: await approverOf(userId),
    documents: await ofPerson(userId), checklist: ONBOARDING_DOCS,
    bgv: { status: e?.['BgvStatus'] ?? 'NOT_STARTED', agency: e?.['BgvAgency'] ?? '', checks: json<Record<string, string>>(e?.['BgvChecks'], {}), remarks: e?.['BgvRemarks'] ?? '' },
    welcome: { at: e?.['WelcomeAt'] ? new Date(e['WelcomeAt']).toISOString() : null, sentAt: e?.['WelcomeSentAt'] ? new Date(e['WelcomeSentAt']).toISOString() : null, note: e?.['WelcomeNote'] ?? '' },
    exitedOn: ymd(e?.['ExitedOn']), accessUntil: ymd(e?.['AccessUntil']),
    employmentTypes: EMPLOYMENT_TYPES, bgvChecks: BGV_CHECKS,
  };
}

async function ensure(userId: number, actor: number) {
  await pool.execute("INSERT IGNORE INTO HrmsEmployee (UserID, OnboardingStatus, UpdatedBy) VALUES (?, 'IN_PROGRESS', ?)", [userId, actor]);
}

export async function saveBio(v: Viewer, userId: number, input: Partial<Record<(typeof BIO_FIELDS)[number], string | null>> & { joinedOn?: string | null; designation?: string | null; employeeId?: string | null }) {
  await personOf(userId);
  if (input.employmentType && !EMPLOYMENT_TYPES.some((t) => t.key === input.employmentType)) throw AppError.badRequest('Pick an employment type');
  await ensure(userId, v.id);
  const nz = (x: string | null | undefined) => (x == null || String(x).trim() === '' ? null : String(x).trim());
  await pool.execute(
    `UPDATE HrmsEmployee SET EmploymentType = ?, PersonalEmail = ?, Phone = ?, DateOfBirth = ?, Gender = ?, BloodGroup = ?, Address = ?, EmergencyName = ?, EmergencyPhone = ?, WorkLocation = ?, UpdatedBy = ?
     WHERE UserID = ?`,
    [nz(input.employmentType), nz(input.personalEmail), nz(input.phone), nz(input.dateOfBirth), nz(input.gender), nz(input.bloodGroup), nz(input.address),
      nz(input.emergencyName), nz(input.emergencyPhone), nz(input.workLocation), v.id, userId]);
  if (input.employeeId !== undefined) {
    const id = nz(input.employeeId);
    if (id) { const [dup] = await pool.query<Row[]>('SELECT UserID FROM Users WHERE EmployeeID = ? AND UserID <> ?', [id, userId]); if (dup.length) throw AppError.conflict('This employee ID is already used'); }
  }
  // fields that live on the user record (left as they are when not sent)
  const sets: string[] = [], vals: (string | null)[] = [];
  if (input.joinedOn !== undefined) { sets.push('DateOfJoining = ?'); vals.push(nz(input.joinedOn)); }
  if (input.designation !== undefined) { sets.push('Designation = ?'); vals.push(nz(input.designation)); }
  if (input.employeeId !== undefined) { sets.push('EmployeeID = ?'); vals.push(nz(input.employeeId)); }
  if (sets.length) await pool.execute(`UPDATE Users SET ${sets.join(', ')}, UserModifyTime = NOW() WHERE UserID = ?`, [...vals, userId]);
  return one(userId);
}

export async function saveBgv(v: Viewer, userId: number, input: { status: string; agency: string; checks: Record<string, string>; remarks: string }) {
  if (!['NOT_STARTED', 'IN_PROGRESS', 'CLEAR', 'DISCREPANCY'].includes(input.status)) throw AppError.badRequest('Pick a status');
  const checks = Object.fromEntries(BGV_CHECKS.map((c) => [c.key, ['PENDING', 'CLEAR', 'DISCREPANCY'].includes(input.checks[c.key] ?? '') ? input.checks[c.key] : 'PENDING']));
  await ensure(userId, v.id);
  await pool.execute('UPDATE HrmsEmployee SET BgvStatus = ?, BgvAgency = ?, BgvChecks = ?, BgvRemarks = ?, UpdatedBy = ? WHERE UserID = ?',
    [input.status, input.agency.trim() || null, JSON.stringify(checks), input.remarks.trim() || null, v.id, userId]);
  return one(userId);
}

export async function setStatus(v: Viewer, userId: number, status: 'IN_PROGRESS' | 'COMPLETED') {
  await ensure(userId, v.id);
  await pool.execute('UPDATE HrmsEmployee SET OnboardingStatus = ?, UpdatedBy = ? WHERE UserID = ?', [status, v.id, userId]);
  if (status === 'COMPLETED') await notify([userId], 'Onboarding complete', 'Welcome aboard! Your onboarding is complete.', '/hub/hrms/documents/mine', v.id, 'success');
  return one(userId);
}

// ── Welcome email ──
const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function welcomeHtml(p: Awaited<ReturnType<typeof personOf>>, manager: string | null, note: string) {
  return `<div style="font-family:Poppins,Arial,sans-serif;max-width:560px;color:#1f2937">
    <h2 style="margin:0 0 8px">Welcome to TapMind, ${esc(p.name)}!</h2>
    <p>We are glad to have you with us${p.joinedOn ? ` from <b>${esc(p.joinedOn)}</b>` : ''}${p.designation ? ` as <b>${esc(p.designation)}</b>` : ''}${p.department ? ` in <b>${esc(p.department)}</b>` : ''}.</p>
    ${manager ? `<p>Your manager is <b>${esc(manager)}</b>.</p>` : ''}
    ${note ? `<p>${esc(note).replace(/\n/g, '<br>')}</p>` : ''}
    <p>Sign in to People Hub to complete your profile and upload your joining documents.</p>
    <p>— HR, TapMind</p></div>`;
}

export async function scheduleWelcome(v: Viewer, userId: number, input: { at: string | null; note: string }) {
  await ensure(userId, v.id);
  const at = input.at ? new Date(input.at) : new Date();
  if (Number.isNaN(at.getTime())) throw AppError.badRequest('Pick a date and time');
  await pool.execute('UPDATE HrmsEmployee SET WelcomeAt = ?, WelcomeSentAt = NULL, WelcomeNote = ?, UpdatedBy = ? WHERE UserID = ?', [at, input.note.trim() || null, v.id, userId]);
  if (!input.at) await sendDueWelcomes(userId);
  return one(userId);
}

export async function previewWelcome(userId: number, note: string) {
  const p = await personOf(userId);
  return { subject: `Welcome to TapMind, ${p.name}!`, html: welcomeHtml(p, (await approverOf(userId))?.name ?? null, note) };
}

/** Sends every welcome email whose time has come (every 5 minutes, or right away for "send now") */
export async function sendDueWelcomes(onlyUser?: number) {
  const [rows] = await pool.query<Row[]>(
    `SELECT e.UserID, e.WelcomeNote, e.PersonalEmail, u.UserEmail FROM HrmsEmployee e JOIN Users u ON u.UserID = e.UserID
     WHERE e.WelcomeAt IS NOT NULL AND e.WelcomeAt <= NOW() AND e.WelcomeSentAt IS NULL ${onlyUser ? 'AND e.UserID = ?' : ''}`, onlyUser ? [onlyUser] : []);
  let sent = 0;
  for (const r of rows) {
    try {
      const p = await personOf(Number(r['UserID']));
      const to = [r['UserEmail'], r['PersonalEmail']].filter((x): x is string => !!x);
      const ok = await sendMail({ to, subject: `Welcome to TapMind, ${p.name}!`, html: welcomeHtml(p, (await approverOf(p.userId))?.name ?? null, String(r['WelcomeNote'] ?? '')) });
      if (!ok) { if (onlyUser) throw AppError.badRequest('Email is not set up on this server, so the welcome email could not be sent'); continue; }
      await pool.execute('UPDATE HrmsEmployee SET WelcomeSentAt = NOW() WHERE UserID = ?', [r['UserID']]);
      await notify([r['UserID']], `Welcome to TapMind, ${p.name}!`, 'Complete your profile and upload your joining documents in Document Centre.', '/hub/hrms/documents/mine', null, 'success');
      sent++;
    } catch (err) {
      if (onlyUser) throw err;
      logger.error({ err, userId: r['UserID'] }, 'Welcome email failed');
    }
  }
  return sent;
}
