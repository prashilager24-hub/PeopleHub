/** Active logs (sign-ins, sign-outs, location, IP, device) in a window, opened from My Profile */
import { useEffect, useState, type ReactNode } from "react";
import axios from "axios";
import { X } from "lucide-react";

import { Segmented } from "@/components/layout/Page";
import { Modal, ModalBody, ModalContent } from "@/components/ui";
import { ConnectedCell, DeviceTimeCell, IpCell, deviceName, type Connected, type GeoPoint, type IpInfo } from "@/components/common/GeoCells";

type Ended = "ACTIVE" | "LOGOUT" | "REPLACED" | "EXPIRED" | "REVOKED";
interface Session {
    id: number; signedIn: string; endedAt: string | null; endedBy: Ended; minutes: number; keepSignedIn: boolean; device: string | null; ip: string | null;
    location: GeoPoint | null; deviceTime: string | null; timeZone: string | null;
    ipInfo: IpInfo | null; lastIpInfo: IpInfo | null; connected: Connected | null; lastConnected: Connected | null;
    lastSeen: string | null; lastIp: string | null; lastLocation: GeoPoint | null; lastDeviceTime: string | null; clockSkewSec: number | null; locationOff: boolean;
}
interface AuthEvt { id: number; event: string; at: string; ip: string | null; ipInfo: IpInfo | null; connected: Connected | null; device: string | null; location: GeoPoint | null; deviceTime: string | null; timeZone: string | null; clockSkewSec: number | null }
interface Activity { days: number; summary: { lastSignIn: string | null; activeNow: number; signIns: number; failedAttempts: number }; sessions: Session[]; events: AuthEvt[] }

const ENDED: Record<Ended, { label: string; tone: string }> = {
    ACTIVE: { label: "Signed in", tone: "text-emerald-600 dark:text-emerald-400" },
    LOGOUT: { label: "Signed out", tone: "text-ink-600 dark:text-ink-300" },
    REPLACED: { label: "Signed in elsewhere", tone: "text-amber-600 dark:text-amber-400" },
    EXPIRED: { label: "Session expired", tone: "text-ink-500" },
    REVOKED: { label: "Ended by admin", tone: "text-red-600 dark:text-red-400" },
};
const EVENTS: Record<string, string> = {
    LOGIN_SUCCESS: "Signed in", LOGIN: "Signed in", LOGOUT: "Signed out", PASSWORD_OK: "Password accepted", PASSWORD_FAIL: "Wrong password",
    OTP_SENT: "Code sent", OTP_RESENT: "Code sent again", OTP_OK: "Code accepted", OTP_FAIL: "Wrong code", OTP_LOCKED: "Too many wrong codes", SESSION_REPLACED: "Signed out by a newer sign-in",
    LOCATION_OFF: "Location turned off", LOCATION_ON: "Location turned on", LOCATION_CHANGED: "Location or network changed",
};
const eventLabel = (e: string) => EVENTS[e] ?? e.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const bad = (e: string) => /FAIL|LOCK|REVOK|LOCATION_OFF/.test(e);

const stamp = (s: string | null) => {
    if (!s) return "—";
    const d = new Date(s.replace(" ", "T"));
    return isNaN(+d) ? s : d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
};
const length = (m: number) => (m < 1 ? "under a minute" : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`);
const browser = deviceName;


const Stat = ({ label, value }: { label: string; value: ReactNode }) => (
    <div className="border border-ink-200 px-4 py-3 dark:border-white/10"><p className="eyebrow">{label}</p><p className="mt-1 text-lg font-bold text-ink-900 dark:text-white">{value}</p></div>
);

export function ActiveLogs({ base, own, onClose }: { base: string; own: boolean; onClose: () => void }) {
    const [activity, setActivity] = useState<Activity | null>(null);
    const [days, setDays] = useState("30");
    const [view, setView] = useState<"sessions" | "events">("sessions");
    useEffect(() => {
        setActivity(null);
        axios.get<Activity>(`${base}/activity`, { params: { days } }).then((r) => setActivity(r.data)).catch(() => setActivity(null));
    }, [base, days]);

    return (
        <Modal isOpen onOpenChange={(o) => { if (!o) onClose(); }} size="5xl" scrollBehavior="inside" hideCloseButton placement="center">
            <ModalContent>
                <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-ink-200 py-4 pl-6 pr-16 dark:border-white/10">
                    <div>
                        <h3 className="text-lg font-bold text-ink-900 dark:text-white">Active logs</h3>
                        <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-400">When {own ? "you" : "they"} signed in and out, from where (location and IP), on which device, and the device's own time</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Segmented size="sm" label="Period" value={days} onChange={setDays} options={[{ key: "7", label: "7 days" }, { key: "30", label: "30 days" }, { key: "90", label: "90 days" }]} />
                        <Segmented size="sm" label="View" value={view} onChange={setView} options={[{ key: "sessions", label: "Sessions" }, { key: "events", label: "All events" }]} />
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" title="Close" className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center border border-ink-200 bg-white text-ink-700 hover:border-ink-900 hover:bg-ink-900 hover:text-white focus-ring dark:border-white/15 dark:bg-ink-900 dark:text-white"><X size={18} /></button>
                </div>
                <ModalBody className="p-0">
                {!activity ? <p className="px-6 py-12 text-center text-sm text-ink-500">Loading activity…</p> : (
                    <>
                        <div className="grid grid-cols-2 gap-3 p-6 lg:grid-cols-4">
                            <Stat label="Last sign-in" value={<span className="text-sm">{stamp(activity.summary.lastSignIn)}</span>} />
                            <Stat label="Sign-ins" value={activity.summary.signIns} />
                            <Stat label="Signed in now" value={activity.summary.activeNow} />
                            <Stat label="Failed attempts" value={activity.summary.failedAttempts} />
                        </div>
                        <div className="overflow-x-auto">
                            {view === "sessions" ? (
                                <table className="w-full text-sm">
                                    <thead><tr className="border-y border-ink-200 bg-ink-50 dark:border-white/10 dark:bg-white/5">
                                        {["Signed in", "Signed out", "How it ended", "Duration", "Connected from", "IP address & IP location", "Device", "Device time"].map((h) => <th key={h} className="whitespace-nowrap px-4 py-2.5 text-left">{h}</th>)}
                                    </tr></thead>
                                    <tbody>
                                        {activity.sessions.map((s) => (
                                            <tr key={s.id} className="border-b border-ink-100 last:border-0 dark:border-white/5">
                                                <td className="whitespace-nowrap px-4 py-2.5">{stamp(s.signedIn)}</td>
                                                <td className="whitespace-nowrap px-4 py-2.5">{s.endedBy === "ACTIVE" ? <span className="text-ink-400">Still signed in</span> : stamp(s.endedAt)}</td>
                                                <td className={`whitespace-nowrap px-4 py-2.5 font-semibold ${ENDED[s.endedBy].tone}`}>{ENDED[s.endedBy].label}</td>
                                                <td className="whitespace-nowrap px-4 py-2.5">{length(s.minutes)}</td>
                                                <td className="px-4 py-2.5">
                                                    <ConnectedCell c={s.connected} />
                                                    {s.endedBy === "ACTIVE" && (s.locationOff || (s.lastConnected && s.lastConnected.place !== s.connected?.place)) && (
                                                        <div className="mt-1 border-t border-ink-100 pt-1 dark:border-white/5"><p className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">Now</p>{s.locationOff ? <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">Location off</span> : <ConnectedCell c={s.lastConnected} />}</div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5"><IpCell ip={s.ip} info={s.ipInfo} vpn={s.connected?.vpn} realIp={s.connected?.realIp} />{s.endedBy === "ACTIVE" && s.lastIp && s.lastIp !== s.ip && <div className="mt-1 border-t border-ink-100 pt-1 dark:border-white/5"><IpCell ip={s.lastIp} info={s.lastIpInfo} label="Now" vpn={s.lastConnected?.vpn} realIp={s.lastConnected?.realIp} /></div>}</td>
                                                <td className="whitespace-nowrap px-4 py-2.5">{browser(s.device)}</td>
                                                <td className="px-4 py-2.5"><DeviceTimeCell time={s.deviceTime ?? s.lastDeviceTime} zone={s.timeZone} skewSec={s.endedBy === "ACTIVE" ? s.clockSkewSec : null} /></td>
                                            </tr>
                                        ))}
                                        {!activity.sessions.length && <tr><td colSpan={8} className="px-4 py-10 text-center text-xs text-ink-500">No sign-ins in this period.</td></tr>}
                                    </tbody>
                                </table>
                            ) : (
                                <table className="w-full text-sm">
                                    <thead><tr className="border-y border-ink-200 bg-ink-50 dark:border-white/10 dark:bg-white/5">
                                        {["When", "Event", "Connected from", "IP address & IP location", "Device", "Device time"].map((h) => <th key={h} className="whitespace-nowrap px-4 py-2.5 text-left">{h}</th>)}
                                    </tr></thead>
                                    <tbody>
                                        {activity.events.map((e) => (
                                            <tr key={e.id} className="border-b border-ink-100 last:border-0 dark:border-white/5">
                                                <td className="whitespace-nowrap px-4 py-2.5">{stamp(e.at)}</td>
                                                <td className={`whitespace-nowrap px-4 py-2.5 font-semibold ${bad(e.event) ? "text-red-600 dark:text-red-400" : ""}`}>{eventLabel(e.event)}</td>
                                                <td className="px-4 py-2.5"><ConnectedCell c={e.connected} /></td>
                                                <td className="px-4 py-2.5"><IpCell ip={e.ip} info={e.ipInfo} vpn={e.connected?.vpn} realIp={e.connected?.realIp} /></td>
                                                <td className="whitespace-nowrap px-4 py-2.5">{browser(e.device)}</td>
                                                <td className="px-4 py-2.5"><DeviceTimeCell time={e.deviceTime} zone={e.timeZone} skewSec={e.clockSkewSec} /></td>
                                            </tr>
                                        ))}
                                        {!activity.events.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-xs text-ink-500">No events in this period.</td></tr>}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </>
                )}
                </ModalBody>
            </ModalContent>
        </Modal>
    );
}
