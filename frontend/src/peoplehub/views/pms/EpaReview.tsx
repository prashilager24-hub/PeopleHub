import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, Pencil, Search } from "lucide-react";
import { addToast, Button, Card, Input, Select, SelectItem, Spinner, Tab, Tabs, Textarea } from "@/components/ui";
import { FIRST_YEAR, PctChip, pct } from "@/pages/performanceReport";

/**
 * PMS → EPA Review (server /epa). Quarter-wise only.
 *  - My EPA Review: one row per quarter: Avg Goal %, Avg Target %, PMS Score (from Target & Goals, like the PMS
 *    Dashboard), Self comments, Biggest achievement, Biggest failure, Manager feedback, HR feedback. "Edit" opens that
 *    quarter alone, where the employee writes their comments, biggest achievement and biggest failure.
 *  - Team EPA Review (leaders, HR): pick an employee → their quarter-wise profile → open a quarter to add feedback
 *    (a leader: Manager feedback; HR: HR feedback). Nothing else can be changed there.
 * The page state is in the address (?view=team&person=12&year=2026&q=3) so Back works.
 */
const BASE = "/t2.0/authentificationUtilization/epa";
const data = <T,>(r: { data?: any }): T => r.data?.response ?? r.data?.data ?? r.data;
const errText = (e: any, fallback: string) => e?.response?.data?.message ?? fallback;

interface Quarter {
  quarter: number; label: string; goalPct: number | null; targetPct: number | null; score: number | null;
  selfComments: string; biggestAchievement: string; biggestFailure: string; selfUpdatedAt: string | null;
  managerFeedback: string; managerBy: string | null; managerAt: string | null;
  hrFeedback: string; hrBy: string | null; hrAt: string | null;
}
interface PersonYear { person: { id: number; name: string }; year: number; quarters: Quarter[]; can: { self: boolean; manager: boolean; hr: boolean } }
interface Ctx { me: number; isHr: boolean; hasTeam: boolean }
interface Member { id: number; name: string; subDepartment: string }

const when = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");
const clip = (s: string) => (s ? <span className="line-clamp-2" title={s}>{s}</span> : <span className="text-ink-400">—</span>);

export function EpaReview() {
  const [params, setParams] = useSearchParams();
  const now = new Date();
  const view = params.get("view") === "team" ? "team" : "mine";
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

  const userId = view === "mine" ? ctx?.me ?? null : personParam;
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

  const title = view === "team" ? "Team EPA Review" : "My EPA Review";
  return (
    <section className="flex flex-col gap-5">
      <div>
        <p className="eyebrow">PMS</p>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink-900 dark:text-white">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-ink-500">
          {view === "team"
            ? `Open an employee to see their EPA quarter by quarter, then open a quarter to add your ${ctx?.isHr ? "HR" : "manager"} feedback.`
            : "Your EPA quarter by quarter. Goal %, Target % and PMS Score come from Target & Goals. Use Edit to add your comments, biggest achievement and biggest failure for a quarter."}
        </p>
      </div>

      {ctx?.hasTeam && (
        <Tabs aria-label="EPA view" selectedKey={view} onSelectionChange={(k) => go({ view: String(k) === "team" ? "team" : null, person: null, q: null })} color="primary">
          <Tab key="mine" title="My EPA Review" />
          <Tab key="team" title="Team EPA Review" />
        </Tabs>
      )}
      {error && <p className="text-sm text-rose-600">{error}</p>}
      {!ctx && !error && <span className="flex items-center gap-2 text-sm text-ink-500"><Spinner size="sm" /> Loading…</span>}

      {ctx && view === "team" && !personParam && <TeamList onOpen={(id) => go({ person: id, q: null })} />}

      {ctx && userId && !q && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            {view === "team" && <Button size="sm" variant="light" startContent={<ArrowLeft size={15} />} onPress={() => go({ person: null, q: null })}>All employees</Button>}
            {view === "team" && py && <h2 className="text-lg font-bold text-ink-900 dark:text-white">{py.person.name}</h2>}
            <Select label="Year" size="sm" className="ml-auto w-36" selectedKeys={new Set([String(year)])} disallowEmptySelection onSelectionChange={(k) => go({ year: String(Array.from(k)[0]) })}>
              {years.map((y) => <SelectItem key={String(y)}>{String(y)}</SelectItem>)}
            </Select>
          </div>
          <QuarterTable py={py} loading={loading} onOpen={(qq) => go({ q: qq })} editLabel={view === "team" ? (ctx.isHr ? "HR feedback" : "Feedback") : "Edit"} />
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

/** Quarters | Avg % Goals | Avg % Targets | PMS Score | Self comments | Biggest Achievement | Biggest Failure | Manager Feedback | HR Feedback */
function QuarterTable({ py, loading, onOpen, editLabel }: { py: PersonYear | null; loading: boolean; onOpen: (q: number) => void; editLabel: string }) {
  const heads = ["Quarter", "Avg % Goals", "Avg % Targets", "PMS Score", "Self comments", "Biggest achievement", "Biggest failure", "Manager feedback", "HR feedback", ""];
  return (
    <Card className="p-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] text-sm">
          <thead className="bg-ink-50 dark:bg-ink-800">
            <tr className="text-left">{heads.map((h, i) => <th key={i} className={`whitespace-nowrap px-3 py-2.5 ${i >= 1 && i <= 3 ? "text-right" : ""}`}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {loading && !py && <tr><td colSpan={heads.length} className="px-3 py-6 text-center text-ink-500"><Spinner size="sm" /></td></tr>}
            {py && !py.quarters.length && <tr><td colSpan={heads.length} className="px-3 py-6 text-center text-ink-500">No quarters in {py.year} yet.</td></tr>}
            {py?.quarters.map((x) => (
              <tr key={x.quarter} className="cursor-pointer border-t border-ink-100 align-top hover:bg-brand-50/40 dark:border-white/5 dark:hover:bg-white/5" onClick={() => onOpen(x.quarter)}>
                <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-ink-900 dark:text-white">{x.label}</td>
                <td className="px-3 py-2.5 text-right"><PctChip v={x.goalPct} /></td>
                <td className="px-3 py-2.5 text-right"><PctChip v={x.targetPct} /></td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">{pct(x.score)}</td>
                <td className="max-w-[200px] px-3 py-2.5">{clip(x.selfComments)}</td>
                <td className="max-w-[200px] px-3 py-2.5">{clip(x.biggestAchievement)}</td>
                <td className="max-w-[200px] px-3 py-2.5">{clip(x.biggestFailure)}</td>
                <td className="max-w-[200px] px-3 py-2.5">{clip(x.managerFeedback)}</td>
                <td className="max-w-[200px] px-3 py-2.5">{clip(x.hrFeedback)}</td>
                <td className="px-3 py-2.5 text-right">
                  <Button size="sm" variant="bordered" startContent={<Pencil size={13} />} onPress={() => onOpen(x.quarter)}>{editLabel}</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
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
  const own = py.can.self;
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
        <Button size="sm" variant="light" startContent={<ArrowLeft size={15} />} onPress={onBack}>All quarters</Button>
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

/** Team EPA Review: the employees the viewer can open */
function TeamList({ onOpen }: { onOpen: (id: number) => void }) {
  const [list, setList] = useState<Member[] | null>(null);
  const [err, setErr] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => { axios.get(`${BASE}/team`).then((r) => setList(data<Member[]>(r))).catch((e) => setErr(errText(e, "Could not load your team."))); }, []);
  const s = search.trim().toLowerCase();
  const shown = (list ?? []).filter((m) => !s || m.name.toLowerCase().includes(s) || m.subDepartment.toLowerCase().includes(s));
  return (
    <Card className="p-5">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">Employees</h2>
        <span className="text-xs text-ink-500">{list ? `${list.length} people` : ""}</span>
        <Input size="sm" className="ml-auto max-w-xs" placeholder="Search name or sub department" startContent={<Search size={14} />} value={search} onValueChange={setSearch} isClearable onClear={() => setSearch("")} />
      </div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      {!list && !err && <Spinner size="sm" />}
      {list && (
        <div className="max-h-[560px] overflow-auto border border-ink-200 dark:border-white/10">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-ink-50 dark:bg-ink-800"><tr className="text-left"><th className="px-3 py-2.5">Employee</th><th className="px-3 py-2.5">Sub department</th><th /></tr></thead>
            <tbody>
              {!shown.length && <tr><td colSpan={3} className="px-3 py-6 text-center text-ink-500">No one matches.</td></tr>}
              {shown.map((m) => (
                <tr key={m.id} className="cursor-pointer border-t border-ink-100 hover:bg-brand-50/40 dark:border-white/5 dark:hover:bg-white/5" onClick={() => onOpen(m.id)}>
                  <td className="px-3 py-2 font-semibold text-ink-900 dark:text-white">{m.name}</td>
                  <td className="px-3 py-2 text-ink-600 dark:text-ink-300">{m.subDepartment || "—"}</td>
                  <td className="px-3 py-2 text-right text-xs font-semibold text-brand-600">View EPA →</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
