import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { Activity, AlertTriangle, Download, Globe, MapPinOff, RefreshCw, Search, ShieldAlert, Users, Wifi } from "lucide-react";

import { PageHeader, Panel, Segmented } from "@/components/layout/Page";
import { Button, Input, Spinner } from "@/components/ui";
import { ConnectedCell, DeviceTimeCell, IpCell, accuracyText, coordText, deviceName, ipText, mapUrl, type Connected, type GeoPoint, type IpInfo } from "@/components/common/GeoCells";

/**
 * Admin → User Locations (server /activity, Access Management module "userLocations").
 *  - Users: everyone with their latest session: Online (seen in the last 10 minutes), Signed in, Offline; where they
 *    are (location, IP), on which device, the device's own time, and a link to their Active logs.
 *  - Recent activity: everyone's sign-in and location events (sign-ins, wrong passwords, location off / on / changed).
 * Refreshes every minute.
 */
const API = "/t2.0/authentificationUtilization/activity";
type Status = "ONLINE" | "SIGNED_IN" | "OFFLINE";
interface UserRow {
  userId: number; name: string; email: string | null; designation: string | null; departments: string;
  status: Status; locationOff: boolean; locationOffReason: string | null; signedIn: string | null; lastSeen: string | null; minutesAgo: number | null;
  ip: string | null; signInIp: string | null; ipInfo: IpInfo | null; signInIpInfo: IpInfo | null; device: string | null;
  networkIp: string | null; networkIpInfo: IpInfo | null; connected: Connected | null; location: GeoPoint | null; deviceTime: string | null; timeZone: string | null; clockSkewSec: number | null;
}
interface UsersData { onlineMinutes: number; summary: { online: number; signedIn: number; locationOff: number; signedInToday: number; failedToday: number; ipsToday: number }; users: UserRow[] }
interface EventRow { id: number; userId: number | null; who: string | null; event: string; at: string; ip: string | null; ipInfo: IpInfo | null; networkIp: string | null; connected: Connected | null; device: string | null; location: GeoPoint | null; deviceTime: string | null; timeZone: string | null; clockSkewSec: number | null }

const data = <T,>(r: { data?: any }): T => r.data?.response ?? r.data?.data ?? r.data;
const stamp = (s: string | null) => { if (!s) return "—"; const d = new Date(s.replace(" ", "T")); return isNaN(+d) ? s : d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true }); };
const ago = (m: number | null) => (m == null ? "" : m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`);

const STATUS: Record<Status, { label: string; dot: string; text: string }> = {
  ONLINE: { label: "Online", dot: "bg-emerald-500", text: "text-emerald-700 dark:text-emerald-400" },
  SIGNED_IN: { label: "Signed in · idle", dot: "bg-amber-400", text: "text-amber-700 dark:text-amber-400" },
  OFFLINE: { label: "Offline", dot: "bg-ink-300 dark:bg-ink-600", text: "text-ink-500" },
};
const EVENTS: Record<string, { label: string; tone?: "bad" | "warn" | "good" }> = {
  PASSWORD_OK: { label: "Password accepted" }, PASSWORD_FAIL: { label: "Wrong password", tone: "bad" },
  OTP_SENT: { label: "Code sent" }, OTP_RESENT: { label: "Code sent again" }, OTP_OK: { label: "Signed in", tone: "good" }, OTP_FAIL: { label: "Wrong code", tone: "bad" }, OTP_LOCKED: { label: "Too many wrong codes", tone: "bad" },
  SESSION_REPLACED: { label: "Signed out by a newer sign-in" }, LOGOUT: { label: "Signed out" },
  LOCATION_OFF: { label: "Location turned off", tone: "warn" }, LOCATION_ON: { label: "Location turned on", tone: "good" }, LOCATION_CHANGED: { label: "Location or network changed", tone: "warn" },
};
const evLabel = (e: string) => EVENTS[e]?.label ?? e.toLowerCase().replace(/_/g, " ");
const evTone = (e: string) => ({ bad: "text-red-600 dark:text-red-400", warn: "text-amber-600 dark:text-amber-400", good: "text-emerald-600 dark:text-emerald-400" } as const)[EVENTS[e]?.tone ?? "x" as "bad"] ?? "text-ink-800 dark:text-ink-100";

function Stat({ icon: Icon, label, value, hint, tone }: { icon: typeof Users; label: string; value: number | string; hint?: string; tone?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border border-ink-200 bg-white p-4 dark:border-white/10 dark:bg-ink-900">
      <div className="min-w-0">
        <p className="eyebrow">{label}</p>
        <p className={`mt-1.5 text-2xl font-extrabold tabular-nums leading-none ${tone ?? "text-ink-900 dark:text-white"}`}>{value}</p>
        {hint && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
      </div>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"><Icon size={17} /></span>
    </div>
  );
}

export default function UserLocationsPage() {
  const [tab, setTab] = useState<"users" | "events">("users");
  const [users, setUsers] = useState<UsersData | null>(null);
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [days, setDays] = useState<"1" | "7" | "30">("1");
  const [status, setStatus] = useState<"all" | Status | "off">("all");
  const [evType, setEvType] = useState("all");
  const [search, setSearch] = useState("");
  const [updated, setUpdated] = useState<Date | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setLoading(true); setError("");
    Promise.all([axios.get(`${API}/users`), axios.get(`${API}/events`, { params: { days } })])
      .then(([u, e]) => { setUsers(data<UsersData>(u)); setEvents(data<EventRow[]>(e)); setUpdated(new Date()); })
      .catch((e) => setError(e?.response?.data?.message ?? "Could not load the locations. Please try again."))
      .finally(() => setLoading(false));
  }, [days]);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const q = search.trim().toLowerCase();
  const match = (...xs: (string | null | undefined)[]) => !q || xs.some((x) => (x ?? "").toLowerCase().includes(q));
  const shownUsers = useMemo(() => (users?.users ?? []).filter((u) =>
    (status === "all" || (status === "off" ? u.locationOff : u.status === status)) && match(u.name, u.email, u.departments, u.ip, u.designation, u.location?.place, u.ipInfo?.place, u.ipInfo?.org, u.connected?.place, u.connected?.vpn ? "vpn" : null),
  ), [users, status, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownEvents = useMemo(() => (events ?? []).filter((e) => (evType === "all" || (evType === "fail" ? /FAIL|LOCK/.test(e.event) : evType === "location" ? e.event.startsWith("LOCATION_") : e.event === evType)) && match(e.who, e.ip, e.location?.place, e.ipInfo?.place, e.ipInfo?.org, e.connected?.place, e.connected?.vpn ? "vpn" : null)), [events, evType, q]); // eslint-disable-line react-hooks/exhaustive-deps

  const exportExcel = async () => {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    const loc = (p: GeoPoint | null) => (p ? coordText(p) : "");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(shownUsers.map((u) => ({
      Name: u.name, Email: u.email ?? "", Department: u.departments, "Connected from": u.connected?.place ?? "", "Found from": u.connected?.source ?? "", VPN: u.connected?.vpn ? "Yes" : "", "Real network IP": u.connected?.realIp ?? "", "Device location": u.location?.place ?? "", Status: u.locationOff ? `${STATUS[u.status].label} (location off)` : STATUS[u.status].label,
      "Last seen": u.lastSeen ?? "", "Signed in": u.signedIn ?? "", IP: u.ip ?? "", "IP location": ipText(u.ipInfo), Location: loc(u.location), Accuracy: u.location ? accuracyText(u.location.accuracy) : "",
      Map: u.location ? mapUrl(u.location) : "", Device: deviceName(u.device), "Device time": u.deviceTime ?? "", "Time zone": u.timeZone ?? "",
    }))), "Users");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(shownEvents.map((e) => ({
      When: e.at, Who: e.who ?? "", Event: evLabel(e.event), "Connected from": e.connected?.place ?? "", VPN: e.connected?.vpn ? "Yes" : "", "Real network IP": e.connected?.realIp ?? "", "Device location": e.location?.place ?? "", IP: e.ip ?? "", "IP location": ipText(e.ipInfo), Location: loc(e.location), Accuracy: e.location ? accuracyText(e.location.accuracy) : "",
      Device: deviceName(e.device), "Device time": e.deviceTime ?? "", "Time zone": e.timeZone ?? "",
    }))), "Recent activity");
    XLSX.writeFile(wb, `user-locations-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const s = users?.summary;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="User Locations" subtitle="Who is using Taskly right now, where they signed in from, on which device and network, and the device's own time.">
        <div className="flex items-center gap-2">
          {updated && <span className="text-xs text-ink-500">Updated {updated.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>}
          <Button size="sm" variant="bordered" startContent={loading ? <Spinner size="sm" /> : <RefreshCw size={14} />} onPress={load} isDisabled={loading}>Refresh</Button>
          <Button size="sm" variant="bordered" startContent={<Download size={14} />} onPress={exportExcel} isDisabled={!users}>Excel</Button>
        </div>
      </PageHeader>

      {error && <p className="border-l-2 border-red-500 bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat icon={Wifi} label="Online now" value={s?.online ?? "—"} hint={`seen in the last ${users?.onlineMinutes ?? 10} min`} tone="text-emerald-600 dark:text-emerald-400" />
        <Stat icon={Users} label="Signed in" value={s?.signedIn ?? "—"} hint="an open session" />
        <Stat icon={MapPinOff} label="Location off" value={s?.locationOff ?? "—"} hint="signed in, location blocked" tone={s?.locationOff ? "text-amber-600 dark:text-amber-400" : undefined} />
        <Stat icon={Activity} label="Signed in today" value={s?.signedInToday ?? "—"} hint="people" />
        <Stat icon={Globe} label="IP addresses today" value={s?.ipsToday ?? "—"} hint="different networks" />
        <Stat icon={ShieldAlert} label="Failed sign-ins today" value={s?.failedToday ?? "—"} hint="wrong password or code" tone={s?.failedToday ? "text-red-600 dark:text-red-400" : undefined} />
      </div>

      <Panel flush title={
        <Segmented size="sm" label="View" value={tab} onChange={setTab} options={[{ key: "users", label: `Users${users ? ` (${users.users.length})` : ""}` }, { key: "events", label: `Recent activity${events ? ` (${events.length})` : ""}` }]} />
      } actions={
        <div className="flex flex-wrap items-center gap-2">
          {tab === "users"
            ? <Segmented size="sm" label="Status" value={status} onChange={setStatus} options={[{ key: "all", label: "All" }, { key: "ONLINE", label: "Online" }, { key: "SIGNED_IN", label: "Idle" }, { key: "off", label: "Location off" }, { key: "OFFLINE", label: "Offline" }]} />
            : <>
              <Segmented size="sm" label="Period" value={days} onChange={setDays} options={[{ key: "1", label: "24 h" }, { key: "7", label: "7 days" }, { key: "30", label: "30 days" }]} />
              <Segmented size="sm" label="Events" value={evType} onChange={setEvType} options={[{ key: "all", label: "All" }, { key: "OTP_OK", label: "Sign-ins" }, { key: "fail", label: "Failed" }, { key: "location", label: "Location" }]} />
            </>}
          <Input size="sm" className="w-56" placeholder={tab === "users" ? "Name, place, department, IP" : "Name, place or IP"} startContent={<Search size={14} />} value={search} onValueChange={setSearch} isClearable onClear={() => setSearch("")} />
        </div>
      }>
        {!users ? <div className="flex justify-center py-16"><Spinner /></div> : tab === "users" ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-sm">
              <thead><tr className="border-y border-ink-200 bg-ink-50 text-left dark:border-white/10 dark:bg-white/5">
                {["User", "Status", "Last seen", "Connected from", "IP address & IP location", "Device", "Device time", ""].map((h, i) => <th key={i} className="whitespace-nowrap px-4 py-2.5">{h}</th>)}
              </tr></thead>
              <tbody>
                {shownUsers.map((u) => (
                  <tr key={u.userId} className="border-b border-ink-100 align-top last:border-0 hover:bg-brand-50/30 dark:border-white/5 dark:hover:bg-white/5">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink-900 dark:text-white">{u.name}</p>
                      <p className="max-w-[240px] truncate text-xs text-ink-500" title={u.departments}>{[u.designation, u.departments].filter(Boolean).join(" · ") || u.email}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${STATUS[u.status].text}`}><span className={`h-2 w-2 rounded-full ${STATUS[u.status].dot} ${u.status === "ONLINE" ? "animate-pulse" : ""}`} />{STATUS[u.status].label}</span>
                      {u.locationOff && <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400"><AlertTriangle size={11} />Location {u.locationOffReason === "DENIED" ? "blocked" : "off"}</p>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs">
                      {u.lastSeen ? <><p className="text-ink-800 dark:text-ink-100">{ago(u.minutesAgo)}</p><p className="text-ink-500">{stamp(u.lastSeen)}</p></> : <span className="text-ink-400">Never signed in</span>}
                      {u.signedIn && <p className="mt-1 text-[11px] text-ink-400">signed in {stamp(u.signedIn)}</p>}
                    </td>
                    <td className="px-4 py-3">{u.locationOff && !u.connected?.place ? <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">Location off</span> : <ConnectedCell c={u.connected} />}</td>
                    <td className="px-4 py-3"><IpCell ip={u.ip} info={u.ipInfo} vpn={u.connected?.vpn} realIp={u.connected?.realIp} />{u.signInIp && u.ip && u.signInIp !== u.ip && <div className="mt-1 border-t border-ink-100 pt-1 dark:border-white/5"><IpCell ip={u.signInIp} info={u.signInIpInfo} label="Signed in from" /></div>}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs">{deviceName(u.device)}</td>
                    <td className="px-4 py-3"><DeviceTimeCell time={u.deviceTime} zone={u.timeZone} skewSec={u.status !== "OFFLINE" ? u.clockSkewSec : null} /></td>
                    <td className="whitespace-nowrap px-4 py-3 text-right"><Link to={`/profile/${u.userId}`} className="text-xs font-semibold text-brand-600 hover:underline">Active logs →</Link></td>
                  </tr>
                ))}
                {!shownUsers.length && <tr><td colSpan={8} className="px-4 py-12 text-center text-sm text-ink-500">No one matches these filters.</td></tr>}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-sm">
              <thead><tr className="border-y border-ink-200 bg-ink-50 text-left dark:border-white/10 dark:bg-white/5">
                {["When", "Who", "Event", "Connected from", "IP address & IP location", "Device", "Device time"].map((h) => <th key={h} className="whitespace-nowrap px-4 py-2.5">{h}</th>)}
              </tr></thead>
              <tbody>
                {shownEvents.map((e) => (
                  <tr key={e.id} className="border-b border-ink-100 align-top last:border-0 dark:border-white/5">
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs">{stamp(e.at)}</td>
                    <td className="px-4 py-2.5">{e.userId ? <Link to={`/profile/${e.userId}`} className="font-semibold text-ink-900 hover:text-brand-600 dark:text-white">{e.who}</Link> : <span className="text-ink-500">{e.who ?? "Unknown"}</span>}</td>
                    <td className={`whitespace-nowrap px-4 py-2.5 text-xs font-semibold ${evTone(e.event)}`}>{evLabel(e.event)}</td>
                    <td className="px-4 py-2.5"><ConnectedCell c={e.connected} /></td>
                    <td className="px-4 py-2.5"><IpCell ip={e.ip} info={e.ipInfo} vpn={e.connected?.vpn} realIp={e.connected?.realIp} /></td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs">{deviceName(e.device)}</td>
                    <td className="px-4 py-2.5"><DeviceTimeCell time={e.deviceTime} zone={e.timeZone} skewSec={e.clockSkewSec} /></td>
                  </tr>
                ))}
                {!shownEvents.length && <tr><td colSpan={7} className="px-4 py-12 text-center text-sm text-ink-500">No events in this period.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <p className="text-xs text-ink-500">Location comes from each person's browser at sign-in and every few minutes while Taskly is open (accuracy shown as ±; a computer without GPS is located by Wi-Fi and can be off by a few hundred metres or more). IP is the network address the request came from.</p>
    </div>
  );
}
