/**
 * People Hub → HRMS → Attendance. Built from the Taskly daily worklog: a day with work logged is present, with the hours
 * logged; approved leave, holidays and weekends show as such; a past working day with nothing is absent until it is
 * regularized (the manager approves). Tabs: Attendance Info, Regularization, Team (managers / HR), Approvals.
 */
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { CalendarCheck2, Check, ChevronLeft, ChevronRight, Clock, Flame, Inbox, Timer, UserX, Users, X } from "lucide-react";
import {
  Button, Card, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem, Spinner, Switch, Tab, Tabs, Textarea,
} from "@/components/ui";
import { BASE, Empty, Header, Stat, StatusChip, WEEKDAY, day, fail, hours, monthLabel, ok, shiftMonth, todayIso, useLoad, weekdayOf } from "./common";

type DayStatus = "PRESENT" | "HALF_DAY" | "LEAVE" | "WFH" | "HOLIDAY" | "WEEKEND" | "ABSENT" | "REGULARIZED" | "FUTURE" | "NOT_JOINED";
interface Day { date: string; status: DayStatus; minutes: number; leave: string | null; holiday: string | null; regularization: { id: number; status: string } | null }
interface Summary { workingDays: number; present: number; leave: number; absent: number; regularized: number; holidays: number; minutes: number; overtimeMinutes: number; avgMinutes: number; pendingRegularizations: number }
interface Month { person: { userId: number; name: string; department: string }; month: string; dayMinutes: number; regularizeDays: number; days: Day[]; summary: Summary }
interface Reg { id: number; userId: number; name: string; date: string; kind: string; kindLabel: string; minutes: number | null; reason: string; status: string; approver: { name: string } | null; actedBy: string | null; note: string | null; appliedAt: string }
interface Mine extends Month { regularizations: Reg[]; kinds: Record<string, string>; hr: boolean }

const LOOK: Record<DayStatus, { label: string; cell: string; dot: string }> = {
  PRESENT: { label: "Present", cell: "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100", dot: "bg-emerald-500" },
  WFH: { label: "Work from home", cell: "bg-sky-50 text-sky-900 dark:bg-sky-500/10 dark:text-sky-100", dot: "bg-sky-500" },
  REGULARIZED: { label: "Regularized", cell: "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10", dot: "bg-emerald-700" },
  HALF_DAY: { label: "Half day leave", cell: "bg-violet-50 text-violet-900 dark:bg-violet-500/10", dot: "bg-violet-500" },
  LEAVE: { label: "Leave", cell: "bg-violet-50 text-violet-900 dark:bg-violet-500/10", dot: "bg-violet-500" },
  HOLIDAY: { label: "Holiday", cell: "bg-amber-50 text-amber-900 dark:bg-amber-500/10", dot: "bg-amber-500" },
  WEEKEND: { label: "Weekend", cell: "bg-ink-50 text-ink-400 dark:bg-white/[0.03]", dot: "bg-ink-300" },
  ABSENT: { label: "Absent (no worklog)", cell: "bg-rose-50 text-rose-900 dark:bg-rose-500/10", dot: "bg-rose-500" },
  FUTURE: { label: "Upcoming", cell: "text-ink-400", dot: "bg-ink-200" },
  NOT_JOINED: { label: "Before joining", cell: "text-ink-300", dot: "bg-ink-200" },
};

export default function AttendancePage() {
  const [params, setParams] = useSearchParams();
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const { d, loading, error, load } = useLoad<Mine>(`${BASE}/attendance/me`, { month });
  const { d: waiting, load: loadWaiting } = useLoad<Reg[]>(`${BASE}/attendance/approvals`);
  const [reg, setReg] = useState<string | null>(null);
  const tab = params.get("tab") ?? "info";
  const setTab = (t: string) => setParams((p) => { p.set("tab", t); return p; }, { replace: true });

  if (loading && !d) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!d) return <Card className="p-10 text-center text-sm text-rose-600">{error}</Card>;
  const s = d.summary;
  const reload = () => { load(); loadWaiting(); };

  return (
    <section className="flex flex-col gap-6">
      <Header title="Attendance" sub={<>From your Taskly daily worklog: a working day with work logged counts as present, with the hours you logged. A day of {hours(d.dayMinutes)} is standard; more is overtime. Missed a day? Regularize it.</>}>
        <MonthSwitch month={month} onChange={setMonth} />
      </Header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Present" value={fmt(s.present)} hint={`of ${s.workingDays} working days`} icon={CalendarCheck2} tone="emerald" />
        <Stat label="Leave" value={fmt(s.leave)} icon={Users} tone="ink" />
        <Stat label="Absent" value={s.absent} hint={s.pendingRegularizations ? `${s.pendingRegularizations} regularization pending` : "no worklog, not on leave"} icon={UserX} tone={s.absent ? "rose" : "ink"} />
        <Stat label="Avg hours / day" value={hours(s.avgMinutes)} hint={`${hours(s.minutes)} in total`} icon={Timer} />
        <Stat label="Overtime" value={hours(s.overtimeMinutes)} hint="beyond the standard day" icon={Flame} tone="amber" />
      </div>

      <Card className="p-0">
        <div className="px-5 pt-3">
          <Tabs aria-label="Attendance" selectedKey={tab} onSelectionChange={(k) => setTab(String(k))}>
            <Tab key="info" title="Attendance Info">
              <div className="flex flex-col gap-4 pb-5 pt-3">
                <Calendar days={d.days} dayMinutes={d.dayMinutes} onAbsent={(dt) => setReg(dt)} />
                <Legend />
              </div>
            </Tab>
            <Tab key="regularize" title="Regularization">
              <div className="pb-5 pt-3"><Regularizations mine={d} onNew={() => setReg("")} onChanged={reload} /></div>
            </Tab>
            <Tab key="team" title="Team"><div className="pb-5 pt-3"><TeamAttendance month={month} hr={d.hr} /></div></Tab>
            {(d.hr || (waiting?.length ?? 0) > 0) && (
              <Tab key="approvals" title={<span className="flex items-center gap-2">Approvals{(waiting?.length ?? 0) > 0 && <Chip size="sm" variant="flat" color="primary">{waiting!.length}</Chip>}</span>}>
                <div className="pb-5 pt-3"><RegApprovals hr={d.hr} onChanged={reload} /></div>
              </Tab>
            )}
          </Tabs>
        </div>
      </Card>
      <RegularizeModal open={reg !== null} date={reg || null} mine={d} onClose={() => setReg(null)} onDone={() => { setReg(null); reload(); setTab("regularize"); }} />
    </section>
  );
}
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function MonthSwitch({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <div className="flex items-center gap-1 border border-ink-200 dark:border-white/10">
      <Button isIconOnly size="sm" variant="light" aria-label="Previous month" onPress={() => onChange(shiftMonth(month, -1))}><ChevronLeft size={16} /></Button>
      <span className="w-24 text-center text-sm font-semibold">{monthLabel(month)}</span>
      <Button isIconOnly size="sm" variant="light" aria-label="Next month" isDisabled={month >= todayIso().slice(0, 7)} onPress={() => onChange(shiftMonth(month, 1))}><ChevronRight size={16} /></Button>
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-4 text-[11px] text-ink-500">
      {(["PRESENT", "WFH", "REGULARIZED", "LEAVE", "HOLIDAY", "ABSENT", "WEEKEND"] as DayStatus[]).map((k) => <span key={k} className="flex items-center gap-1.5"><span className={`h-2 w-2 ${LOOK[k].dot}`} />{LOOK[k].label}</span>)}
    </div>
  );
}

export function Calendar({ days, dayMinutes, onAbsent }: { days: Day[]; dayMinutes: number; onAbsent?: (date: string) => void }) {
  if (!days.length) return null;
  const lead = weekdayOf(days[0]!.date);
  return (
    <div className="grid grid-cols-7 gap-1">
      {WEEKDAY.map((w) => <div key={w} className="py-1 text-center text-[11px] font-semibold uppercase tracking-wide text-ink-400">{w}</div>)}
      {Array.from({ length: lead }, (_, i) => <div key={`x${i}`} />)}
      {days.map((x) => {
        const L = LOOK[x.status];
        const canReg = x.status === "ABSENT" && !x.regularization && onAbsent;
        const label = x.holiday ?? x.leave ?? (x.regularization?.status === "PENDING" ? "Regularization pending" : L.label);
        return (
          <button key={x.date} type="button" disabled={!canReg} onClick={() => canReg && onAbsent!(x.date)} title={label}
            className={`flex min-h-[74px] flex-col justify-between border border-transparent p-1.5 text-left ${L.cell} ${canReg ? "cursor-pointer hover:border-rose-400" : "cursor-default"} ${x.date === todayIso() ? "ring-1 ring-inset ring-ink-900 dark:ring-white" : ""}`}>
            <span className="flex items-center justify-between text-xs font-bold">{Number(x.date.slice(8))}<span className={`h-1.5 w-1.5 ${L.dot}`} /></span>
            <span className="truncate text-[10px] leading-tight">{x.status === "WEEKEND" || x.status === "FUTURE" ? "" : label}</span>
            {x.minutes > 0 && <span className={`text-[11px] font-semibold tabular-nums ${x.minutes > dayMinutes ? "text-amber-700" : ""}`}>{hours(x.minutes)}</span>}
            {canReg && <span className="text-[10px] font-semibold text-rose-700 underline">Regularize</span>}
          </button>
        );
      })}
    </div>
  );
}

function RegularizeModal({ open, date, mine, onClose, onDone }: { open: boolean; date: string | null; mine: Mine; onClose: () => void; onDone: () => void }) {
  const absent = mine.days.filter((x) => x.status === "ABSENT" && !x.regularization).map((x) => x.date);
  const [form, setForm] = useState({ date: "", kind: "FORGOT_TO_LOG", hours: "", reason: "" });
  const [busy, setBusy] = useState(false);
  const chosen = form.date || date || "";
  const submit = () => {
    setBusy(true);
    axios.post(`${BASE}/attendance/regularize`, { date: chosen, kind: form.kind, minutes: form.hours ? Math.round(Number(form.hours) * 60) : null, reason: form.reason.trim() })
      .then(() => { ok("Regularization sent", "Your manager will approve it."); setForm({ date: "", kind: "FORGOT_TO_LOG", hours: "", reason: "" }); onDone(); })
      .catch(fail("Could not send")).finally(() => setBusy(false));
  };
  return (
    <Modal isOpen={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <ModalContent>
        <ModalHeader>Regularize attendance</ModalHeader>
        <ModalBody>
          {date ? <p className="text-sm"><b>{day(date)}</b> <span className="text-ink-500">({WEEKDAY[weekdayOf(date)]}) — no worklog and no leave.</span></p> : absent.length ? (
            <Select label="Day" size="sm" selectedKeys={form.date ? [form.date] : []} onChange={(e) => setForm({ ...form, date: e.target.value })}>
              {absent.map((x) => <SelectItem key={x}>{`${day(x)} (${WEEKDAY[weekdayOf(x)]})`}</SelectItem>)}
            </Select>
          ) : <p className="text-sm text-ink-500">No absent days in {monthLabel(mine.month)}. Switch the month to pick an older day (last {mine.regularizeDays} days).</p>}
          <Select label="What happened" size="sm" selectedKeys={[form.kind]} onChange={(e) => e.target.value && setForm({ ...form, kind: e.target.value })}>
            {Object.entries(mine.kinds).map(([k, v]) => <SelectItem key={k}>{v}</SelectItem>)}
          </Select>
          <Input label="Hours worked (optional)" size="sm" type="number" step="0.5" min="0" max="24" value={form.hours} onValueChange={(v) => setForm({ ...form, hours: v })} />
          <Textarea label="Reason" size="sm" minRows={2} value={form.reason} onValueChange={(v) => setForm({ ...form, reason: v })} placeholder="e.g. Was at the client office, forgot to log" />
          <p className="text-[11px] text-ink-500">Days in the last {mine.regularizeDays} days can be regularized. Your manager approves it.</p>
        </ModalBody>
        <ModalFooter>
          <Button variant="bordered" onPress={onClose}>Cancel</Button>
          <Button color="primary" isDisabled={!chosen || form.reason.trim().length < 3} isLoading={busy} onPress={submit}>Send</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function RegTable({ rows, approve, onChanged }: { rows: Reg[]; approve?: boolean; onChanged: () => void }) {
  const [deciding, setDeciding] = useState<{ r: Reg; approve: boolean } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const cancel = (r: Reg) => axios.post(`${BASE}/attendance/regularize/${r.id}/cancel`).then(() => { ok("Cancelled"); onChanged(); }).catch(fail("Could not cancel"));
  const decide = () => {
    if (!deciding) return;
    setBusy(true);
    axios.post(`${BASE}/attendance/regularize/${deciding.r.id}/decide`, { approve: deciding.approve, note: note.trim() || null })
      .then(() => { ok(deciding.approve ? "Approved" : "Rejected"); setDeciding(null); setNote(""); onChanged(); }).catch(fail("Could not save")).finally(() => setBusy(false));
  };
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr>{[...(approve ? ["Employee"] : []), "Day", "What happened", "Hours", "Reason", "Status", ""].map((h, i) => <th key={i} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-ink-100 align-top dark:border-white/5">
                {approve && <td className="px-3 py-2.5 font-semibold">{r.name}</td>}
                <td className="px-3 py-2.5 tabular-nums">{day(r.date)}</td>
                <td className="px-3 py-2.5">{r.kindLabel}</td>
                <td className="px-3 py-2.5 tabular-nums">{r.minutes ? hours(r.minutes) : "—"}</td>
                <td className="max-w-[280px] px-3 py-2.5 text-ink-600 dark:text-ink-300">{r.reason}{r.note && <span className="mt-0.5 block text-xs text-ink-500">“{r.note}” — {r.actedBy}</span>}</td>
                <td className="px-3 py-2.5"><StatusChip s={r.status} />{r.status === "PENDING" && r.approver && <span className="mt-0.5 block text-[11px] text-ink-400">with {r.approver.name}</span>}</td>
                <td className="px-3 py-2.5 text-right">
                  {approve ? (
                    <div className="flex justify-end gap-1.5">
                      <Button size="sm" color="primary" startContent={<Check size={14} />} onPress={() => setDeciding({ r, approve: true })}>Approve</Button>
                      <Button size="sm" variant="bordered" startContent={<X size={14} />} onPress={() => setDeciding({ r, approve: false })}>Reject</Button>
                    </div>
                  ) : r.status === "PENDING" ? <Button size="sm" variant="light" onPress={() => cancel(r)}>Cancel</Button> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal isOpen={!!deciding} onOpenChange={(o) => { if (!o) setDeciding(null); }}>
        <ModalContent>
          <ModalHeader>{deciding?.approve ? "Approve regularization" : "Reject regularization"}</ModalHeader>
          <ModalBody>
            {deciding && <p className="text-sm"><b>{deciding.r.name}</b> · {day(deciding.r.date)} · {deciding.r.kindLabel}<br /><span className="text-ink-500">“{deciding.r.reason}”</span></p>}
            <Textarea label={deciding?.approve ? "Note (optional)" : "Why are you rejecting it?"} size="sm" minRows={2} value={note} onValueChange={setNote} />
          </ModalBody>
          <ModalFooter>
            <Button variant="bordered" onPress={() => setDeciding(null)}>Cancel</Button>
            <Button color={deciding?.approve ? "primary" : "danger"} isDisabled={!deciding?.approve && !note.trim()} isLoading={busy} onPress={decide}>{deciding?.approve ? "Approve" : "Reject"}</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}

function Regularizations({ mine, onNew, onChanged }: { mine: Mine; onNew: () => void; onChanged: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-500">A working day with no worklog and no leave shows as absent. If you worked that day, ask your manager to regularize it.</p>
        <Button color="primary" onPress={onNew}>Regularize a day</Button>
      </div>
      {mine.regularizations.length ? <RegTable rows={mine.regularizations} onChanged={onChanged} /> : <Empty icon={Clock} title="No regularization requests" />}
    </div>
  );
}

function RegApprovals({ hr, onChanged }: { hr: boolean; onChanged: () => void }) {
  const [all, setAll] = useState(false);
  const { d, loading, load } = useLoad<Reg[]>(`${BASE}/attendance/approvals`, { all: all ? 1 : 0 });
  return (
    <div className="flex flex-col gap-4">
      {hr && <Switch size="sm" isSelected={all} onValueChange={setAll}>Show every pending request (HR)</Switch>}
      {loading && !d ? <Spinner /> : d?.length ? <RegTable rows={d} approve onChanged={() => { load(); onChanged(); }} /> : <Empty icon={Inbox} title="Nothing waiting for you" />}
    </div>
  );
}

function TeamAttendance({ month, hr }: { month: string; hr: boolean }) {
  const { d, loading } = useLoad<{ dayMinutes: number; people: { userId: number; name: string; days: Day[]; summary: Summary }[] }>(`${BASE}/attendance/team`, { month });
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<{ userId: number; name: string; days: Day[] } | null>(null);
  const rows = useMemo(() => (d?.people ?? []).filter((p) => p.name.toLowerCase().includes(q.toLowerCase())), [d, q]);
  if (loading && !d) return <Spinner />;
  if (!d?.people.length) return <Empty icon={Users} title="No team" text="Managers see their team here (from the Access Management hierarchy); HR sees everyone." />;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-500">{hr ? "Everyone" : "Your team"} in {monthLabel(month)}: {d.people.length} people. Click a name for their calendar.</p>
        <Input size="sm" className="w-64" placeholder="Search name" value={q} onValueChange={setQ} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr>{["Employee", "Working days", "Present", "Leave", "Absent", "Hours", "Avg / day", "Overtime"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.userId} className="border-t border-ink-100 dark:border-white/5">
                <td className="px-3 py-2"><button type="button" className="font-semibold text-brand-700 hover:underline dark:text-brand-300" onClick={() => setOpen(p)}>{p.name}</button></td>
                <td className="px-3 py-2 tabular-nums">{p.summary.workingDays}</td>
                <td className="px-3 py-2 tabular-nums">{fmt(p.summary.present)}</td>
                <td className="px-3 py-2 tabular-nums">{fmt(p.summary.leave)}</td>
                <td className={`px-3 py-2 tabular-nums ${p.summary.absent ? "font-bold text-rose-600" : ""}`}>{p.summary.absent}</td>
                <td className="px-3 py-2 tabular-nums">{hours(p.summary.minutes)}</td>
                <td className="px-3 py-2 tabular-nums">{hours(p.summary.avgMinutes)}</td>
                <td className="px-3 py-2 tabular-nums">{hours(p.summary.overtimeMinutes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal isOpen={!!open} onOpenChange={(o) => { if (!o) setOpen(null); }} size="4xl" scrollBehavior="inside">
        <ModalContent>
          <ModalHeader>{open?.name} · {monthLabel(month)}</ModalHeader>
          <ModalBody className="pb-6">{open && <><Calendar days={open.days} dayMinutes={d.dayMinutes} /><Legend /></>}</ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}
