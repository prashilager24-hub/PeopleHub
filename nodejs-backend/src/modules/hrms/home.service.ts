/**
 * My Space extras (GET /hrms/home): the person's photo, when and where they checked in today (their first sign-in of the
 * day), and Team today: for a leader their team; for everyone else their colleagues (the same reporting manager, and the
 * manager), else their department. Who is in, on leave or not in today, where they signed in from, and their leave.
 */
import { pool } from '../../config/db';
import { isSuperAdmin } from '../access/access.service';
import { hierarchyTeamOf, teamOfPerson } from '../access/hierarchy';
import { holidaysBetween, isWeekend, today, ymd, type Row, type Viewer } from './hrms.common';

const city = (p: unknown) => (p ? String(p).split(',')[0]!.trim() || null : null);
const FIRST_SIGN_IN = "SELECT UserID, DATE_FORMAT(CreatedAt, '%H:%i') AS t, COALESCE(NULLIF(PlaceName, ''), NULLIF(LastPlaceName, '')) AS place FROM UserSession";

/** People with no team of their own see their colleagues: the same reporting manager, and the manager; else their department */
async function peersOf(userId: number): Promise<number[]> {
  const [near] = await pool.query<Row[]>(
    `SELECT UserID FROM Users WHERE UserStatus = 1 AND IsUserArchived = 0 AND UserID <> ? AND ReportingManagerID IS NOT NULL
       AND (ReportingManagerID = (SELECT ReportingManagerID FROM Users WHERE UserID = ?) OR UserID = (SELECT ReportingManagerID FROM Users WHERE UserID = ?)) LIMIT 24`, [userId, userId, userId]);
  if (near.length) return near.map((r) => Number(r['UserID']));
  const [dept] = await pool.query<Row[]>(
    `SELECT DISTINCT u.UserID FROM DepartmentUser du JOIN DepartmentUser mine ON mine.DepartmentID = du.DepartmentID AND mine.UserID = ?
       JOIN Users u ON u.UserID = du.UserID WHERE u.UserID <> ? AND u.UserStatus = 1 AND u.IsUserArchived = 0 LIMIT 24`, [userId, userId]);
  return dept.map((r) => Number(r['UserID']));
}

/** An Admin has no team of their own: Team today shows the whole company */
async function everyone(userId: number): Promise<number[]> {
  const [rows] = await pool.query<Row[]>('SELECT UserID FROM Users WHERE UserStatus = 1 AND IsUserArchived = 0 AND UserID <> ? LIMIT 400', [userId]);
  return rows.map((r) => Number(r['UserID']));
}

export async function extras(v: Viewer, year: number) {
  const t = today();
  const [[me]] = await pool.query<Row[]>('SELECT ProfilePhoto FROM Users WHERE UserID = ?', [v.id]);
  const [mine] = await pool.query<Row[]>(`${FIRST_SIGN_IN} WHERE UserID = ? AND DATE(CreatedAt) = ? ORDER BY CreatedAt LIMIT 1`, [v.id, t]);

  const raw = await hierarchyTeamOf(v.id, v.role);
  // An Admin / Super Admin sees the company, unless they really work as an EL (people report to them): then their team
  const admin = raw === 'all' || (await isSuperAdmin(v.id));
  let ids = [...(raw === 'all' ? await teamOfPerson(v.id) : raw)];
  const lead = ids.length > 0;
  if (!lead) ids = admin ? await everyone(v.id) : await peersOf(v.id);
  let team: unknown = null;
  let teamLeave: unknown[] = [];
  if (ids.length) {
    const [users] = await pool.query<Row[]>('SELECT UserID, UserName, ProfilePhoto FROM Users WHERE UserID IN (?) AND UserStatus = 1 AND IsUserArchived = 0 ORDER BY UserName', [ids]);
    const live = users.map((u) => Number(u['UserID']));
    if (live.length) {
      const [sessions] = await pool.query<Row[]>(`${FIRST_SIGN_IN} WHERE UserID IN (?) AND DATE(CreatedAt) = ? ORDER BY CreatedAt`, [live, t]);
      const [leave] = await pool.query<Row[]>(
        "SELECT UserID, LeaveCode, FromDate, ToDate FROM HrmsLeaveRequest WHERE Status = 'APPROVED' AND UserID IN (?) AND ToDate >= ? AND FromDate <= ?", [live, `${year}-01-01`, `${year}-12-31`]);
      const first = new Map<number, Row>();
      for (const s of sessions) if (!first.has(Number(s['UserID']))) first.set(Number(s['UserID']), s);
      const off = isWeekend(t) || (await holidaysBetween(t, t)).some((h) => !h.optional);
      const onLeave = new Set(leave.filter((l) => ymd(l['FromDate'])! <= t && ymd(l['ToDate'])! >= t).map((l) => Number(l['UserID'])));
      const people = users.map((u) => {
        const id = Number(u['UserID']), s = first.get(id);
        const status = off ? 'OFF' : onLeave.has(id) ? 'LEAVE' : s ? 'IN' : 'OUT';
        return { id, name: String(u['UserName']), photo: u['ProfilePhoto'] ?? null, status, since: s ? String(s['t']) : null, place: city(s?.['place']) };
      });
      // the people who are in come first, then those on leave, then the rest
      const rank = { IN: 0, LEAVE: 1, OUT: 2, OFF: 3 } as const;
      people.sort((a, b) => rank[a.status as keyof typeof rank] - rank[b.status as keyof typeof rank] || a.name.localeCompare(b.name));
      const places = new Map<string, number>();
      for (const p of people) if (p.status === 'IN' && p.place) places.set(p.place, (places.get(p.place) ?? 0) + 1);
      team = {
        lead,
        counts: { in: people.filter((p) => p.status === 'IN').length, leave: people.filter((p) => p.status === 'LEAVE').length, out: people.filter((p) => p.status === 'OUT').length },
        off, people, places: [...places.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
      };
      const who = new Map(users.map((u) => [Number(u['UserID']), u]));
      teamLeave = leave.map((l) => ({ userId: Number(l['UserID']), name: String(who.get(Number(l['UserID']))?.['UserName'] ?? ''), photo: who.get(Number(l['UserID']))?.['ProfilePhoto'] ?? null, code: String(l['LeaveCode']), from: ymd(l['FromDate']), to: ymd(l['ToDate']) }));
    }
  }
  // HR activity: birthdays and work anniversaries in the next 60 days, company-wide
  const [people] = await pool.query<Row[]>(
    `SELECT u.UserID, u.UserName, u.ProfilePhoto, u.DateOfJoining, e.DateOfBirth FROM Users u LEFT JOIN HrmsEmployee e ON e.UserID = u.UserID
     WHERE u.UserStatus = 1 AND u.IsUserArchived = 0 AND (u.DateOfJoining IS NOT NULL OR e.DateOfBirth IS NOT NULL) LIMIT 1000`);
  const hr: { userId: number; name: string; photo: unknown; kind: 'birthday' | 'anniversary'; date: string; years?: number }[] = [];
  const end = new Date(`${t}T00:00:00Z`); end.setUTCDate(end.getUTCDate() + 60);
  const upcoming = (md: string) => {
    for (const y of [Number(t.slice(0, 4)), Number(t.slice(0, 4)) + 1]) { const d = `${y}-${md}`; if (d >= t && d <= end.toISOString().slice(0, 10)) return d; }
    return null;
  };
  for (const u of people) {
    const base = { userId: Number(u['UserID']), name: String(u['UserName']), photo: u['ProfilePhoto'] ?? null };
    const b = ymd(u['DateOfBirth']), j = ymd(u['DateOfJoining']);
    const bd = b && upcoming(b.slice(5)); if (bd) hr.push({ ...base, kind: 'birthday', date: bd });
    const jd = j && upcoming(j.slice(5)); if (jd && Number(jd.slice(0, 4)) > Number(j!.slice(0, 4))) hr.push({ ...base, kind: 'anniversary', date: jd, years: Number(jd.slice(0, 4)) - Number(j!.slice(0, 4)) });
  }
  hr.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  // A kept-signed-in session from an earlier day makes no sign-in row today: use the live session seen today instead (no time, its last place)
  let checkIn: { at: string | null; place: string | null } | null = mine[0] ? { at: String(mine[0]['t']), place: city(mine[0]['place']) } : null;
  if (!checkIn) {
    const [live] = await pool.query<Row[]>(
      `SELECT COALESCE(NULLIF(LastPlaceName, ''), NULLIF(PlaceName, '')) AS place FROM UserSession
       WHERE UserID = ? AND RevokedAt IS NULL AND ExpiresAt > NOW() AND DATE(LastSeenAt) = ? ORDER BY LastSeenAt DESC LIMIT 1`, [v.id, t]);
    if (live[0]) checkIn = { at: null, place: city(live[0]['place']) };
  }
  // real people of the company for the sample entries (names and photos as they are in the database)
  const [some] = await pool.query<Row[]>("SELECT UserID, UserName, ProfilePhoto FROM Users WHERE UserStatus = 1 AND IsUserArchived = 0 AND UserID <> ? AND TRIM(COALESCE(UserName, '')) <> '' ORDER BY UserID LIMIT 14", [v.id]);
  const sample = some.map((u) => ({ id: Number(u['UserID']), name: String(u['UserName']), photo: u['ProfilePhoto'] ?? null }));
  return { hr: hr.slice(0, 60), photo: me?.['ProfilePhoto'] ?? null, checkIn, team, teamLeave, sample };
}
