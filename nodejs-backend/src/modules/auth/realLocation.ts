/**
 * "Connected from": where a person really is, even when a VPN hides their IP (migration 054).
 * A website cannot see through a full VPN, so this uses every clue there is, in this order:
 *  1. NETWORK: the public IP the browser reports through WebRTC, when it differs from the request IP (that one is the
 *     VPN's). Many VPN extensions / proxies do not route WebRTC, so this is the real internet connection.
 *  2. DEVICE: the browser location (GPS / Wi-Fi), unless it does not fit the device's own time zone (then a VPN or an
 *     extension changed it, e.g. "New York ±10 m" on a computer set to India time).
 *  3. IP: the IP address location, unless its time zone does not fit the device's (then it is a VPN / proxy).
 *  4. TIMEZONE: only the device's time zone is left (e.g. "India"): a VPN cannot change the computer's clock setting.
 */
import type { IpInfo } from './ipPlace';

export interface DevicePoint { lat: number; lng: number; accuracy: number | null; place?: string | null }
export type Source = 'NETWORK' | 'DEVICE' | 'IP' | 'TIMEZONE';
export interface Connected {
  place: string | null;
  source: Source | null;
  /** the device location when that is the answer (the screen shows its map link and accuracy) */
  point: DevicePoint | null;
  /** a VPN / proxy was spotted */
  vpn: boolean;
  /** where the VPN says they are (IP location + network) */
  vpnPlace: string | null;
  /** the real network IP found through WebRTC */
  realIp: string | null;
  /** why: shown as the explanation */
  notes: string[];
}

/** minutes ahead of UTC for a time zone right now, e.g. Asia/Kolkata → 330 */
export function tzOffset(tz: string | null | undefined): number | null {
  if (!tz) return null;
  try {
    const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? '';
    if (name === 'GMT') return 0;
    const m = name.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/);
    return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0)) : null;
  } catch {
    return null;
  }
}

const TZ_COUNTRY: Record<string, string> = {
  'Asia/Kolkata': 'India', 'Asia/Calcutta': 'India', 'Asia/Dubai': 'United Arab Emirates', 'Asia/Muscat': 'Oman', 'Asia/Qatar': 'Qatar', 'Asia/Riyadh': 'Saudi Arabia',
  'Asia/Kuwait': 'Kuwait', 'Asia/Bahrain': 'Bahrain', 'Asia/Karachi': 'Pakistan', 'Asia/Dhaka': 'Bangladesh', 'Asia/Kathmandu': 'Nepal', 'Asia/Katmandu': 'Nepal',
  'Asia/Colombo': 'Sri Lanka', 'Asia/Thimphu': 'Bhutan', 'Indian/Maldives': 'Maldives', 'Asia/Singapore': 'Singapore', 'Asia/Kuala_Lumpur': 'Malaysia', 'Asia/Bangkok': 'Thailand',
  'Asia/Jakarta': 'Indonesia', 'Asia/Manila': 'Philippines', 'Asia/Ho_Chi_Minh': 'Vietnam', 'Asia/Hong_Kong': 'Hong Kong', 'Asia/Shanghai': 'China', 'Asia/Tokyo': 'Japan',
  'Asia/Seoul': 'South Korea', 'Australia/Sydney': 'Australia', 'Australia/Melbourne': 'Australia', 'Australia/Perth': 'Australia', 'Pacific/Auckland': 'New Zealand',
  'Europe/London': 'United Kingdom', 'Europe/Dublin': 'Ireland', 'Europe/Paris': 'France', 'Europe/Berlin': 'Germany', 'Europe/Amsterdam': 'Netherlands',
  'Europe/Madrid': 'Spain', 'Europe/Rome': 'Italy', 'Europe/Zurich': 'Switzerland', 'Europe/Stockholm': 'Sweden', 'Europe/Warsaw': 'Poland', 'Europe/Moscow': 'Russia',
  'Africa/Johannesburg': 'South Africa', 'Africa/Nairobi': 'Kenya', 'Africa/Lagos': 'Nigeria', 'Africa/Cairo': 'Egypt',
  'America/New_York': 'United States', 'America/Chicago': 'United States', 'America/Denver': 'United States', 'America/Phoenix': 'United States',
  'America/Los_Angeles': 'United States', 'America/Toronto': 'Canada', 'America/Vancouver': 'Canada', 'America/Mexico_City': 'Mexico', 'America/Sao_Paulo': 'Brazil',
};
/** "India" for Asia/Kolkata; otherwise the zone's city, e.g. "Lisbon time zone" */
export const tzLabel = (tz: string) => TZ_COUNTRY[tz] ?? `${tz.split('/').pop()!.replace(/_/g, ' ')} time zone`;

const coord = (p: DevicePoint) => `${p.lat.toFixed(3)}, ${p.lng.toFixed(3)}`;

export function connectedFrom(x: {
  ip: string | null; ipInfo: (IpInfo & { timeZone?: string | null }) | null;
  networkIp: string | null; networkIpInfo: (IpInfo & { timeZone?: string | null }) | null;
  device: DevicePoint | null; deviceTz: string | null;
}): Connected {
  const notes: string[] = [];
  const devOff = tzOffset(x.deviceTz);
  const realIp = x.networkIp && x.ip && x.networkIp !== x.ip ? x.networkIp : null;
  // a private request IP (office network, localhost, internal proxy) is not a VPN: the WebRTC IP is simply the public one
  const behindVpn = !!realIp && !x.ipInfo?.private;
  const ipOff = x.ipInfo && !x.ipInfo.private ? tzOffset(x.ipInfo.timeZone) : null;
  // more than 2 hours apart: not the same region (a VPN in the same country is not flagged)
  const ipMismatch = devOff != null && ipOff != null && Math.abs(devOff - ipOff) >= 120;
  // the sun's time at that longitude (15° = 1 hour) against the device clock: more than 3.5 hours off cannot be real
  const devMismatch = !!x.device && devOff != null && Math.abs(devOff - x.device.lng * 4) > 210;
  const vpn = behindVpn || ipMismatch;
  const ipPlace = x.ipInfo?.place ? [x.ipInfo.place, x.ipInfo.org].filter(Boolean).join(' · ') : null;

  if (behindVpn) notes.push(`The browser's own network IP is ${realIp}; ${x.ip} is a VPN or proxy.`);
  if (ipMismatch) notes.push(`The IP location (${x.ipInfo?.place ?? x.ip}) does not match the device time zone (${x.deviceTz}): VPN or proxy.`);
  if (devMismatch) notes.push(`The browser location (${x.device!.place ?? coord(x.device!)}) does not match the device time zone (${x.deviceTz}): changed by a VPN or an extension.`);

  const base = { vpn, vpnPlace: vpn ? ipPlace : null, realIp, notes };
  if (realIp && x.networkIpInfo?.place) return { ...base, place: x.networkIpInfo.place, source: 'NETWORK', point: null };
  if (x.device && !devMismatch) return { ...base, place: x.device.place ?? null, source: 'DEVICE', point: x.device };
  if (!ipMismatch && !x.ipInfo?.private && x.ipInfo?.place && !realIp) return { ...base, place: x.ipInfo.place, source: 'IP', point: null };
  if (x.deviceTz) return { ...base, place: tzLabel(x.deviceTz), source: 'TIMEZONE', point: null };
  return { ...base, place: null, source: null, point: null };
}
