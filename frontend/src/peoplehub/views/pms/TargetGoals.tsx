import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Calculator, CalendarDays, ChevronDown, Flag, Lightbulb, Plus, Target, Users } from "lucide-react";
import { ScoreGuide } from "@/peoplehub/views/pms/ScoreGuide";
import { BulkEntryUpload } from "@/peoplehub/views/pms/BulkEntryUpload";
import { MultiEntryForm } from "@/peoplehub/views/pms/MultiEntryForm";
import { useCrumbs } from "@/components/layout/crumbs";
import { AttachField, DocsCell, DocumentsModal, uploadDocuments, type EntryKind } from "@/peoplehub/views/pms/EntryDocuments";
import {
  addToast, Autocomplete, AutocompleteItem, BackButton, Button, Card, Checkbox, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
  Select, SelectItem, Spinner, Tab, Tabs, Textarea,
} from "@/components/ui";
import DateRangeField from "@/components/common/DateRangeField";
import {
  ALL_Q, BarChart, DataTable, FIRST_YEAR, Meter, PERIODS, PctChip, fmtDate, hm, num, pct, periodLabel, rangeOfQuarters,
  type Col, type GoalRow, type Grain, type QuarterRow, type TargetRow, type Weighted,
} from "@/pages/performanceReport";

/**
 * Real Taskly targets and goals in People Hub (server: /target-goals, figures worked out exactly like the Performance Report):
 *  - Dashboard → PMS Dashboard: every filter and calculation — the % cards, combined score with each person's saved
 *    weights, team scores, "why this score", and the charts. My PMS Dashboard (a user's own view): filters and cards
 *    as above, then quarter tabs (the picked quarters together, then each quarter) with "why this score", the charts
 *    and the entries (All / Goals / Targets) for that quarter; no working hours.
 *  - PMS → Target & Goals: the target and goal entries themselves (All / Goals / Targets), and adding new ones.
 * Who sees what:
 *  - Employee: only their own targets and goals; adds their own target entries.
 *  - EL / leader: themselves and their team; adds goal entries for teammates and sets each teammate's combined-score weights.
 *  - Admin: the whole company.
 */
const BASE = "/t2.0/authentificationUtilization/target-goals";

type Kind = "admin" | "lead" | "employee";
type TabKey = "all" | "goals" | "targets";
interface Options { departments: { id: number; name: string }[]; subDepartments: { id: number; name: string; departmentId: number }[]; people: { id: number; name: string; subDepartmentId: number }[]; allCompany: boolean }
interface Context { viewer: { id: number; kind: Kind; admin: boolean }; options: Options }
interface Score { weighted: number | null; avg: number | null; entries: number }
/** Model X (People Hub PMS score), figures in % */
interface PersonPms { goalPct: number | null; targetPct: number | null; score: number | null; goalWeight: number | null; reasonCode: string; goalMetrics: number; targetMetrics: number }
interface Person { userId: number; name: string; subDepartment: string; department: string; target: Score; goal: Score; pms: PersonPms }
interface PmsResult { score: number | null; goalPct: number | null; targetPct: number | null; goalCredited: number | null; targetCredited: number | null; goalWeight: number | null; targetWeight: number | null; reasonCode: string; reasonFlags: string[]; nudges: { side: "GOAL" | "TARGET"; from: number; to: number; newScore: number }[] }
interface PmsBlock {
  goalPct: number | null; targetPct: number | null; score: number | null; people: number;
  goalMetrics: number; targetMetrics: number; goalEntries: number; targetEntries: number;
  person: { result: PmsResult; reason: { why: string; raise: string[] }; human: { wentWell: string | null; heldBack: string | null; nextStep: string | null; trend: string | null }; goalMetrics: number; targetMetrics: number; goalEntries: number; targetEntries: number } | null;
  charts: { period: string; goalPct: number | null; targetPct: number | null; score: number | null }[];
}
interface Cards { avgTargetPct: number | null; avgGoalPct: number | null; avgWorkingHrs: number | null; avgAllocatedHrs: number | null; targetEntries: number; goalEntries: number; weightedTarget: Weighted; weightedGoal: Weighted; people: number }
interface Report {
  level: "person" | "sub" | "dept" | "company"; quarters: QuarterRow[]; cards: Cards;
  charts: { target: { period: string; value: number }[]; goal: { period: string; value: number }[] };
  targetTable: TargetRow[]; goalTable: GoalRow[]; people: Person[]; pms: PmsBlock;
  /** supporting documents per entry: "TARGET:12" / "GOAL:34" → count */
  docs?: Record<string, number>;
}
export interface AddItem { id: number; name: string; unit: number | null; frequency: string | null; subDepartmentId: number; subDepartment: string }
export interface AddOptions { canAddGoal: boolean; empId?: string | null; periods?: string[]; targets: AddItem[]; people: { id: number; name: string; subDepartmentIds: number[] }[]; goals: AddItem[] }
type EntryRow = { id: number; type: "Target" | "Goal"; period: string; date: string; department: string; subDepartment: string; associate: string; name: string; expected: number | null; achieved: number | null; pct: number | null; frequency: string | null; remarks: string; entryPeriod?: string | null };

const data = <T,>(r: { data?: any }): T => r.data?.response ?? r.data?.data ?? r.data;
const errText = (e: any, fallback: string) => e?.response?.data?.message ?? fallback;
const weightsText = (w: number | null) => (w == null ? "—" : `${Math.round(w * 100)} / ${Math.round((1 - w) * 100)}`);

/** the PMS Dashboard's buttons: dark, orange on hover */
const DARK_BTN = "!bg-ink-900 !text-white !border-ink-900 data-[hover=true]:!bg-brand-500 data-[hover=true]:!border-brand-500 dark:!bg-white/10 dark:!border-white/20";
function PmsDashboardView() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [qs, setQs] = useState<number[]>(ALL_Q);
  const [custom, setCustom] = useState(false);
  const [from, setFrom] = useState(`${now.getFullYear()}-01-01`);
  const [to, setTo] = useState(`${now.getFullYear()}-12-31`);
  const [dept, setDept] = useState("");
  const [sub, setSub] = useState("");
  const [person, setPerson] = useState("");
  const [grain, setGrain] = useState<Grain>("quarter");
  const [excludeZero, setExcludeZero] = useState(false);
  const [tab, setTab] = useState<TabKey>("all");
  // One person in view (My PMS Dashboard, or a person opened in an overview): quarter tabs under the cards — "sel" = the quarters picked in the filters, "1".."4" = one quarter
  const [qTab, setQTab] = useState("sel");
  const [qReport, setQReport] = useState<Report | null>(null);
  const [qLoading, setQLoading] = useState(false);
  const [ctx, setCtx] = useState<Context | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [guideOpen, setGuideOpen] = useState(false);

  const kind = ctx?.viewer.kind ?? "employee";
  // Who sees what:
  //  - Admin / Super Admin: "My PMS Dashboard", "Team PMS Overview" (the people under them) and "PMS Overview" (the whole company)
  //  - EL / Manager / FL / Lead with a team: "My PMS Dashboard" first, then "Team PMS Overview" (their teammates)
  //  - everyone else (Associates, and leaders without a team): only "My PMS Dashboard"
  // Picking one person in an overview shows that person's figures only.
  const [view, setView] = useState<"mine" | "team" | "company">("mine");
  const scope = view === "team" ? "team" : "";
  const [ctxScope, setCtxScope] = useState("");
  const isAdmin = !!ctx?.viewer.admin;
  const hasTeam = kind === "lead" || isAdmin;
  /** true while only the viewer's own figures are shown */
  const isEmployee = kind === "employee" || (hasTeam && view === "mine");
  const years = useMemo(() => { const out: number[] = []; for (let y = Math.max(now.getFullYear(), FIRST_YEAR); y >= FIRST_YEAR; y--) out.push(y); return out; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── period (same behaviour as the Performance Report) ──
  const pickQuarters = (list: number[], y = year) => { const q = [...new Set(list)].sort(); setQs(q); setCustom(false); const r = rangeOfQuarters(q, y); setFrom(r[0]); setTo(r[1]); };
  const periodKeys = custom ? new Set(["custom"]) : new Set([...(qs.length === 4 ? ["all"] : []), ...qs.map((q) => `Q${q}`)]);
  const onPeriod = (keys: Set<string>) => {
    const added = [...keys].filter((k) => !periodKeys.has(k)), removed = [...periodKeys].filter((k) => !keys.has(k));
    if (added.includes("custom")) { setCustom(true); return; }
    if (added.includes("all")) { pickQuarters(ALL_Q); return; }
    if (removed.includes("all") && !added.length) { const q = qs.filter((x) => keys.has(`Q${x}`)); pickQuarters(q.length < 4 ? q : [Math.ceil((now.getMonth() + 1) / 3)]); return; }
    const next = [...(custom ? [] : qs).filter((q) => !removed.includes(`Q${q}`)), ...added.filter((k) => k[0] === "Q").map((k) => Number(k[1]))];
    if (next.length) pickQuarters(next);
  };
  const periodText = custom ? "Custom dates" : qs.length === 4 ? "All quarters" : qs.map((q) => `Q${q}`).join(" + ");
  const datePresets = useMemo(() => [
    { name: `Year ${year}`, start: `${year}-01-01`, end: `${year}-12-31` },
    ...ALL_Q.map((q) => { const r = rangeOfQuarters([q], year); return { name: `Q${q} ${year}`, start: r[0], end: r[1] }; }),
  ], [year]);

  // ── who is looking + filter lists ──
  useEffect(() => {
    if (!from || !to || from > to) return;
    axios.get(`${BASE}/context`, { params: { from, to, scope: scope || undefined } }).then((r) => { setCtx(data<Context>(r)); setCtxScope(scope); }).catch((e) => setError(errText(e, "Could not load your access. Please refresh.")));
  }, [from, to, scope]);
  const options = ctx?.options;
  const subs = useMemo(() => (options?.subDepartments ?? []).filter((s) => dept === "" || String(s.departmentId) === dept), [options, dept]);
  const people = useMemo(() => {
    const ok = new Set(subs.map((s) => s.id)); const m = new Map<number, string>();
    for (const p of options?.people ?? []) if (sub ? String(p.subDepartmentId) === sub : ok.has(p.subDepartmentId)) m.set(p.id, p.name);
    return [...m.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [options, subs, sub]);
  useEffect(() => { if (sub && !subs.some((s) => String(s.id) === sub)) setSub(""); }, [subs, sub]);
  useEffect(() => { if (person && options && !people.some((p) => String(p.id) === person)) setPerson(""); }, [people, person, options]);

  const load = useCallback(() => {
    if (!ctx || ctxScope !== scope || !from || !to) return;
    if (from > to) { setError("The start date must be on or before the end date."); return; }
    setLoading(true); setError("");
    const own = isEmployee;
    axios.post(`${BASE}/report`, { from, to, scope: scope || null, quarters: custom || qs.length === 4 ? null : qs, departmentId: own || dept === "" ? null : Number(dept), subDepartmentId: own || !sub ? null : Number(sub), userId: own ? ctx.viewer.id : person ? Number(person) : null, grain, excludeZero })
      .then((r) => setReport(data<Report>(r)))
      .catch((e) => { setReport(null); setError(errText(e, "Could not load the figures. Please try again.")); })
      .finally(() => setLoading(false));
  }, [ctx, ctxScope, scope, from, to, qs, custom, dept, sub, person, grain, excludeZero, isEmployee]);
  useEffect(() => { load(); }, [load]);
  const switchView = (v: "mine" | "team" | "company") => { if (v === view) return; setReport(null); setView(v); };

  // ── quarter tabs (My PMS Dashboard): one quarter's own figures, loaded when its tab is opened ──
  const qsKey = qs.join(",");
  const focusId = isEmployee ? ctx?.viewer.id ?? null : person ? Number(person) : null; // one person in view
  useEffect(() => { setQTab("sel"); }, [year, custom, qsKey, view, focusId]);
  // with several quarters picked the page shows one quarter at a time (the last by default); no "all quarters" tab
  const tabsOn = focusId != null && !custom && qs.length >= 2;
  const qt = tabsOn ? (qTab !== "sel" && qs.includes(Number(qTab)) ? qTab : String(Math.max(...qs))) : qTab;
  useEffect(() => {
    if (focusId == null || qt === "sel") { setQReport(null); return; }
    const q = Number(qt); const r = rangeOfQuarters([q], year);
    let live = true; setQLoading(true); setQReport(null);
    axios.post(`${BASE}/report`, { from: r[0], to: r[1], quarters: [q], departmentId: null, subDepartmentId: null, userId: focusId, grain, excludeZero })
      .then((res) => { if (live) setQReport(data<Report>(res)); })
      .catch((e) => { if (live) setError(errText(e, "Could not load this quarter. Please try again.")); })
      .finally(() => { if (live) setQLoading(false); });
    return () => { live = false; };
  }, [focusId, qt, year, grain, excludeZero]);
  const selText = custom ? `${fmtDate(from)} – ${fmtDate(to)}` : qs.map((q) => `Q${q}`).join(" + ");
  /** the quarters a tab covers, e.g. "Q1 + Q2 2026" or "Q3 2026" */
  const qWhy = qt !== "sel" ? `Q${qt} ${year}` : custom ? selText : `${selText} ${year}`;

  const reset = () => { setDept(""); setSub(""); setPerson(""); setGrain("quarter"); setExcludeZero(false); setYear(now.getFullYear()); pickQuarters(ALL_Q, now.getFullYear()); };
  const sel = (v: string) => (v === "" ? new Set<string>(["__all"]) : new Set([v]));
  const val = (k: unknown) => { const v = String(Array.from(k as Set<string>)[0] ?? "__all"); return v === "__all" ? "" : v; };

  // ── whose figures these are ──
  const c = report?.cards;
  const focus = focusId != null ? report?.people.find((p) => p.userId === focusId) : undefined;
  const focusName = isEmployee ? "Your" : focus ? `${focus.name}'s` : person ? `${people.find((p) => String(p.id) === person)?.name ?? "This person"}'s` : null;
  const scopeName = isEmployee ? `${hasTeam ? "Your own" : "Your"} targets and goals` : person ? people.find((p) => String(p.id) === person)?.name : sub ? subs.find((s) => String(s.id) === sub)?.name : dept !== "" ? options?.departments.find((d) => String(d.id) === dept)?.name : options && !options.allCompany ? "You and your team" : "All company";
  // a person opened in an overview: from the top, and back to the Team scores table they were picked from
  const pageTop = useRef<HTMLElement>(null);
  const teamScores = useRef<HTMLDivElement>(null);
  const backToTable = useRef(false);
  const openPerson = (id: number) => { setPerson(String(id)); window.scrollTo({ top: 0 }); pageTop.current?.scrollIntoView({ block: "start" }); };
  const closePerson = () => { backToTable.current = true; setReport(null); setPerson(""); };
  useEffect(() => {
    if (!backToTable.current || person || !report || loading) return;
    backToTable.current = false;
    const t = setTimeout(() => teamScores.current?.scrollIntoView({ block: "start" }), 60);
    return () => clearTimeout(t);
  }, [person, report, loading]);
  const title = !isEmployee && person ? `${people.find((p) => String(p.id) === person)?.name ?? "Associate"}’s PMS Dashboard` : isEmployee ? "My PMS Dashboard" : kind === "admin" ? "PMS Overview" : "Team PMS Overview";
  useCrumbs([{ label: title }]);

  // ── department breakdown (Team PMS Overview): each person counts once in their sub department; a department is
  // the average of its sub departments, like the figures above ──
  const deptRows = useMemo(() => {
    const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null; };
    type Agg = { goal: number | null; target: number | null; score: number | null; people: number };
    const agg = (ps: Person[]): Agg => ({ goal: avg(ps.map((p) => p.pms.goalPct)), target: avg(ps.map((p) => p.pms.targetPct)), score: avg(ps.map((p) => p.pms.score)), people: ps.length });
    const of = (subs: Agg[]): Agg => ({ goal: avg(subs.map((x) => x.goal)), target: avg(subs.map((x) => x.target)), score: avg(subs.map((x) => x.score)), people: subs.reduce((a, x) => a + x.people, 0) });
    const byDept = new Map<string, Map<string, Person[]>>();
    for (const p of report?.people ?? []) {
      const d = p.department.split(", ")[0] || "No Department", sname = p.subDepartment.split(", ")[0] || "—";
      const m = byDept.get(d) ?? new Map<string, Person[]>(); m.set(sname, [...(m.get(sname) ?? []), p]); byDept.set(d, m);
    }
    return [...byDept.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, m]) => {
      const subsList = [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([name, ps]) => ({ name, ...agg(ps) }));
      return { name: d, ...of(subsList), subs: subsList };
    });
  }, [report]);
  const [openDept, setOpenDept] = useState<Set<string>>(new Set());

  // ── cards: Avg Goal %, Avg Target % and the PMS Score (Model X, worked out on the server) ──
  const m = report?.pms;
  const one = m?.person ?? null;
  // what the quarter tab shows (why this score, charts, entries); the cards always follow the filters
  const shown = focusId != null && qt !== "sel" ? qReport : report;
  const sm = shown?.pms;
  const sone = sm?.person ?? null;
  const entries = (n: number, w: string) => `${n.toLocaleString("en-IN")} ${w} entr${n === 1 ? "y" : "ies"}`;
  const plural = (n: number, w: string) => `${n.toLocaleString("en-IN")} ${w}${n === 1 ? "" : "s"}`;
  const avgLines = (k: "goal" | "target"): string[] => {
    if (!m) return [];
    const metrics = k === "goal" ? (one ? one.goalMetrics : m.goalMetrics) : (one ? one.targetMetrics : m.targetMetrics);
    const entries = k === "goal" ? (one ? one.goalEntries : m.goalEntries) : (one ? one.targetEntries : m.targetEntries);
    const v = k === "goal" ? m.goalPct : m.targetPct;
    if (v == null) return [`No ${k} entries in the selected quarters`];
    return [
      `${plural(metrics, k)} · ${plural(entries, "entry")}`,
      `Each ${k}'s entries are averaged, then the ${k}s are averaged, so every ${k} counts the same. Entries with nothing expected are left out; a repeated entry counts once.`,
      ...(one ? [] : ["Then each person's figure, averaged person → sub department → department → company."]),
      `= ${v.toFixed(2)}%`,
    ];
  };
  const scoreLines = (): string[] => {
    if (!m) return [];
    if (!one) return m.score == null ? ["Nobody has both goal and target figures in these quarters"] : [`Each person's PMS score, averaged person → sub department → department → company (${plural(report?.people.filter((p) => p.pms.score != null).length ?? 0, "person")} with a score)`, `= ${m.score.toFixed(2)}%`];
    const r = one.result;
    if (r.score == null) return [r.reasonCode === "NO_GOAL" ? "No goal figures in these quarters, so there is no PMS score" : r.reasonCode === "NO_TARGET" ? "No target figures in these quarters, so there is no PMS score" : "No goal or target figures in these quarters"];
    const w = r.goalWeight!, gc = r.goalCredited!, tc = r.targetCredited!;
    const std = Math.abs(w - 0.6) < 0.0005;
    return [
      `Goal ${(r.goalPct! * 100).toFixed(2)}%, Target ${(r.targetPct! * 100).toFixed(2)}% → weights Goal ${Math.round(w * 1000) / 10}% / Target ${Math.round((1 - w) * 1000) / 10}% (${std ? "standard" : "set in Weightage, standard is 60 / 40"})`,
      ...(r.reasonFlags.includes("FLOOR_APPLIED") ? ["Below 5% counts as 5%"] : []), ...(r.reasonFlags.includes("CAP_APPLIED") ? ["Above 150% counts as 150%"] : []),
      `Score = ${gc.toFixed(4)}^${w.toFixed(2)} × ${tc.toFixed(4)}^${(1 - w).toFixed(2)} = ${(r.score * 100).toFixed(2)}%`,
    ];
  };
  const cards = [
    { key: "goal", title: "Goal %", v: m?.goalPct ?? null, meta: m ? `${entries(one ? one.goalEntries : m.goalEntries, "goal")} · monthly average` : "", lines: avgLines("goal"), weighted: false },
    { key: "target", title: "Target %", v: m?.targetPct ?? null, meta: m ? `${entries(one ? one.targetEntries : m.targetEntries, "target")} · monthly average` : "", lines: avgLines("target"), weighted: false },
    { key: "score", title: "PMS Score", v: m?.score ?? null, meta: one?.result.goalWeight != null ? `Goal ${weightsText(one.result.goalWeight)} Target` : m && !one ? "PMS Goal + PMS Target" : "", lines: scoreLines(), weighted: true },
  ];

  // ── the target and goal entries behind the figures (same tables as Target & Goals) ──
  const { tCols, gCols, aCols } = useMemo(() => entryColumns(isEmployee), [isEmployee]);
  const tRows = useMemo(() => newestFirst(shown?.targetTable ?? []), [shown]);
  const gRows = useMemo(() => newestFirst(shown?.goalTable ?? []), [shown]);
  const aRows = useMemo(() => newestFirst<EntryRow>([
    ...tRows.map((r): EntryRow => ({ id: r.id, type: "Target", period: r.period, date: r.date, department: r.department, subDepartment: r.subDepartment, associate: r.associate, name: r.targetName, expected: r.expected, achieved: r.achieved, pct: r.pct, frequency: r.frequency, remarks: r.remarks })),
    ...gRows.map((r): EntryRow => ({ id: r.id, type: "Goal", period: r.period, date: r.date, department: r.department, subDepartment: r.subDepartment, associate: r.associate, name: r.goalName, expected: r.expected, achieved: r.achieved, pct: r.pct, frequency: r.frequency, remarks: r.remarks })),
  ]), [tRows, gRows]);
  const downloadExcel = async () => {
    const XLSX = await import("xlsx");
    const sheet = (rows: unknown[][]) => { const ws = XLSX.utils.aoa_to_sheet(rows); ws["!cols"] = rows[0]!.map((_, i) => ({ wch: Math.min(50, Math.max(10, ...rows.map((r) => String(r[i] ?? "").length + 2))) })); return ws; };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet([["Period", "Date", "Department", "Sub Department", "Associate", "Goal", "Expected", "Achieved", "% Achieved", "Frequency", "Comments"],
      ...gRows.map((r) => [periodLabel(r.period, grain), r.date, r.department, r.subDepartment, r.associate, r.goalName, r.expected ?? "", r.achieved ?? "", r.pct ?? "", r.frequency ?? "", r.remarks])]), "Goals");
    XLSX.utils.book_append_sheet(wb, sheet([["Period", "Date", "Department", "Sub Department", "Associate", "Target", "Expected", "Achieved", "% Achieved", "Allocated Time", "Time Taken", "Frequency", "Remarks"],
      ...tRows.map((r) => [periodLabel(r.period, grain), r.date, r.department, r.subDepartment, r.associate, r.targetName, r.expected ?? "", r.achieved ?? "", r.pct ?? "", hm(r.allocatedHrs), hm(r.takenHrs), r.frequency ?? "", r.remarks])]), "Targets");
    const slug = String(scopeName ?? "all").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    XLSX.writeFile(wb, `pms-dashboard-${slug}-${from}-to-${to}.xlsx`);
  };

  const showTeam = !isEmployee && focusId == null && (report?.people.length ?? 0) > 0;
  const entryTabs = (rep: Report | null) => (
    <Tabs aria-label="Show" selectedKey={tab} onSelectionChange={(k) => setTab(String(k) as TabKey)}>
      <Tab key="all" title={`All${rep ? ` (${(rep.targetTable.length + rep.goalTable.length).toLocaleString("en-IN")})` : ""}`} />
      <Tab key="goals" title={`Goals${rep ? ` (${rep.goalTable.length.toLocaleString("en-IN")})` : ""}`} />
      <Tab key="targets" title={`Targets${rep ? ` (${rep.targetTable.length.toLocaleString("en-IN")})` : ""}`} />
    </Tabs>
  );

  // the charts follow the filters above (never the quarter tab); they sit below the cards and above the quarter tabs
  const chartsEl = (
      <div className={`grid grid-cols-1 gap-5 xl:grid-cols-3`}>
        <Card className="p-5">
          <div className="mb-2 flex items-baseline gap-2"><h2 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">Goal %</h2><span className="text-xs text-ink-500">by {grain}</span></div>
          <BarChart points={(m?.charts ?? []).filter((x) => x.goalPct != null).map((x) => ({ period: x.period, value: x.goalPct! }))} grain={grain} empty="No goals for this selection." />
        </Card>
        <Card className="p-5">
          <div className="mb-2 flex items-baseline gap-2"><h2 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">Target %</h2><span className="text-xs text-ink-500">by {grain}</span></div>
          <BarChart points={(m?.charts ?? []).filter((x) => x.targetPct != null).map((x) => ({ period: x.period, value: x.targetPct! }))} grain={grain} empty="No target data for this selection." />
        </Card>
        <Card className="p-5">
          <div className="mb-2 flex items-baseline gap-2"><h2 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">PMS Score</h2><span className="text-xs text-ink-500">by {grain}</span></div>
          <BarChart points={(m?.charts ?? []).filter((x) => x.score != null).map((x) => ({ period: x.period, value: x.score! }))} grain={grain} empty="Needs both goal and target figures in a period." />
        </Card>
      </div>
  );

  return (
    <section ref={pageTop} className="flex scroll-mt-24 flex-col gap-5">
      {!isEmployee && person && (
        <div><BackButton onPress={closePerson}>Back to Team scores</BackButton></div>
      )}
      {/* header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Dashboard</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink-900 dark:text-white">{title}</h1>
          <p className="mt-1 text-sm text-ink-500">{scopeName ?? "…"} · {custom || qs.length === 4 ? "" : `${periodText} ${year} · `}{fmtDate(from)} – {fmtDate(to)}{c && c.people > 1 ? ` · ${c.people} people` : ""}</p>
        </div>
        <Button size="sm" variant="solid" className={DARK_BTN} startContent={<Calculator size={15} />} onPress={() => setGuideOpen(true)}>{isEmployee ? "How your score is calculated" : "How the score is calculated"}</Button>
      </div>
      <ScoreGuide open={guideOpen} onClose={() => setGuideOpen(false)} />
      {hasTeam && (
        <Tabs aria-label="Dashboard view" selectedKey={view} onSelectionChange={(k) => switchView(String(k) as "mine" | "team" | "company")} color="primary">
          <Tab key="mine" title="My PMS Dashboard" />
          <Tab key="team" title="Team PMS Overview" />
          {isAdmin ? <Tab key="company" title="Company PMS Overview" /> : null}
        </Tabs>
      )}

      {/* filters */}
      <Card className="p-5">
        <div className="mb-3 flex items-center gap-3">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">Filters</h2>
          <Button size="sm" variant="solid" className={`ml-auto ${DARK_BTN}`} onPress={reset}>Reset</Button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {!isEmployee && (
            <>
              <Select label="Department" size="sm" selectedKeys={sel(dept)} disallowEmptySelection onSelectionChange={(k) => { setDept(val(k)); setSub(""); setPerson(""); }}>
                {[{ id: "__all", name: options && !options.allCompany ? "All my departments" : "All departments" }, ...(options?.departments ?? []).map((d) => ({ id: String(d.id), name: d.name }))].map((d) => <SelectItem key={d.id}>{d.name}</SelectItem>)}
              </Select>
              <Select label="Sub Department" size="sm" selectedKeys={sel(sub)} disallowEmptySelection onSelectionChange={(k) => { setSub(val(k)); setPerson(""); }}>
                {[{ id: "__all", name: "All sub departments" }, ...subs.map((s) => ({ id: String(s.id), name: s.name }))].map((s) => <SelectItem key={s.id}>{s.name}</SelectItem>)}
              </Select>
              <Autocomplete key={`${dept}-${sub}-${people.length}`} label="Associate" size="sm" placeholder="All associates — type a name" selectedKey={person || null} onSelectionChange={(k) => setPerson(k == null ? "" : String(k))} defaultItems={people.map((p) => ({ id: String(p.id), name: p.name }))}>
                {(p: { id: string; name: string }) => <AutocompleteItem key={p.id}>{p.name}</AutocompleteItem>}
              </Autocomplete>
            </>
          )}
          <Select label="Year" size="sm" selectedKeys={new Set([String(year)])} disallowEmptySelection onSelectionChange={(k) => { const y = Number(Array.from(k)[0]); setYear(y); pickQuarters(custom ? ALL_Q : qs, y); }}>
            {years.map((y) => <SelectItem key={String(y)}>{String(y)}</SelectItem>)}
          </Select>
          <Select label="View by" size="sm" selectedKeys={new Set([grain])} disallowEmptySelection onSelectionChange={(k) => setGrain(String(Array.from(k)[0]) as Grain)}>
            <SelectItem key="day">Day</SelectItem><SelectItem key="month">Month</SelectItem><SelectItem key="quarter">Quarter</SelectItem><SelectItem key="year">Year</SelectItem>
          </Select>
          <Select label="Period" size="sm" selectionMode="multiple" selectedKeys={periodKeys} disallowEmptySelection renderValue={() => periodText} onSelectionChange={(k) => onPeriod(new Set(Array.from(k as Set<string>).map(String)))}>
            {PERIODS.map(([k, l]) => <SelectItem key={k}>{l}</SelectItem>)}
          </Select>
          <div className={isEmployee ? "" : "sm:col-span-2"}>
            <DateRangeField fieldLabel="Dates" maxToday={false} presets={datePresets} value={{ start: from, end: to }} onChange={(r) => { setFrom(r.start); setTo(r.end); setCustom(true); }} />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Checkbox size="sm" isSelected={excludeZero} onValueChange={setExcludeZero}>Exclude days with no target set (0%)</Checkbox>
          {loading && <span className="flex items-center gap-2 text-xs text-ink-500"><Spinner size="sm" /> Loading…</span>}
          {error && <span className="text-sm text-rose-600">{error}</span>}
        </div>
      </Card>

      {/* headline cards */}
      <div className={`grid grid-cols-1 gap-3 sm:grid-cols-3`}>
        {cards.map((k) => (
          <Card key={k.key} className={`flex h-full flex-col border-t-[3px] p-5 ${k.weighted ? "border-t-brand-600" : "border-t-ink-900 dark:border-t-white"}`}>
            <div className="flex items-start justify-between gap-2">
              <p className="eyebrow line-clamp-2 min-h-[2.6em] leading-snug">{k.title}</p>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${k.weighted ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300" : "bg-ink-100 text-ink-600 dark:bg-white/10 dark:text-ink-300"}`}>{k.weighted ? "Score" : "Average"}</span>
            </div>
            <p className="mt-2 text-3xl font-extrabold tabular-nums leading-none text-ink-900 dark:text-white">{pct(k.v)}</p>
            <p className="mt-1.5 min-h-[1.25rem] text-xs text-ink-500">{k.meta}</p>
            <Meter v={k.v} weighted={k.weighted} />
          </Card>
        ))}
      </div>

      {chartsEl}

      {/* quarter tabs (one person in view): the picked quarters together, then each quarter on its own */}
      {tabsOn && (
        <div className="flex flex-wrap items-center gap-3">
          <Tabs aria-label="Quarter" selectedKey={qt} onSelectionChange={(k) => setQTab(String(k))} color="primary" variant="underlined">
            {qs.map((q) => <Tab key={String(q)} title={`Q${q}`} />)}
          </Tabs>
          {qLoading && <span className="flex items-center gap-2 text-xs text-ink-500"><Spinner size="sm" /> Loading Q{qt}…</span>}
        </div>
      )}

      {/* why this score (one person): what went well, what held it back, the next step, and what would raise it most */}
      {focusId != null && shown && !sone && !qLoading && (
        <Card className="p-5 text-sm text-ink-500">No PMS figures for {qWhy}.</Card>
      )}
      {focusId != null && sone && (() => { const one = sone; return (
        <Card className="border-l-[3px] border-l-brand-600 p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Lightbulb size={16} className="text-brand-600" />
            <h2 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">{focusName === "Your" ? "How is My Score Calculated" : `How is ${focusName}'s Score Calculated`}</h2>
            <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">{qWhy}</span>
            {one.human.trend && (
              <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-semibold ${one.human.trend.startsWith("Up") ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" : one.human.trend.startsWith("Down") ? "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300" : "bg-ink-100 text-ink-600 dark:bg-white/10 dark:text-ink-300"}`}>{one.human.trend}</span>
            )}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {([
              ["What went well", one.human.wentWell, "border-l-emerald-500"],
              ["What held it back", one.human.heldBack, "border-l-amber-500"],
              [focusName === "Your" ? "Your next step" : "Next step", one.human.nextStep, "border-l-brand-600"],
            ] as const).filter(([, text]) => !!text).map(([label, text, tone]) => (
              <div key={label} className={`border border-l-[3px] border-ink-200 bg-white p-3 dark:border-white/10 dark:bg-ink-900 ${tone}`}>
                <p className="eyebrow mb-1">{label}</p>
                <p className="text-sm leading-relaxed text-ink-700 dark:text-ink-200">{text}</p>
              </div>
            ))}
          </div>
          {(one.result.reasonFlags.includes("FLOOR_APPLIED") || one.result.reasonFlags.includes("CAP_APPLIED")) && (
            <p className="mt-3 text-xs text-ink-500">{[one.result.reasonFlags.includes("FLOOR_APPLIED") && "Anything below 5% is counted as 5%.", one.result.reasonFlags.includes("CAP_APPLIED") && "Anything above 150% is counted as 150%."].filter(Boolean).join(" ")}</p>
          )}
        </Card>
      ); })()}

      {/* department-wise (Team PMS Overview) */}
      {!isEmployee && focusId == null && deptRows.length > 0 && (
        <Card className="p-5">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">By department</h2>
            <span className="text-xs text-ink-500">Each person's Avg Goal %, Avg Target % and PMS Score; a sub department is the average of its people and a department the average of its sub departments. Open a department to see its sub departments.</span>
          </div>
          <div className="overflow-x-auto border border-ink-200 dark:border-white/10">
            <table className="w-full text-sm">
              <thead className="bg-ink-50 dark:bg-ink-800">
                <tr className="text-left">{["Department / sub department", "People", "Avg Goal %", "Avg Target %", "PMS Score"].map((h, i) => <th key={h} className={`whitespace-nowrap px-3 py-2.5 ${i >= 1 ? "text-right" : ""}`}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {deptRows.flatMap((d) => {
                  const isOpen = openDept.has(d.name);
                  const cells = (x: { people: number; goal: number | null; target: number | null; score: number | null }) => (
                    <>
                      <td className="px-3 py-2 text-right tabular-nums">{x.people}</td>
                      <td className="px-3 py-2 text-right"><PctChip v={x.goal} /></td>
                      <td className="px-3 py-2 text-right"><PctChip v={x.target} /></td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{pct(x.score)}</td>
                    </>
                  );
                  return [
                    <tr key={d.name} className="border-t border-ink-100 bg-white dark:border-white/5 dark:bg-ink-900">
                      <td className="px-3 py-2">
                        <button type="button" className="inline-flex items-center gap-1.5 font-semibold text-ink-900 hover:text-brand-600 focus-ring dark:text-white" aria-expanded={isOpen}
                          onClick={() => setOpenDept((s) => { const n = new Set(s); if (n.has(d.name)) n.delete(d.name); else n.add(d.name); return n; })}>
                          <ChevronDown size={14} className={`transition-transform ${isOpen ? "" : "-rotate-90"}`} />{d.name}
                        </button>
                        <span className="ml-2 text-xs text-ink-500">{d.subs.length} sub dept{d.subs.length === 1 ? "" : "s"}</span>
                      </td>
                      {cells(d)}
                    </tr>,
                    ...(isOpen ? d.subs.map((s) => (
                      <tr key={`${d.name}|${s.name}`} className="border-t border-ink-100 dark:border-white/5">
                        <td className="py-2 pl-10 pr-3 text-ink-700 dark:text-ink-200">{s.name}</td>
                        {cells(s)}
                      </tr>
                    )) : []),
                  ];
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* team scores: each person's Model X figures */}
      {showTeam && report && (
        <div ref={teamScores} className="scroll-mt-24"><Card className="p-5">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">Team scores</h2>
            <span className="text-xs text-ink-500">Each person's own figures for these filters. Weights are set automatically (70 / 30 when Goal is ahead, else 50 / 50). Click a name to see only them.</span>
          </div>
          <div className="max-h-[520px] overflow-auto border border-ink-200 dark:border-white/10">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-ink-50 dark:bg-ink-800">
                <tr className="text-left">
                  {["Associate", "Sub Department", "Avg Goal %", "Avg Target %", "Weights (goal / target)", "PMS Score"].map((h, i) => <th key={h} className={`whitespace-nowrap px-3 py-2.5 ${i === 2 || i === 3 || i === 5 ? "text-right" : ""}`}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {report.people.map((p) => (
                    <tr key={p.userId} className="border-t border-ink-100 align-middle hover:bg-brand-50/40 dark:border-white/5 dark:hover:bg-white/5">
                      <td className="whitespace-nowrap px-3 py-2"><button type="button" className="font-semibold text-ink-900 hover:text-brand-600 focus-ring dark:text-white" onClick={() => openPerson(p.userId)}>{p.name}</button></td>
                      <td className="px-3 py-2 text-ink-600 dark:text-ink-300">{p.subDepartment || "—"}</td>
                      <td className="px-3 py-2 text-right"><PctChip v={p.pms.goalPct} /></td>
                      <td className="px-3 py-2 text-right"><PctChip v={p.pms.targetPct} /></td>
                      <td className="whitespace-nowrap px-3 py-2 tabular-nums text-ink-700 dark:text-ink-200">{weightsText(p.pms.goalWeight)}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{pct(p.pms.score)}</td>
                    </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card></div>
      )}

      {/* the entries behind the figures, for the filters above (My PMS Dashboard: for the open quarter tab) */}
      {entryTabs(shown)}
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="solid" className={DARK_BTN} onPress={downloadExcel} isDisabled={!aRows.length}>Download Goal + Target Excel</Button>
        <span className="text-xs text-ink-500">{`${tRows.length.toLocaleString("en-IN")} target + ${gRows.length.toLocaleString("en-IN")} goal rows for the filters above (Goals and Targets on separate sheets)`}</span>
      </div>
      {tab === "all" && <DataTable defaultSort={NEWEST} title="Target & goal entries" note={`${aRows.length} rows · newest first`} cols={aCols} rows={aRows} csvName={`target-goals-${from}-to-${to}.csv`} empty="No targets or goals match these filters." />}
      {tab === "goals" && <DataTable defaultSort={NEWEST} title="Goal performance" note={`${gRows.length} rows · newest first`} cols={gCols} rows={gRows} csvName={`goal-performance-${from}-to-${to}.csv`} empty="No goals match these filters." />}
      {tab === "targets" && <DataTable defaultSort={NEWEST} title="Target performance" note={`${tRows.length} rows · newest first`} cols={tCols} rows={tRows} csvName={`target-performance-${from}-to-${to}.csv`} empty="No target entries match these filters." />}

    </section>
  );
}

// ── entries: the Target & Goals page ──
const remarksCell = (r: { remarks: string }) => (r.remarks ? <span className="line-clamp-2" title={r.remarks}>{r.remarks}</span> : <span className="text-ink-400">—</span>);
const dayCol = <T extends { date: string }>(): Col<T> => ({ key: "date" as keyof T & string, label: "Date", render: (r) => periodLabel(r.date, "day"), csv: (r) => r.date });
/** what period the entry's figure covers (Daily … Annually); older entries have none */
const PERIOD_NAME: Record<string, string> = { DAILY: "Daily", WEEKLY: "Weekly", MONTHLY: "Monthly", QUARTERLY: "Quarterly", ANNUALLY: "Annually" };
const periodCol = <T extends { entryPeriod?: string | null }>(): Col<T> => ({ key: "entryPeriod" as keyof T & string, label: "Period", render: (r) => PERIOD_NAME[String(r.entryPeriod)] ?? "Daily", csv: (r) => PERIOD_NAME[String(r.entryPeriod)] ?? "Daily" });
/** the "Docs" column: count of supporting documents, opens the documents window (rule rows have no entry: id < 0) */
type DocsCol = { counts: Record<string, number>; open: (type: EntryKind, id: number, title: string) => void };
function docsColumn<T extends { id: number; date: string }>(d: DocsCol | undefined, typeOf: (r: T) => EntryKind, nameOf: (r: T) => string): Col<T>[] {
  if (!d) return [];
  return [{
    key: "id" as keyof T & string, label: "Docs",
    render: (r) => (r.id > 0 ? <DocsCell count={d.counts[`${typeOf(r)}:${r.id}`] ?? 0} onOpen={() => d.open(typeOf(r), r.id, `${nameOf(r)} · ${periodLabel(r.date, "day")}`)} /> : <span className="text-ink-400">—</span>),
    csv: (r) => d.counts[`${typeOf(r)}:${r.id}`] ?? 0,
  }];
}
function entryColumns(isEmployee: boolean, docs?: DocsCol) {
  const who = <T,>(): Col<T>[] => (isEmployee ? [] : [{ key: "associate" as keyof T & string, label: "Associate" }]);
  const tCols: Col<TargetRow>[] = [
    dayCol<TargetRow>(), periodCol<TargetRow>(), ...who<TargetRow>(), { key: "subDepartment", label: "Sub Department" }, { key: "targetName", label: "Target" },
    { key: "expected", label: "Expected", num: true, render: (r) => num(r.expected) }, { key: "achieved", label: "Achieved", num: true, render: (r) => num(r.achieved) },
    { key: "pct", label: "% Achieved", num: true, render: (r) => <PctChip v={r.pct} /> },
    { key: "takenHrs", label: "Time Taken", num: true, render: (r) => hm(r.takenHrs), csv: (r) => hm(r.takenHrs) },
    { key: "frequency", label: "Frequency" }, { key: "remarks", label: "Remarks", render: remarksCell },
    ...docsColumn<TargetRow>(docs, () => "TARGET", (r) => r.targetName),
  ];
  const gCols: Col<GoalRow>[] = [
    dayCol<GoalRow>(), periodCol<GoalRow>(), ...who<GoalRow>(), { key: "subDepartment", label: "Sub Department" }, { key: "goalName", label: "Goal" },
    { key: "expected", label: "Expected", num: true, render: (r) => num(r.expected) }, { key: "achieved", label: "Achieved", num: true, render: (r) => num(r.achieved) },
    { key: "pct", label: "% Achieved", num: true, render: (r) => <PctChip v={r.pct} /> },
    { key: "frequency", label: "Frequency" }, { key: "remarks", label: "Comments", render: remarksCell },
    ...docsColumn<GoalRow>(docs, () => "GOAL", (r) => r.goalName),
  ];
  const aCols: Col<EntryRow>[] = [
    { key: "type", label: "Type", render: (r) => <span className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${r.type === "Goal" ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300" : "bg-ink-100 text-ink-700 dark:bg-white/10 dark:text-ink-200"}`}>{r.type}</span>, csv: (r) => r.type },
    dayCol<EntryRow>(), periodCol<EntryRow>(), ...who<EntryRow>(), { key: "subDepartment", label: "Sub Department" }, { key: "name", label: "Target / Goal" },
    { key: "expected", label: "Expected", num: true, render: (r) => num(r.expected) }, { key: "achieved", label: "Achieved", num: true, render: (r) => num(r.achieved) },
    { key: "pct", label: "% Achieved", num: true, render: (r) => <PctChip v={r.pct} /> },
    { key: "frequency", label: "Frequency" }, { key: "remarks", label: "Remarks", render: remarksCell },
    ...docsColumn<EntryRow>(docs, (r) => (r.type === "Goal" ? "GOAL" : "TARGET"), (r) => r.name),
  ];
  return { tCols, gCols, aCols };
}
/** entries tables open newest first (click a column to sort by it) */
const NEWEST = { k: "date", d: -1 as const };
const newestFirst = <T extends { date: string; associate: string }>(rows: T[]) => [...rows].sort((a, b) => b.date.localeCompare(a.date) || a.associate.localeCompare(b.associate));

/** PMS → Target & Goals: each target and goal entry; everyone adds their own targets, only Admins add goals */
function TargetGoalsList() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [quarter, setQuarter] = useState("all");
  const [sub, setSub] = useState("");
  const [person, setPerson] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<TabKey>("all");
  const [ctx, setCtx] = useState<Context | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState<"target" | "goal" | null>(() => { const a = new URLSearchParams(window.location.search).get("add"); return a === "target" || a === "goal" ? a : null; });
  const [from, to] = quarter === "all" ? [`${year}-01-01`, `${year}-12-31`] : rangeOfQuarters([Number(quarter)], year);
  const years = useMemo(() => { const out: number[] = []; for (let y = Math.max(now.getFullYear(), FIRST_YEAR); y >= FIRST_YEAR; y--) out.push(y); return out; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // "My Target & Goals" (own entries, shown first); anyone with a team also gets "Team Target & Goals" (their team by the
  // Hierarchy). An Admin gets all three: My, Team (the people under them, as a manager) and Company (everyone).
  const [view, setView] = useState<"mine" | "team" | "company">("mine");
  const scope = view === "team" ? "team" : "";
  const [ctxScope, setCtxScope] = useState("");
  useEffect(() => {
    axios.get(`${BASE}/context`, { params: { from, to, scope: scope || undefined } }).then((r) => { setCtx(data<Context>(r)); setCtxScope(scope); }).catch((e) => setError(errText(e, "Could not load your access. Please refresh.")));
  }, [from, to, scope]);
  const isAdmin = !!ctx?.viewer.admin;
  const hasTeam = isAdmin || (ctx?.viewer.kind ?? "employee") !== "employee";
  /** true while only the viewer's own entries are shown */
  const isEmployee = !hasTeam || view === "mine";
  const switchView = (v: "mine" | "team" | "company") => { if (v === view) return; setReport(null); setView(v); };
  useCrumbs([{ label: isEmployee ? "My Target & Goals" : view === "company" ? "Company Target & Goals" : "Team Target & Goals" }]);
  const subs = ctx?.options.subDepartments ?? [];
  const people = useMemo(() => {
    const m = new Map<number, string>();
    for (const p of ctx?.options.people ?? []) if (!sub || String(p.subDepartmentId) === sub) m.set(p.id, p.name);
    return [...m.entries()].map(([id, name]) => ({ id: String(id), name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [ctx, sub]);

  const load = useCallback(() => {
    if (!ctx || ctxScope !== scope) return;
    setLoading(true); setError("");
    axios.post(`${BASE}/report`, { from, to, grain: "month", excludeZero: false, scope: scope || null, subDepartmentId: isEmployee || !sub ? null : Number(sub), userId: isEmployee ? ctx.viewer.id : person ? Number(person) : null })
      .then((r) => setReport(data<Report>(r)))
      .catch((e) => { setReport(null); setError(errText(e, "Could not load the entries. Please try again.")); })
      .finally(() => setLoading(false));
  }, [ctx, ctxScope, scope, from, to, sub, person, isEmployee]);
  useEffect(() => { load(); }, [load]);

  const q = search.trim().toLowerCase();
  const targets = useMemo(() => newestFirst((report?.targetTable ?? []).filter((r) => !q || [r.targetName, r.associate, r.subDepartment, r.remarks].some((x) => String(x ?? "").toLowerCase().includes(q)))), [report, q]);
  const goals = useMemo(() => newestFirst((report?.goalTable ?? []).filter((r) => !q || [r.goalName, r.associate, r.subDepartment, r.remarks].some((x) => String(x ?? "").toLowerCase().includes(q)))), [report, q]);
  const all = useMemo(() => newestFirst<EntryRow>([
    ...targets.map((r): EntryRow => ({ id: r.id, type: "Target", period: r.period, date: r.date, department: r.department, subDepartment: r.subDepartment, associate: r.associate, name: r.targetName, expected: r.expected, achieved: r.achieved, pct: r.pct, frequency: r.frequency, remarks: r.remarks, entryPeriod: r.entryPeriod })),
    ...goals.map((r): EntryRow => ({ id: r.id, type: "Goal", period: r.period, date: r.date, department: r.department, subDepartment: r.subDepartment, associate: r.associate, name: r.goalName, expected: r.expected, achieved: r.achieved, pct: r.pct, frequency: r.frequency, remarks: r.remarks, entryPeriod: r.entryPeriod })),
  ]), [targets, goals]);
  const [docEntry, setDocEntry] = useState<{ type: EntryKind; id: number; title: string } | null>(null);
  const { tCols, gCols, aCols } = useMemo(() => entryColumns(isEmployee, { counts: report?.docs ?? {}, open: (type, id, title) => setDocEntry({ type, id, title }) }), [isEmployee, report]);

  const latest = all[0]?.date;
  const stats = [
    { label: "Target entries", value: targets.length.toLocaleString("en-IN"), hint: ((n) => `${n} ${n === 1 ? "target" : "targets"}`)(new Set(targets.map((r) => r.targetName)).size), icon: Target },
    { label: "Goal entries", value: goals.length.toLocaleString("en-IN"), hint: ((n) => `${n} ${n === 1 ? "goal" : "goals"}`)(new Set(goals.map((r) => r.goalName)).size), icon: Flag },
    ...(isEmployee ? [] : [{ label: "People", value: String(new Set(all.map((r) => r.associate)).size), hint: "with entries", icon: Users }]),
    { label: "Latest entry", value: latest ? fmtDate(latest) : "—", hint: quarter === "all" ? `in ${year}` : `in Q${quarter} ${year}`, icon: CalendarDays },
  ];

  const downloadExcel = async () => {
    const XLSX = await import("xlsx");
    const sheet = (rows: unknown[][]) => { const ws = XLSX.utils.aoa_to_sheet(rows); ws["!cols"] = rows[0]!.map((_, i) => ({ wch: Math.min(50, Math.max(10, ...rows.map((r) => String(r[i] ?? "").length + 2))) })); return ws; };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet([["Date", "Department", "Sub Department", "Associate", "Goal", "Expected", "Achieved", "% Achieved", "Frequency", "Comments"],
      ...goals.map((r) => [r.date, r.department, r.subDepartment, r.associate, r.goalName, r.expected ?? "", r.achieved ?? "", r.pct ?? "", r.frequency ?? "", r.remarks])]), "Goals");
    XLSX.utils.book_append_sheet(wb, sheet([["Date", "Department", "Sub Department", "Associate", "Target", "Expected", "Achieved", "% Achieved", "Time Taken", "Frequency", "Remarks"],
      ...targets.map((r) => [r.date, r.department, r.subDepartment, r.associate, r.targetName, r.expected ?? "", r.achieved ?? "", r.pct ?? "", hm(r.takenHrs), r.frequency ?? "", r.remarks])]), "Targets");
    XLSX.writeFile(wb, `target-goals-${from}-to-${to}.xlsx`);
  };

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">PMS</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink-900 dark:text-white">{isEmployee ? "My Target & Goals" : view === "company" ? "Company Target & Goals" : "Team Target & Goals"}</h1>
          <p className="mt-1 text-sm text-ink-500">{isEmployee ? "Your target and goal entries. Add what you achieved against your targets and goals, and the period it covers." : view === "company" ? "Target and goal entries for everyone. Each person adds their own." : "Target and goal entries for the people under you. Each person adds their own."} Scores and charts are on the PMS Dashboard.</p>
        </div>
        {ctx && isEmployee && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" color="primary" startContent={<Target size={15} />} onPress={() => setAdding("target")}>Add target</Button>
            <Button size="sm" variant="bordered" startContent={<Flag size={15} />} onPress={() => setAdding("goal")}>Add goal</Button>
          </div>
        )}
      </div>

      {hasTeam && (
        <Tabs aria-label="Target & Goals view" selectedKey={view} onSelectionChange={(k) => switchView(String(k) as "mine" | "team" | "company")} color="primary">
          <Tab key="mine" title="My Target & Goals" />
          <Tab key="team" title="Team Target & Goals" />
          {isAdmin ? <Tab key="company" title="Company Target & Goals" /> : null}
        </Tabs>
      )}

      <div className={`grid grid-cols-2 gap-3 ${stats.length === 3 ? "xl:grid-cols-3" : "xl:grid-cols-4"}`}>
        {stats.map((k) => (
          <Card key={k.label} className="flex flex-row items-start justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="eyebrow">{k.label}</p>
              <p className="mt-1.5 truncate text-2xl font-extrabold tabular-nums leading-none text-ink-900 dark:text-white">{k.value}</p>
              <p className="mt-1 text-xs text-ink-500">{k.hint}</p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"><k.icon size={17} /></span>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Tabs aria-label="Show" selectedKey={tab} onSelectionChange={(k) => setTab(String(k) as TabKey)}>
            <Tab key="all" title={`All (${all.length.toLocaleString("en-IN")})`} />
            <Tab key="goals" title={`Goals (${goals.length.toLocaleString("en-IN")})`} />
            <Tab key="targets" title={`Targets (${targets.length.toLocaleString("en-IN")})`} />
          </Tabs>
          {loading && <Spinner size="sm" />}
          <Button size="sm" variant="bordered" className="ml-auto" onPress={downloadExcel} isDisabled={!all.length}>Download Excel</Button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Select label="Year" size="sm" selectedKeys={new Set([String(year)])} disallowEmptySelection onSelectionChange={(k) => setYear(Number(Array.from(k)[0]))}>
            {years.map((y) => <SelectItem key={String(y)}>{String(y)}</SelectItem>)}
          </Select>
          <Select label="Quarter" size="sm" selectedKeys={new Set([quarter])} disallowEmptySelection onSelectionChange={(k) => setQuarter(String(Array.from(k)[0]))}>
            {[["all", "Whole year"], ["1", "Q1 (Jan – Mar)"], ["2", "Q2 (Apr – Jun)"], ["3", "Q3 (Jul – Sep)"], ["4", "Q4 (Oct – Dec)"]].map(([k, l]) => <SelectItem key={k}>{l}</SelectItem>)}
          </Select>
          {!isEmployee && (
            <>
              <Select label="Sub Department" size="sm" selectedKeys={new Set([sub || "__all"])} disallowEmptySelection onSelectionChange={(k) => { const v = String(Array.from(k)[0]); setSub(v === "__all" ? "" : v); setPerson(""); }}>
                {[{ id: "__all", name: "All sub departments" }, ...subs.map((x) => ({ id: String(x.id), name: x.name }))].map((x) => <SelectItem key={x.id}>{x.name}</SelectItem>)}
              </Select>
              <Autocomplete key={`${sub}-${people.length}`} label="Associate" size="sm" placeholder="Everyone" selectedKey={person || null} onSelectionChange={(k) => setPerson(k == null ? "" : String(k))} defaultItems={people}>
                {(p: { id: string; name: string }) => <AutocompleteItem key={p.id}>{p.name}</AutocompleteItem>}
              </Autocomplete>
            </>
          )}
          <Input label="Search" size="sm" placeholder={isEmployee ? "Target, goal or remark" : "Name, target, goal or remark"} value={search} onValueChange={setSearch} isClearable onClear={() => setSearch("")} className={isEmployee ? "lg:col-span-3" : ""} />
        </div>
        {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
      </Card>

      {tab === "all" && <DataTable defaultSort={NEWEST} title="All entries" note="targets and goals, newest first" cols={aCols} rows={all} csvName={`target-goals-${from}-to-${to}.csv`} empty="No targets or goals for this period." />}
      {tab === "goals" && <DataTable defaultSort={NEWEST} title="Goals" note="newest first" cols={gCols} rows={goals} csvName={`goals-${from}-to-${to}.csv`} empty="No goals for this period yet. Use Add goal to log one." />}
      {tab === "targets" && <DataTable defaultSort={NEWEST} title="Targets" note="newest first" cols={tCols} rows={targets} csvName={`targets-${from}-to-${to}.csv`} empty={isEmployee ? "No target entries for this period. Use Add target to log one." : "No target entries for this period."} />}

      {adding && <AddEntryModal kind={adding} onClose={() => setAdding(null)} onSaved={(isTarget) => { setAdding(null); load(); if (isTarget) setTimeout(load, 8000); }} />}
      {docEntry && <DocumentsModal entry={docEntry} onClose={() => setDocEntry(null)} onChanged={load} />}
    </section>
  );
}

/** Add target / Add goal: the same form, the signed-in person's own entry (Admins too) */
const PERIOD_OPTIONS = [["DAILY", "Daily"], ["WEEKLY", "Weekly"], ["MONTHLY", "Monthly"], ["QUARTERLY", "Quarterly"], ["ANNUALLY", "Annually"]];
/** the department's frequency ("Daily", "Weekly", "Yearly"…) as one of the periods */
const periodFromFrequency = (f: string | null | undefined) => { const t = String(f ?? "").toLowerCase(); if (/^(annual|yearly|year)/.test(t)) return "ANNUALLY"; return PERIOD_OPTIONS.find(([, n]) => n.toLowerCase().replace(/ly$/, "") === t.replace(/ly$/, ""))?.[0] ?? ""; };
/** what is wrong with a typed figure ("" = fine or still empty) */
const numErr = (v: string) => (v.trim() === "" ? "" : Number.isNaN(Number(v)) ? "Enter a number" : Number(v) < 0 ? "Must be 0 or more" : "");

function AddEntryModal({ kind, onClose, onSaved }: { kind: "target" | "goal"; onClose: () => void; onSaved: (isTarget: boolean) => void }) {
  const [opts, setOpts] = useState<AddOptions | null>(null);
  const [itemId, setItemId] = useState("");
  const [period, setPeriod] = useState("DAILY");
  const [expected, setExpected] = useState("");
  const [achieved, setAchieved] = useState("");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<"one" | "multi" | "template" | "bulk">("one");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { axios.get(`${BASE}/add-options`).then((r) => setOpts(data<AddOptions>(r))).catch((e) => setErr(errText(e, "Could not load the list."))); }, []);

  const isTarget = kind === "target";
  const items = useMemo(() => (isTarget ? opts?.targets : opts?.goals) ?? [], [opts, isTarget]);
  const item = items.find((i) => String(i.id) === itemId);
  // Picking one takes its Target value (and how often) from Department Management, as the starting figure and period
  const pick = (id: string) => {
    setItemId(id);
    const it = items.find((i) => String(i.id) === id);
    setExpected(it?.unit != null ? String(it.unit) : "");
    setPeriod(periodFromFrequency(it?.frequency) || "DAILY");
  };

  const ready = itemId && period && expected !== "" && achieved !== "" && Number(expected) >= 0 && Number(achieved) >= 0;
  const save = () => {
    if (!ready) return;
    setBusy(true); setErr("");
    const body = isTarget
      ? { targetId: Number(itemId), period, expected: Number(expected), achieved: Number(achieved), remarks: note || null }
      : { goalId: Number(itemId), period, expected: Number(expected), achieved: Number(achieved), comment: note || null };
    axios.post(`${BASE}/${kind}`, body)
      .then(async (r) => {
        // then the supporting documents, on the entry just saved
        const id = Number(data<{ id?: number | null }>(r)?.id);
        let docsNote = "";
        if (files.length) {
          if (id > 0) {
            try { await uploadDocuments(isTarget ? "TARGET" : "GOAL", id, files); docsNote = ` · ${files.length} document${files.length === 1 ? "" : "s"} attached`; }
            catch (e) { addToast({ title: "Entry saved, but the documents were not attached", description: `${errText(e, "Please try again.")} Use the paperclip in the table to attach them.`, color: "warning" }); }
          } else addToast({ title: "Entry saved, but the documents were not attached", description: "Use the paperclip in the table to attach them.", color: "warning" });
        }
        addToast({ title: (isTarget ? "Target saved" : "Goal saved") + docsNote, description: "The figures refresh in a few seconds.", color: "success" });
        onSaved(isTarget);
      })
      .catch((e) => setErr(errText(e, "Could not save. Please check the fields and try again.")))
      .finally(() => setBusy(false));
  };

  const what = isTarget ? "target" : "goal";
  return (
    <Modal isOpen onOpenChange={(o) => { if (!o) onClose(); }} size={mode === "bulk" || mode === "multi" ? "3xl" : "lg"} scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span className="flex items-center gap-2">{isTarget ? <Target size={18} /> : <Flag size={18} />}{isTarget ? "Add target" : "Add goal"}</span>
          <span className="text-xs font-normal text-ink-500">{`Log what you achieved against one of your ${what}s and the period it covers. The entry is dated today.${isTarget ? "" : " Saving the same goal and period again on the same day replaces the earlier value."}`}</span>
        </ModalHeader>
        <ModalBody className="gap-3">
          <Tabs aria-label="How to add" selectedKey={mode} onSelectionChange={(k) => setMode(String(k) as "one" | "multi" | "template" | "bulk")} size="sm">
            <Tab key="one" title="One entry" />
            <Tab key="multi" title={`Multiple ${what}s`} />
            <Tab key="bulk" title="Bulk upload (Excel)" />
            <Tab key="template" title="Download template" />
          </Tabs>
          {!opts && !err && <span className="flex items-center gap-2 text-sm text-ink-500"><Spinner size="sm" /> Loading…</span>}
          {mode === "multi" && opts && <MultiEntryForm key={kind} kind={kind} opts={opts} onDone={() => onSaved(isTarget)} />}
          {(mode === "bulk" || mode === "template") && opts && <BulkEntryUpload key={mode} kind={kind} opts={opts} part={mode === "template" ? "template" : "upload"} onDone={() => onSaved(isTarget)} />}
          {mode === "one" && <>
          {opts && (
            <Select label={isTarget ? "Target" : "Goal"} size="sm" isRequired selectedKeys={itemId ? new Set([itemId]) : new Set<string>()} onSelectionChange={(k) => pick(String(Array.from(k)[0] ?? ""))}
              description={!items.length ? `No active ${what}s for your sub departments. Ask your Admin to add them in Department Management.` : item ? `${item.subDepartment}${item.frequency ? ` · ${item.frequency}` : ""}` : undefined}>
              {items.map((i) => <SelectItem key={String(i.id)} textValue={i.name}>{i.name}<span className="ml-2 text-xs text-ink-400">{i.subDepartment}</span></SelectItem>)}
            </Select>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select label="Period" size="sm" isRequired disallowEmptySelection selectedKeys={new Set([period])} onSelectionChange={(k) => setPeriod(String(Array.from(k)[0] ?? "DAILY"))}>
              {PERIOD_OPTIONS.map(([k, l]) => <SelectItem key={k}>{l}</SelectItem>)}
            </Select>
            <Input type="number" label="Expected" size="sm" isRequired min={0} value={expected} onValueChange={setExpected} isInvalid={!!numErr(expected)} errorMessage={numErr(expected)} description={item?.unit != null ? `Target value from Department Management: ${item.unit}` : undefined} />
            <Input type="number" label="Achieved" size="sm" isRequired min={0} value={achieved} onValueChange={setAchieved} isInvalid={!!numErr(achieved)} errorMessage={numErr(achieved)} />
          </div>
          {expected !== "" && achieved !== "" && Number(expected) > 0 && <p className="text-xs text-ink-500">% achieved: <b className="text-ink-900 dark:text-white">{((Number(achieved) * 100) / Number(expected)).toFixed(2)}%</b></p>}
          <Textarea label={isTarget ? "Remarks" : "Comment"} size="sm" minRows={2} value={note} onValueChange={setNote} />
          <AttachField files={files} onChange={setFiles} />
          </>}
          {err && <p className="text-sm text-rose-600">{err}</p>}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>{mode !== "one" ? "Close" : "Cancel"}</Button>
          {mode === "one" && <Button color="primary" startContent={<Plus size={15} />} isDisabled={!ready} isLoading={busy} onPress={save}>{isTarget ? "Save target" : "Save goal"}</Button>}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export function TargetGoals() { return <TargetGoalsList />; }
export function PmsDashboard() { return <PmsDashboardView />; }
