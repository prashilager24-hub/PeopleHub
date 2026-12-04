/**
 * People Hub → HRMS → Leave. Apply on a calendar (select dates → leave type → reason), Pending, History, Balance,
 * Team on Leave (managers), Approvals (accessor 1; HR sees all) and Leave Admin (HR: a person's ledger, apply on behalf,
 * leave transactions, leave types, holidays).
 */
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { CalendarDays, CalendarOff, Check, ChevronLeft, ChevronRight, Clock, Hourglass, Inbox, Plus, Trash2, Umbrella, Users, X } from "lucide-react";
import {
  Button, Card, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem, Spinner, Switch, Tab, Tabs, Textarea,
} from "@/components/ui";
import { BarsChart } from "@/peoplehub/blocks/charts";
import {
  BASE, Empty, Header, LEAVE_TONE, MON, PersonPicker, Stat, StatusChip, WEEKDAY, data, day, fail, monthLabel, ok, shiftMonth, shortDay, todayIso, useLoad, usePeople, weekdayOf,
} from "./common";

interface LeaveType { code: string; name: string; yearlyQuota: number | null; accrual: "MONTHLY" | "YEARLY" | "MANUAL" | "NONE"; isPaid: boolean; countsAsWorking: boolean; color: string; active: boolean }
interface Balance { code: string; name: string; color: string; limited: boolean; granted: number; adjusted: number; availed: number; pending: number; balance: number | null; byMonth: number[] }
interface Req { id: number; userId: number; name: string; code: string; typeName: string; from: string; to: string; session: string; days: number; reason: string; status: string; approver: { userId: number; name: string } | null; actedBy: string | null; actedAt: string | null; note: string | null; appliedAt: string; onBehalf: boolean }
interface Holiday { date: string; name: string; optional: boolean }
interface Ledger { person: { userId: number; name: string; department: string }; year: number; balances: Balance[]; requests: Req[]; adjustments: { id: number; code: string; days: number; note: string; by: string; at: string }[] }
interface Mine extends Ledger { types: LeaveType[]; holidays: Holiday[]; hr: boolean }

const SESSION: Record<string, string> = { FULL: "Full day", FIRST_HALF: "First half", SECOND_HALF: "Second half" };
const dateRange = (r: Req) => (r.from === r.to ? `${day(r.from)}${r.session !== "FULL" ? ` (${SESSION[r.session]})` : ""}` : `${day(r.from)} – ${day(r.to)}`);
const fmtDays = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export default function LeavePage() {
  const [params, setParams] = useSearchParams();
  const [year, setYear] = useState(new Date().getFullYear());
  const { d, loading, error, load } = useLoad<Mine>(`${BASE}/leave/me`, { year });
  const { d: waiting, load: loadWaiting } = useLoad<Req[]>(`${BASE}/leave/approvals`);
  const tab = params.get("tab") ?? "apply";
  const setTab = (t: string) => setParams((p) => { p.set("tab", t); return p; }, { replace: true });
  const reload = () => { load(); loadWaiting(); };

  if (loading && !d) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!d) return <Card className="p-10 text-center text-sm text-rose-600">{error}</Card>;
  const pending = d.requests.filter((r) => r.status === "PENDING");

  return (
    <section className="flex flex-col gap-6">
      <Header title="Leave" sub="Apply for leave on the calendar, see your balance and history. Requests go to your manager (accessor 1 in the hierarchy).">
        <Select aria-label="Leave year" size="sm" className="w-32" selectedKeys={[String(year)]} onChange={(e) => e.target.value && setYear(Number(e.target.value))}>
          {[year - 1, year, year + 1].filter((y, i, a) => a.indexOf(y) === i).sort().map((y) => <SelectItem key={String(y)}>{String(y)}</SelectItem>)}
        </Select>
      </Header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {d.balances.filter((b) => b.limited).slice(0, 4).map((b) => (
          <Stat key={b.code} label={b.name} value={fmtDays(b.balance ?? 0)} hint={`of ${fmtDays(b.granted + b.adjusted)} this year${b.pending ? ` · ${fmtDays(b.pending)} pending` : ""}`} icon={Umbrella} />
        ))}
      </div>

      <Card className="p-0">
        <div className="px-5 pt-3">
          <Tabs aria-label="Leave" selectedKey={tab} onSelectionChange={(k) => setTab(String(k))}>
            <Tab key="apply" title="Apply"><div className="pb-5 pt-3"><ApplyLeave mine={d} onDone={() => { reload(); setTab("pending"); }} /></div></Tab>
            <Tab key="pending" title={<span className="flex items-center gap-2">Pending{pending.length > 0 && <Chip size="sm" variant="flat" color="warning">{pending.length}</Chip>}</span>}>
              <div className="pb-5 pt-3">
                {pending.length ? <RequestList rows={pending} onChanged={reload} own /> : <Empty icon={Hourglass} title="Nothing pending" text="Leave you apply for waits here until your manager approves it." />}
              </div>
            </Tab>
            <Tab key="history" title="History"><div className="pb-5 pt-3">{d.requests.length ? <RequestList rows={d.requests} onChanged={reload} own /> : <Empty icon={CalendarDays} title={`No leave in ${year}`} />}</div></Tab>
            <Tab key="balance" title="Balance"><div className="pb-5 pt-3"><BalanceView balances={d.balances} adjustments={d.adjustments} year={year} /></div></Tab>
            <Tab key="team" title="Team on Leave"><div className="pb-5 pt-3"><TeamOnLeave /></div></Tab>
            {(d.hr || (waiting?.length ?? 0) > 0) && (
              <Tab key="approvals" title={<span className="flex items-center gap-2">Approvals{(waiting?.length ?? 0) > 0 && <Chip size="sm" variant="flat" color="primary">{waiting!.length}</Chip>}</span>}>
                <div className="pb-5 pt-3"><Approvals hr={d.hr} onChanged={reload} /></div>
              </Tab>
            )}
            {d.hr && <Tab key="admin" title="Leave Admin"><div className="pb-5 pt-3"><LeaveAdmin types={d.types} year={year} onChanged={reload} /></div></Tab>}
          </Tabs>
        </div>
      </Card>
    </section>
  );
}

// ── Apply: a calendar to select dates, then type, session and reason ──
function MonthGrid({ month, from, to, onPick, holidays, taken }: { month: string; from: string | null; to: string | null; onPick: (d: string) => void; holidays: Holiday[]; taken: Map<string, Req> }) {
  const first = `${month}-01`;
  const lead = weekdayOf(first);
  const len = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: len }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  const hol = new Map(holidays.map((h) => [h.date, h]));
  const today = todayIso();
  return (
    <div className="grid grid-cols-7 gap-1 text-center text-xs">
      {WEEKDAY.map((w) => <div key={w} className="py-1 font-semibold uppercase tracking-wide text-ink-400">{w}</div>)}
      {cells.map((c, i) => {
        if (!c) return <div key={`x${i}`} />;
        const wk = [0, 6].includes(weekdayOf(c));
        const h = hol.get(c);
        const t = taken.get(c);
        const inRange = from && (to ? c >= from && c <= to : c === from);
        const edge = c === from || c === to;
        return (
          <button key={c} type="button" onClick={() => onPick(c)} title={h ? h.name : t ? `${t.typeName} (${t.status.toLowerCase()})` : undefined}
            className={`relative flex h-11 flex-col items-center justify-center border text-sm transition-colors ${
              edge ? "border-brand-600 bg-brand-600 font-bold text-white" : inRange ? "border-brand-200 bg-brand-50 text-brand-800 dark:bg-brand-500/15 dark:text-brand-200"
                : t ? "border-transparent bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200" : h && !h.optional ? "border-transparent bg-amber-50 text-amber-800 dark:bg-amber-500/10"
                : wk ? "border-transparent bg-ink-50 text-ink-400 dark:bg-white/[0.03]" : "border-ink-100 hover:border-brand-400 dark:border-white/5"
            } ${c === today && !edge ? "ring-1 ring-inset ring-ink-900 dark:ring-white" : ""}`}>
            {Number(c.slice(8))}
            {(h || t) && <span className={`absolute bottom-1 h-1 w-1 ${t ? "bg-emerald-500" : h?.optional ? "bg-violet-500" : "bg-amber-500"} ${edge ? "bg-white" : ""}`} />}
          </button>
        );
      })}
    </div>
  );
}

function ApplyLeave({ mine, onDone, userId, onBehalfName }: { mine: { types: LeaveType[]; balances: Balance[]; holidays: Holiday[]; requests: Req[] }; onDone: () => void; userId?: number; onBehalfName?: string }) {
  // My Space sends a clicked calendar date as ?date=YYYY-MM-DD
  const [params] = useSearchParams();
  const pre = /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") ?? "") && !userId ? params.get("date") : null;
  const [month, setMonth] = useState((pre ?? todayIso()).slice(0, 7));
  const [from, setFrom] = useState<string | null>(pre);
  const [to, setTo] = useState<string | null>(null);
  const [code, setCode] = useState<string>(mine.types[0]?.code ?? "");
  const [session, setSession] = useState("FULL");
  const [reason, setReason] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [countErr, setCountErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [byYear, setByYear] = useState<Record<string, Holiday[]>>({});
  const end = to ?? from;
  const holidays = useMemo(() => Object.values(byYear).flat(), [byYear]);

  // holidays of the year on screen (loaded once per year)
  const y = month.slice(0, 4);
  useEffect(() => {
    if (byYear[y]) return;
    axios.get(`${BASE}/leave/holidays`, { params: { year: y } }).then((r) => setByYear((h) => ({ ...h, [y]: data<Holiday[]>(r) }))).catch(() => undefined);
  }, [y]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setCount(null); setCountErr("");
    if (!from || !end) return;
    axios.post(`${BASE}/leave/count`, { from, to: end, session: from === end ? session : "FULL" }).then((r) => setCount(data<{ days: number }>(r).days)).catch((e) => setCountErr(e?.response?.data?.message ?? "Check the dates"));
  }, [from, end, session]);

  const taken = useMemo(() => {
    const m = new Map<string, Req>();
    for (const r of mine.requests.filter((x) => ["PENDING", "APPROVED"].includes(x.status))) for (let dt = r.from; dt <= r.to; dt = shiftDay(dt)) m.set(dt, r);
    return m;
  }, [mine.requests]);
  const pick = (c: string) => {
    if (!from || (from && to) || c < from) { setFrom(c); setTo(null); setSession("FULL"); return; }
    setTo(c === from ? null : c);
  };
  const bal = mine.balances.find((b) => b.code === code);
  const t = mine.types.find((x) => x.code === code);
  const short = !!(bal?.limited && count != null && bal.balance != null && bal.balance < count);
  const submit = () => {
    if (!from || !end) return;
    setBusy(true);
    axios.post(`${BASE}/leave`, { userId, code, from, to: end, session: from === end ? session : "FULL", reason: reason.trim() })
      .then((r) => {
        const x = data<{ approver: { name: string } | null; status: string }>(r);
        ok(userId ? `Leave added for ${onBehalfName}` : "Leave applied", userId ? "It is approved and they are told." : x.approver ? `It is with ${x.approver.name} for approval.` : "It is with HR for approval.");
        setFrom(null); setTo(null); setReason(""); onDone();
      })
      .catch(fail("Could not apply")).finally(() => setBusy(false));
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold text-ink-900 dark:text-white">1. Select dates <span className="font-normal text-ink-500">— click the first day, then the last</span></p>
          <div className="flex items-center gap-1">
            <Button isIconOnly size="sm" variant="light" aria-label="Previous month" onPress={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} /></Button>
            <span className="w-24 text-center text-sm font-semibold">{monthLabel(month)}</span>
            <Button isIconOnly size="sm" variant="light" aria-label="Next month" onPress={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} /></Button>
          </div>
        </div>
        <MonthGrid month={month} from={from} to={to} onPick={pick} holidays={holidays} taken={taken} />
        <div className="flex flex-wrap gap-4 text-[11px] text-ink-500">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-brand-600" />Selected</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-emerald-500" />Your leave</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-amber-500" />Holiday</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-violet-500" />Restricted holiday</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-ink-300" />Weekend (not counted)</span>
        </div>
        {holidays.filter((h) => h.date.startsWith(month)).length > 0 && (
          <p className="text-xs text-ink-500">Holidays this month: {holidays.filter((h) => h.date.startsWith(month)).map((h) => `${shortDay(h.date)} ${h.name}${h.optional ? " (restricted)" : ""}`).join(" · ")}</p>
        )}
      </div>

      <div className="flex flex-col gap-4 border border-ink-200 p-5 dark:border-white/10">
        <div>
          <p className="eyebrow">{onBehalfName ? `Apply on behalf of ${onBehalfName}` : "Your request"}</p>
          <p className="mt-1 text-lg font-bold text-ink-900 dark:text-white">{from ? (end && end !== from ? `${day(from)} – ${day(end)}` : day(from)) : "Pick dates on the calendar"}</p>
          {count != null && <p className="text-sm text-ink-500">{fmtDays(count)} working day{count === 1 ? "" : "s"}</p>}
          {countErr && <p className="text-sm text-rose-600">{countErr}</p>}
        </div>
        <Select label="2. Leave type" size="sm" selectedKeys={code ? [code] : []} onChange={(e) => e.target.value && setCode(e.target.value)}>
          {mine.types.map((x) => {
            const b = mine.balances.find((y) => y.code === x.code);
            return <SelectItem key={x.code} textValue={x.name}>{x.name}<span className="text-ink-400"> · {b?.limited ? `${fmtDays(b.balance ?? 0)} left` : "no limit"}</span></SelectItem>;
          })}
        </Select>
        {from && end === from && (
          <Select label="Session" size="sm" selectedKeys={[session]} onChange={(e) => e.target.value && setSession(e.target.value)}>
            {Object.entries(SESSION).map(([k, v]) => <SelectItem key={k}>{v}</SelectItem>)}
          </Select>
        )}
        <Textarea label="3. Reason" size="sm" minRows={2} value={reason} onValueChange={setReason} placeholder="e.g. Family function" />
        {t && !t.isPaid && <p className="text-xs text-amber-700">Loss of Pay is unpaid leave.</p>}
        {short && <p className="text-xs text-rose-600">Only {fmtDays(bal!.balance!)} day(s) of {t?.name} left. Pick fewer days, or Loss of Pay for the rest.</p>}
        <Button color="primary" size="lg" isDisabled={!from || count == null || reason.trim().length < 3 || short} isLoading={busy} onPress={submit}>{onBehalfName ? "Add leave" : "Apply for leave"}</Button>
      </div>
    </div>
  );
}
const shiftDay = (s: string) => { const [y, m, d] = s.split("-").map(Number); const x = new Date(y!, m! - 1, d! + 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };

function RequestList({ rows, onChanged, own, approve }: { rows: Req[]; onChanged: () => void; own?: boolean; approve?: boolean }) {
  const [deciding, setDeciding] = useState<{ r: Req; approve: boolean } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const cancel = (r: Req) => axios.post(`${BASE}/leave/${r.id}/cancel`).then(() => { ok("Leave cancelled"); onChanged(); }).catch(fail("Could not cancel"));
  const decide = () => {
    if (!deciding) return;
    setBusy(true);
    axios.post(`${BASE}/leave/${deciding.r.id}/decide`, { approve: deciding.approve, note: note.trim() || null })
      .then(() => { ok(deciding.approve ? "Leave approved" : "Leave rejected"); setDeciding(null); setNote(""); onChanged(); }).catch(fail("Could not save")).finally(() => setBusy(false));
  };
  const today = todayIso();
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800">
            <tr>{[...(approve ? ["Employee"] : []), "Type", "Dates", "Days", "Reason", "Status", ""].map((h, i) => <th key={i} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-ink-100 align-top dark:border-white/5">
                {approve && <td className="px-3 py-2.5 font-semibold text-ink-900 dark:text-white">{r.name}</td>}
                <td className="px-3 py-2.5">{r.typeName}{r.onBehalf && <span className="block text-[11px] text-ink-400">added by HR</span>}</td>
                <td className="px-3 py-2.5 tabular-nums">{dateRange(r)}</td>
                <td className="px-3 py-2.5 tabular-nums">{fmtDays(r.days)}</td>
                <td className="max-w-[280px] px-3 py-2.5 text-ink-600 dark:text-ink-300">{r.reason}{r.note && <span className="mt-0.5 block text-xs text-ink-500">“{r.note}” — {r.actedBy}</span>}</td>
                <td className="px-3 py-2.5"><StatusChip s={r.status} />{r.status === "PENDING" && r.approver && <span className="mt-0.5 block text-[11px] text-ink-400">with {r.approver.name}</span>}</td>
                <td className="px-3 py-2.5 text-right">
                  {approve ? (
                    <div className="flex justify-end gap-1.5">
                      <Button size="sm" color="primary" startContent={<Check size={14} />} onPress={() => setDeciding({ r, approve: true })}>Approve</Button>
                      <Button size="sm" variant="bordered" startContent={<X size={14} />} onPress={() => setDeciding({ r, approve: false })}>Reject</Button>
                    </div>
                  ) : own && (r.status === "PENDING" || (r.status === "APPROVED" && r.from > today)) ? (
                    <Button size="sm" variant="light" onPress={() => cancel(r)}>Cancel</Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal isOpen={!!deciding} onOpenChange={(o) => { if (!o) setDeciding(null); }}>
        <ModalContent>
          <ModalHeader>{deciding?.approve ? "Approve leave" : "Reject leave"}</ModalHeader>
          <ModalBody>
            {deciding && <p className="text-sm text-ink-600 dark:text-ink-300"><b>{deciding.r.name}</b> · {deciding.r.typeName} · {dateRange(deciding.r)} ({fmtDays(deciding.r.days)} day(s))<br /><span className="text-ink-500">“{deciding.r.reason}”</span></p>}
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

function BalanceView({ balances, adjustments, year }: { balances: Balance[]; adjustments: Ledger["adjustments"]; year: number }) {
  const [sel, setSel] = useState(balances[0]?.code ?? "");
  const b = balances.find((x) => x.code === sel) ?? balances[0];
  if (!b) return null;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        {balances.map((x) => (
          <button key={x.code} type="button" onClick={() => setSel(x.code)}
            className={`flex items-center gap-2 border px-3 py-2 text-left text-sm ${x.code === b.code ? "border-brand-500 bg-brand-50 font-bold dark:bg-brand-500/15" : "border-ink-200 hover:border-ink-400 dark:border-white/10"}`}>
            <span className={`h-2.5 w-2.5 ${LEAVE_TONE[x.color] ?? "bg-brand-500"}`} />{x.name}
            <span className="tabular-nums text-ink-500">{x.limited ? fmtDays(x.balance ?? 0) : "∞"}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="border border-ink-200 dark:border-white/10">
          <div className="border-b border-ink-200 p-4 text-center dark:border-white/10">
            <p className="eyebrow">Balance</p>
            <p className="mt-1 text-4xl font-extrabold tabular-nums text-ink-900 dark:text-white">{b.limited ? fmtDays(b.balance ?? 0) : "No limit"}</p>
          </div>
          <dl className="divide-y divide-ink-100 text-sm dark:divide-white/5">
            {[["Granted (+)", b.granted], ["HR transactions (±)", b.adjusted], ["Availed (−)", b.availed], ["Pending (−)", b.pending]].map(([k, v]) => (
              <div key={String(k)} className="flex justify-between px-4 py-2"><dt className="text-ink-500">{k}</dt><dd className="font-semibold tabular-nums">{fmtDays(Number(v))}</dd></div>
            ))}
          </dl>
        </div>
        <div>
          <p className="mb-2 text-sm font-bold text-ink-900 dark:text-white">{b.name} taken in {year}, by month</p>
          <BarsChart data={MON.map((m, i) => ({ m, days: b.byMonth[i] ?? 0 }))} x="m" series={[{ key: "days", label: "Days" }]} height={220} />
        </div>
      </div>
      {adjustments.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-bold text-ink-900 dark:text-white">Leave transactions by HR</p>
          <ul className="divide-y divide-ink-100 border border-ink-200 text-sm dark:divide-white/5 dark:border-white/10">
            {adjustments.map((a) => <li key={a.id} className="flex flex-wrap justify-between gap-2 px-3 py-2"><span><b className="tabular-nums">{a.days > 0 ? "+" : ""}{fmtDays(a.days)}</b> {a.code} · {a.note}</span><span className="text-xs text-ink-500">{a.by} · {day(a.at.slice(0, 10))}</span></li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── Team on leave: a month grid, one row per person who has leave ──
function TeamOnLeave() {
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const from = `${month}-01`, to = `${month}-${String(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()).padStart(2, "0")}`;
  const { d, loading } = useLoad<{ requests: Req[]; worklog: { userId: number; name: string; date: string; half: boolean }[]; holidays: Holiday[]; size: number | null }>(`${BASE}/leave/team`, { from, to });
  const days = useMemo(() => { const out: string[] = []; for (let x = from; x <= to; x = shiftDay(x)) out.push(x); return out; }, [from, to]);
  const people = useMemo(() => {
    const m = new Map<number, { name: string; cells: Map<string, { label: string; pending: boolean; half: boolean }> }>();
    for (const r of d?.requests ?? []) {
      const p = m.get(r.userId) ?? { name: r.name, cells: new Map() };
      for (let x = r.from; x <= r.to; x = shiftDay(x)) p.cells.set(x, { label: r.code, pending: r.status === "PENDING", half: r.session !== "FULL" });
      m.set(r.userId, p);
    }
    for (const w of d?.worklog ?? []) {
      const p = m.get(w.userId) ?? { name: w.name, cells: new Map() };
      if (!p.cells.has(w.date)) p.cells.set(w.date, { label: w.half ? "½" : "L", pending: false, half: w.half });
      m.set(w.userId, p);
    }
    return [...m.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name));
  }, [d]);
  const hol = new Set((d?.holidays ?? []).filter((h) => !h.optional).map((h) => h.date));
  const today = todayIso();
  const todays = people.filter(([, p]) => p.cells.has(today));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-500">{d?.size === 0 ? "You have no team in the hierarchy." : <>Who in your team is away. <b className="text-ink-900 dark:text-white">{todays.length}</b> on leave today{todays.length ? `: ${todays.map(([, p]) => p.name).join(", ")}` : ""}.</>}</p>
        <div className="flex items-center gap-1">
          <Button isIconOnly size="sm" variant="light" aria-label="Previous month" onPress={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} /></Button>
          <span className="w-24 text-center text-sm font-semibold">{monthLabel(month)}</span>
          <Button isIconOnly size="sm" variant="light" aria-label="Next month" onPress={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} /></Button>
        </div>
      </div>
      {loading && !d ? <Spinner /> : people.length === 0 ? <Empty icon={Users} title={`Nobody on leave in ${monthLabel(month)}`} /> : (
        <div className="overflow-x-auto border border-ink-200 dark:border-white/10">
          <table className="text-xs">
            <thead>
              <tr className="bg-ink-50 dark:bg-ink-800">
                <th className="sticky left-0 z-10 min-w-[180px] bg-ink-50 px-3 py-2 text-left font-semibold dark:bg-ink-800">Employee</th>
                {days.map((x) => <th key={x} className={`w-8 min-w-8 px-0 py-2 text-center font-semibold ${[0, 6].includes(weekdayOf(x)) || hol.has(x) ? "text-ink-300" : ""} ${x === today ? "text-brand-600" : ""}`}>{Number(x.slice(8))}<span className="block text-[9px] font-normal">{WEEKDAY[weekdayOf(x)]![0]}</span></th>)}
              </tr>
            </thead>
            <tbody>
              {people.map(([id, p]) => (
                <tr key={id} className="border-t border-ink-100 dark:border-white/5">
                  <td className="sticky left-0 z-10 bg-white px-3 py-1.5 font-semibold text-ink-800 dark:bg-ink-900 dark:text-ink-100">{p.name}</td>
                  {days.map((x) => {
                    const c = p.cells.get(x);
                    const off = [0, 6].includes(weekdayOf(x)) || hol.has(x);
                    return <td key={x} className={`h-8 p-0.5 text-center ${off ? "bg-ink-50 dark:bg-white/[0.03]" : ""}`}>
                      {c && !off && <span title={c.pending ? "Pending" : undefined} className={`flex h-full w-full items-center justify-center text-[10px] font-bold ${c.pending ? "border border-dashed border-amber-500 text-amber-700" : "bg-emerald-500 text-white"}`}>{c.half ? "½" : c.label}</span>}
                    </td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[11px] text-ink-500">Green = approved, dashed = waiting for approval, L / ½ = leave marked in the Taskly worklog.</p>
    </div>
  );
}

function Approvals({ hr, onChanged }: { hr: boolean; onChanged: () => void }) {
  const [all, setAll] = useState(false);
  const { d, loading, load } = useLoad<Req[]>(`${BASE}/leave/approvals`, { all: all ? 1 : 0 });
  return (
    <div className="flex flex-col gap-4">
      {hr && <Switch size="sm" isSelected={all} onValueChange={setAll}>Show every pending request (HR)</Switch>}
      {loading && !d ? <Spinner /> : d?.length ? <RequestList rows={d} approve onChanged={() => { load(); onChanged(); }} /> : <Empty icon={Inbox} title="No leave waiting for you" />}
    </div>
  );
}

// ── HR ──
function LeaveAdmin({ types, year, onChanged }: { types: LeaveType[]; year: number; onChanged: () => void }) {
  const [sec, setSec] = useState("person");
  return (
    <div className="flex flex-col gap-4">
      <Tabs aria-label="Leave admin" size="sm" variant="bordered" selectedKey={sec} onSelectionChange={(k) => setSec(String(k))}>
        <Tab key="person" title="Employee leave" />
        <Tab key="types" title="Leave types" />
        <Tab key="holidays" title="Holidays" />
      </Tabs>
      {sec === "person" && <PersonLedger types={types} year={year} onChanged={onChanged} />}
      {sec === "types" && <TypesEditor onChanged={onChanged} />}
      {sec === "holidays" && <HolidaysEditor year={year} />}
    </div>
  );
}

function PersonLedger({ types, year, onChanged }: { types: LeaveType[]; year: number; onChanged: () => void }) {
  const people = usePeople(true);
  const [userId, setUserId] = useState<number | null>(null);
  const { d, load } = useLoad<Ledger>(userId ? `${BASE}/leave/person/${userId}` : null, { year });
  const [adj, setAdj] = useState({ code: types.find((t) => t.code === "CO")?.code ?? types[0]?.code ?? "", days: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [behalf, setBehalf] = useState(false);
  const post = () => {
    if (!userId) return;
    setBusy(true);
    axios.post(`${BASE}/leave/adjust`, { userId, code: adj.code, year, days: Number(adj.days), note: adj.note.trim() })
      .then(() => { ok("Leave transaction posted"); setAdj({ ...adj, days: "", note: "" }); load(); onChanged(); }).catch(fail("Could not post")).finally(() => setBusy(false));
  };
  return (
    <div className="flex flex-col gap-5">
      <PersonPicker people={people} value={userId} onChange={setUserId} className="max-w-md" label="Search employee" />
      {!userId ? <Empty icon={Users} title="Pick an employee" text="See their balances and leave, post a leave transaction (comp-off, extra days, deductions) or apply on their behalf." /> : !d ? <Spinner /> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {d.balances.map((b) => (
              <div key={b.code} className="border border-ink-200 p-3 dark:border-white/10">
                <p className="truncate text-xs text-ink-500">{b.name}</p>
                <p className="text-xl font-extrabold tabular-nums">{b.limited ? fmtDays(b.balance ?? 0) : "∞"}</p>
                <p className="text-[11px] text-ink-400">+{fmtDays(b.granted)} ±{fmtDays(b.adjusted)} −{fmtDays(b.availed)}{b.pending ? ` (${fmtDays(b.pending)} pending)` : ""}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <div className="flex flex-col gap-3 border border-ink-200 p-4 dark:border-white/10">
              <p className="text-sm font-bold">Post leave transaction</p>
              <div className="grid grid-cols-2 gap-3">
                <Select label="Leave type" size="sm" selectedKeys={adj.code ? [adj.code] : []} onChange={(e) => e.target.value && setAdj({ ...adj, code: e.target.value })}>
                  {types.filter((t) => t.accrual !== "NONE").map((t) => <SelectItem key={t.code}>{t.name}</SelectItem>)}
                </Select>
                <Input label="Days (minus to deduct)" size="sm" type="number" step="0.5" value={adj.days} onValueChange={(v) => setAdj({ ...adj, days: v })} />
              </div>
              <Input label="Note" size="sm" value={adj.note} onValueChange={(v) => setAdj({ ...adj, note: v })} placeholder="e.g. Comp-off for working on 12 Oct" />
              <Button color="primary" className="self-start" isDisabled={!adj.days || Number(adj.days) === 0 || adj.note.trim().length < 3} isLoading={busy} onPress={post}>Post for {year}</Button>
            </div>
            <div className="flex flex-col gap-3 border border-ink-200 p-4 dark:border-white/10">
              <p className="text-sm font-bold">Apply on behalf</p>
              <p className="text-sm text-ink-500">Adds approved leave for {d.person.name} (for example when they could not apply themselves).</p>
              <Button variant="bordered" className="self-start" startContent={<Plus size={15} />} onPress={() => setBehalf(true)}>Apply on behalf</Button>
            </div>
          </div>
          {d.requests.length > 0 ? <RequestList rows={d.requests} onChanged={() => { load(); onChanged(); }} /> : <p className="text-sm text-ink-500">No leave in {year}.</p>}
          <Modal isOpen={behalf} onOpenChange={setBehalf} size="5xl" scrollBehavior="inside">
            <ModalContent>
              <ModalHeader>Apply on behalf of {d.person.name}</ModalHeader>
              <ModalBody className="pb-6">
                <ApplyLeave mine={{ types, balances: d.balances, holidays: [], requests: d.requests }} userId={userId} onBehalfName={d.person.name} onDone={() => { setBehalf(false); load(); onChanged(); }} />
              </ModalBody>
            </ModalContent>
          </Modal>
        </>
      )}
    </div>
  );
}

function TypesEditor({ onChanged }: { onChanged: () => void }) {
  const { d, setD } = useLoad<LeaveType[]>(`${BASE}/leave/types`, { all: 1 });
  const [edit, setEdit] = useState<LeaveType | null>(null);
  const [busy, setBusy] = useState(false);
  const save = () => {
    if (!edit) return;
    setBusy(true);
    axios.put(`${BASE}/leave/types`, edit).then((r) => { setD(data(r)); setEdit(null); ok("Leave type saved"); onChanged(); }).catch(fail("Could not save")).finally(() => setBusy(false));
  };
  const ACCRUAL: Record<string, string> = { MONTHLY: "Monthly (quota ÷ 12 each month)", YEARLY: "Yearly (all on 1 Jan)", MANUAL: "Only what HR grants", NONE: "No limit" };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-between gap-3"><p className="text-sm text-ink-500">The leave year is January to December. New joiners get a share from their joining month.</p>
        <Button size="sm" variant="bordered" startContent={<Plus size={14} />} onPress={() => setEdit({ code: "", name: "", yearlyQuota: 0, accrual: "YEARLY", isPaid: true, countsAsWorking: false, color: "brand", active: true })}>Add leave type</Button></div>
      <table className="w-full text-sm">
        <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr>{["Code", "Name", "Per year", "How it is granted", "Paid", "Active", ""].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody>
          {(d ?? []).map((t) => (
            <tr key={t.code} className="border-t border-ink-100 dark:border-white/5">
              <td className="px-3 py-2 font-bold"><span className={`mr-2 inline-block h-2.5 w-2.5 ${LEAVE_TONE[t.color] ?? "bg-brand-500"}`} />{t.code}</td>
              <td className="px-3 py-2">{t.name}{t.countsAsWorking && <span className="ml-1 text-xs text-ink-400">(counts as present)</span>}</td>
              <td className="px-3 py-2 tabular-nums">{t.yearlyQuota ?? "—"}</td>
              <td className="px-3 py-2 text-ink-600">{ACCRUAL[t.accrual]}</td>
              <td className="px-3 py-2">{t.isPaid ? "Yes" : "No"}</td>
              <td className="px-3 py-2">{t.active ? "Yes" : "No"}</td>
              <td className="px-3 py-2 text-right"><Button size="sm" variant="light" onPress={() => setEdit({ ...t })}>Edit</Button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <Modal isOpen={!!edit} onOpenChange={(o) => { if (!o) setEdit(null); }}>
        <ModalContent>
          <ModalHeader>{edit && d?.some((x) => x.code === edit.code) ? `Edit ${edit.name}` : "New leave type"}</ModalHeader>
          {edit && (
            <ModalBody>
              <div className="grid grid-cols-[110px_1fr] gap-3">
                <Input label="Code" size="sm" value={edit.code} isDisabled={d?.some((x) => x.code === edit.code)} onValueChange={(v) => setEdit({ ...edit, code: v.toUpperCase() })} />
                <Input label="Name" size="sm" value={edit.name} onValueChange={(v) => setEdit({ ...edit, name: v })} />
              </div>
              <Select label="How it is granted" size="sm" selectedKeys={[edit.accrual]} onChange={(e) => e.target.value && setEdit({ ...edit, accrual: e.target.value as LeaveType["accrual"] })}>
                {Object.entries(ACCRUAL).map(([k, v]) => <SelectItem key={k}>{v}</SelectItem>)}
              </Select>
              {(edit.accrual === "MONTHLY" || edit.accrual === "YEARLY") && <Input label="Days per year" size="sm" type="number" value={String(edit.yearlyQuota ?? 0)} onValueChange={(v) => setEdit({ ...edit, yearlyQuota: Number(v) })} />}
              <Select label="Colour" size="sm" selectedKeys={[edit.color]} onChange={(e) => e.target.value && setEdit({ ...edit, color: e.target.value })}>
                {Object.keys(LEAVE_TONE).map((c) => <SelectItem key={c} textValue={c}><span className={`mr-2 inline-block h-2.5 w-2.5 ${LEAVE_TONE[c]}`} />{c}</SelectItem>)}
              </Select>
              <div className="flex flex-wrap gap-5">
                <Switch size="sm" isSelected={edit.isPaid} onValueChange={(v) => setEdit({ ...edit, isPaid: v })}>Paid</Switch>
                <Switch size="sm" isSelected={edit.countsAsWorking} onValueChange={(v) => setEdit({ ...edit, countsAsWorking: v })}>Counts as present (e.g. WFH)</Switch>
                <Switch size="sm" isSelected={edit.active} onValueChange={(v) => setEdit({ ...edit, active: v })}>Active</Switch>
              </div>
            </ModalBody>
          )}
          <ModalFooter>
            <Button variant="bordered" onPress={() => setEdit(null)}>Cancel</Button>
            <Button color="primary" isLoading={busy} isDisabled={!edit?.code || !edit?.name} onPress={save}>Save</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}

function HolidaysEditor({ year }: { year: number }) {
  const { d, setD } = useLoad<Holiday[]>(`${BASE}/leave/holidays`, { year });
  const [h, setH] = useState({ date: "", name: "", optional: false });
  const add = () => axios.put(`${BASE}/leave/holidays`, h).then((r) => { setD(data(r)); setH({ date: "", name: "", optional: false }); ok("Holiday saved"); }).catch(fail("Could not save"));
  const del = (date: string) => axios.delete(`${BASE}/leave/holidays/${date}`).then((r) => setD(data(r))).catch(fail("Could not remove"));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Input type="date" label="Date" size="sm" className="w-44" value={h.date} onValueChange={(v) => setH({ ...h, date: v })} />
        <Input label="Holiday" size="sm" className="w-64" value={h.name} onValueChange={(v) => setH({ ...h, name: v })} placeholder="e.g. Diwali" />
        <Switch size="sm" isSelected={h.optional} onValueChange={(v) => setH({ ...h, optional: v })}>Restricted (optional)</Switch>
        <Button color="primary" isDisabled={!h.date || h.name.trim().length < 2} onPress={add}>Add holiday</Button>
      </div>
      {(d ?? []).length === 0 ? <Empty icon={CalendarOff} title={`No holidays for ${year} yet`} text="Holidays are not counted as leave days, and show on everyone's calendar and attendance." /> : (
        <ul className="divide-y divide-ink-100 border border-ink-200 text-sm dark:divide-white/5 dark:border-white/10">
          {d!.map((x) => (
            <li key={x.date} className="flex items-center justify-between gap-3 px-3 py-2">
              <span><b className="tabular-nums">{day(x.date)}</b> <span className="text-ink-400">{WEEKDAY[weekdayOf(x.date)]}</span> · {x.name}{x.optional && <Chip size="sm" variant="flat" className="ml-2">Restricted</Chip>}</span>
              <Button isIconOnly size="sm" variant="light" aria-label={`Remove ${x.name}`} onPress={() => del(x.date)}><Trash2 size={14} /></Button>
            </li>
          ))}
        </ul>
      )}
      <p className="flex items-center gap-1.5 text-xs text-ink-500"><Clock size={12} />Restricted holidays are taken with Restricted Holiday leave.</p>
    </div>
  );
}
