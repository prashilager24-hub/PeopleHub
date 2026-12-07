/**
 * My Space: the home page every person lands on, laid out like the whiteboard sketch.
 * Greeting + My Token (employee id, logged in at, photo) with quick buttons, the Fair & Transparent strip, a month calendar
 * (holidays on their dates; click a date to apply leave), HR Activity, Team on leave and Leave Balance. HR also see their
 * notifications (the bell's list) as a card.
 * Server: GET /hrms/home. Primary colour dark, secondary orange.
 */
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, Cake, ChevronLeft, ChevronRight, IdCard, MapPin, Megaphone, PartyPopper, Rocket, Scale, Trophy } from "lucide-react";
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner } from "@/components/ui";
import { hasModuleAccess, myUserId } from "@/lib/permissions";
import { UserPhoto } from "@/components/common/UserPhoto";
import NotificationsPanel from "@/components/notifications/NotificationsPanel";
import { BASE, MON, WEEKDAY, addDaysIso, day, shiftMonth, shortDay, useLoad, weekdayOf } from "@/peoplehub/views/hrms/common";

interface Balance { code: string; name: string; color: string; granted: number; availed: number; pending: number; balance: number | null }
interface Request { id: number; type: string; code: string; from: string; to: string; days: number; status: string }
interface Holiday { date: string; name: string; optional: boolean }
interface TeamLeave { userId: number; name: string; photo: string | null; code: string; from: string; to: string }
interface HrItem { userId: number; name: string; photo: string | null; kind: "birthday" | "anniversary"; date: string; years?: number }
interface Home {
  today: string; year: number; photo: string | null; checkIn: { at: string | null; place: string | null } | null;
  person: { employeeId: string | null; name: string; designation: string | null; department: string; reportsTo?: string | null };
  balances: Balance[]; requests: Request[]; holidays: Holiday[]; teamLeave: TeamLeave[]; hr: HrItem[]; sample?: { id: number; name: string; photo: string | null }[];
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good Morning" : h < 17 ? "Good Afternoon" : "Good Evening"; };
const MONTH_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthFull = (m: string) => MONTH_FULL[Number(m.slice(5, 7)) - 1]!;
const TYPE_NAME: Record<string, string> = { EL: "Earned leave", SL: "Sick leave", CL: "Casual leave", WFH: "Work from home", CO: "Comp-off", RH: "Restricted holiday", LOP: "Loss of pay" };
/** the leave types shown in Leave Balance, in this order */
const SHOWN = ["EL", "SL", "WFH", "CO"];

const VALUES = [
  { icon: Scale, title: "Fair & Transparent", text: "Clear policies, open processes and decisions everyone can see." },
  { icon: Trophy, title: "Rewards & Recognition", text: "Rewards linked to performance, and great work celebrated." },
  { icon: Rocket, title: "Leadership & Growth", text: "Learning paths and career moves that help people grow." },
];

/** time since a clock time today, "6h 35m" */
function worked(hhmm: string, now: Date) {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  const mins = Math.max(0, now.getHours() * 60 + now.getMinutes() - (h * 60 + m));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
}

/** Dummy token balance until tokens are real */
const TOKENS = 500;

/** A small celebration coin: a gold token with a star and a few confetti sparks */
function TokenCoin({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <defs><linearGradient id="coin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFC83D" /><stop offset="1" stopColor="#FF7A00" /></linearGradient></defs>
      <circle cx="32" cy="34" r="22" fill="url(#coin)" /><circle cx="32" cy="34" r="17" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="2" />
      <path d="M32 24l3.1 6.3 6.9 1-5 4.9 1.2 6.9L32 39.8l-6.2 3.3 1.2-6.9-5-4.9 6.9-1z" fill="#fff" />
      <g strokeLinecap="round" strokeWidth="2.5"><path d="M8 14l4 3" stroke="#FF7A00" /><path d="M54 10l-3 4" stroke="#FFC83D" /><path d="M58 30l5-1" stroke="#fff" /><path d="M5 34l5 1" stroke="#FFC83D" /><path d="M14 6v4" stroke="#fff" /></g>
      <circle cx="50" cy="52" r="2" fill="#FF7A00" /><circle cx="12" cy="50" r="1.8" fill="#fff" /><circle cx="46" cy="6" r="1.6" fill="#FF7A00" />
    </svg>
  );
}

export default function MySpace() {
  const nav = useNavigate();
  const [cur, setCur] = useState(() => new Date().toISOString().slice(0, 7)); // the month on screen
  const year = Number(cur.slice(0, 4));
  const { d, loading, error, load } = useLoad<Home>(`${BASE}/home`, { year });
  const [now, setNow] = useState(() => new Date()); // the clock in the greeting
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15_000); return () => clearInterval(t); }, []);
  const [pick, setPick] = useState<string | null>(null); // a clicked date, waiting for "Apply leave"

  const me = myUserId();
  const canLeave = hasModuleAccess("hub_hrms_leave"), canGoals = hasModuleAccess("hub_taskly_goals");
  // HR (update on the HR pages): their notifications on the home page too
  const isHrView = hasModuleAccess("hub_hrms_documents", "update") || hasModuleAccess("hub_hrms_leave", "update");
  const stored = (() => { try { return JSON.parse(localStorage.getItem("authUserLD") || "{}").name ?? ""; } catch { return ""; } })();
  const name = d?.person.name ?? stored;
  const first = String(name).trim().split(/\s+/)[0] ?? "";
  const today = d?.today ?? new Date().toISOString().slice(0, 10);

  // what sits on each date of the calendar: holidays and the person's own leave
  const marks = useMemo(() => {
    const m = new Map<string, { holiday?: Holiday; leave?: Request }>();
    if (!d) return m;
    for (const h of d.holidays) m.set(h.date, { ...m.get(h.date), holiday: h });
    for (const r of d.requests) for (let x = r.from; x <= r.to; x = addDaysIso(x, 1)) if (weekdayOf(x) % 6 !== 0) m.set(x, { ...m.get(x), leave: r });
    return m;
  }, [d]);

  const cells = useMemo(() => {
    const first1 = `${cur}-01`, lead = (weekdayOf(first1) + 6) % 7;
    const last = Number(addDaysIso(`${shiftMonth(cur, 1)}-01`, -1).slice(8, 10));
    return [...Array.from({ length: lead }, () => null), ...Array.from({ length: last }, (_, i) => `${cur}-${String(i + 1).padStart(2, "0")}`)] as (string | null)[];
  }, [cur]);

  // team members on leave today or coming up
  const away = useMemo(() => (d?.teamLeave ?? []).filter((l) => l.to >= today).sort((a, b) => a.from.localeCompare(b.from) || a.name.localeCompare(b.name)), [d, today]);
  const comingUp = useMemo(() => [
    ...(d?.holidays ?? []).filter((h) => h.date >= today).map((h) => ({ date: h.date, label: h.name, sub: h.optional ? "Optional holiday" : "Company holiday", leave: false })),
    ...(d?.requests ?? []).filter((r) => r.to >= today && r.status === "APPROVED").map((r) => ({ date: r.from < today ? today : r.from, label: `Your ${r.type.toLowerCase()}`, sub: `Approved · ${r.days} ${r.days === 1 ? "day" : "days"}`, leave: true })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8), [d, today]);
  // HR Activity is one feed of company happenings: birthdays, work anniversaries and company events (samples fill it until real ones exist)
  const feed = useMemo(() => {
    const real = (d?.hr ?? []).map((h) => ({ key: `${h.kind}${h.userId}${h.date}`, kind: h.kind, userId: h.userId as number | null, photo: h.photo, title: h.name, sub: h.kind === "birthday" ? "Birthday" : `${h.years} ${h.years === 1 ? "year" : "years"} work anniversary`, date: h.date, sample: false }));
    const folks = d?.sample?.length ? d.sample : [{ id: 3, name: "Aarav Mehta", photo: null }, { id: 5, name: "Neha Rao", photo: null }, { id: 7, name: "Karthik S", photo: null }, { id: 8, name: "Priya Nair", photo: null }];
    const who = (i: number) => folks[i % folks.length]!;
    const fake = [
      { kind: "birthday", p: who(0), title: "", sub: "Birthday", n: 2 }, { kind: "event", p: null, title: "Year-end Townhall", sub: "Company event · Auditorium, 4:00 PM", n: 4 },
      { kind: "anniversary", p: who(1), title: "", sub: "3 years work anniversary", n: 6 }, { kind: "birthday", p: who(2), title: "", sub: "Birthday", n: 9 },
      { kind: "event", p: null, title: "Quarterly Team Outing", sub: "Company event · register by Thursday", n: 12 }, { kind: "anniversary", p: who(3), title: "", sub: "5 years work anniversary", n: 15 },
      { kind: "event", p: null, title: "Christmas Celebration", sub: "Company event · Office lounge", n: 22 },
    ].map((x, i) => ({ key: `s${i}`, kind: x.kind as "birthday" | "anniversary" | "event", userId: x.p ? x.p.id : null, photo: x.p ? x.p.photo : (null as string | null), title: x.p ? x.p.name : x.title, sub: x.sub, date: addDaysIso(today, x.n), sample: true }));
    return [...real, ...fake.slice(0, Math.max(0, 7 - real.length))].sort((a, b) => a.date.localeCompare(b.date));
  }, [d, today]);
  const crew = d?.sample?.length ? d.sample : [{ id: 11, name: "John Matthew", photo: null }, { id: 12, name: "Ravi Kumar", photo: null }, { id: 13, name: "Sneha Iyer", photo: null }, { id: 14, name: "Rahul Verma", photo: null }];
  const awayShown = away.length ? away : (["CL", "WFH", "SL", "EL"] as const).map((code, i) => {
    const p = crew[(i + 4) % crew.length]!;
    return { userId: p.id, name: p.name, photo: p.photo, code, from: addDaysIso(today, [0, 0, 2, 5][i]!), to: addDaysIso(today, [0, 1, 3, 9][i]!) };
  });
  const comingShown = comingUp.length >= 4 ? comingUp : [...comingUp, ...[
    { date: addDaysIso(today, 7), label: "Quarterly Team Outing", sub: "Company event", leave: false }, { date: addDaysIso(today, 12), label: "Performance review kickoff", sub: "Company event", leave: false },
    { date: addDaysIso(today, 19), label: "Year-end review window", sub: "Company event", leave: false }, { date: addDaysIso(today, 24), label: "Annual Day planning", sub: "Company event", leave: false },
  ].slice(0, 4 - comingUp.length)].sort((a, b) => a.date.localeCompare(b.date));
  const balances = SHOWN.map((c) => d?.balances.find((b) => b.code === c)).filter((b): b is Balance => !!b);

  if (loading && !d) return <div className="flex justify-center py-20"><Spinner /></div>;
  const card = "border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-900";
  const action = "inline-flex h-10 items-center bg-brand-500 px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-600 focus-ring";

  return (
    <div className="flex flex-col gap-5">
      {error && !d && <div className={`${card} flex items-center justify-between gap-3 p-5 text-sm text-rose-600`}>{error}<button type="button" onClick={load} className="bg-ink-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-500 focus-ring">Retry</button></div>}

      {/* ── big greeting on the left; the right half is the dark panel with the quick buttons and My Token ── */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col justify-center gap-2 py-1 pr-2">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-600">{now.toLocaleDateString("en-IN", { weekday: "long" })} · {now.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })} · {now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p>
          <h1 className="text-4xl font-extrabold uppercase leading-[1.08] tracking-tight text-ink-900 dark:text-white sm:text-4xl xl:text-[44px]">{greeting()}, <span className="text-brand-600">{first}</span></h1>
          {d && (d.person.designation || d.person.department) && <p className="mt-1 text-base font-semibold text-ink-800 dark:text-ink-100">{[d.person.designation, d.person.department].filter(Boolean).join(" · ")}</p>}
          {d?.person.reportsTo && <p className="text-sm text-ink-500">Reports to {d.person.reportsTo}</p>}
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-700 dark:text-ink-200">
            <i className={`h-2 w-2 rounded-full ${d?.checkIn ? "bg-emerald-500" : "bg-ink-300"}`} />
            {d?.checkIn ? (d.checkIn.at ? <>In <b>{d.checkIn.at}</b>{d.checkIn.place ? <> · {d.checkIn.place}</> : null} · worked <b>{worked(d.checkIn.at, now)}</b></> : <>Active today{d.checkIn.place ? <> · {d.checkIn.place}</> : null}</>) : "Not signed in yet today"}
          </p>
        </div>

        <div className="relative flex flex-col gap-4 overflow-hidden bg-ink-900 p-5 text-white">
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(255,106,31,0.35),transparent_55%),radial-gradient(circle_at_0%_100%,rgba(255,106,31,0.18),transparent_50%)]" />
          <img src="/Tapmind.ico" alt="" aria-hidden className="pointer-events-none absolute -bottom-10 -right-8 h-[260px] w-[260px] rotate-[-12deg] select-none opacity-20" />
          <img src="/Tapmind.ico" alt="" aria-hidden className="pointer-events-none absolute -left-10 -top-12 h-[150px] w-[150px] rotate-[14deg] select-none opacity-10" />
          <div className="relative flex flex-wrap justify-end gap-2">
            {canGoals && <button type="button" onClick={() => nav("/hub/taskly/goals?add=target")} className={action}>Add target</button>}
            {canGoals && <button type="button" onClick={() => nav("/hub/taskly/goals?add=goal")} className={action}>Add goal</button>}
            {canLeave && <button type="button" onClick={() => nav("/hub/hrms/leave")} className={action}>Apply leave</button>}
          </div>
          <div className="relative flex flex-1 items-center gap-5 bg-ink-800/90 p-5 ring-1 ring-white/10 backdrop-blur-sm max-sm:flex-col max-sm:items-start">
            <div className="relative shrink-0">
              <span aria-hidden className="absolute inset-0 -m-3 rounded-full bg-brand-500/25 blur-xl" />
              <TokenCoin size={88} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-400">My Tokens</p>
              <p className="mt-0.5 flex items-baseline gap-2"><span className="text-5xl font-extrabold leading-none tracking-tight">{TOKENS}</span><span className="text-sm font-medium text-white/60">tokens</span></p>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-3 text-xs">
                <span className="inline-flex items-center gap-1.5 bg-white/10 px-2.5 py-1 text-white/70"><IdCard size={12} className="text-brand-400" />ID <b className="text-white">{d?.person.employeeId || "—"}</b></span>
                <span className="inline-flex items-center gap-1.5 bg-white/10 px-2.5 py-1 text-white/70"><MapPin size={12} className="text-brand-400" />{d?.checkIn ? <b className="text-white">{[d.checkIn.at ?? "Active today", d.checkIn.place].filter(Boolean).join(" · ")}</b> : "Not signed in yet"}</span>
              </div>
            </div>
            <span className="relative shrink-0">
              <UserPhoto userId={me} name={name} photo={d?.photo} size={96} className="border-4 border-brand-500 max-sm:!h-20 max-sm:!w-20" />
              <span className={`absolute bottom-1 right-1 h-4 w-4 rounded-full border-2 border-ink-800 ${d?.checkIn ? "bg-emerald-500" : "bg-ink-400"}`} />
            </span>
          </div>
        </div>
      </section>

      {/* ── the three values ── */}
      <section className="grid overflow-hidden rounded-2xl border border-ink-200 bg-gradient-to-r from-orange-50 via-white to-white dark:border-white/10 dark:from-white/5 dark:via-transparent dark:to-transparent md:grid-cols-3">
        {VALUES.map((v) => (
          <div key={v.title} className="flex items-center gap-3 px-5 py-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-600 text-white shadow-sm"><v.icon size={19} /></span>
            <div className="min-w-0"><p className="text-sm font-semibold text-ink-900 dark:text-white">{v.title}</p><p className="text-xs text-ink-500">{v.text}</p></div>
          </div>
        ))}
      </section>

      {/* ── calendar (month) and HR activity ── */}
      {d && (
        <section className="grid items-stretch gap-4 lg:grid-cols-3">
          <div className={`${card} flex min-w-0 flex-col p-4 sm:p-5 lg:col-span-2`}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-ink-900 dark:text-white">{monthFull(cur)} {cur.slice(0, 4)}</h2>
              <div className="flex items-center gap-1">
                <button type="button" aria-label="Previous month" onClick={() => setCur(shiftMonth(cur, -1))} className="flex h-8 w-8 items-center justify-center text-ink-600 hover:bg-ink-100 focus-ring dark:text-ink-300 dark:hover:bg-white/10"><ChevronLeft size={16} /></button>
                <button type="button" onClick={() => setCur(today.slice(0, 7))} className="h-8 px-3 text-xs font-semibold text-ink-700 hover:bg-ink-100 focus-ring dark:text-ink-200 dark:hover:bg-white/10">Today</button>
                <button type="button" aria-label="Next month" onClick={() => setCur(shiftMonth(cur, 1))} className="flex h-8 w-8 items-center justify-center text-ink-600 hover:bg-ink-100 focus-ring dark:text-ink-300 dark:hover:bg-white/10"><ChevronRight size={16} /></button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {[...WEEKDAY.slice(1), WEEKDAY[0]!].map((w) => <div key={w} className="py-1 text-[10px] font-semibold uppercase tracking-wide text-ink-500">{w}</div>)}
              {cells.map((x, i) => {
                if (!x) return <div key={`b${i}`} />;
                const mk = marks.get(x), isToday = x === today, wk = weekdayOf(x) % 6 === 0;
                const can = canLeave && !wk && x >= today;
                return (
                  <button key={x} type="button" disabled={!can} onClick={() => setPick(x)} title={can ? "Apply leave on this day" : undefined}
                    className={`flex min-h-[60px] flex-col items-stretch gap-1 p-1.5 text-left transition-colors focus-ring ${wk ? "bg-ink-100/60 dark:bg-white/[0.04]" : "bg-ink-50 dark:bg-white/5"} ${can ? "hover:bg-brand-50 dark:hover:bg-brand-500/15" : "cursor-default"} ${isToday ? "ring-2 ring-ink-900 dark:ring-white" : ""}`}>
                    <span className={`flex h-6 w-6 items-center justify-center self-center rounded-full text-xs font-semibold tabular-nums ${isToday ? "bg-ink-900 text-white dark:bg-white dark:text-ink-900" : "text-ink-700 dark:text-ink-200"}`}>{Number(x.slice(8))}</span>
                    {mk?.holiday && <span className={`truncate px-1.5 py-0.5 text-[10px] font-semibold ${mk.holiday.optional ? "border border-brand-500 text-brand-700 dark:text-brand-400" : "bg-brand-500 text-white"}`} title={mk.holiday.name}>{mk.holiday.name}</span>}
                    {mk?.leave && <span className={`truncate px-1.5 py-0.5 text-[10px] font-semibold ${mk.leave.status === "APPROVED" ? "bg-ink-900 text-white dark:bg-white dark:text-ink-900" : "border border-dashed border-ink-500 text-ink-700 dark:text-ink-200"}`}>{mk.leave.status === "APPROVED" ? "Leave" : "Leave (waiting)"}</span>}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 bg-brand-500" />Holiday</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 border border-brand-500" />Optional holiday</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 bg-ink-900 dark:bg-white" />Your leave</span>
              {canLeave && <span>Click a date to apply leave</span>}
            </div>
          </div>

          <div className={`${card} flex min-w-0 flex-col p-5`}>
            <div className="mb-3 flex items-baseline justify-between"><h2 className="text-base font-bold text-ink-900 dark:text-white">HR Activity</h2>{feed.some((f) => f.sample) && <span className="text-[11px] text-ink-400">sample entries</span>}</div>
            {/* a live ticker: the entries move up slowly, pause on hover, and stand still (scrollable) for people who prefer less motion */}
            <style>{`@keyframes hrTicker{from{transform:translateY(0)}to{transform:translateY(-50%)}}.hr-ticker{animation:hrTicker var(--hr-dur,30s) linear infinite}.hr-ticker-wrap:hover .hr-ticker{animation-play-state:paused}@media (prefers-reduced-motion:reduce){.hr-ticker{animation:none}.hr-ticker-wrap{overflow-y:auto!important}}`}</style>
            <div className={`hr-ticker-wrap relative ${isHrView ? "h-[210px]" : "h-[430px]"} overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_6%,black_94%,transparent)]`}>
              <ul className="hr-ticker flex flex-col" style={{ ["--hr-dur" as string]: `${Math.max(feed.length, 4) * 4}s` }}>
                {[0, 1].flatMap((copy) => feed.map((f) => (
                  <li key={`${copy}${f.key}`} aria-hidden={copy === 1} className="flex items-center gap-3 pb-3.5">

                  {f.userId != null
                    ? <span className="relative shrink-0"><UserPhoto userId={f.userId} name={f.title} photo={f.photo} size={40} /><span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 text-white ring-2 ring-white dark:ring-ink-900">{f.kind === "birthday" ? <Cake size={11} /> : <PartyPopper size={11} />}</span></span>
                    : <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-ink-900 text-brand-400 dark:bg-white/10"><Megaphone size={18} /></span>}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink-900 dark:text-white">{f.title}</p>
                    <p className="truncate text-xs text-ink-500">{f.sub}</p>
                  </div>
                  {f.date === today ? <span className="shrink-0 bg-brand-500 px-2 py-0.5 text-[11px] font-bold text-white">Today</span> : <span className="shrink-0 text-xs font-semibold text-ink-700 dark:text-ink-200">{shortDay(f.date)}</span>}
                                  </li>
                )))}
              </ul>
            </div>
            {/* HR: their notifications in the lower half, moving the same way */}
            {isHrView && <div className="mt-3 border-t border-ink-100 pt-3 dark:border-white/10"><NotificationsPanel height={170} /></div>}
          </div>
        </section>
      )}

      {/* ── team on leave and leave balance ── */}
      {d && (
        <section className="grid items-stretch gap-4 lg:grid-cols-3">
          <div className={`${card} flex min-w-0 flex-col p-5`}>
            <h2 className="mb-3 text-base font-bold text-ink-900 dark:text-white">Team on leave</h2>
            {(
              <ul className="flex max-h-[240px] flex-col gap-3 overflow-y-auto pr-1">
                {awayShown.map((l, i) => (
                  <li key={`${l.userId}${l.from}${i}`} className="flex items-center gap-3">
                    <UserPhoto userId={l.userId} name={l.name} photo={l.photo} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink-900 dark:text-white">{l.name}</p>
                      <p className="text-xs text-ink-500">{TYPE_NAME[l.code] ?? l.code}</p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-ink-700 dark:text-ink-200">{l.from <= today ? "Today" : l.from === l.to ? day(l.from) : `${shortDay(l.from)} – ${shortDay(l.to)}`}{l.from <= today && l.to > today ? ` · till ${shortDay(l.to)}` : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className={`${card} flex min-w-0 flex-col p-5`}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="eyebrow">Leave balance</h2>
              {canLeave && <button type="button" onClick={() => nav("/hub/hrms/leave")} className="text-sm font-semibold text-brand-600 underline underline-offset-2 hover:text-brand-700">Apply</button>}
            </div>
            <ul className="flex flex-col gap-4">
              {balances.map((b, i) => {
                const left = b.balance ?? 0, pct = b.granted > 0 ? Math.max(0, Math.min(100, (left / b.granted) * 100)) : 0;
                return (
                  <li key={b.code}>
                    <div className="mb-1.5 flex items-baseline justify-between text-sm"><span className="text-ink-800 dark:text-ink-100">{b.name}</span><span className="text-ink-500"><b className="text-ink-900 dark:text-white">{b.balance == null ? "—" : fmt(left)}</b> of {fmt(b.granted)}</span></div>
                    <div className="h-1.5 bg-ink-100 dark:bg-white/10"><div className={`h-full ${i === 0 ? "bg-brand-500" : "bg-ink-900 dark:bg-white"}`} style={{ width: `${pct}%` }} /></div>
                  </li>
                );
              })}
              {!balances.length && <li className="text-sm text-ink-500">Your leave balance will show here once your leave types are set up.</li>}
            </ul>
          </div>

          <div className={`${card} flex min-w-0 flex-col p-5`}>
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-ink-900 dark:text-white"><CalendarDays size={16} className="text-brand-600" />Coming up</h2>
            {(
              <ul className="flex max-h-[240px] flex-col gap-3 overflow-y-auto pr-1">
                {comingShown.map((c, i) => (
                  <li key={i} className="flex items-center gap-3">
                    <span className={`flex w-12 shrink-0 flex-col items-center py-1.5 text-[10px] font-bold uppercase ${c.leave ? "bg-ink-900 text-white dark:bg-white dark:text-ink-900" : "bg-brand-500 text-white"}`}>{MON[Number(c.date.slice(5, 7)) - 1]}<b className="text-base leading-none">{Number(c.date.slice(8))}</b></span>
                    <div className="min-w-0"><p className="truncate text-sm font-semibold text-ink-900 dark:text-white">{c.label}</p><p className="text-xs text-ink-500">{c.sub} · {shortDay(c.date)}</p></div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <Modal isOpen={!!pick} onOpenChange={(o) => { if (!o) setPick(null); }}>
        <ModalContent>
          <ModalHeader>Apply leave?</ModalHeader>
          <ModalBody><p className="text-sm text-ink-700 dark:text-ink-200">Apply leave on <b>{pick ? `${WEEKDAY[weekdayOf(pick)]}, ${day(pick)}` : ""}</b>{pick && marks.get(pick)?.holiday ? ` (${marks.get(pick)!.holiday!.name})` : ""}?</p></ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={() => setPick(null)}>Cancel</Button>
            <Button color="primary" onPress={() => { const x = pick; setPick(null); if (x) nav(`/hub/hrms/leave?date=${x}`); }}>Apply leave</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
