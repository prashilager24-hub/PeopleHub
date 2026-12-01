/**
 * The browser location sent with every sign-in and with the in-app location check (migration 051).
 * latitude / longitude in degrees, accuracy in metres, clientTime = the device's own time as ISO with its offset
 * (e.g. 2026-11-30T17:45:12+05:30), timeZone = IANA name (e.g. Asia/Kolkata).
 */
import net from 'net';
import { z } from 'zod';
import { isPrivateIp } from '../../utils/clientIp';

export const GeoSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(1_000_000),
  clientTime: z.string().max(40),
  timeZone: z.string().max(64).nullish(),
  /** the public IP the browser reports through WebRTC: the real connection when a VPN / proxy is in front */
  networkIp: z.string().max(64).nullish(),
}, { required_error: 'Allow location access to sign in', invalid_type_error: 'Allow location access to sign in' });
export type Geo = z.infer<typeof GeoSchema>;

/** The location in a request body, or null when there is none or it is not valid */
export function geoFrom(body: unknown): Geo | null {
  const r = GeoSchema.safeParse((body as { location?: unknown } | null)?.location);
  return r.success ? r.data : null;
}

/** How far the device clock is from the server clock, in seconds (positive = device ahead); null when unknown */
export function clockSkew(clientTime: string | null | undefined): number | null {
  if (!clientTime) return null;
  const t = Date.parse(clientTime);
  if (Number.isNaN(t)) return null;
  const s = Math.round((t - Date.now()) / 1000);
  return Math.max(-2_000_000_000, Math.min(2_000_000_000, s));
}

/** Distance between two points in metres (haversine) */
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000, rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The WebRTC network IP if it is a real public address, else null */
export function networkIpOf(g: Geo | null | undefined): string | null {
  const ip = g?.networkIp?.trim().replace(/^::ffff:/, '');
  return ip && net.isIP(ip) && !isPrivateIp(ip) ? ip : null;
}

/** The columns to store: [lat, lng, accuracy, clientTime, timeZone, skew] (all null without a location) */
export const geoValues = (g: Geo | null | undefined) =>
  g ? [g.latitude, g.longitude, Math.round(g.accuracy), g.clientTime, g.timeZone ?? null, clockSkew(g.clientTime)] : [null, null, null, null, null, null];
