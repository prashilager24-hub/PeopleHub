/**
 * People Hub → Dashboard → HRMS Dashboard (real data). Everyone: my leave balance, attendance this month, my requests,
 * what is waiting for me, probation / exit status, upcoming holidays and the team on leave today.
 * HR: the company view too (headcount, on leave today, onboarding, documents to verify, probations due, exits, trend).
 */
import { Link } from "react-router-dom";
import {
  ArrowRight, BadgeCheck, CalendarCheck2, CalendarDays, DoorOpen, FileCheck2, Flame, Hourglass, Inbox, PartyPopper, Repeat2, ShieldCheck, Timer, UserCheck, UserPlus, Users, UserX, Umbrella,
} from "lucide-react";
import { Card, Chip, Spinner } from "@/components/ui";
import { DonutChart, TrendChart } from "@/peoplehub/blocks/charts";
import { BASE, Header, LEAVE_TONE, Stat, StatusChip, WEEKDAY, day, hours, shortDay, useLoad, weekdayOf } from "./common";

interface Balance { code: string; name: string; color: string; limited: boolean; granted: number; adjusted: number; availed: number; pending: number; balance: number | null }
interface Me {
  balances: Balance[]; month: { workingDays: number; present: number; leave: number; absent: number; minutes: number; overtimeMinutes: number; avgMinutes: number };
  holidays: { date: string; name: string; optional: boolean }[]; probation: { status: string; decisionDue: string | null; day: number } | null; exit: { status: string; lwd: string | null } | null;
  myPending: { leave: number; regularization: number; teamChange: number }; waiting: { leave: number; regularization: number; teamChange: number; exit: number };
  teamOnLeaveToday: { userId: number; name: string; code: string }[]; hasTeam: boolean;
}
interface Company {
  headcount: number; joinedThisMonth: number; onLeaveToday: number; leavePending: number; regularizationPending: number; docsToVerify: number; bgvOpen: number; onboarding: number; teamChanges: number;
  probations: { userId: number; name: string; day: number; status: string; decisionDue: string; windowEnd: string; overdue: boolean; dueSoon: boolean }[];
  exits: { id: number; name: string; type: string; reason: string; status: string; lwd: string }[];
  leaveByType: { code: string; days: number }[]; presentByDay: { date: string; people: number }[];
}

const n1 = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const Section = ({ title, link, children }: { title: string; link?: { to: string; label: string }; children: React.ReactNode }) => (
  <Card className="flex flex-col gap-4 p-5">
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">{title}</h2>
      {link && <Link to={link.to} className="flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">{link.label}<ArrowRight size={12} /></Link>}
    </div>
    {children}
  </Card>
);

export default function HrmsDashboard() {
  const { d, loading, error } = useLoad<{ hr: boolean; me: Me; company?: Company }>(`${BASE}/dashboard`);
  if (loading && !d) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!d) return <Card className="p-10 text-center text-sm text-rose-600">{error}</Card>;
  const me = d.me;
  const waiting = [
    { n: me.waiting.leave, label: "leave requests", to: "/hub/hrms/leave?tab=approvals", icon: Umbrella },
    { n: me.waiting.regularization, label: "attendance regularizations", to: "/hub/hrms/attendance?tab=approvals", icon: CalendarCheck2 },
    { n: me.waiting.teamChange, label: "team change requests", to: "/hub/hrms/team-change", icon: Repeat2 },
    { n: me.waiting.exit, label: "resignations", to: "/hub/hrms/exit?tab=requests", icon: DoorOpen },
  ].filter((w) => w.n > 0);
  const mine = [
    { n: me.myPending.leave, label: "leave request(s) pending", to: "/hub/hrms/leave?tab=pending" },
    { n: me.myPending.regularization, label: "regularization(s) pending", to: "/hub/hrms/attendance?tab=regularize" },
    { n: me.myPending.teamChange, label: "team change request pending", to: "/hub/hrms/team-change" },
  ].filter((w) => w.n > 0);

  return (
    <section className="flex flex-col gap-6">
      <Header eyebrow="Dashboard" title="HRMS Dashboard" sub={d.hr ? "Your own leave and attendance, what is waiting for you, and the company view for HR." : "Your leave, attendance and requests at a glance."} />

      {waiting.length > 0 && (
        <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 border-l-4 border-brand-500 p-4">
          <span className="flex items-center gap-2 text-sm font-bold"><Inbox size={16} className="text-brand-600" />Waiting for you</span>
          {waiting.map((w) => <Link key={w.label} to={w.to} className="flex items-center gap-1.5 text-sm hover:underline"><w.icon size={14} className="text-ink-400" /><b>{w.n}</b> {w.label}</Link>)}
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Present this month" value={n1(me.month.present)} hint={`of ${me.month.workingDays} working days so far`} icon={CalendarCheck2} tone="emerald" />
        <Stat label="Absent (no worklog)" value={me.month.absent} hint="regularize missed days" icon={UserX} tone={me.month.absent ? "rose" : "ink"} />
        <Stat label="Avg hours / day" value={hours(me.month.avgMinutes)} hint={`${hours(me.month.minutes)} this month`} icon={Timer} />
        <Stat label="Overtime this month" value={hours(me.month.overtimeMinutes)} icon={Flame} tone="amber" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Section title="My leave balance" link={{ to: "/hub/hrms/leave", label: "Apply for leave" }}>
          <ul className="flex flex-col gap-2.5">
            {me.balances.filter((b) => b.limited).map((b) => {
              const total = b.granted + b.adjusted;
              return (
                <li key={b.code}>
                  <div className="flex items-center justify-between text-sm"><span className="flex items-center gap-2"><span className={`h-2.5 w-2.5 ${LEAVE_TONE[b.color] ?? "bg-brand-500"}`} />{b.name}</span><b className="tabular-nums">{n1(b.balance ?? 0)} <span className="font-normal text-ink-400">/ {n1(total)}</span></b></div>
                  <div className="mt-1 h-1.5 bg-ink-100 dark:bg-white/10"><div className={`h-full ${LEAVE_TONE[b.color] ?? "bg-brand-500"}`} style={{ width: `${total ? Math.min(100, ((b.balance ?? 0) / total) * 100) : 0}%` }} /></div>
                </li>
              );
            })}
          </ul>
          {mine.length > 0 && <div className="flex flex-col gap-1 border-t border-ink-200 pt-3 text-sm dark:border-white/10">{mine.map((m) => <Link key={m.label} to={m.to} className="flex items-center gap-1.5 hover:underline"><Hourglass size={13} className="text-amber-600" /><b>{m.n}</b> {m.label}</Link>)}</div>}
        </Section>

        <Section title="Upcoming holidays">
          {me.holidays.length ? (
            <ul className="flex flex-col gap-2">{me.holidays.map((h) => (
              <li key={h.date} className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center bg-amber-50 text-amber-800 dark:bg-amber-500/10"><b className="text-sm leading-none">{Number(h.date.slice(8))}</b><span className="text-[10px] uppercase">{shortDay(h.date).split(" ")[1]}</span></span>
                <span className="text-sm"><b>{h.name}</b><span className="block text-xs text-ink-500">{WEEKDAY[weekdayOf(h.date)]}{h.optional ? " · restricted holiday" : ""}</span></span>
              </li>
            ))}</ul>
          ) : <p className="text-sm text-ink-500">No holidays in the next four months{d.hr ? " — add them in Leave → Leave Admin → Holidays." : "."}</p>}
        </Section>

        <Section title={me.hasTeam ? "Team on leave today" : "My status"}>
          {me.hasTeam && (me.teamOnLeaveToday.length ? <ul className="flex flex-wrap gap-2">{me.teamOnLeaveToday.map((p) => <li key={p.userId}><Chip size="sm" variant="flat">{p.name} · {p.code}</Chip></li>)}</ul> : <p className="flex items-center gap-2 text-sm text-ink-500"><Users size={14} />Everyone is in today.</p>)}
          <div className="flex flex-col gap-2 text-sm">
            {me.probation && <Link to="/hub/hrms/probation" className="flex items-center justify-between gap-2 border border-ink-200 p-3 hover:border-brand-400 dark:border-white/10"><span className="flex items-center gap-2"><UserCheck size={15} />Probation{me.probation.status === "ON_PROBATION" || me.probation.status === "EXTENDED" ? ` · day ${me.probation.day}` : ""}</span><StatusChip s={me.probation.status} /></Link>}
            {me.exit && <Link to="/hub/hrms/exit?tab=pending" className="flex items-center justify-between gap-2 border border-ink-200 p-3 hover:border-brand-400 dark:border-white/10"><span className="flex items-center gap-2"><DoorOpen size={15} />Resignation · last day {day(me.exit.lwd)}</span><StatusChip s={me.exit.status} /></Link>}
            {!me.probation && !me.exit && !me.hasTeam && <p className="flex items-center gap-2 text-ink-500"><PartyPopper size={14} />Nothing needs your attention.</p>}
          </div>
        </Section>
      </div>

      {d.hr && d.company && <CompanyView c={d.company} />}
    </section>
  );
}

function CompanyView({ c }: { c: Company }) {
  return (
    <>
      <div className="flex items-center gap-3 pt-2"><h2 className="text-lg font-extrabold">Company (HR)</h2><span className="h-px flex-1 bg-ink-200 dark:bg-white/10" /></div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Headcount" value={c.headcount} hint={`${c.joinedThisMonth} joined this month`} icon={Users} />
        <Stat label="On leave today" value={c.onLeaveToday} hint={`${c.leavePending} leave · ${c.regularizationPending} regularizations pending`} icon={Umbrella} tone="ink" />
        <Stat label="Onboarding" value={c.onboarding} hint={`${c.docsToVerify} documents to verify`} icon={UserPlus} tone="sky" />
        <Stat label="Background checks open" value={c.bgvOpen} hint={`${c.teamChanges} team changes pending`} icon={ShieldCheck} tone="amber" />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Section title="People at work (worklog), last 30 days" link={{ to: "/hub/hrms/reports", label: "Reports" }}>
          {c.presentByDay.length ? <TrendChart data={c.presentByDay.map((p) => ({ d: shortDay(p.date), people: p.people }))} x="d" series={[{ key: "people", label: "People who logged work" }]} height={240} /> : <p className="text-sm text-ink-500">No worklog in the last 30 days.</p>}
        </Section>
        <Section title={`Leave taken this year`}>
          {c.leaveByType.length ? <DonutChart data={c.leaveByType.map((l) => ({ name: l.code, value: l.days }))} center={n1(c.leaveByType.reduce((s, l) => s + l.days, 0))} centerLabel="days" />
            : <p className="text-sm text-ink-500">No approved leave this year yet.</p>}
        </Section>
        <Section title="Probation decisions" link={{ to: "/hub/hrms/probation", label: "Probation" }}>
          {c.probations.length ? (
            <ul className="divide-y divide-ink-100 text-sm dark:divide-white/5">{c.probations.slice(0, 8).map((p) => (
              <li key={p.userId} className="flex items-center justify-between gap-3 py-2"><span><b>{p.name}</b> <span className="text-ink-500">· day {p.day}</span></span>
                <span className="flex items-center gap-2 text-xs">decision {day(p.decisionDue)}{p.overdue ? <Chip size="sm" color="danger" variant="flat">overdue</Chip> : p.dueSoon ? <Chip size="sm" color="warning" variant="flat">soon</Chip> : null}</span></li>
            ))}</ul>
          ) : <p className="flex items-center gap-2 text-sm text-ink-500"><BadgeCheck size={14} />Nobody on probation.</p>}
        </Section>
        <Section title="Exits in progress" link={{ to: "/hub/hrms/exit?tab=requests", label: "Exit (F&F)" }}>
          {c.exits.length ? (
            <ul className="divide-y divide-ink-100 text-sm dark:divide-white/5">{c.exits.slice(0, 8).map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2"><span><b>{e.name}</b> <span className="text-ink-500">· {e.type === "VOLUNTARY" ? "Resignation" : e.reason}</span></span><span className="flex items-center gap-2 text-xs">last day {day(e.lwd)} <StatusChip s={e.status} /></span></li>
            ))}</ul>
          ) : <p className="flex items-center gap-2 text-sm text-ink-500"><FileCheck2 size={14} />No exits in progress.</p>}
        </Section>
      </div>
      <p className="flex items-center gap-1.5 text-[11px] text-ink-500"><CalendarDays size={12} />Attendance comes from the Taskly worklog; leave from HRMS leave requests.</p>
    </>
  );
}
