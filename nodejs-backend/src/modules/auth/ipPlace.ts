/**
 * Location of an IP address: "Bengaluru, KA, India" and its network ("ACT Fibernet"), migration 053.
 * Looked up on the server (IPGEO_URL, default ipapi.co) once per public IP, cached in IpPlace for 30 days, at most one
 * lookup a second, after the response (never slows a screen or a sign-in). Private addresses (10.x, 192.168.x …) have
 * no location: they are shown as "Private network". With a VPN, the IP is the VPN server's, so this is the VPN city.
 */
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { isPrivateIp } from '../../utils/clientIp';

type Row = mysql.RowDataPacket;
export interface IpInfo { place: string | null; org: string | null; timeZone?: string | null; private?: boolean }

let chain: Promise<unknown> = Promise.resolve();
let lastAt = 0;
const queued = new Set<string>();
const throttled = <T,>(fn: () => Promise<T>): Promise<T> => {
  const run = chain.then(async () => {
    const wait = 1100 - (Date.now() - lastAt);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastAt = Date.now();
    return fn();
  });
  chain = run.catch(() => undefined);
  return run;
};

async function lookup(ip: string) {
  try {
    const r = await fetch(env.IPGEO_URL.replace('{ip}', encodeURIComponent(ip)), { headers: { 'User-Agent': env.GEOCODE_USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return undefined;
    const j = (await r.json()) as Record<string, unknown>;
    if (j['error']) return j['reserved'] ? { place: null, org: null, lat: null, lng: null, tz: null } : undefined;
    const str = (k: string) => (typeof j[k] === 'string' && (j[k] as string).trim() ? (j[k] as string).trim() : null);
    const place = [...new Set([str('city'), str('region_code') ?? str('region'), str('country_name') ?? str('country')].filter(Boolean))].join(', ') || null;
    const num = (k: string) => (typeof j[k] === 'number' ? (j[k] as number) : null);
    return { place: place?.slice(0, 160) ?? null, org: (str('org') ?? str('asn'))?.slice(0, 160) ?? null, lat: num('latitude'), lng: num('longitude'), tz: str('timezone')?.slice(0, 64) ?? null };
  } catch {
    return undefined;
  }
}

function queue(ips: string[], max = 15) {
  if (!env.IPGEO_ENABLED) return;
  let n = 0;
  for (const ip of ips) {
    if (queued.has(ip) || n >= max) continue;
    queued.add(ip); n++;
    throttled(() => lookup(ip))
      .then((x) => (x === undefined ? undefined : pool.query(
        `INSERT INTO IpPlace (IP, Place, Org, Latitude, Longitude, TimeZone, CheckedAt) VALUES (?, ?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE Place = VALUES(Place), Org = VALUES(Org), Latitude = VALUES(Latitude), Longitude = VALUES(Longitude), TimeZone = VALUES(TimeZone), CheckedAt = NOW()`,
        [ip, x.place, x.org, x.lat, x.lng, x.tz])))
      .catch((err) => logger.warn({ err }, 'IP location lookup failed'))
      .finally(() => queued.delete(ip));
  }
}

/** IP → where it is, from the cache; unknown / stale public IPs are queued so the next refresh has them */
export async function ipInfoFor(ips: (string | null | undefined)[]): Promise<Map<string, IpInfo>> {
  const out = new Map<string, IpInfo>();
  const pub: string[] = [];
  for (const ip of new Set(ips.filter((x): x is string => !!x))) {
    if (isPrivateIp(ip.replace(/^::ffff:/, ''))) out.set(ip, { place: null, org: null, private: true });
    else pub.push(ip);
  }
  if (!pub.length) return out;
  const [rows] = await pool.query<Row[]>('SELECT IP, Place, Org, TimeZone, CheckedAt < NOW() - INTERVAL 30 DAY AS Stale FROM IpPlace WHERE IP IN (?)', [pub]);
  const stale: string[] = [];
  for (const r of rows) {
    out.set(String(r['IP']), { place: r['Place'] ?? null, org: r['Org'] ?? null, timeZone: r['TimeZone'] ?? null });
    if (Number(r['Stale'])) stale.push(String(r['IP']));
  }
  queue([...pub.filter((ip) => !out.has(ip)), ...stale]);
  return out;
}
