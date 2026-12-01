import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, ClipboardList, Download, Pencil, Plus, Search, Upload, X, XCircle } from "lucide-react";
import {
  addToast, BackButton, Button, Card, Checkbox, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
  Radio, RadioGroup, Select, SelectItem, Spinner, Tab, Tabs, Textarea,
} from "@/components/ui";
import DateRangeField from "@/components/common/DateRangeField";
import { addDaysIso, data, day, Empty, errText, Header, hours, todayIso } from "@/peoplehub/views/hrms/common";
import { hasModuleAccess } from "@/lib/permissions";

/**
 * PMS → Daily Tasks (server /daily-tasks): the task entry of Daily Activity, in the People Hub.
 *  - Log tasks: every active task of every sub department the person is in, on one form; fill the ones done and submit.
 *  - My entries: what was logged, with the approval status; entries not approved yet can be changed.
 *  - Team (leaders) / Everyone (Admins): who logged what on a day. An Admin also logs for someone else.
 * Saved as the same work entries Daily Activity writes, so Logs Approval, User Logs, Attendance and reports use them.
 */
const BASE = "/t2.0/authentificationUtilization/daily-tasks";
interface Task { id: number; name: string; departmentId: number; subDepartment: string; department: string; frequency: string | null; timingType: string | null; standardMins: number; dynamic: boolean; fixed: boolean; description: string; subTasks: { id: number; name: string; time: number }[] }
type Leave = "NONE" | "HALF_DAY" | "FULL_DAY";
interface Entry { id: number; date: string; taskId: number | null; task: string; subDepartment: string; planned: number; taken: number; count: number; remarks: string; leave: Leave; subTasks: number[]; subTaskOptions: { id: number; name: string; time: number }[]; dynamic: boolean; fixed: boolean; standardMins: number; status: "APPROVED" | "REJECTED" | "PENDING"; rejectedWhy: string | null }
interface Day { userId: number; date: string; tasks: Task[]; subDepartments: { id: number; name: string }[]; entries: Entry[]; weeklyPulse: boolean; canLog: boolean }
interface Member { id: number; name: string; subDepartment: string; tasks: number; logged: number; planned: number; taken: number; leave: Leave; pending: number; rejected: number }
interface Ctx { me: number; kind: "admin" | "lead" | "employee" }
/** One line of the form; a task can have several */
interface Line { key: string; taskId: number; count: string; taken: string; remarks: string; subTasks: number[] }
interface SendRow { row?: number; taskId: number; workDate: string; count: number; taken: number | null; remarks: string; subTasks: number[] }

const LEAVE_LABEL: Record<Leave, string> = { NONE: "No leave", HALF_DAY: "Half day leave", FULL_DAY: "Full day leave" };
const STATUS: Record<Entry["status"], ["success" | "danger" | "default", string]> = { APPROVED: ["success", "Approved"], REJECTED: ["danger", "Rejected"], PENDING: ["default", "Pending"] };
const mins = (x: number) => `${Math.round(x * 100) / 100}`;
const empty = (l: Line) => !l.taken.trim() && !l.remarks.trim() && !l.subTasks.length;
const plannedOf = (t: Task, l: Pick<Line, "count" | "taken">) => (t.subTasks.length ? t.subTasks.reduce((a, s) => a + s.time, 0) : t.dynamic ? Number(l.taken) || 0 : t.standardMins * (t.fixed ? 1 : Math.max(1, Number(l.count) || 1)));
const draftKey = (userId: number, date: string) => `daily-tasks:${userId}:${date}`;
const HEAD = ["Work Date (YYYY-MM-DD)", "Task ID", "Task", "Sub Department", "Count", "Task Description", "Time Taken (mins)"];

export function DailyTasks() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tabParam = (["log", "entries", "team"] as const).find((x) => x === params.get("tab"));
  const personParam = Number(params.get("person")) || null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") ?? "") ? params.get("date")! : todayIso();
  const go = (next: Record<string, string | number | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) { if (v == null || v === "") p.delete(k); else p.set(k, String(v)); }
    setParams(p);
  };
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { axios.get(`${BASE}/context`).then((r) => setCtx(data<Ctx>(r))).catch((e) => setError(errText(e, "Could not load Daily Tasks. Please refresh."))); }, []);
  // an Admin looks after everyone, so their first tab is Everyone
  const tab = tabParam ?? (ctx?.kind === "admin" ? "team" : "log");
  const hasTeam = !!ctx && ctx.kind !== "employee";
  const name = params.get("name") ?? "";

  return (
    <section className="flex flex-col gap-5">
      <Header eyebrow="PMS" title="Daily Tasks" sub="Log the tasks you worked on each day. Every task of your sub departments is listed; fill the ones you did. Targets are added in Target & Goals.">
        {hasTeam && hasModuleAccess("entryApproval") && <Button onPress={() => nav("/entry-approval")} size="sm" variant="bordered">Logs Approval</Button>}
        {hasModuleAccess("hub_taskly_goals") && <Button onPress={() => nav("/hub/taskly/goals")} size="sm" variant="bordered">Target &amp; Goals</Button>}
      </Header>
      {error && <p className="text-sm text-rose-600">{error}</p>}
      {!ctx && !error && <span className="flex items-center gap-2 text-sm text-ink-500"><Spinner size="sm" /> Loading…</span>}
      {ctx && (
        <>
          <Tabs aria-label="Daily Tasks view" color="primary" selectedKey={tab} onSelectionChange={(k) => { if (String(k) !== tab) go({ tab: String(k), person: null, name: null }); }}>
            {[
              <Tab key="log" title="Log tasks" />,
              <Tab key="entries" title="My entries" />,
              ...(hasTeam ? [<Tab key="team" title={ctx.kind === "admin" ? "Everyone" : "Team"} />] : []),
            ]}
          </Tabs>
          {tab === "log" && <LogTasks key={ctx.me} userId={ctx.me} date={date} onDate={(d) => go({ date: d })} onDone={() => go({ tab: "entries" })} />}
          {tab === "entries" && <Entries userId={ctx.me} canEdit around={date} />}
          {tab === "team" && hasTeam && (personParam ? (
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center gap-3">
                <BackButton onPress={() => go({ person: null, name: null })}>Back to {ctx.kind === "admin" ? "everyone" : "my team"}</BackButton>
                <h2 className="text-lg font-bold text-ink-900 dark:text-white">{name || "Associate"}</h2>
              </div>
              {ctx.kind === "admin" && <LogTasks key={personParam} userId={personParam} date={date} onDate={(d) => go({ date: d })} forName={name || "this person"} />}
              <Entries key={`e${personParam}`} userId={personParam} canEdit={ctx.kind === "admin"} around={date} />
            </div>
          ) : <Team date={date} kind={ctx.kind} onDate={(d) => go({ date: d })} onOpen={(m) => go({ person: m.id, name: m.name })} />)}
        </>
      )}
    </section>
  );
}

// ── Log tasks ──
function LogTasks({ userId, date, onDate, onDone, forName }: { userId: number; date: string; onDate: (d: string) => void; onDone?: () => void; forName?: string }) {
  const [d, setD] = useState<Day | null>(null);
  const [err, setErr] = useState("");
  const [leave, setLeave] = useState<Leave>("NONE");
  const [lines, setLines] = useState<Line[]>([]);
  const [search, setSearch] = useState("");
  const [freq, setFreq] = useState("all");
  const [sub, setSub] = useState("all");
  const [onlyFilled, setOnlyFilled] = useState(false);
  const [review, setReview] = useState<SendRow[] | null>(null);
  const [rowErr, setRowErr] = useState<{ row: number; message: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);
  const newLine = (taskId: number): Line => ({ key: `${taskId}-${nextKey.current++}`, taskId, count: "1", taken: "", remarks: "", subTasks: [] });

  const load = useCallback(() => {
    setD(null); setErr("");
    axios.get(`${BASE}/day`, { params: { userId, date } }).then((r) => {
      const x = data<Day>(r); setLeave("NONE"); setRowErr([]);
      // what was typed for this date and not sent yet (this browser only)
      let saved: Line[] = [];
      try { saved = JSON.parse(localStorage.getItem(draftKey(userId, date)) ?? "[]"); } catch { /* none */ }
      const known = new Set(x.tasks.map((t) => t.id));
      const keep = Array.isArray(saved) ? saved.filter((l) => known.has(l.taskId)).map((l) => ({ ...newLine(l.taskId), count: String(l.count ?? "1"), taken: String(l.taken ?? ""), remarks: String(l.remarks ?? ""), subTasks: l.subTasks ?? [] })) : [];
      const has = new Set(keep.map((l) => l.taskId));
      setLines([...keep, ...x.tasks.filter((t) => !has.has(t.id)).map((t) => newLine(t.id))]);
      setD(x);
    }).catch((e) => setErr(errText(e, "Could not load the tasks. Please refresh.")));
  }, [userId, date]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!d || d.date !== date || d.userId !== userId) return;
    const f = lines.filter((l) => !empty(l));
    try { if (f.length) localStorage.setItem(draftKey(userId, date), JSON.stringify(f)); else localStorage.removeItem(draftKey(userId, date)); } catch { /* private window */ }
  }, [lines, d, userId, date]);

  const byId = useMemo(() => new Map((d?.tasks ?? []).map((t) => [t.id, t])), [d]);
  const set = (key: string, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const filled = lines.filter((l) => !empty(l) && byId.has(l.taskId));
  const totalPlanned = filled.reduce((a, l) => a + plannedOf(byId.get(l.taskId)!, l), 0), totalTaken = filled.reduce((a, l) => a + (Number(l.taken) || 0), 0);
  const problem = (l: Line): string => {
    const t = byId.get(l.taskId);
    if (!t || empty(l)) return "";
    if (t.subTasks.length) return l.subTasks.length ? "" : "Tick the sub tasks you did";
    const m = [!(Number(l.taken) > 0) && "time taken", !l.remarks.trim() && "what you did"].filter(Boolean);
    return m.length ? `Add ${m.join(" and ")}` : Number(l.taken) > 1440 ? "A day has 1,440 minutes" : "";
  };
  const freqs = useMemo(() => [...new Set((d?.tasks ?? []).map((t) => t.frequency ?? "Other"))].sort(), [d]);
  const q = search.trim().toLowerCase();
  const visible = lines.filter((l) => { const t = byId.get(l.taskId); return !!t && (freq === "all" || (t.frequency ?? "Other") === freq) && (sub === "all" || String(t.departmentId) === sub) && (!q || t.name.toLowerCase().includes(q)) && (!onlyFilled || !empty(l)); });
  const order = (a: Line, b: Line) => byId.get(a.taskId)!.name.localeCompare(byId.get(b.taskId)!.name) || a.taskId - b.taskId || a.key.localeCompare(b.key, undefined, { numeric: true });
  const groups = (d?.subDepartments ?? []).map((s) => ({ ...s, lines: visible.filter((l) => byId.get(l.taskId)!.departmentId === s.id).sort(order) })).filter((g) => g.lines.length);
  const loggedOf = useMemo(() => { const m = new Map<number, number>(); for (const e of d?.entries ?? []) if (e.taskId) m.set(e.taskId, (m.get(e.taskId) ?? 0) + 1); return m; }, [d]);
  const fullLeave = (d?.entries ?? []).some((e) => e.leave === "FULL_DAY");

  const toReview = () => {
    setRowErr([]);
    if (leave === "FULL_DAY") { setReview([]); return; }
    if (!filled.length) { addToast({ title: "Nothing to submit yet", description: "Fill the time taken and what you did for at least one task.", color: "warning" }); return; }
    const bad = filled.filter((l) => problem(l));
    if (bad.length) { setOnlyFilled(true); setSearch(""); setFreq("all"); setSub("all"); addToast({ title: `${bad.length} ${bad.length === 1 ? "task needs" : "tasks need"} more details`, description: "They are marked in red.", color: "danger" }); return; }
    setReview([...filled].sort(order).map((l) => ({ taskId: l.taskId, workDate: date, count: Math.max(1, Number(l.count) || 1), taken: l.taken.trim() ? Number(l.taken) : null, remarks: l.remarks.trim(), subTasks: l.subTasks })));
  };
  const submit = () => {
    setBusy(true);
    const imported = !!review?.some((r) => r.row != null);
    axios.post(BASE, { userId, workDate: date, leave: imported ? "NONE" : leave, rows: review ?? [] })
      .then((r) => {
        const n = Number(data<{ saved: number }>(r).saved);
        addToast({ title: leave === "FULL_DAY" && !imported ? "Full day leave marked" : `${n} ${n === 1 ? "task" : "tasks"} logged`, description: imported ? undefined : day(date), color: "success" });
        if (!imported) { try { localStorage.removeItem(draftKey(userId, date)); } catch { /* */ } setLines([]); }
        setReview(null); setOnlyFilled(false);
        if (onDone) onDone(); else { load(); window.dispatchEvent(new Event("daily-tasks-saved")); }
      })
      .catch((e) => { setRowErr(e?.response?.data?.errors ?? []); addToast({ title: "Nothing was saved", description: errText(e, "Please try again."), color: "danger" }); })
      .finally(() => setBusy(false));
  };

  // ── Excel ──
  const exportTemplate = async () => {
    const XLSX = await import("xlsx");
    const sheet = (aoa: unknown[][]) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = aoa[0]!.map((_, i) => ({ wch: Math.min(50, Math.max(12, ...aoa.map((r) => String(r[i] ?? "").length + 2))) })); return ws; };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet([HEAD, ...(d?.tasks ?? []).filter((t) => !t.subTasks.length).map((t) => [date, t.id, t.name, t.subDepartment, 1, "", ""])]), "Daily Tasks");
    XLSX.utils.book_append_sheet(wb, sheet([["Task ID", "Task", "Sub Department", "Frequency", "Standard mins / count", "Counted per"], ...(d?.tasks ?? []).map((t) => [t.id, t.name, t.subDepartment, t.frequency ?? "", t.dynamic ? "time taken" : t.standardMins, t.timingType ?? ""])]), "My tasks");
    XLSX.utils.book_append_sheet(wb, sheet([["How to fill"], ["Fill Task Description and Time Taken for the tasks you did. Rows without them are ignored."], ["Copy a row to log the same task twice or for another date. The date cannot be in the future."], ["\"Fixed\" tasks always count 1."], ["Tasks with sub tasks (ticked on the page) are not in this file."], ["If any row is wrong, nothing is saved and the wrong rows are listed."]]), "How to fill");
    XLSX.writeFile(wb, `daily-tasks-${date}.xlsx`);
  };
  const importFile = async (f: File | undefined) => {
    if (file.current) file.current.value = "";
    if (!f || !d) return;
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await f.arrayBuffer());
      const ws = wb.Sheets["Daily Tasks"] ?? wb.Sheets[wb.SheetNames[0]!]!;
      const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "", raw: true });
      const head = (aoa[0] ?? []).map((x) => String(x).trim().toLowerCase());
      const col = (s: string) => head.findIndex((x) => x.startsWith(s));
      const c = { date: col("work date"), id: col("task id"), count: col("count"), note: col("task description"), taken: col("time taken") };
      if (Object.values(c).some((i) => i < 0)) { addToast({ title: "Columns not found", description: `Use the template: ${HEAD.join(", ")}`, color: "danger" }); return; }
      const iso = (v: unknown) => {
        if (typeof v === "number" && v > 0) { const x = XLSX.SSF.parse_date_code(v); return x ? `${x.y}-${String(x.m).padStart(2, "0")}-${String(x.d).padStart(2, "0")}` : ""; }
        const s = String(v ?? "").trim(), m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
        if (m) return `${m[1]}-${m[2]!.padStart(2, "0")}-${m[3]!.padStart(2, "0")}`;
        const k = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
        return k ? `${k[3]}-${k[2]!.padStart(2, "0")}-${k[1]!.padStart(2, "0")}` : "";
      };
      const rows: SendRow[] = [], errs: { row: number; message: string }[] = [];
      aoa.slice(1).forEach((r, i) => {
        const row = i + 2, takenText = String(r[c.taken] ?? "").trim(), note = String(r[c.note] ?? "").trim();
        if (!takenText && !note) return;
        const taken = Number(takenText.replace(/,/g, "")), workDate = iso(r[c.date]), taskId = Number(r[c.id]), count = Math.trunc(Number(r[c.count]) || 1);
        const bad = [
          !byId.has(taskId) && `Task ID ${String(r[c.id])} is not one of the tasks`, !workDate && "Work date missing or not like 2026-01-31", workDate > todayIso() && "The date is in the future",
          !(takenText && taken > 0) && "Time taken must be above 0", taken > 1440 && "A day has 1,440 minutes", !note && "Task description missing", (count < 1 || count > 150) && "Count must be 1 to 150",
        ].filter(Boolean) as string[];
        if (bad.length) errs.push({ row, message: bad.join("; ") });
        rows.push({ row, taskId, workDate, count, taken, remarks: note, subTasks: [] });
      });
      if (!rows.length) { addToast({ title: "No filled rows found", description: "Fill Task Description and Time Taken.", color: "warning" }); return; }
      if (rows.length > 500) { addToast({ title: "Up to 500 rows at a time", description: `This file has ${rows.length}.`, color: "danger" }); return; }
      setRowErr(errs); setReview(rows);
    } catch { addToast({ title: "Could not read this file", description: "Use the template.", color: "danger" }); }
  };

  if (err) return <p className="text-sm text-rose-600">{err}</p>;
  const review0 = review ?? [];
  const importing = review0.some((r) => r.row != null);
  return (
    <>
      <Card className="p-5">
        <div className="flex flex-wrap items-end gap-4">
          <Input type="date" label="Date" size="sm" className="w-44" max={todayIso()} value={date} onValueChange={(v) => { if (v && v <= todayIso()) onDate(v); }} />
          <RadioGroup label="Leave" orientation="horizontal" size="sm" value={leave} onValueChange={(v) => setLeave(v as Leave)} isDisabled={!d || fullLeave}>
            <Radio value="NONE">None</Radio><Radio value="HALF_DAY">Half day</Radio><Radio value="FULL_DAY">Full day</Radio>
          </RadioGroup>
          <div className="ml-auto flex flex-wrap gap-2">
            <input ref={file} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => importFile(e.target.files?.[0])} />
            <Button size="sm" variant="bordered" startContent={<Download size={14} />} isDisabled={!d?.tasks.length} onPress={exportTemplate}>Export template</Button>
            <Button size="sm" variant="bordered" startContent={<Upload size={14} />} isDisabled={!d?.tasks.length} onPress={() => file.current?.click()}>Import</Button>
          </div>
        </div>
        {d && d.entries.length > 0 && <p className="mt-3 text-sm text-ink-600 dark:text-ink-300">{fullLeave ? <><b>{day(date)}</b> is marked as full day leave.</> : <>Already logged on <b>{day(date)}</b>: {d.entries.length} {d.entries.length === 1 ? "entry" : "entries"}, {hours(d.entries.reduce((a, e) => a + e.taken, 0))}. Anything you submit now is added to it.</>}</p>}
        {d?.weeklyPulse && <p className="mt-3 text-sm text-ink-600 dark:text-ink-300">Technology also logs its sprints in <Link to="/daily-activity" className="font-semibold text-brand-600 hover:underline">Daily Activity (Weekly Pulse)</Link>.</p>}
      </Card>

      {!d && <span className="flex items-center gap-2 text-sm text-ink-500"><Spinner size="sm" /> Loading the tasks…</span>}
      {d && !d.tasks.length && leave !== "FULL_DAY" && (
        <Empty icon={ClipboardList} title={d.subDepartments.length ? "No tasks set up yet" : "Not in a sub department yet"}
          text={d.subDepartments.length ? `${d.subDepartments.map((s) => s.name).join(", ")} has no active tasks. An Admin adds them in Admin → Department Management.` : "Tasks come from the sub department. An Admin adds this person to one in Admin → Department Management."} />
      )}
      {d && leave === "FULL_DAY" && !fullLeave && <Card className="p-5 text-sm text-ink-600 dark:text-ink-300"><span>Full day leave for <b>{day(date)}</b>: no tasks are needed. Submit to mark it. Applying for leave (balance, approval) is done in HRMS → Leave.</span></Card>}

      {d && d.tasks.length > 0 && leave !== "FULL_DAY" && !fullLeave && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <Input size="sm" className="w-64" label="Search" placeholder="Task name" value={search} onValueChange={setSearch} startContent={<Search size={14} className="text-ink-400" />} />
            <Select label="Frequency" size="sm" className="w-44" disallowEmptySelection selectedKeys={new Set([freq])} onSelectionChange={(k) => setFreq(String(Array.from(k)[0]))}>
              {["all", ...freqs].map((f) => <SelectItem key={f}>{f === "all" ? "All frequencies" : f}</SelectItem>)}
            </Select>
            {d.subDepartments.length > 1 && (
              <Select label="Sub Department" size="sm" className="w-56" disallowEmptySelection selectedKeys={new Set([sub])} onSelectionChange={(k) => setSub(String(Array.from(k)[0]))}>
                {[{ id: "all", name: "All sub departments" }, ...d.subDepartments.map((s) => ({ id: String(s.id), name: s.name }))].map((s) => <SelectItem key={s.id}>{s.name}</SelectItem>)}
              </Select>
            )}
            <Checkbox size="sm" isSelected={onlyFilled} onValueChange={setOnlyFilled}>Only filled</Checkbox>
            <span className="ml-auto text-xs text-ink-500">{d.tasks.length} tasks</span>
          </div>
          {!groups.length && <p className="py-8 text-center text-sm text-ink-500">No tasks match.</p>}
          {groups.map((g) => (
            <Card key={g.id} className="p-5">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">{g.name} <span className="ml-1 text-xs font-normal normal-case tracking-normal text-ink-500">{new Set(g.lines.map((l) => l.taskId)).size} tasks</span></h2>
              <div className="overflow-x-auto border border-ink-200 dark:border-white/10">
                <table className="w-full min-w-[860px] text-sm">
                  <thead className="bg-ink-50 dark:bg-ink-800"><tr className="text-left">{["Task", "Standard (mins)", "Count", "What you did", "Time taken (mins)", ""].map((x, i) => <th key={i} className="whitespace-nowrap px-3 py-2.5">{x}</th>)}</tr></thead>
                  <tbody>
                    {g.lines.map((l) => {
                      const t = byId.get(l.taskId)!, p = problem(l), many = lines.filter((x) => x.taskId === l.taskId).length > 1, done = loggedOf.get(t.id);
                      return (
                        <tr key={l.key} className={`border-t border-ink-100 align-top dark:border-white/5 ${p ? "bg-rose-50/60 dark:bg-rose-900/10" : !empty(l) ? "bg-emerald-50/50 dark:bg-emerald-900/10" : ""}`}>
                          <td className="w-[30%] px-3 py-2">
                            <p className="font-semibold text-ink-900 dark:text-white" title={t.description || undefined}>{t.name}</p>
                            <p className="mt-0.5 text-xs text-ink-500">{[t.frequency, t.timingType && t.timingType !== "Fixed" ? t.timingType : null].filter(Boolean).join(" · ") || "—"}{done ? <span className="ml-2 font-semibold text-emerald-700 dark:text-emerald-300">logged {done}×</span> : null}</p>
                            {p && <p className="mt-1 text-xs font-semibold text-rose-600">{p}</p>}
                            {t.subTasks.length > 0 && (
                              <div className="mt-2 flex flex-col gap-1">
                                {t.subTasks.map((s) => (
                                  <Checkbox key={s.id} size="sm" isSelected={l.subTasks.includes(s.id)} onValueChange={(on) => {
                                    const next = on ? [...l.subTasks, s.id] : l.subTasks.filter((x) => x !== s.id);
                                    set(l.key, { subTasks: next, taken: next.length ? String(t.subTasks.filter((x) => next.includes(x.id)).reduce((a, x) => a + x.time, 0)) : "", remarks: next.length ? (next.length === t.subTasks.length ? "complete" : "pending") : "" });
                                  }}>{s.name} <span className="text-xs text-ink-500">{s.time} mins</span></Checkbox>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 tabular-nums text-ink-600 dark:text-ink-300">{t.subTasks.length ? mins(plannedOf(t, l)) : t.dynamic ? <span className="text-ink-400">as taken</span> : mins(t.standardMins)}</td>
                          <td className="w-24 px-3 py-2">{t.fixed || t.dynamic || t.subTasks.length ? <span className="text-ink-400">1</span> : <Input aria-label={`Count for ${t.name}`} size="sm" type="number" min={1} max={150} value={l.count} onValueChange={(v) => set(l.key, { count: v === "" ? "" : String(Math.min(150, Math.max(1, Math.trunc(Number(v) || 1)))) })} />}</td>
                          <td className="px-3 py-2"><Input aria-label={`What you did: ${t.name}`} size="sm" placeholder="Enter details" maxLength={2000} value={l.remarks} onValueChange={(v) => set(l.key, { remarks: v })} /></td>
                          <td className="w-36 px-3 py-2"><Input aria-label={`Time taken: ${t.name}`} size="sm" type="number" min={0} step="any" value={l.taken} onValueChange={(v) => set(l.key, { taken: v })} onWheel={(e) => (e.target as HTMLElement).blur()} /></td>
                          <td className="w-20 whitespace-nowrap px-3 py-2">
                            {many ? <Button isIconOnly size="sm" variant="light" aria-label="Remove this line" onPress={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}><X size={14} /></Button>
                              : !empty(l) ? <Button isIconOnly size="sm" variant="light" aria-label="Clear" onPress={() => set(l.key, { count: "1", taken: "", remarks: "", subTasks: [] })}><X size={14} /></Button> : null}
                            {!empty(l) && !t.subTasks.length && <Button isIconOnly size="sm" variant="light" aria-label="Log this task again" onPress={() => setLines((ls) => [...ls, newLine(t.id)])}><Plus size={14} /></Button>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </>
      )}

      {d && !fullLeave && (d.tasks.length > 0 || (leave === "FULL_DAY" && d.subDepartments.length > 0)) && (
        <div className="sticky bottom-0 z-20 flex flex-wrap items-center gap-x-6 gap-y-2 border border-ink-200 bg-white px-5 py-3 shadow-pop dark:border-white/10 dark:bg-ink-900">
          <span className="text-sm"><b>{leave === "FULL_DAY" ? "Full day leave" : `${filled.length} ${filled.length === 1 ? "task" : "tasks"} filled`}</b> <span className="text-ink-500">· {day(date)}{forName ? ` · for ${forName}` : ""}{leave === "HALF_DAY" ? " · half day leave" : ""}</span></span>
          {leave !== "FULL_DAY" && <><span className="text-sm text-ink-600 dark:text-ink-300">Planned <b>{mins(totalPlanned)}</b> mins</span><span className="text-sm text-ink-600 dark:text-ink-300">Time taken <b>{mins(totalTaken)}</b> mins ({hours(totalTaken)})</span></>}
          <Button color="primary" className="ml-auto" onPress={toReview}>Review &amp; submit</Button>
        </div>
      )}

      <Modal isOpen={review != null} onOpenChange={(o) => { if (!o && !busy) { setReview(null); setRowErr([]); } }} size="3xl" scrollBehavior="inside">
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">
            <span>Review &amp; submit{forName ? ` · ${forName}` : ""}</span>
            <span className="text-xs font-normal text-ink-500">{importing ? `${review0.length} rows from the Excel file` : `${day(date)}${leave !== "NONE" ? ` · ${LEAVE_LABEL[leave]}` : ""}${date !== todayIso() ? " · a previous date" : ""}`}. Nothing is saved until you submit.</span>
          </ModalHeader>
          <ModalBody className="gap-3">
            {!importing && leave === "FULL_DAY" ? <p className="text-sm">{day(date)} will be marked as full day leave.</p> : (
              <div className="overflow-x-auto border border-ink-200 dark:border-white/10">
                <table className="w-full text-sm">
                  <thead className="bg-ink-50 dark:bg-ink-800"><tr className="text-left">{[...(importing ? ["Row", "Date"] : []), "Task", "Count", "Planned", "Time taken", "What you did"].map((x) => <th key={x} className="whitespace-nowrap px-3 py-2">{x}</th>)}</tr></thead>
                  <tbody>
                    {review0.map((r, i) => {
                      const t = byId.get(r.taskId), m = rowErr.filter((x) => x.row === (r.row ?? i + 1)).map((x) => x.message).join("; ");
                      return (
                        <tr key={i} className={`border-t border-ink-100 align-top dark:border-white/5 ${m ? "bg-rose-50 dark:bg-rose-900/15" : ""}`}>
                          {importing && <><td className="px-3 py-2 tabular-nums">{r.row}</td><td className="whitespace-nowrap px-3 py-2">{r.workDate || "—"}</td></>}
                          <td className="px-3 py-2"><span className="font-semibold">{t?.name ?? `Task ID ${r.taskId || "—"}`}</span><span className="block text-xs text-ink-500">{t?.subDepartment}</span>{m && <span className="mt-1 flex gap-1 text-xs text-rose-600"><XCircle size={13} className="mt-px shrink-0" />{m}</span>}</td>
                          <td className="px-3 py-2 tabular-nums">{t?.fixed || t?.dynamic ? 1 : r.count}</td>
                          <td className="px-3 py-2 tabular-nums">{t ? mins(plannedOf(t, { count: String(r.count), taken: String(r.taken ?? "") })) : "—"}</td>
                          <td className="px-3 py-2 tabular-nums">{r.taken == null || Number.isNaN(r.taken) ? "—" : mins(r.taken)}</td>
                          <td className="max-w-[260px] break-words px-3 py-2">{r.remarks || "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {rowErr.length > 0 && <p className="text-sm font-semibold text-rose-600">{rowErr.length} {rowErr.length === 1 ? "row needs" : "rows need"} fixing. Nothing is saved until all rows are right.</p>}
          </ModalBody>
          <ModalFooter>
            <Button variant="bordered" isDisabled={busy} onPress={() => { setReview(null); setRowErr([]); }}>Keep editing</Button>
            <Button color="primary" startContent={<CheckCircle2 size={15} />} isLoading={busy} isDisabled={importing && rowErr.length > 0} onPress={submit}>Submit</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}

// ── Entries ──
function Entries({ userId, canEdit, around }: { userId: number; canEdit: boolean; around: string }) {
  const [range, setRange] = useState({ start: around < addDaysIso(todayIso(), -6) ? around : addDaysIso(todayIso(), -6), end: todayIso() }); // the last 7 days, back to the day being looked at
  const [list, setList] = useState<Entry[] | null>(null);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<Entry | null>(null);
  const load = useCallback(() => {
    setErr("");
    axios.get(`${BASE}/entries`, { params: { userId, from: range.start, to: range.end } }).then((r) => setList(data<Entry[]>(r))).catch((e) => { setList([]); setErr(errText(e, "Could not load the entries.")); });
  }, [userId, range]);
  useEffect(() => { setList(null); load(); }, [load]);
  useEffect(() => { window.addEventListener("daily-tasks-saved", load); return () => window.removeEventListener("daily-tasks-saved", load); }, [load]);
  const work = (list ?? []).filter((e) => e.leave !== "FULL_DAY");
  return (
    <Card className="p-5">
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <h2 className="mr-auto text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">Entries <span className="ml-1 text-xs font-normal normal-case tracking-normal text-ink-500">{work.length} {work.length === 1 ? "task" : "tasks"} · planned {mins(work.reduce((a, e) => a + e.planned, 0))} mins · taken {hours(work.reduce((a, e) => a + e.taken, 0))}</span></h2>
        <DateRangeField value={range} onChange={setRange} />
      </div>
      {err && <p className="mb-2 text-sm text-rose-600">{err}</p>}
      {!list && <span className="flex items-center gap-2 text-sm text-ink-500"><Spinner size="sm" /> Loading…</span>}
      {list && (
        <div className="max-h-[560px] overflow-auto border border-ink-200 dark:border-white/10">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="sticky top-0 z-10 bg-ink-50 dark:bg-ink-800"><tr className="text-left">{["Date", "Task", "Count", "Planned (mins)", "Time taken (mins)", "What was done", "Status", ...(canEdit ? [""] : [])].map((x, i) => <th key={i} className="whitespace-nowrap px-3 py-2.5">{x}</th>)}</tr></thead>
            <tbody>
              {!list.length && <tr><td colSpan={8} className="px-3 py-8 text-center text-ink-500">No entries in these dates.</td></tr>}
              {list.map((e) => (
                <tr key={e.id} className="border-t border-ink-100 align-top dark:border-white/5">
                  <td className="whitespace-nowrap px-3 py-2">{day(e.date)}</td>
                  <td className="px-3 py-2"><span className="font-semibold text-ink-900 dark:text-white">{e.task}</span><span className="block text-xs text-ink-500">{e.subDepartment}{e.leave === "HALF_DAY" ? " · half day leave" : ""}</span></td>
                  <td className="px-3 py-2 tabular-nums">{e.leave === "FULL_DAY" ? "—" : e.count}</td>
                  <td className="px-3 py-2 tabular-nums">{e.leave === "FULL_DAY" ? "—" : mins(e.planned)}</td>
                  <td className="px-3 py-2 tabular-nums">{e.leave === "FULL_DAY" ? "—" : mins(e.taken)}</td>
                  <td className="max-w-[320px] break-words px-3 py-2">{e.remarks || "—"}{e.rejectedWhy && <span className="mt-1 block text-xs font-semibold text-rose-600">Rejected: {e.rejectedWhy}</span>}</td>
                  <td className="px-3 py-2">{e.leave === "FULL_DAY" ? "—" : <Chip size="sm" variant="flat" color={STATUS[e.status][0]}>{STATUS[e.status][1]}</Chip>}</td>
                  {canEdit && <td className="px-3 py-2">{e.leave !== "FULL_DAY" && e.status !== "APPROVED" && e.taskId && <Button size="sm" variant="light" startContent={<Pencil size={13} />} onPress={() => setEdit(e)}>Edit</Button>}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && <EditEntry entry={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </Card>
  );
}

function EditEntry({ entry, onClose, onSaved }: { entry: Entry; onClose: () => void; onSaved: () => void }) {
  const [count, setCount] = useState(String(entry.count));
  const [taken, setTaken] = useState(String(entry.taken));
  const [remarks, setRemarks] = useState(entry.remarks);
  const [subs, setSubs] = useState<number[]>(entry.subTasks);
  const [busy, setBusy] = useState(false);
  const options = entry.subTaskOptions;
  const save = () => {
    setBusy(true);
    axios.put(`${BASE}/${entry.id}`, { count: Math.max(1, Number(count) || 1), taken: taken.trim() ? Number(taken) : null, remarks: remarks.trim(), subTasks: subs })
      .then(() => { addToast({ title: "Entry saved", description: entry.rejectedWhy ? "It goes for approval again." : undefined, color: "success" }); onSaved(); })
      .catch((e) => addToast({ title: "Could not save", description: errText(e), color: "danger" }))
      .finally(() => setBusy(false));
  };
  return (
    <Modal isOpen onOpenChange={(o) => { if (!o) onClose(); }} size="md">
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1"><span>{entry.task}</span><span className="text-xs font-normal text-ink-500">{day(entry.date)} · {entry.subDepartment}</span></ModalHeader>
        <ModalBody className="gap-3">
          {entry.rejectedWhy && <p className="bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-900/20 dark:text-rose-300">Rejected: {entry.rejectedWhy}</p>}
          {options.map((s) => (
            <Checkbox key={s.id} size="sm" isSelected={subs.includes(s.id)} onValueChange={(on) => { const next = on ? [...subs, s.id] : subs.filter((x) => x !== s.id); setSubs(next); setTaken(String(options.filter((x) => next.includes(x.id)).reduce((a, x) => a + x.time, 0))); setRemarks(next.length === options.length ? "complete" : "pending"); }}>{s.name} <span className="text-xs text-ink-500">{s.time} mins</span></Checkbox>
          ))}
          {!entry.fixed && !entry.dynamic && !options.length && <Input label={`Count (${mins(entry.standardMins)} mins each)`} size="sm" type="number" min={1} max={150} value={count} onValueChange={setCount} />}
          <Input label="Time taken (mins)" size="sm" type="number" min={0} step="any" isRequired value={taken} onValueChange={setTaken} />
          <Textarea label="What you did" size="sm" minRows={2} isRequired maxLength={2000} value={remarks} onValueChange={setRemarks} />
        </ModalBody>
        <ModalFooter><Button variant="light" onPress={onClose}>Cancel</Button><Button color="primary" isLoading={busy} onPress={save}>Save</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ── Team ──
function Team({ date, kind, onDate, onOpen }: { date: string; kind: Ctx["kind"]; onDate: (d: string) => void; onOpen: (m: Member) => void }) {
  const [list, setList] = useState<Member[] | null>(null);
  const [err, setErr] = useState("");
  const [search, setSearch] = useState("");
  const [show, setShow] = useState("all");
  useEffect(() => { let live = true; setList(null); setErr(""); axios.get(`${BASE}/team`, { params: { date } }).then((r) => { if (live) setList(data<Member[]>(r)); }).catch((e) => { if (live) { setList([]); setErr(errText(e, "Could not load the team.")); } }); return () => { live = false; }; }, [date]);
  const q = search.trim().toLowerCase();
  const is = (m: Member) => (show === "logged" ? m.logged > 0 : show === "leave" ? m.leave !== "NONE" : show === "missing" ? !m.logged && m.leave !== "FULL_DAY" : true);
  const rows = (list ?? []).filter((m) => is(m) && (!q || `${m.name} ${m.subDepartment}`.toLowerCase().includes(q)));
  const count = (f: (m: Member) => boolean) => (list ?? []).filter(f).length;
  return (
    <Card className="p-5">
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Input type="date" label="Date" size="sm" className="w-44" max={todayIso()} value={date} onValueChange={(v) => { if (v && v <= todayIso()) onDate(v); }} />
        <Input size="sm" className="w-64" label="Search" placeholder="Name or sub department" value={search} onValueChange={setSearch} startContent={<Search size={14} className="text-ink-400" />} />
        <Select label="Show" size="sm" className="w-48" disallowEmptySelection selectedKeys={new Set([show])} onSelectionChange={(k) => setShow(String(Array.from(k)[0]))}>
          <SelectItem key="all">All</SelectItem><SelectItem key="logged">Logged</SelectItem><SelectItem key="missing">Not logged</SelectItem><SelectItem key="leave">On leave</SelectItem>
        </Select>
        {list && <span className="ml-auto text-xs text-ink-500">{list.length} people · {count((m) => m.logged > 0)} logged · {count((m) => !m.logged && m.leave !== "FULL_DAY")} not logged · {count((m) => m.leave === "FULL_DAY")} on full day leave</span>}
      </div>
      {err && <p className="mb-2 text-sm text-rose-600">{err}</p>}
      {!list && <span className="flex items-center gap-2 text-sm text-ink-500"><Spinner size="sm" /> Loading…</span>}
      {list && (
        <div className="max-h-[600px] overflow-auto border border-ink-200 dark:border-white/10">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="sticky top-0 z-10 bg-ink-50 dark:bg-ink-800"><tr className="text-left">{["Associate", "Sub Department", "Tasks they have", "Logged", "Planned (mins)", "Time taken (mins)", "Approval", ""].map((x, i) => <th key={i} className={`whitespace-nowrap px-3 py-2.5 ${i >= 2 && i <= 5 ? "text-right" : ""}`}>{x}</th>)}</tr></thead>
            <tbody>
              {!rows.length && <tr><td colSpan={8} className="px-3 py-8 text-center text-ink-500">Nobody matches.</td></tr>}
              {rows.map((m) => (
                <tr key={m.id} className="border-t border-ink-100 align-middle dark:border-white/5">
                  <td className="px-3 py-2"><button type="button" className="font-semibold text-ink-900 hover:text-brand-600 focus-ring dark:text-white" onClick={() => onOpen(m)}>{m.name}</button></td>
                  <td className="px-3 py-2 text-ink-600 dark:text-ink-300">{m.subDepartment || "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{m.tasks || <span className="text-rose-600">none</span>}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{m.logged || "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{m.logged ? mins(m.planned) : "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{m.logged ? mins(m.taken) : "—"}</td>
                  <td className="px-3 py-2"><span className="flex flex-wrap gap-1">{m.leave !== "NONE" && <Chip size="sm" variant="flat" color="warning">{LEAVE_LABEL[m.leave]}</Chip>}{m.rejected > 0 && <Chip size="sm" variant="flat" color="danger">{m.rejected} rejected</Chip>}{m.pending > 0 ? <Chip size="sm" variant="flat">{m.pending} pending</Chip> : m.logged > 0 && !m.rejected ? <Chip size="sm" variant="flat" color="success">Approved</Chip> : !m.logged && m.leave === "NONE" ? <Chip size="sm" variant="flat" color="danger">Not logged</Chip> : null}</span></td>
                  <td className="px-3 py-2"><Button size="sm" variant="light" onPress={() => onOpen(m)}>{kind === "admin" ? "Open / log" : "Open"}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
