import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import { Eye, EyeOff, PenLine, Search } from "lucide-react";
import { addToast, BackButton, Button, Card, Chip, Input, Select, SelectItem, Spinner, Tab, Tabs, Textarea } from "@/components/ui";
import { FIRST_YEAR, PctChip, pct } from "@/pages/performanceReport";
import { useCrumbs } from "@/components/layout/crumbs";
import { EpaQuarterTable, type EpaRow } from "@/components/pms/EpaQuarterTable";

/**
 * PMS → EPA Review (server /epa). Quarter-wise only.
 *  - Summary: one row per quarter with only Avg Goal %, Avg Target % and PMS Score; "View" opens that quarter's comments
 *    and feedback (read only).
 *  - My EPA Review: the full quarter table (figures, self comments, biggest achievement and failure, Manager and HR
 *    feedback). "Update" appears only once Goal %, Target % and PMS Score are all there; it opens that quarter, where
 *    the employee writes their comments, biggest achievement and biggest failure and saves.
 *  - Team EPA Review (leaders, HR): one table of the team for a quarter: the figures, what the employee wrote, and
 *    whether the Self review, Manager feedback and HR feedback are done. Feedback opens once the self review is done.
 * The page state is in the address (?view=team&person=12&year=2026&q=3&tq=3) so Back works.
 */
const BASE = "/t2.0/authentificationUtilization/epa";
const data = <T,>(r: { data?: any }): T => r.data?.response ?? r.data?.data ?? r.data;
const errText = (e: any, fallback: string) => e?.response?.data?.message ?? fallback;

type Quarter = EpaRow;
interface PersonYear { person: { id: number; name: string }; year: number; quarters: Quarter[]; can: { self: boolean; manager: boolean; hr: boolean } }
interface Ctx { me: number; isHr: boolean; hasTeam: boolean }
interface Member { id: number; name: string; subDepartment: string }
interface TeamRow extends Member {
  year: number; quarter: number; goalPct: number | null; targetPct: number | null; score: number | null;
  selfComments: string; biggestAchievement: string; biggestFailure: string;
  done: { self: boolean; manager: boolean; hr: boolean }; can: { manager: boolean; hr: boolean };
}
/** Goal %, Target % and PMS Score are all there */
const ready = (x: { goalPct: number | null; targetPct: number | null; score: number | null }) => x.goalPct != null && x.targetPct != null && x.score != null;

const when = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

export function EpaReview() {
  const [params, setParams] = useSearchParams();
  const now = new Date();
  const view = params.get("view") === "team" ? "team" : params.get("view") === "mine" ? "mine" : "summary";
  const year = Number(params.get("year")) || now.getFullYear();
  const personParam = Number(params.get("person")) || null;
  const q = Number(params.get("q")) || null;
  const go = (next: Record<string, string | number | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) { if (v == null || v === "") p.delete(k); else p.set(k, String(v)); }
    setParams(p);
  };

  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { axios.get(`${BASE}/context`).then((r) => setCtx(data<Ctx>(r))).catch((e) => setError(errText(e, "Could not load EPA Review. Please refresh."))); }, []);

  const userId = view === "team" ? personParam : ctx?.me ?? null;
  const [py, setPy] = useState<PersonYear | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => {
    if (!userId) { setPy(null); return; }
    setLoading(true); setError("");
    axios.get(`${BASE}/${userId}/${year}`).then((r) => setPy(data<PersonYear>(r)))
      .catch((e) => { setPy(null); setError(errText(e, "Could not load the EPA review.")); })
      .finally(() => setLoading(false));
  }, [userId, year]);
  useEffect(() => { load(); }, [load]);

  const years = useMemo(() => { const out: number[] = []; for (let y = now.getFullYear(); y >= FIRST_YEAR; y--) out.push(y); return out; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const quarter = q ? py?.quarters.find((x) => x.quarter === q) ?? null : null;

  // breadcrumbs: EPA Review / tab / person / quarter, each step links back
  const epa = "/hub/taskly/epa-review";
  useCrumbs(view === "team"
    ? personParam
      ? [{ label: "Team EPA Review", to: `${epa}?view=team` }, { label: py?.person.name ?? "Employee", ...(q ? { to: `${epa}?view=team&person=${personParam}&year=${year}` } : {}) }, ...(q ? [{ label: `Q${q} ${year}` }] : [])]
      : [{ label: "Team EPA Review" }]
    : view === "mine"
      ? q ? [{ label: "My EPA Review", to: `${epa}?view=mine&year=${year}` }, { label: `Q${q} ${year}` }] : [{ label: "My EPA Review" }]
      : [{ label: "Summary" }]);

  const title = view === "team" ? "Team EPA Review" : view === "mine" ? "My EPA Review" : "EPA Summary";
  return (
    <section className="flex flex-col gap-5">
      <div>
        <p className="eyebrow">PMS</p>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink-900 dark:text-white">{title}</h1>
        <p className="mt-1 text-sm text-ink-500">
          {view === "team"
            ? `Your team for a quarter: their figures, what they wrote, and whether the self review and the feedback are done. Add your ${ctx?.isHr ? "HR" : "manager"} feedback once the self review is done.`
            : view === "mine"
              ? "Your EPA quarter by quarter. Goal %, Target % and PMS Score come from Target & Goals. When all three are there, use Update to add your comments, biggest achievement and biggest failure for the quarter."
              : "Your Avg Goal %, Avg Target % and PMS Score for each quarter. Use View to read the comments and feedback of a quarter."}
        </p>
      </div>

      {ctx && (
        <Tabs aria-label="EPA view" selectedKey={view} onSelectionChange={(k) => go({ view: String(k) === "summary" ? null : String(k), person: null, q: null })} color="primary">
          <Tab key="summary" title="Summary" />
          <Tab key="mine" title="My EPA Review" />
          {ctx.hasTeam ? <Tab key="team" title="Team EPA Review" /> : null}
        </Tabs>
      )}
      {error && <p className="text-sm text-rose-600">{error}</p>}
      {!ctx && !error && <span className="flex items-center gap-2 text-sm text-ink-500"><Spinner size="sm" /> Loading…</span>}

      {ctx && view === "team" && !personParam && (
        <TeamTable year={year} years={years} quarter={Number(params.get("tq")) || null} isHr={ctx.isHr}
          onFilter={(y, tq) => go({ year: y, tq })} onOpen={(id) => go({ person: id, q: null })} onFeedback={(id, y, tq) => go({ person: id, year: y, q: tq })} />
      )}

      {ctx && userId && !q && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            {view === "team" && <BackButton onPress={() => go({ person: null, q: null })}>Back to all employees</BackButton>}
            {view === "team" && py && <h2 className="text-lg font-bold text-ink-900 dark:text-white">{py.person.name}</h2>}
            <Select label="Year" size="sm" className="ml-auto w-36" selectedKeys={new Set([String(year)])} disallowEmptySelection onSelectionChange={(k) => go({ year: String(Array.from(k)[0]) })}>
              {years.map((y) => <SelectItem key={String(y)}>{String(y)}</SelectItem>)}
            </Select>
          </div>
          {view === "summary"
            ? <Card className="p-0"><SummaryTable year={year} rows={py?.quarters ?? null} loading={loading} empty={`No quarters in ${year} yet.`} /></Card>
            : <Card className="p-0"><EpaQuarterTable rows={py?.quarters ?? null} loading={loading} onOpen={(r) => go({ q: r.quarter })} editLabel={view === "team" ? (ctx.isHr ? "HR feedback" : "Feedback") : "Update"} canOpen={view === "mine" ? ready : undefined} notReady="Opens when your Goal %, Target % and PMS Score for this quarter are ready. They come from Target & Goals." empty={`No quarters in ${year} yet.`} /></Card>}
        </>
      )}

      {ctx && userId && q && py && (
        quarter
          ? <QuarterPage py={py} quarter={quarter} onBack={() => go({ q: null })} onSaved={load} />
          : <p className="text-sm text-ink-500">Q{q} {year} has not started yet. <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => go({ q: null })}>Back</button></p>
      )}
    </section>
  );
}

/** One quarter on its own: the figures, then the fields the viewer may write (the rest is shown read-only) */
function QuarterPage({ py, quarter: x, onBack, onSaved }: { py: PersonYear; quarter: Quarter; onBack: () => void; onSaved: () => void }) {
  const [self, setSelf] = useState({ selfComments: x.selfComments, biggestAchievement: x.biggestAchievement, biggestFailure: x.biggestFailure });
  const [mgr, setMgr] = useState(x.managerFeedback);
  const [hr, setHr] = useState(x.hrFeedback);
  const [busy, setBusy] = useState("");
  useEffect(() => { setSelf({ selfComments: x.selfComments, biggestAchievement: x.biggestAchievement, biggestFailure: x.biggestFailure }); setMgr(x.managerFeedback); setHr(x.hrFeedback); }, [x]);
  const url = `${BASE}/${py.person.id}/${py.year}/${x.quarter}`;
  const save = (what: "self" | "manager" | "hr") => {
    setBusy(what);
    const body = what === "self" ? self : { feedback: what === "manager" ? mgr : hr };
    axios.put(`${url}/${what}`, body)
      .then(() => { addToast({ title: what === "self" ? "Your comments are saved" : what === "manager" ? "Manager feedback saved" : "HR feedback saved", color: "success" }); onSaved(); })
      .catch((e) => addToast({ title: "Could not save", description: errText(e, "Please try again."), color: "danger" }))
      .finally(() => setBusy(""));
  };
  const own = py.can.self && ready(x);
  const readOnly = (label: string, text: string, by?: string | null, at?: string | null) => (
    <div className="border border-ink-200 p-3 dark:border-white/10">
      <p className="eyebrow mb-1">{label}</p>
      <p className="whitespace-pre-wrap text-sm text-ink-700 dark:text-ink-200">{text || <span className="text-ink-400">Not added yet</span>}</p>
      {text && (by || at) && <p className="mt-1 text-xs text-ink-500">{[by, when(at ?? null)].filter(Boolean).join(" · ")}</p>}
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <BackButton onPress={onBack}>Back to all quarters</BackButton>
        <h2 className="text-lg font-bold text-ink-900 dark:text-white">{x.label}{own ? "" : ` · ${py.person.name}`}</h2>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {([["Avg % Goals", x.goalPct, false], ["Avg % Targets", x.targetPct, false], ["PMS Score", x.score, true]] as const).map(([k, v, s]) => (
          <Card key={k} className={`border-t-[3px] p-5 ${s ? "border-t-brand-600" : "border-t-ink-900 dark:border-t-white"}`}>
            <p className="eyebrow">{k}</p>
            <p className="mt-2 text-3xl font-extrabold tabular-nums leading-none text-ink-900 dark:text-white">{pct(v)}</p>
          </Card>
        ))}
      </div>

      <Card className="flex flex-col gap-3 p-5">
        <h3 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">{own ? "Your comments" : "Employee's comments"}</h3>
        {own ? (
          <>
            <Textarea label="Self comments" minRows={3} value={self.selfComments} onValueChange={(v) => setSelf((s) => ({ ...s, selfComments: v }))} />
            <Textarea label="Biggest achievement" minRows={3} value={self.biggestAchievement} onValueChange={(v) => setSelf((s) => ({ ...s, biggestAchievement: v }))} />
            <Textarea label="Biggest failure" minRows={3} value={self.biggestFailure} onValueChange={(v) => setSelf((s) => ({ ...s, biggestFailure: v }))} />
            <div className="flex items-center justify-end gap-3">
              {x.selfUpdatedAt && <span className="text-xs text-ink-500">Last saved {when(x.selfUpdatedAt)}</span>}
              <Button color="primary" isLoading={busy === "self"} onPress={() => save("self")}>Save</Button>
            </div>
          </>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            {readOnly("Self comments", x.selfComments)}
            {readOnly("Biggest achievement", x.biggestAchievement)}
            {readOnly("Biggest failure", x.biggestFailure)}
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <h3 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">Feedback</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {py.can.manager ? (
            <div className="flex flex-col gap-2">
              <Textarea label="Manager feedback" minRows={4} value={mgr} onValueChange={setMgr} description={x.managerBy && x.managerFeedback ? `Last by ${x.managerBy}${x.managerAt ? ` · ${when(x.managerAt)}` : ""}` : undefined} />
              <div className="flex justify-end"><Button color="primary" isLoading={busy === "manager"} onPress={() => save("manager")}>Save feedback</Button></div>
            </div>
          ) : readOnly("Manager feedback", x.managerFeedback, x.managerBy, x.managerAt)}
          {py.can.hr ? (
            <div className="flex flex-col gap-2">
              <Textarea label="HR feedback" minRows={4} value={hr} onValueChange={setHr} description={x.hrBy && x.hrFeedback ? `Last by ${x.hrBy}${x.hrAt ? ` · ${when(x.hrAt)}` : ""}` : undefined} />
              <div className="flex justify-end"><Button color="primary" isLoading={busy === "hr"} onPress={() => save("hr")}>Save HR feedback</Button></div>
            </div>
          ) : readOnly("HR feedback", x.hrFeedback, x.hrBy, x.hrAt)}
        </div>
      </Card>
    </div>
  );
}

/** a labelled read-only block of text (what was written, by whom) */
function TextBlock({ label, text }: { label: string; text: string }) {
  return (
    <div className="border border-ink-200 p-3 dark:border-white/10">
      <p className="eyebrow mb-1">{label}</p>
      <p className="whitespace-pre-wrap text-sm text-ink-700 dark:text-ink-200">{text || <span className="text-ink-400">Not added yet</span>}</p>
    </div>
  );
}

/** Summary: only Avg Goal %, Avg Target % and PMS Score per quarter; View opens the comments and feedback */
function SummaryTable({ year, rows: given, loading, empty }: { year: number; rows: Quarter[] | null; loading: boolean; empty: string }) {
  const [open, setOpen] = useState<string | null>(null);
  // every quarter of the year is listed (Q1 to Q4); a quarter missing any figure shows NA and has no View
  const rows: Quarter[] | null = given && [1, 2, 3, 4].map((q) => given.find((r) => r.quarter === q && r.year === year)
    ?? { year, quarter: q, label: `Q${q} ${year}`, goalPct: null, targetPct: null, score: null, selfComments: "", biggestAchievement: "", biggestFailure: "", selfUpdatedAt: null, managerFeedback: "", managerBy: null, managerAt: null, hrFeedback: "", hrBy: null, hrAt: null } as Quarter);
  const NA = <span className="text-ink-400">NA</span>;
  return (
    <div className="overflow-x-auto border border-ink-200 dark:border-white/10">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-ink-50 dark:bg-ink-800">
          <tr className="text-left"><th className="px-3 py-2.5">Quarter</th><th className="px-3 py-2.5 text-right">Avg % Goals</th><th className="px-3 py-2.5 text-right">Avg % Targets</th><th className="px-3 py-2.5 text-right">PMS Score</th><th /></tr>
        </thead>
        <tbody>
          {loading && !rows && <tr><td colSpan={5} className="px-3 py-6 text-center text-ink-500"><Spinner size="sm" /></td></tr>}
          {rows && !rows.length && <tr><td colSpan={5} className="px-3 py-6 text-center text-ink-500">{empty}</td></tr>}
          {rows?.map((x) => {
            const on = open === x.label;
            return (
              <Fragment key={x.label}>
                <tr className="border-t border-ink-100 dark:border-white/5">
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-ink-900 dark:text-white">{x.label}</td>
                  <td className="px-3 py-2.5 text-right">{x.goalPct == null ? NA : <PctChip v={x.goalPct} />}</td>
                  <td className="px-3 py-2.5 text-right">{x.targetPct == null ? NA : <PctChip v={x.targetPct} />}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">{x.score == null ? NA : pct(x.score)}</td>
                  <td className="px-3 py-2.5 text-right">
                    {(x.goalPct != null && x.targetPct != null && x.score != null) && <Button size="sm" variant="bordered" startContent={on ? <EyeOff size={13} /> : <Eye size={13} />} onPress={() => setOpen(on ? null : x.label)}>{on ? "Hide" : "View"}</Button>}
                  </td>
                </tr>
                {on && (
                  <tr className="bg-ink-50/60 dark:bg-white/[0.03]">
                    <td colSpan={5} className="p-4">
                      <div className="grid gap-3 md:grid-cols-3">
                        <TextBlock label="Self comments" text={x.selfComments} />
                        <TextBlock label="Biggest achievement" text={x.biggestAchievement} />
                        <TextBlock label="Biggest failure" text={x.biggestFailure} />
                      </div>
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <TextBlock label={`Manager feedback${x.managerBy && x.managerFeedback ? ` · ${[x.managerBy, when(x.managerAt)].filter(Boolean).join(" · ")}` : ""}`} text={x.managerFeedback} />
                        <TextBlock label={`HR feedback${x.hrBy && x.hrFeedback ? ` · ${[x.hrBy, when(x.hrAt)].filter(Boolean).join(" · ")}` : ""}`} text={x.hrFeedback} />
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const quarterNow = (year: number) => { const n = new Date(); return year < n.getFullYear() ? 4 : year > n.getFullYear() ? 1 : Math.ceil((n.getMonth() + 1) / 3); };
const clip = (s: string) => (s ? <span className="line-clamp-3 whitespace-pre-wrap" title={s}>{s}</span> : <span className="text-ink-400">—</span>);
const Done = ({ ok }: { ok: boolean }) => <Chip size="sm" variant="flat" color={ok ? "success" : "warning"}>{ok ? "Completed" : "Pending"}</Chip>;

/** Team EPA Review: the team for one quarter. Figures, what the employee wrote, three statuses, then the feedback button */
function TeamTable({ year, years, quarter, isHr, onFilter, onOpen, onFeedback }: {
  year: number; years: number[]; quarter: number | null; isHr: boolean;
  onFilter: (year: number, quarter: number) => void; onOpen: (id: number) => void; onFeedback: (id: number, year: number, quarter: number) => void;
}) {
  const tq = quarter ?? quarterNow(year);
  const [list, setList] = useState<TeamRow[] | null>(null);
  const [err, setErr] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    setList(null); setErr("");
    axios.get(`${BASE}/team/${year}/${tq}`).then((r) => setList(data<TeamRow[]>(r))).catch((e) => setErr(errText(e, "Could not load your team.")));
  }, [year, tq]);
  const s = search.trim().toLowerCase();
  const shown = (list ?? []).filter((m) => !s || m.name.toLowerCase().includes(s) || m.subDepartment.toLowerCase().includes(s));
  const label = (m: TeamRow) => (m.can.manager && m.can.hr ? "Feedback" : m.can.hr ? "HR feedback" : "Manager feedback");
  return (
    <Card className="p-5">
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <h2 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">Employees</h2>
        <span className="pb-1 text-xs text-ink-500">{list ? `${list.length} people` : ""}</span>
        <Select label="Year" size="sm" className="ml-auto w-32" selectedKeys={new Set([String(year)])} disallowEmptySelection onSelectionChange={(k) => onFilter(Number(Array.from(k)[0]), quarterNow(Number(Array.from(k)[0])))}>
          {years.map((y) => <SelectItem key={String(y)}>{String(y)}</SelectItem>)}
        </Select>
        <Select label="Quarter" size="sm" className="w-32" selectedKeys={new Set([String(tq)])} disallowEmptySelection onSelectionChange={(k) => onFilter(year, Number(Array.from(k)[0]))}>
          {[1, 2, 3, 4].map((q) => <SelectItem key={String(q)}>{`Q${q}`}</SelectItem>)}
        </Select>
        <Input size="sm" className="max-w-xs" placeholder="Search name or sub department" startContent={<Search size={14} />} value={search} onValueChange={setSearch} isClearable onClear={() => setSearch("")} />
      </div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      {!list && !err && <Spinner size="sm" />}
      {list && (
        <div className="max-h-[620px] overflow-auto border border-ink-200 dark:border-white/10">
          <table className="w-full min-w-[1120px] text-sm">
            <thead className="sticky top-0 z-10 bg-ink-50 dark:bg-ink-800">
              <tr className="text-left">
                {["Employee", "Avg % Goals", "Avg % Targets", "PMS Score", "Self comments", "Biggest achievement", "Biggest failure", "Self review", "Manager feedback", "HR feedback"].map((h, i) => <th key={h} className={`whitespace-nowrap px-3 py-2.5 ${i >= 1 && i <= 3 ? "text-right" : ""}`}>{h}</th>)}<th className="whitespace-nowrap px-3 py-2.5 text-right sticky right-0 z-[1] bg-ink-50 shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.15)] dark:bg-ink-800">Action</th>
              </tr>
            </thead>
            <tbody>
              {!shown.length && <tr><td colSpan={11} className="px-3 py-6 text-center text-ink-500">{list.length ? "No one matches." : `No one to show for Q${tq} ${year}.`}</td></tr>}
              {shown.map((m) => {
                const open = m.done.self && ready(m);
                return (
                  <tr key={m.id} className="border-t border-ink-100 align-top dark:border-white/5">
                    <td className="px-3 py-2.5">
                      <button type="button" className="text-left font-semibold text-ink-900 hover:text-brand-600 dark:text-white" onClick={() => onOpen(m.id)}>{m.name}</button>
                      <p className="text-xs text-ink-500">{m.subDepartment || "—"}</p>
                    </td>
                    <td className="px-3 py-2.5 text-right"><PctChip v={m.goalPct} /></td>
                    <td className="px-3 py-2.5 text-right"><PctChip v={m.targetPct} /></td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">{pct(m.score)}</td>
                    <td className="max-w-[130px] px-3 py-2.5">{clip(m.selfComments)}</td>
                    <td className="max-w-[130px] px-3 py-2.5">{clip(m.biggestAchievement)}</td>
                    <td className="max-w-[130px] px-3 py-2.5">{clip(m.biggestFailure)}</td>
                    <td className="px-3 py-2.5"><Done ok={m.done.self} /></td>
                    <td className="px-3 py-2.5"><Done ok={m.done.manager} /></td>
                    <td className="px-3 py-2.5"><Done ok={m.done.hr} /></td>
                    <td className="px-3 py-2.5 text-right sticky right-0 z-[1] bg-white shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.15)] dark:bg-ink-900">
                      {open
                        ? <Button size="sm" variant="bordered" startContent={<PenLine size={13} />} onPress={() => onFeedback(m.id, year, tq)}>{label(m)}</Button>
                        : (
                          <div className="flex flex-col items-end gap-1">
                            <Button size="sm" variant="bordered" isDisabled startContent={<PenLine size={13} />}>{label(m)}</Button>
                            <span className="w-[210px] whitespace-normal text-right text-[11px] leading-snug text-ink-500">{ready(m) ? `Opens after ${m.name.split(" ")[0]} completes the self review (self comments, biggest achievement and biggest failure).` : "Opens when the Goal %, Target % and PMS Score for this quarter are ready."}</span>
                          </div>
                        )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {isHr && list && <p className="mt-2 text-xs text-ink-500">HR sees everyone. Feedback opens once the employee's self review is completed (all three of self comments, biggest achievement and biggest failure).</p>}
    </Card>
  );
}
