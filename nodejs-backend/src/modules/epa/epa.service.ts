/**
 * PMS → EPA Review. Each person uploads their EPA Excel (one tab per quarter); People Hub shows the quarters, the
 * Self / Assessor 1 / Assessor 2 final ratings and each quarter's details.
 * Who sees whose EPA: the person; their team by the Hierarchy (Accessor 1 / 2 and the people above them);
 * HR (update on the page) and Admins / Super Admin: everyone.
 * Who uploads: the person; HR / Admins and their Accessor 1 / 2 can re-upload for them.
 */
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import { can } from '../access/access.service';
import { assessorsOf, hierarchyTeamOf } from '../access/hierarchy';
import { type Viewer, json, namesOf, notify, personOf } from '../hrms/hrms.common';
import { type ParsedQuarter, type QuarterData, parseEpa } from './epa.parser';

type Row = mysql.RowDataPacket;
export const EPA_MODULE = 'hub_taskly_epa_review';
const MAX_BYTES = 5 * 1024 * 1024;

const seesAll = async (v: Viewer) => v.role === 1 || (await can(v.id, EPA_MODULE, 'update'));

async function accessorIds(userId: number): Promise<number[]> {
  try {
    const a = await assessorsOf(userId);
    return [a.accessor1?.userId, a.accessor2?.userId].filter((x): x is number => !!x);
  } catch { return []; }
}

/** May this viewer open this person's EPA? */
export async function canView(v: Viewer, userId: number) {
  if (userId === v.id || (await seesAll(v))) return true;
  const team = await hierarchyTeamOf(v.id, v.role);
  return team === 'all' || team.has(userId);
}
async function canUpload(v: Viewer, userId: number) {
  if (userId === v.id) return can(v.id, EPA_MODULE, 'create');
  if (await seesAll(v)) return true;
  return (await accessorIds(userId)).includes(v.id);
}

const score = (x: unknown) => (x == null ? null : Number(x));

function summaryOf(r: Row) {
  return {
    key: String(r['QuarterKey']), sheet: String(r['SheetName']), cycle: String(r['CycleLabel']), template: String(r['Template']),
    individualPct: Number(r['IndividualPct']), teamPct: Number(r['TeamPct']),
    final: { self: score(r['SelfScore']), a1: score(r['A1Score']), a2: score(r['A2Score']) }, kraCount: Number(r['KraCount']),
    uploadId: Number(r['UploadID']), uploadedBy: Number(r['UploadedBy']), uploadedAt: r['UploadedAt'],
  };
}
const quarterLabel = (key: string) => {
  const [y, q] = key.split('-Q');
  const code = ({ 1: 'JFM', 2: 'AMJ', 3: 'JAS', 4: 'OND' } as Record<string, string>)[q ?? ''] ?? '';
  const months = ({ 1: 'Jan, Feb, Mar', 2: 'Apr, May, Jun', 3: 'Jul, Aug, Sep', 4: 'Oct, Nov, Dec' } as Record<string, string>)[q ?? ''] ?? '';
  return { label: `Q${q} ${code} ${y}`, months };
};

/** One person's EPA: every quarter with its details */
export async function page(v: Viewer, userId: number) {
  if (!(await canView(v, userId))) throw AppError.forbidden("You cannot open this person's EPA");
  const [person, [rows], uploadable, acc] = await Promise.all([
    personOf(userId),
    pool.execute<Row[]>('SELECT * FROM EpaQuarter WHERE UserID = ? ORDER BY QuarterKey DESC', [userId]),
    canUpload(v, userId),
    accessorIds(userId),
  ]);
  const names = await namesOf([...rows.map((r) => Number(r['UploadedBy'])), ...acc]);
  const quarters = rows.map((r) => {
    const s = summaryOf(r);
    return { ...s, ...quarterLabel(s.key), uploadedByName: names.get(s.uploadedBy) ?? '', data: json<QuarterData | null>(r['Data'], null) };
  });
  return {
    person: { userId: person.userId, name: person.name, employeeId: person.employeeId, departments: person.department ?? "" },
    me: userId === v.id, canUpload: uploadable, canDelete: userId === v.id || (await seesAll(v)),
    accessors: acc.map((id) => ({ userId: id, name: names.get(id) ?? '' })), quarters,
  };
}

/** People this viewer can open, with their latest uploaded quarter (team view) */
export async function people(v: Viewer) {
  const all = (await seesAll(v)) || (await hierarchyTeamOf(v.id, v.role)) === 'all';
  const team = all ? null : (await hierarchyTeamOf(v.id, v.role)) as Set<number>;
  if (team && !team.size) return { all: false, people: [] };
  const [users] = await pool.query<Row[]>(
    `SELECT u.UserID, u.UserName, u.EmployeeID,
            (SELECT GROUP_CONCAT(d.DepartmentName ORDER BY d.DepartmentName SEPARATOR ', ') FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID WHERE du.UserID = u.UserID) AS departments
     FROM Users u WHERE u.UserStatus = 1 AND COALESCE(u.IsUserArchived, 0) = 0 AND u.UserID <> ? ${team ? 'AND u.UserID IN (?)' : ''} ORDER BY u.UserName`,
    team ? [v.id, [...team]] : [v.id]);
  const ids = users.map((u) => Number(u['UserID']));
  const [qs] = ids.length ? await pool.query<Row[]>('SELECT UserID, QuarterKey, CycleLabel, SelfScore, A1Score, A2Score, UploadedAt FROM EpaQuarter WHERE UserID IN (?) ORDER BY QuarterKey DESC', [ids]) : [[] as Row[]];
  const byUser = new Map<number, Row[]>();
  for (const q of qs) { const id = Number(q['UserID']); byUser.set(id, [...(byUser.get(id) ?? []), q]); }
  return {
    all,
    people: users.map((u) => {
      const mine = byUser.get(Number(u['UserID'])) ?? [];
      const latest = mine[0];
      return {
        userId: Number(u['UserID']), name: String(u['UserName']), employeeId: u['EmployeeID'] ?? null, departments: String(u['departments'] ?? ''),
        quarters: mine.length,
        latest: latest ? { key: String(latest['QuarterKey']), ...quarterLabel(String(latest['QuarterKey'])), final: { self: score(latest['SelfScore']), a1: score(latest['A1Score']), a2: score(latest['A2Score']) }, uploadedAt: latest['UploadedAt'] } : null,
      };
    }),
  };
}

function preview(q: ParsedQuarter, existing: Set<string>) {
  const { data: _data, ...rest } = q;
  return { ...rest, replaces: existing.has(q.key) };
}

/** Upload an EPA Excel: dryRun = check only (what will be saved); otherwise save every quarter without errors */
export async function upload(v: Viewer, userId: number, fileName: string, content: Buffer, dryRun: boolean) {
  if (!(await canUpload(v, userId))) throw AppError.forbidden("You cannot upload this person's EPA");
  const name = fileName.replace(/[\\/:*?"<>|\r\n]+/g, '_').trim().slice(0, 200) || 'EPA.xlsx';
  if (!/\.xlsx$/i.test(name)) throw AppError.badRequest('Upload the EPA as an Excel .xlsx file (Google Sheets: File → Download → Microsoft Excel).');
  if (!content.length) throw AppError.badRequest('The file is empty');
  if (content.length > MAX_BYTES) throw AppError.badRequest('The file is larger than 5 MB');
  let parsed;
  try { parsed = await parseEpa(content); } catch (e) { throw AppError.badRequest((e as Error).message); }
  if (!parsed.quarters.length) throw AppError.badRequest(`No quarter tabs found. Name each quarter's tab like Q4-OND-2025 or Q1-JFM-2026${parsed.ignored.length ? ` (found: ${parsed.ignored.slice(0, 6).join(', ')})` : ''}.`);
  const [ex] = await pool.execute<Row[]>('SELECT QuarterKey FROM EpaQuarter WHERE UserID = ?', [userId]);
  const existing = new Set(ex.map((r) => String(r['QuarterKey'])));
  const result = { fileName: name, quarters: parsed.quarters.map((q) => preview(q, existing)), ignored: parsed.ignored, saved: [] as string[] };
  const good = parsed.quarters.filter((q) => !q.errors.length && q.data);
  if (dryRun) return result;
  if (!good.length) throw AppError.badRequest('Nothing to save: every quarter in this file has a problem (see the check).');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [up] = await conn.execute<mysql.ResultSetHeader>('INSERT INTO EpaUpload (UserID, FileName, FileSize, Content, UploadedBy) VALUES (?, ?, ?, ?, ?)', [userId, name, content.length, content, v.id]);
    for (const q of good) {
      await conn.execute(
        `INSERT INTO EpaQuarter (UserID, QuarterKey, SheetName, CycleLabel, Template, IndividualPct, TeamPct, SelfScore, A1Score, A2Score, KraCount, Data, UploadID, UploadedBy)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE SheetName = VALUES(SheetName), CycleLabel = VALUES(CycleLabel), Template = VALUES(Template), IndividualPct = VALUES(IndividualPct),
           TeamPct = VALUES(TeamPct), SelfScore = VALUES(SelfScore), A1Score = VALUES(A1Score), A2Score = VALUES(A2Score), KraCount = VALUES(KraCount), Data = VALUES(Data),
           UploadID = VALUES(UploadID), UploadedBy = VALUES(UploadedBy), UploadedAt = CURRENT_TIMESTAMP`,
        [userId, q.key, q.sheet.slice(0, 60), q.cycle, q.template, q.individualPct, q.teamPct, q.final.self, q.final.a1, q.final.a2, q.kraCount, JSON.stringify(q.data), up.insertId, v.id]);
    }
    // keep only files some quarter still points to
    await conn.execute('DELETE FROM EpaUpload WHERE UserID = ? AND UploadID NOT IN (SELECT UploadID FROM EpaQuarter WHERE UserID = ?)', [userId, userId]);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
  result.saved = good.map((q) => q.key);
  const labels = good.map((q) => q.label).join(', ');
  if (userId === v.id) {
    const person = await personOf(userId);
    await notify(await accessorIds(userId), `${person.name} uploaded their EPA`, `${labels}. Open EPA Review to see the quarters and ratings.`, '/hub/taskly/epa-review', v.id).catch(() => undefined);
  } else {
    const [me] = (await namesOf([v.id])).values();
    await notify([userId], 'Your EPA was updated', `${me ?? 'Someone'} uploaded your EPA: ${labels}.`, '/hub/taskly/epa-review', v.id).catch(() => undefined);
  }
  return result;
}

export async function removeQuarter(v: Viewer, userId: number, key: string) {
  if (!(userId === v.id || (await seesAll(v)))) throw AppError.forbidden('Only the person or HR can remove a quarter');
  if (!/^\d{4}-Q[1-4]$/.test(key)) throw AppError.badRequest('Unknown quarter');
  const [r] = await pool.execute<mysql.ResultSetHeader>('DELETE FROM EpaQuarter WHERE UserID = ? AND QuarterKey = ?', [userId, key]);
  if (!r.affectedRows) throw AppError.notFound('That quarter is not uploaded');
  await pool.execute('DELETE FROM EpaUpload WHERE UserID = ? AND UploadID NOT IN (SELECT UploadID FROM EpaQuarter WHERE UserID = ?)', [userId, userId]);
}

/** The original Excel a quarter came from */
export async function file(v: Viewer, uploadId: number) {
  const [[f]] = await pool.execute<Row[]>('SELECT UserID, FileName, Content FROM EpaUpload WHERE UploadID = ?', [uploadId]);
  if (!f) throw AppError.notFound('File not found');
  if (!(await canView(v, Number(f['UserID'])))) throw AppError.forbidden('You cannot open this file');
  return { name: String(f['FileName']), content: f['Content'] as Buffer };
}
