/**
 * User profile: who a person is (position, role, department, reporting line) and their sign-in activity.
 * A person sees their own; Access Management admins can see anyone's.
 *
 * Times come back as "YYYY-MM-DD HH:mm:ss" exactly as the server recorded them: the database writes server
 * local time, so they are formatted in SQL instead of passing through a Date.
 */
import crypto from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import type mysql from 'mysql2/promise';
import { eventOf, withConnected } from '../activity/activity.service';
import { connectedFrom, type Connected } from '../auth/realLocation';
import { ipInfoFor, type IpInfo } from '../auth/ipPlace';
import { fillPlaces } from '../auth/geocode';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import { can } from '../access/access.service';

type Row = mysql.RowDataPacket;
const STAMP = (col: string) => `DATE_FORMAT(${col}, '%Y-%m-%d %H:%i:%s')`;

export async function assertCanView(requesterId: number, targetId: number) {
  if (requesterId === targetId) return;
  if (await can(requesterId, 'accessmgmt', 'read')) return;
  if (await can(requesterId, 'userLocations', 'read')) return;
  if (await can(requesterId, 'hub_hrms_onboarding', 'read')) return; // HR
  throw AppError.forbidden('You can only open your own profile.');
}

export async function getProfile(userId: number) {
  const [[u]] = await pool.query<Row[]>(
    `SELECT u.UserID, u.UserName, u.UserEmail, u.EmployeeID, u.Designation, u.JobLevel, u.Band, u.RoleID, r.RoleName, r.UserType, u.UserRole,
            u.ProfilePhoto, u.SecondaryRoleID, r2.RoleName AS SecondaryRoleName, u.UserStatus, u.IsUserArchived, u.AppraisalCycle,
            ${STAMP('u.UserCreateTime')} AS AddedOn,
            u.ReportingManagerID, rm.UserName AS ReportingManagerName, rm.Designation AS ReportingManagerDesignation,
            u.ELManagerID, el.UserName AS ELName, el.Designation AS ELDesignation
     FROM Users u
     LEFT JOIN AMRole r ON r.RoleID = u.RoleID
     LEFT JOIN AMRole r2 ON r2.RoleID = u.SecondaryRoleID
     LEFT JOIN Users rm ON rm.UserID = u.ReportingManagerID
     LEFT JOIN Users el ON el.UserID = u.ELManagerID
     WHERE u.UserID = ?`, [userId]);
  if (!u) throw AppError.notFound('User not found');

  const [departments] = await pool.query<Row[]>(
    `SELECT d.DepartmentID, d.DepartmentName, pd.PrimaryDepartmentName
     FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID
     LEFT JOIN PrimaryDepartment pd ON pd.PrimaryDepartmentId = d.PrimaryDepartmentId
     WHERE du.UserID = ? ORDER BY d.DepartmentName`, [userId]);
  const [leads] = await pool.query<Row[]>(
    `SELECT DepartmentID, DepartmentName, ExecutiveLeaderID, FunctionalLeaderID FROM Department
     WHERE (ExecutiveLeaderID = ? OR FunctionalLeaderID = ?) AND IsDepartmentArchived = 0 ORDER BY DepartmentName`, [userId, userId]);

  const person = (id: unknown, name: unknown, designation: unknown) => (id ? { userId: id as number, name: name as string, designation: (designation as string) ?? null } : null);
  return {
    userId: u['UserID'], name: u['UserName'], email: u['UserEmail'], photo: u['ProfilePhoto'] ?? null, employeeId: u['EmployeeID'] ?? null,
    designation: u['Designation'] ?? null, jobLevel: u['JobLevel'] ?? null, band: u['Band'] ?? null,
    role: { id: u['RoleID'], name: u['RoleName'] ?? null }, userType: u['UserType'] ?? null, userRole: u['UserRole'] ?? null, secondaryRole: u['SecondaryRoleID'] ? { id: u['SecondaryRoleID'], name: u['SecondaryRoleName'] ?? null } : null,
    active: u['UserStatus'] === 1 && !u['IsUserArchived'], appraisalCycle: u['AppraisalCycle'] ?? null, addedOn: u['AddedOn'],
    reportingManager: person(u['ReportingManagerID'], u['ReportingManagerName'], u['ReportingManagerDesignation']),
    executiveLeader: person(u['ELManagerID'], u['ELName'], u['ELDesignation']),
    departments: departments.map((d) => ({ id: d['DepartmentID'], name: d['DepartmentName'], primaryDepartment: d['PrimaryDepartmentName'] ?? null })),
    leads: leads.map((d) => ({ id: d['DepartmentID'], name: d['DepartmentName'], as: d['ExecutiveLeaderID'] === userId ? 'Executive Leader' : 'Functional Leader' })),
  };
}

type EndedBy = 'ACTIVE' | 'LOGOUT' | 'REPLACED' | 'EXPIRED' | 'REVOKED';
const pt = (lat: unknown, lng: unknown, acc: unknown, place: unknown) => (lat == null || lng == null ? null : { lat: Number(lat), lng: Number(lng), accuracy: acc == null ? null : Number(acc), place: place == null ? null : String(place) });

/** Sign-ins with when each ended and how, plus every sign-in event, for the last `days` days */
export async function getActivity(userId: number, days: number) {
  const range = Math.min(Math.max(Math.floor(days) || 90, 1), 365);
  const [sessions] = await pool.query<Row[]>(
    `SELECT SessionID, KeepSignedIn, UserAgent, IPAddress, ${STAMP('CreatedAt')} AS SignedIn, ${STAMP('LastSeenAt')} AS LastSeen, LastIP,
            Latitude, Longitude, AccuracyM, PlaceName, ClientTime, ClientTimeZone, LastLatitude, LastLongitude, LastAccuracyM, LastPlaceName, LastClientTime, LastClientTimeZone, LastClockSkewSec, LocationOff, NetworkIP, LastNetworkIP, ${STAMP('ExpiresAt')} AS ExpiresAt,
            ${STAMP('RevokedAt')} AS RevokedAt, RevokedReason, ExpiresAt < NOW() AS Expired,
            TIMESTAMPDIFF(MINUTE, CreatedAt, COALESCE(RevokedAt, LEAST(ExpiresAt, NOW()))) AS Minutes
     FROM UserSession WHERE UserID = ? AND CreatedAt >= NOW() - INTERVAL ? DAY ORDER BY CreatedAt DESC LIMIT 300`, [userId, range]);
  const [events] = await pool.query<Row[]>(
    `SELECT EventID, UserID, Event, IPAddress, UserAgent, ${STAMP('CreatedAt')} AS At, Latitude, Longitude, AccuracyM, PlaceName, ClientTime, ClientTimeZone, ClockSkewSec, NetworkIP
     FROM AuthEvent WHERE UserID = ? AND CreatedAt >= NOW() - INTERVAL ? DAY ORDER BY CreatedAt DESC, EventID DESC LIMIT 500`, [userId, range]);

  const rows = sessions.map((s) => {
    const revoked = !!s['RevokedAt'];
    const endedBy: EndedBy = revoked ? (s['RevokedReason'] === 'LOGOUT' ? 'LOGOUT' : s['RevokedReason'] === 'REPLACED' ? 'REPLACED' : 'REVOKED') : Number(s['Expired']) ? 'EXPIRED' : 'ACTIVE';
    return {
      id: s['SessionID'], signedIn: s['SignedIn'], endedAt: revoked ? s['RevokedAt'] : endedBy === 'EXPIRED' ? s['ExpiresAt'] : null, endedBy,
      minutes: Number(s['Minutes']) || 0, keepSignedIn: !!s['KeepSignedIn'], device: s['UserAgent'] ?? null, ip: s['IPAddress'] ?? null,
      // where they signed in from, and (while signed in) where they were last seen
      location: pt(s['Latitude'], s['Longitude'], s['AccuracyM'], s['PlaceName']), deviceTime: s['ClientTime'] ?? null, timeZone: s['ClientTimeZone'] ?? null,
      ipInfo: null as IpInfo | null, lastIpInfo: null as IpInfo | null,
      networkIp: (s['NetworkIP'] ?? null) as string | null, lastNetworkIp: (s['LastNetworkIP'] ?? null) as string | null, lastTimeZone: (s['LastClientTimeZone'] ?? null) as string | null,
      connected: null as Connected | null, lastConnected: null as Connected | null,
      lastSeen: s['LastSeen'] ?? null, lastIp: s['LastIP'] ?? null, lastLocation: pt(s['LastLatitude'], s['LastLongitude'], s['LastAccuracyM'], s['LastPlaceName']),
      lastDeviceTime: s['LastClientTime'] ?? null, clockSkewSec: s['LastClockSkewSec'] == null ? null : Number(s['LastClockSkewSec']), locationOff: Number(s['LocationOff']) === 1,
    };
  });
  const failed = events.filter((e) => ['PASSWORD_FAIL', 'OTP_FAIL', 'OTP_LOCKED'].includes(e['Event'])).length;
  const evs = events.map(eventOf);
  // place names ("Bengaluru, KA, India") from the cache; any not known yet are looked up for next time
  await fillPlaces([...rows.flatMap((r) => [r.location, r.lastLocation]), ...evs.map((e) => e.location)]);
  // where each IP is (city and network)
  await withConnected(evs);
  const ips = await ipInfoFor(rows.flatMap((r) => [r.ip, r.lastIp, r.networkIp, r.lastNetworkIp]));
  const info = (ip: string | null) => (ip ? ips.get(ip) ?? null : null);
  for (const r of rows) {
    r.ipInfo = info(r.ip); r.lastIpInfo = info(r.lastIp);
    // where they really were at sign-in, and (while signed in) now
    r.connected = connectedFrom({ ip: r.ip, ipInfo: r.ipInfo, networkIp: r.networkIp, networkIpInfo: info(r.networkIp), device: r.location, deviceTz: r.timeZone });
    if (r.endedBy === 'ACTIVE') r.lastConnected = connectedFrom({ ip: r.lastIp, ipInfo: r.lastIpInfo, networkIp: r.lastNetworkIp, networkIpInfo: info(r.lastNetworkIp), device: r.lastLocation, deviceTz: r.lastTimeZone ?? r.timeZone });
  }
  return {
    days: range,
    summary: {
      lastSignIn: rows[0]?.signedIn ?? null,
      activeNow: rows.filter((r) => r.endedBy === 'ACTIVE').length,
      signIns: rows.length,
      failedAttempts: failed,
    },
    sessions: rows,
    events: evs,
  };
}

// ── Profile photo: a JPEG, PNG or WebP up to 3 MB, kept in uploads/avatars with a random name ──
const AVATARS = path.join(__dirname, '..', '..', '..', 'uploads', 'avatars');
const kind = (b: Buffer) => (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpg' : b.length > 12 && b.readUInt32BE(0) === 0x89504e47 ? 'png' : b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' ? 'webp' : null);

export async function savePhoto(userId: number, body: unknown) {
  if (!Buffer.isBuffer(body) || !body.length) throw AppError.badRequest('Choose a JPEG, PNG or WebP picture up to 3 MB');
  const ext = kind(body);
  if (!ext) throw AppError.badRequest('The picture must be a JPEG, PNG or WebP');
  const [[u]] = await pool.query<Row[]>('SELECT ProfilePhoto FROM Users WHERE UserID = ?', [userId]);
  if (!u) throw AppError.notFound('User not found');
  await fs.mkdir(AVATARS, { recursive: true });
  const name = `${userId}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  await fs.writeFile(path.join(AVATARS, name), body);
  await pool.query('UPDATE Users SET ProfilePhoto = ? WHERE UserID = ?', [`/uploads/avatars/${name}`, userId]);
  await dropFile(u['ProfilePhoto']);
  return `/uploads/avatars/${name}`;
}

export async function removePhoto(userId: number) {
  const [[u]] = await pool.query<Row[]>('SELECT ProfilePhoto FROM Users WHERE UserID = ?', [userId]);
  await pool.query('UPDATE Users SET ProfilePhoto = NULL WHERE UserID = ?', [userId]);
  await dropFile(u?.['ProfilePhoto']);
}

async function dropFile(p: unknown) {
  const name = typeof p === 'string' ? path.basename(p) : '';
  if (name) await fs.rm(path.join(AVATARS, name), { force: true }).catch(() => undefined);
}
