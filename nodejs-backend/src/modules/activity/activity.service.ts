/**
 * Geo location while signed in, and Admin → User Locations (migration 051).
 *  - ping: the app reports the browser location every few minutes. Updates the session's "last seen" (time, IP,
 *    location, device time) and logs LOCATION_CHANGED (moved more than 1 km or a new IP), LOCATION_OFF (the browser
 *    stopped giving the location) and LOCATION_ON (it is back).
 *  - users: everyone with their latest session: Online (seen in the last 10 minutes), Signed in, or Offline.
 *  - events: the sign-in / location events of everyone, newest first.
 */
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { logAuthEvent, type ClientInfo } from '../auth/session.service';
import { geoValues, metresBetween, networkIpOf, type Geo } from '../auth/geo';
import { connectedFrom, type Connected } from '../auth/realLocation';
import { fillPlaces, queuePlaces } from '../auth/geocode';
import { ipInfoFor, type IpInfo } from '../auth/ipPlace';

type Row = mysql.RowDataPacket;
const STAMP = (col: string) => `DATE_FORMAT(${col}, '%Y-%m-%d %H:%i:%s')`;
/** seen within this many minutes = Online */
export const ONLINE_MINUTES = 10;
const MOVED_METRES = 1000;
export type OffReason = 'DENIED' | 'UNAVAILABLE' | 'UNSUPPORTED';

export async function ping(user: { sub: string; sid?: string }, client: ClientInfo, off: OffReason | null) {
  const userId = Number(user.sub);
  if (!user.sid) return { saved: false };
  const [[s]] = await pool.query<Row[]>(
    'SELECT LastIP, LastLatitude, LastLongitude, LocationOff FROM UserSession WHERE SessionID = ? AND UserID = ? AND RevokedAt IS NULL LIMIT 1', [user.sid, userId]);
  if (!s) return { saved: false };
  const wasOff = Number(s['LocationOff']) === 1;

  if (off) {
    if (!wasOff) await logAuthEvent('LOCATION_OFF', { userId }, client, user.sid);
    await pool.query('UPDATE UserSession SET LastSeenAt = NOW(), LastIP = ?, LocationOff = 1, LocationOffReason = ? WHERE SessionID = ?', [client.ip ?? null, off, user.sid]);
    return { saved: true };
  }
  const g: Geo | null | undefined = client.geo;
  if (!g) {
    // no fix this time (e.g. it timed out): only "last seen"
    await pool.query('UPDATE UserSession SET LastSeenAt = NOW(), LastIP = ? WHERE SessionID = ?', [client.ip ?? null, user.sid]);
    return { saved: true };
  }
  const had = s['LastLatitude'] != null && s['LastLongitude'] != null;
  const moved = had && metresBetween({ lat: Number(s['LastLatitude']), lng: Number(s['LastLongitude']) }, { lat: g.latitude, lng: g.longitude }) > MOVED_METRES;
  const newIp = !!client.ip && !!s['LastIP'] && client.ip !== s['LastIP'];
  if (wasOff) await logAuthEvent('LOCATION_ON', { userId }, client, user.sid);
  else if (moved || newIp) await logAuthEvent('LOCATION_CHANGED', { userId }, client, user.sid);
  await pool.query(
    `UPDATE UserSession SET LastSeenAt = NOW(), LastIP = ?, LastLatitude = ?, LastLongitude = ?, LastAccuracyM = ?, LastClientTime = ?,
       LastClientTimeZone = ?, LastClockSkewSec = ?, LocationOff = 0, LocationOffReason = NULL,
       LastPlaceName = CASE WHEN LastLatitude = ? AND LastLongitude = ? THEN LastPlaceName ELSE NULL END,
       LastNetworkIP = COALESCE(?, LastNetworkIP) WHERE SessionID = ?`,
    [client.ip ?? null, ...geoValues(g), s['LastLatitude'] ?? null, s['LastLongitude'] ?? null, networkIpOf(g), user.sid]);
    queuePlaces([{ lat: g.latitude, lng: g.longitude }]);
  return { saved: true };
}

export type Status = 'ONLINE' | 'SIGNED_IN' | 'OFFLINE';
type GeoPoint = { lat: number; lng: number; accuracy: number | null; place: string | null };

/** Everyone (not archived) with their latest session, and the numbers for the cards */
export async function users() {
  const [rows] = await pool.query<Row[]>(
    `SELECT u.UserID, u.UserName, u.UserEmail, u.Designation,
            (SELECT GROUP_CONCAT(DISTINCT d.DepartmentName ORDER BY d.DepartmentName SEPARATOR ', ')
               FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID AND d.IsDepartmentArchived = 0
              WHERE du.UserID = u.UserID) AS Departments,
            s.SessionID, s.UserAgent, s.IPAddress, s.LastIP, ${STAMP('s.CreatedAt')} AS SignedIn, ${STAMP('s.LastSeenAt')} AS LastSeen,
            s.Latitude, s.Longitude, s.AccuracyM, s.LastLatitude, s.LastLongitude, s.LastAccuracyM,
            s.PlaceName, s.LastPlaceName, s.NetworkIP, s.LastNetworkIP, s.ClientTime, s.ClientTimeZone, s.LastClientTime, s.LastClientTimeZone, s.LastClockSkewSec, s.LocationOff, s.LocationOffReason,
            (s.RevokedAt IS NULL AND s.ExpiresAt > NOW()) AS Active,
            (s.LastSeenAt >= NOW() - INTERVAL ${ONLINE_MINUTES} MINUTE) AS Recent,
            TIMESTAMPDIFF(MINUTE, s.LastSeenAt, NOW()) AS MinutesAgo
       FROM Users u
       LEFT JOIN (
         SELECT x.*, ROW_NUMBER() OVER (PARTITION BY x.UserID ORDER BY x.CreatedAt DESC) AS rn FROM UserSession x
       ) s ON s.UserID = u.UserID AND s.rn = 1
      WHERE u.IsUserArchived = 0
      ORDER BY (s.RevokedAt IS NULL AND s.ExpiresAt > NOW()) DESC, s.LastSeenAt DESC, u.UserName`);
  const num = (v: unknown) => (v == null ? null : Number(v));
  const list = rows.map((r) => {
    const active = Number(r['Active']) === 1;
    const status: Status = active && Number(r['Recent']) === 1 ? 'ONLINE' : active ? 'SIGNED_IN' : 'OFFLINE';
    const last = r['LastLatitude'] != null && r['LastLongitude'] != null;
    const lat = last ? num(r['LastLatitude']) : num(r['Latitude']), lng = last ? num(r['LastLongitude']) : num(r['Longitude']);
    return {
      userId: Number(r['UserID']), name: String(r['UserName']), email: r['UserEmail'] ?? null, designation: r['Designation'] ?? null, departments: r['Departments'] ?? '',
      status, locationOff: active && Number(r['LocationOff']) === 1, locationOffReason: r['LocationOffReason'] ?? null,
      signedIn: r['SignedIn'] ?? null, lastSeen: r['LastSeen'] ?? null, minutesAgo: num(r['MinutesAgo']),
      ip: r['LastIP'] ?? r['IPAddress'] ?? null, signInIp: r['IPAddress'] ?? null, device: r['UserAgent'] ?? null,
      ipInfo: null as IpInfo | null, signInIpInfo: null as IpInfo | null,
      networkIp: (r['LastNetworkIP'] ?? r['NetworkIP'] ?? null) as string | null, networkIpInfo: null as IpInfo | null, connected: null as Connected | null,
      location: lat != null && lng != null ? { lat, lng, accuracy: last ? num(r['LastAccuracyM']) : num(r['AccuracyM']), place: (last ? r['LastPlaceName'] : r['PlaceName']) ?? null } as GeoPoint : null,
      deviceTime: r['LastClientTime'] ?? r['ClientTime'] ?? null, timeZone: r['LastClientTimeZone'] ?? r['ClientTimeZone'] ?? null, clockSkewSec: num(r['LastClockSkewSec']),
    };
  });
  await fillPlaces(list.map((u) => u.location));
  await withConnected(list);
  const ips = await ipInfoFor(list.map((u) => u.signInIp));
  for (const u of list) u.signInIpInfo = u.signInIp ? ips.get(u.signInIp) ?? null : null;
  const [[today]] = await pool.query<Row[]>(
    `SELECT (SELECT COUNT(DISTINCT UserID) FROM UserSession WHERE CreatedAt >= CURDATE()) AS SignedInToday,
            (SELECT COUNT(*) FROM AuthEvent WHERE CreatedAt >= CURDATE() AND Event IN ('PASSWORD_FAIL', 'OTP_FAIL', 'OTP_LOCKED')) AS FailedToday,
            (SELECT COUNT(DISTINCT IPAddress) FROM AuthEvent WHERE CreatedAt >= CURDATE() AND IPAddress IS NOT NULL) AS IpsToday`);
  return {
    onlineMinutes: ONLINE_MINUTES,
    summary: {
      online: list.filter((u) => u.status === 'ONLINE').length,
      signedIn: list.filter((u) => u.status !== 'OFFLINE').length,
      locationOff: list.filter((u) => u.locationOff).length,
      signedInToday: Number(today?.['SignedInToday'] ?? 0),
      failedToday: Number(today?.['FailedToday'] ?? 0),
      ipsToday: Number(today?.['IpsToday'] ?? 0),
    },
    users: list,
  };
}

/** Everyone's sign-in and location events, newest first (Recent activity) */
export async function events(days: number, event: string | null) {
  const range = Math.min(Math.max(Math.floor(days) || 1, 1), 90);
  const [rows] = await pool.query<Row[]>(
    `SELECT e.EventID, e.UserID, COALESCE(u.UserName, e.Email) AS Who, e.Event, ${STAMP('e.CreatedAt')} AS At, e.IPAddress, e.UserAgent,
            e.Latitude, e.Longitude, e.AccuracyM, e.PlaceName, e.ClientTime, e.ClientTimeZone, e.ClockSkewSec, e.NetworkIP
       FROM AuthEvent e LEFT JOIN Users u ON u.UserID = e.UserID
      WHERE e.CreatedAt >= NOW() - INTERVAL ? DAY ${event ? 'AND e.Event = ?' : ''}
      ORDER BY e.CreatedAt DESC, e.EventID DESC LIMIT 1000`, event ? [range, event] : [range]);
  const list = rows.map(eventOf);
  await fillPlaces(list.map((e) => e.location));
  await withConnected(list);
  return list;
}

/** One AuthEvent row for the screens (profile Active logs, User Locations) */
export function eventOf(e: Row) {
  const lat = e['Latitude'] == null ? null : Number(e['Latitude']), lng = e['Longitude'] == null ? null : Number(e['Longitude']);
  return {
    id: Number(e['EventID']), userId: e['UserID'] == null ? null : Number(e['UserID']), who: e['Who'] ?? null, event: String(e['Event']), at: e['At'],
    ip: e['IPAddress'] ?? null, ipInfo: null as IpInfo | null, device: e['UserAgent'] ?? null,
    networkIp: (e['NetworkIP'] ?? null) as string | null, networkIpInfo: null as IpInfo | null, connected: null as Connected | null,
    location: lat != null && lng != null ? { lat, lng, accuracy: e['AccuracyM'] == null ? null : Number(e['AccuracyM']), place: e['PlaceName'] ?? null } as GeoPoint : null,
    deviceTime: e['ClientTime'] ?? null, timeZone: e['ClientTimeZone'] ?? null, clockSkewSec: e['ClockSkewSec'] == null ? null : Number(e['ClockSkewSec']),
  };
}

/** Where each IP is (request IP and the browser's own network IP), then "Connected from" (see auth/realLocation.ts) */
export async function withConnected<T extends {
  ip: string | null; ipInfo: IpInfo | null; networkIp: string | null; networkIpInfo: IpInfo | null;
  location: GeoPoint | null; timeZone: string | null; connected: Connected | null;
}>(list: T[]) {
  const ips = await ipInfoFor(list.flatMap((x) => [x.ip, x.networkIp]));
  for (const x of list) {
    x.ipInfo = x.ip ? ips.get(x.ip) ?? null : null;
    x.networkIpInfo = x.networkIp ? ips.get(x.networkIp) ?? null : null;
    x.connected = connectedFrom({ ip: x.ip, ipInfo: x.ipInfo, networkIp: x.networkIp, networkIpInfo: x.networkIpInfo, device: x.location, deviceTz: x.timeZone });
  }
  return list;
}
