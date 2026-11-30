/**
 * Browser geo location for sign-in and while signed in (server: modules/auth/geo.ts, modules/activity).
 * Signing in needs the location; the app checks it again every few minutes and blocks use while it is off.
 */

export interface GeoFix {
  latitude: number;
  longitude: number;
  /** metres */
  accuracy: number;
  /** the device's own time, ISO with its offset, e.g. 2026-11-30T17:45:12+05:30 */
  clientTime: string;
  /** e.g. Asia/Kolkata */
  timeZone: string | null;
}

/**
 * Why there is no location:
 *  DENIED: the browser blocked it for this site. UNAVAILABLE: the device's location service is off or cannot find
 *  a position. TIMEOUT: it took too long. UNSUPPORTED: no location in this browser, or the page is not on HTTPS.
 */
export type GeoProblem = "DENIED" | "UNAVAILABLE" | "TIMEOUT" | "UNSUPPORTED";
export class GeoError extends Error { constructor(public problem: GeoProblem) { super(problem); } }

const pad = (n: number) => String(Math.abs(Math.trunc(n))).padStart(2, "0");
/** local time with its offset, e.g. 2026-11-30T17:45:12+05:30 */
export function localIso(d = new Date()): string {
  const off = -d.getTimezoneOffset();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${off >= 0 ? "+" : "-"}${pad(off / 60)}:${pad(off % 60)}`;
}
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null; } catch { return null; } };

export const geoSupported = () => typeof navigator !== "undefined" && "geolocation" in navigator && window.isSecureContext !== false;

/** One location reading (asks for permission the first time) */
export function getLocation(opts: { timeoutMs?: number; maxAgeMs?: number } = {}): Promise<GeoFix> {
  return new Promise((resolve, reject) => {
    if (!geoSupported()) { reject(new GeoError("UNSUPPORTED")); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: round(p.coords.latitude), longitude: round(p.coords.longitude), accuracy: Math.round(p.coords.accuracy), clientTime: localIso(), timeZone: zone() }),
      (e) => reject(new GeoError(e.code === 1 ? "DENIED" : e.code === 3 ? "TIMEOUT" : "UNAVAILABLE")),
      { enableHighAccuracy: true, timeout: opts.timeoutMs ?? 15000, maximumAge: opts.maxAgeMs ?? 60000 },
    );
  });
}
const round = (x: number) => Math.round(x * 1e6) / 1e6;

export type PermissionStateX = "granted" | "prompt" | "denied" | "unknown";
/** The browser's permission for location, and a way to hear when it changes (where the browser supports it) */
export async function watchPermission(onChange: (s: PermissionStateX) => void): Promise<() => void> {
  try {
    const status = await navigator.permissions.query({ name: "geolocation" as PermissionName });
    onChange(status.state as PermissionStateX);
    const h = () => onChange(status.state as PermissionStateX);
    status.addEventListener("change", h);
    return () => status.removeEventListener("change", h);
  } catch {
    onChange("unknown");
    return () => undefined;
  }
}

/** Which browser / system, for the "how to turn it on" steps */
export function platform() {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "your browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "your device";
  return { browser, os };
}
