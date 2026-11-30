/**
 * Place names for locations, e.g. "Bengaluru, KA, India" (migration 052).
 * Reverse geocoding on the server (default OpenStreetMap Nominatim, see GEOCODE_* in config/env.ts):
 *  - coordinates are rounded to 3 decimals (~100 m) before they leave the server, and each such square is looked up
 *    once and kept in GeoPlace;
 *  - at most one lookup a second (Nominatim's rule), 5 second timeout;
 *  - never in the way of signing in: lookups run after the response, and a failure only means no name yet.
 * Rows store the name (AuthEvent.PlaceName, UserSession.PlaceName / LastPlaceName); screens fill gaps from the cache
 * and queue the missing ones, so older rows get names too.
 */
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { env } from '../../config/env';
import { logger } from '../../config/logger';

type Row = mysql.RowDataPacket;
export interface Point { lat: number; lng: number; accuracy: number | null; place?: string | null }

const k3 = (x: number) => Math.round(x * 1000) / 1000;
const keyOf = (lat: number, lng: number) => `${k3(lat).toFixed(3)},${k3(lng).toFixed(3)}`;

// one lookup at a time, at least 1.1 s apart
let chain: Promise<unknown> = Promise.resolve();
let lastAt = 0;
const queued = new Set<string>();
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    const wait = 1100 - (Date.now() - lastAt);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastAt = Date.now();
    return fn();
  });
  chain = run.catch(() => undefined);
  return run;
}

/** "Bengaluru, KA, India" from a Nominatim address */
export function formatPlace(a: Record<string, string | undefined>): string | null {
  const city = a['city'] ?? a['town'] ?? a['village'] ?? a['municipality'] ?? a['suburb'] ?? a['county'] ?? a['state_district'];
  const iso = a['ISO3166-2-lvl4'] ?? a['ISO3166-2-lvl3'];
  const region = iso && /^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(iso) ? iso.split('-')[1] : a['state'];
  const parts = [city, region, a['country']].filter((x): x is string => !!x && !!x.trim());
  const out = [...new Set(parts)].join(', ');
  return out ? out.slice(0, 160) : null;
}

/** undefined = the lookup failed (try again later); null = nothing there (e.g. the sea) */
async function lookup(lat: number, lng: number): Promise<string | null | undefined> {
  const url = `${env.GEOCODE_URL}?format=jsonv2&lat=${k3(lat)}&lon=${k3(lng)}&zoom=10&addressdetails=1&accept-language=en`;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': env.GEOCODE_USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return undefined;
    const j = (await r.json()) as { address?: Record<string, string>; error?: string };
    if (j.error) return null;
    return j.address ? formatPlace(j.address) : null;
  } catch {
    return undefined;
  }
}

/** Looks a place up (cache first) and writes it into every stored row at these coordinates that has no name yet */
async function resolve(lat: number, lng: number) {
  const [la, lo] = [k3(lat), k3(lng)];
  const [[c]] = await pool.query<Row[]>('SELECT Place FROM GeoPlace WHERE LatKey = ? AND LngKey = ?', [la, lo]);
  let place: string | null;
  if (c) place = c['Place'] ?? null;
  else {
    const found = await throttled(() => lookup(lat, lng));
    if (found === undefined) return;
    place = found;
    await pool.query('INSERT IGNORE INTO GeoPlace (LatKey, LngKey, Place) VALUES (?, ?, ?)', [la, lo, place]);
  }
  if (!place) return;
  const near = (lat: string, lng: string) => `${lat} BETWEEN ? AND ? AND ${lng} BETWEEN ? AND ?`;
  const box = [la - 0.0005, la + 0.0005, lo - 0.0005, lo + 0.0005];
  await pool.query(`UPDATE AuthEvent SET PlaceName = ? WHERE PlaceName IS NULL AND ${near('Latitude', 'Longitude')}`, [place, ...box]);
  await pool.query(`UPDATE UserSession SET PlaceName = ? WHERE PlaceName IS NULL AND ${near('Latitude', 'Longitude')}`, [place, ...box]);
  await pool.query(`UPDATE UserSession SET LastPlaceName = ? WHERE LastPlaceName IS NULL AND ${near('LastLatitude', 'LastLongitude')}`, [place, ...box]);
}

/** Queue place lookups for these coordinates (returns at once; at most `max` new lookups) */
export function queuePlaces(points: { lat: number; lng: number }[], max = 20) {
  if (!env.GEOCODE_ENABLED) return;
  let n = 0;
  for (const p of points) {
    const key = keyOf(p.lat, p.lng);
    if (queued.has(key) || n >= max) continue;
    queued.add(key); n++;
    resolve(p.lat, p.lng)
      .catch((err) => logger.warn({ err }, 'Place name lookup failed'))
      .finally(() => queued.delete(key));
  }
}

/** Fills `place` on points that have none from the cache (no network); the rest are queued for next time */
export async function fillPlaces(points: (Point | null | undefined)[]) {
  const missing = points.filter((p): p is Point => !!p && !p.place);
  if (!missing.length) return;
  const keys = [...new Set(missing.map((p) => keyOf(p.lat, p.lng)))];
  const pairs = keys.map((k) => k.split(',').map(Number) as [number, number]);
  const found = new Map<string, string | null>();
  for (let i = 0; i < pairs.length; i += 200) {
    const part = pairs.slice(i, i + 200);
    const [rows] = await pool.query<Row[]>(
      `SELECT LatKey, LngKey, Place FROM GeoPlace WHERE ${part.map(() => '(LatKey = ? AND LngKey = ?)').join(' OR ')}`, part.flat());
    for (const r of rows) found.set(keyOf(Number(r['LatKey']), Number(r['LngKey'])), r['Place'] ?? null);
  }
  const toQueue: { lat: number; lng: number }[] = [];
  for (const p of missing) {
    const key = keyOf(p.lat, p.lng);
    if (found.has(key)) p.place = found.get(key) ?? null;
    else toQueue.push(p);
  }
  queuePlaces(toQueue);
}
