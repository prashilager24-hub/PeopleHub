import { AlertTriangle, ExternalLink, MapPin } from "lucide-react";

/** Pieces for showing where and when someone used Taskly (My profile → Active logs, Admin → User Locations) */
/** place: "Bengaluru, KA, India" (looked up on the server; null until it is known) */
export interface GeoPoint { lat: number; lng: number; accuracy: number | null; place?: string | null }

/** "Chrome on Windows" */
export function deviceName(ua: string | null): string {
  if (!ua) return "—";
  const b = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const o = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return o ? `${b} on ${o}` : b;
}

export const mapUrl = (p: GeoPoint) => `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=16/${p.lat}/${p.lng}`;
export const accuracyText = (m: number | null) => (m == null ? "" : m < 1000 ? `±${m} m` : `±${(m / 1000).toFixed(1)} km`);
export const coordText = (p: GeoPoint) => `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;

/** Place name, then coordinates, accuracy and a link to the map */
export function LocationCell({ loc, off }: { loc: GeoPoint | null; off?: boolean }) {
  if (off) return <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400"><AlertTriangle size={12} />Location off</span>;
  if (!loc) return <span className="text-ink-400">—</span>;
  return (
    <div className="flex flex-col">
      {loc.place && <span className="inline-flex items-center gap-1 text-sm font-semibold text-ink-900 dark:text-white"><MapPin size={13} className="shrink-0 text-brand-600" />{loc.place}</span>}
      <a href={mapUrl(loc)} target="_blank" rel="noopener noreferrer" title="Open on the map" className={`inline-flex items-center gap-1 font-mono hover:text-brand-600 ${loc.place ? "pl-[17px] text-[11px] text-ink-500 dark:text-ink-400" : "text-xs text-ink-800 dark:text-ink-100"}`}>
        {!loc.place && <MapPin size={12} className="shrink-0 text-brand-600" />}{coordText(loc)}<ExternalLink size={10} className="shrink-0 opacity-60" />
      </a>
      {loc.accuracy != null && <span className={`pl-[17px] text-[11px] ${loc.accuracy > 1000 ? "text-amber-600 dark:text-amber-400" : "text-ink-500"}`}>{accuracyText(loc.accuracy)}{loc.accuracy > 1000 ? " · approximate" : ""}</span>}
    </div>
  );
}

/** Where an IP address is, looked up on the server: place, network (internet provider / company / VPN host) */
export interface IpInfo { place: string | null; org: string | null; timeZone?: string | null; private?: boolean }

/** "Connected from" (server: modules/auth/realLocation.ts): where the person really is, even behind a VPN */
export interface Connected {
  place: string | null; source: "NETWORK" | "DEVICE" | "IP" | "TIMEZONE" | null; point: GeoPoint | null;
  vpn: boolean; vpnPlace: string | null; realIp: string | null; notes: string[];
}
const SOURCE: Record<NonNullable<Connected["source"]>, string> = {
  NETWORK: "Real internet connection (from the browser)",
  DEVICE: "Device location (GPS / Wi-Fi)",
  IP: "IP address location",
  TIMEZONE: "Device time zone only (VPN hides the rest)",
};

/** The real place, how it was found, and a VPN warning with where the VPN pretends to be */
export function ConnectedCell({ c }: { c: Connected | null | undefined }) {
  if (!c || (!c.place && !c.point)) return <span className="text-ink-400">—</span>;
  return (
    <div className="flex flex-col gap-0.5" title={c.notes.join("\n") || undefined}>
      {c.source === "DEVICE" && c.point ? <LocationCell loc={c.point} /> : (
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-ink-900 dark:text-white"><MapPin size={13} className="shrink-0 text-brand-600" />{c.place}</span>
      )}
      {c.source && <span className="pl-[17px] text-[11px] text-ink-500">{SOURCE[c.source]}</span>}
      {c.vpn && (
        <span className="mt-0.5 inline-flex max-w-[260px] items-start gap-1 pl-[17px] text-[11px] font-semibold text-amber-600 dark:text-amber-400">
          <AlertTriangle size={11} className="mt-px shrink-0" />
          <span className="truncate">VPN on{c.vpnPlace ? ` · shows ${c.vpnPlace}` : ""}</span>
        </span>
      )}
    </div>
  );
}

/** The IP, where that IP is and whose network it is ("Private network" for 10.x / 192.168.x …); "VPN" when it is one */
export function IpCell({ ip, info, label, vpn, realIp }: { ip: string | null; info?: IpInfo | null; label?: string; vpn?: boolean; realIp?: string | null }) {
  if (!ip) return <span className="text-ink-400">—</span>;
  return (
    <div className="flex flex-col">
      {label && <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">{label}</span>}
      {realIp && <span className="font-mono text-xs font-semibold text-ink-900 dark:text-white" title="The device's own public internet connection, reported by the browser">{realIp} <span className="font-sans text-[10px] font-semibold uppercase text-emerald-600 dark:text-emerald-400">real</span></span>}
      <span className="font-mono text-xs text-ink-800 dark:text-ink-100">{ip}{vpn && <span className="ml-1.5 bg-amber-500/15 px-1 py-px font-sans text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">VPN</span>}</span>
      {info?.private
        ? <span className="text-[11px] text-ink-500" title="An internal address (office network, proxy or tunnel): it has no location">Private network</span>
        : info?.place
          ? <span className="max-w-[220px] truncate text-[11px] text-ink-600 dark:text-ink-300" title={[info.place, info.org].filter(Boolean).join(" · ")}>{info.place}{info.org ? <span className="text-ink-500"> · {info.org}</span> : null}</span>
          : null}
    </div>
  );
}
export const ipText = (info?: IpInfo | null) => (info?.private ? "Private network" : [info?.place, info?.org].filter(Boolean).join(" · "));

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** The device's own clock as it reported it (not converted), e.g. "30 Nov 2026, 5:45 PM" + "GMT+05:30" */
function deviceClock(iso: string) {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?([+-]\d{2}:\d{2}|Z)?/);
  if (!m) return { when: iso, offset: "" };
  const h = Number(m[4]);
  return { when: `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}, ${h % 12 || 12}:${m[5]} ${h < 12 ? "AM" : "PM"}`, offset: m[6] ? (m[6] === "Z" ? "GMT" : `GMT${m[6]}`) : "" };
}
const skewText = (s: number) => { const a = Math.abs(s); const t = a < 3600 ? `${Math.round(a / 60)} min` : a < 86400 ? `${(a / 3600).toFixed(1)} h` : `${Math.round(a / 86400)} days`; return `${t} ${s > 0 ? "ahead" : "behind"}`; };

/** Device time and time zone; warns when the device clock is more than 5 minutes off */
export function DeviceTimeCell({ time, zone, skewSec }: { time: string | null; zone: string | null; skewSec?: number | null }) {
  if (!time) return <span className="text-ink-400">—</span>;
  const c = deviceClock(time);
  return (
    <div className="flex flex-col whitespace-nowrap">
      <span className="text-xs text-ink-800 dark:text-ink-100">{c.when}</span>
      <span className="text-[11px] text-ink-500">{[zone, c.offset].filter(Boolean).join(" · ")}</span>
      {skewSec != null && Math.abs(skewSec) > 300 && <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400"><AlertTriangle size={11} />Clock {skewText(skewSec)}</span>}
    </div>
  );
}
