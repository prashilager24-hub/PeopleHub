import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ChevronDown, Eye, Pencil, Search } from "lucide-react";
import { addToast, Button, Card, Chip, Input, Select, SelectItem, Spinner } from "@/components/ui";
import { useCrumbs } from "@/components/layout/crumbs";
import { PctChip, pct } from "@/pages/performanceReport";

/**
 * PMS Weightage (its own page and Access Management module, hub_taskly_weightage): how much of the PMS score comes from Goal %
 * and from Target % (the two add up to 100; standard 60 / 40), per quarter. One page, no tabs.
 *  - Only for Executive Leaders: the list has the EL first, then their team. "Update Weightage" opens that person's quarters
 *    in the row itself (an accordion) with inputs: the Goal weight can move at most 5 points either side of 60 (55–65); the
 *    rest goes to Target. A quarter can be changed from its first day until 5 days after it ends, then it is locked.
 *  - A Super Admin sees everyone and can only view. An Admin has no access.
 * Server: POST /target-goals/weightage, /weightage/year and PUT /target-goals/weightage/:userId/:year/:quarter.
 */
const BASE = "/t2.0/authentificationUtilization/target-goals";
const data = <T,>(r: { data?: any }): T => r.data?.response ?? r.data?.data ?? r.data;
const errText = (e: any, fallback: string) => e?.response?.data?.message ?? fallback;

interface Person {
  userId: number; name: string; subDepartment: string; goalPct: number | null; targetPct: number | null; score: number | null;
  goalWeight: number; custom: boolean; editable: boolean;
}
interface Result { year: number; quarter: number; standard: number; started: boolean; open: boolean; openUntil: string; maxMove: number; people: Person[] }

const MONTHS = ["", "Jan – Mar", "Apr – Jun", "Jul – Sep", "Oct – Dec"];
const clamp = (x: number) => Math.min(Math.max(x, 0.05), 1.5);
/** The same score as the server: Goal^w × Target^(1 − w), each side kept between 5% and 150% */
const scoreAt = (g: number | null, t: number | null, goalWeight: number) => (g == null || t == null ? null : Math.pow(clamp(g / 100), goalWeight / 100) * Math.pow(clamp(t / 100), 1 - goalWeight / 100) * 100);
const num2 = (n: number) => String(Math.round(n * 100) / 100);
/** the average of the figures that exist (null when none) */
const day = (ymd: string) => new Date(`${ymd}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function WeightageView({ year, me, canEdit, yearPicker }: { year: number; me: number; canEdit: boolean; yearPicker: React.ReactNode }) {
  const now = new Date();
  // the quarters that have started, newest first
  const last = year < now.getFullYear() ? 4 : year > now.getFullYear() ? 0 : Math.ceil((now.getMonth() + 1) / 3);
  const quarters = useMemo(() => Array.from({ length: last }, (_, i) => last - i), [last]);
  const [results, setResults] = useState<Record<number, Result> | null>(null);
  const [error, setError] = useState("");
  /** each person's whole-year figures (the PMS Dashboard method), by user id */
  const [totals, setTotals] = useState<Record<number, { goalPct: number | null; targetPct: number | null; score: number | null }>>({});
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);

  const load = useCallback(() => {
    setError("");
    axios.post(`${BASE}/weightage/year`, { year }).then((r) => setTotals(Object.fromEntries(data<{ people: { userId: number; goalPct: number | null; targetPct: number | null; score: number | null }[] }>(r).people.map((x) => [x.userId, x])))).catch(() => setTotals({}));
    // a year with no started quarter (a future year) still needs the people, so ask for Q1 and show NA everywhere
    Promise.all((quarters.length ? quarters : [1]).map((q) => axios.post(`${BASE}/weightage`, { year, quarter: q }).then((r) => [q, data<Result>(r)] as const)))
      .then((all) => setResults(Object.fromEntries(all)))
      .catch((e) => { setResults(null); setError(errText(e, "Could not load the weightage. Please try again.")); });
  }, [year, quarters]);
  useEffect(() => { load(); }, [load]);

  const std = Object.values(results ?? {})[0]?.standard ?? 60;
  const asc = [1, 2, 3, 4]; // every quarter is a column; a quarter that has not started shows NA
  const w = (p: Person) => `${num2(p.goalWeight)} / ${num2(100 - p.goalWeight)}`;

  // person → their row in each quarter; the signed-in person first, then A–Z
  const people = useMemo(() => {
    const m = new Map<number, { p: Person; byQ: Record<number, Person> }>();
    for (const q of quarters.length ? quarters : [1]) for (const p of results?.[q]?.people ?? []) {
      const e = m.get(p.userId) ?? { p, byQ: {} };
      e.byQ[q] = p; if (!m.has(p.userId)) m.set(p.userId, e);
    }
    return [...m.values()].sort((a, b) => Number(b.p.userId === me) - Number(a.p.userId === me) || a.p.name.localeCompare(b.p.name));
  }, [results, quarters, me]);
  const na = <span className="text-ink-400">NA</span>;
  const s = search.trim().toLowerCase();
  const shown = people.filter(({ p }) => !s || p.name.toLowerCase().includes(s) || p.subDepartment.toLowerCase().includes(s));

  return (
    <div className="flex flex-col gap-5">
      {error && <p className="text-sm text-rose-600">{error}</p>}
      {!results && !error && <Spinner size="sm" />}

      {results && (
        <Card className="p-5">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            {yearPicker}
            <Input size="sm" className="ml-auto max-w-xs" placeholder="Search name or sub department" startContent={<Search size={14} />} value={search} onValueChange={setSearch} isClearable onClear={() => setSearch("")} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-ink-50 dark:bg-ink-800">
                <tr className="text-left">
                  <th className="px-3 py-2.5">Employee</th>
                  {asc.map((q) => <th key={q} className="whitespace-nowrap px-3 py-2.5">Q{q} {year}</th>)}
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">PMS Score (all quarters)</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {!shown.length && <tr><td colSpan={asc.length + 3} className="px-3 py-6 text-center text-ink-500">No one matches.</td></tr>}
                {shown.map(({ p, byQ }) => {
                  const open = openId === p.userId, editable = canEdit && quarters.some((q) => byQ[q]?.editable);
                  return (
                    <Fragment key={p.userId}>
                      <tr className={`border-t border-ink-100 align-top dark:border-white/5 ${open ? "bg-ink-50/60 dark:bg-white/5" : ""}`}>
                        <td className="px-3 py-2.5"><p className="font-semibold text-ink-900 dark:text-white">{p.name}{p.userId === me && <span className="ml-2 text-xs font-normal text-ink-500">(You)</span>}</p><p className="text-xs text-ink-500">{p.subDepartment || "—"}</p></td>
                        {asc.map((q) => <td key={q} className={`whitespace-nowrap px-3 py-2.5 tabular-nums ${byQ[q]?.custom ? "font-bold text-brand-600" : "text-ink-700 dark:text-ink-200"}`}>{byQ[q] && results[q]?.started ? w(byQ[q]!) : na}</td>)}
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">{quarters.length ? pct(totals[p.userId]?.score ?? null) : na}</td>
                        <td className="px-3 py-2.5 text-right">
                          <Button size="sm" variant="bordered" aria-expanded={open} isDisabled={!quarters.length} startContent={canEdit ? <Pencil size={13} /> : <Eye size={13} />} endContent={<ChevronDown size={13} className={`transition-transform ${open ? "rotate-180" : ""}`} />}
                            onPress={() => setOpenId(open ? null : p.userId)}>{!quarters.length ? "Not open yet" : canEdit ? "Update Weightage" : "View"}</Button>
                        </td>
                      </tr>
                      {open && (
                        <tr className="bg-ink-50/60 dark:bg-white/5">
                          <td colSpan={asc.length + 3} className="px-3 pb-4 pt-1">
                            <UpdatePanel year={year} std={std} quarters={quarters} results={results} byQ={byQ} name={p.name} editable={editable} onClose={() => setOpenId(null)} onSaved={() => { setOpenId(null); load(); }} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

/** One person's quarters with the Goal weight as an input: 5 points either side of the standard, open quarters only */
function UpdatePanel({ year, std, quarters, results, byQ, name, editable, onClose, onSaved }: { year: number; std: number; quarters: number[]; results: Record<number, Result>; byQ: Record<number, Person>; name: string; editable: boolean; onClose: () => void; onSaved: () => void }) {
  const move = Object.values(results)[0]?.maxMove ?? 5;
  const lo = std - move, hi = std + move;
  // what is typed in each box, as typed: the other box follows (they add up to 100)
  const [vals, setVals] = useState<Record<number, { g: string; t: string }>>(() => Object.fromEntries(quarters.map((q) => [q, { g: num2(byQ[q]?.goalWeight ?? std), t: num2(100 - (byQ[q]?.goalWeight ?? std)) }])));
  const rest = (v: string) => (v.trim() === "" || Number.isNaN(Number(v)) ? "" : num2(100 - Number(v)));
  const setGoal = (q: number, v: string) => setVals((x) => ({ ...x, [q]: { g: v, t: rest(v) } }));
  const setTarget = (q: number, v: string) => setVals((x) => ({ ...x, [q]: { g: rest(v), t: v } }));
  const [busy, setBusy] = useState(false);
  const num = (q: number) => (vals[q]?.g === "" || Number.isNaN(Number(vals[q]?.g)) ? null : Number(vals[q]!.g));
  const okOf = (q: number) => { const g = num(q); return g != null && g >= lo && g <= hi; };
  const open = quarters.filter((q) => byQ[q]?.editable);
  const changed = open.filter((q) => okOf(q) && Math.abs(num(q)! - (byQ[q]?.goalWeight ?? std)) > 0.004);
  const bad = open.some((q) => !okOf(q));

  const save = async () => {
    setBusy(true);
    try {
      for (const q of changed) await axios.put(`${BASE}/weightage/${byQ[q]!.userId}/${year}/${q}`, { goalWeight: num(q) });
      addToast({ title: `${name}: weightage saved`, description: "Scores refresh with the new weightage.", color: "success" });
      onSaved();
    } catch (e) { addToast({ title: "Could not save", description: errText(e, "Please try again."), color: "danger" }); setBusy(false); }
  };

  return (
    <div className="border border-ink-200 bg-white p-4 dark:border-white/10 dark:bg-ink-900">
      <p className="mb-3 text-xs text-ink-500">{editable ? `${name}: the Goal weight can be ${lo}% to ${hi}% (${move} points either side of ${std}%); the rest goes to Target. A quarter can be changed until 5 days after it ends, then it is locked.` : `${name}: Goal / Target weight by quarter.`}</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-sm">
              <thead className="bg-ink-50 dark:bg-ink-800"><tr className="text-left">{["Quarter", "Avg % Goals", "Avg % Targets", "Goal weight %", "Target weight %", "PMS Score", "Status"].map((h, i) => <th key={h} className={`whitespace-nowrap px-3 py-2.5 ${i === 1 || i === 2 || i === 5 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
              <tbody>
                {quarters.map((q) => {
                  const p = byQ[q]; if (!p) return null;
                  const g = num(q), ok = okOf(q), edit = !!p.editable;
                  const preview = edit && ok && Math.abs(g! - p.goalWeight) > 0.004 ? scoreAt(p.goalPct, p.targetPct, g!) : null;
                  return (
                    <tr key={q} className="border-t border-ink-100 align-top dark:border-white/5">
                      <td className="px-3 py-2.5"><p className="font-semibold text-ink-900 dark:text-white">Q{q} {year}</p><p className="text-xs text-ink-500">{MONTHS[q]}</p></td>
                      <td className="px-3 py-2.5 text-right"><PctChip v={p.goalPct} /></td>
                      <td className="px-3 py-2.5 text-right"><PctChip v={p.targetPct} /></td>
                      <td className="px-3 py-2.5">{edit
                        ? <Input aria-label={`Q${q} Goal weight %`} type="number" size="sm" min={lo} max={hi} step={0.5} className="w-24" value={vals[q]?.g ?? ""} isInvalid={!ok} errorMessage={!ok ? `${lo}–${hi}` : undefined} onValueChange={(v) => setGoal(q, v)} />
                        : <span className="tabular-nums">{num2(p.goalWeight)}%</span>}</td>
                      <td className="px-3 py-2.5">{edit
                        ? <Input aria-label={`Q${q} Target weight %`} type="number" size="sm" min={100 - hi} max={100 - lo} step={0.5} className="w-24" value={vals[q]?.t ?? ""} isInvalid={!ok} errorMessage={!ok ? `${100 - hi}–${100 - lo}` : undefined} onValueChange={(v) => setTarget(q, v)} />
                        : <span className="tabular-nums">{num2(100 - p.goalWeight)}%</span>}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">{preview != null ? <span className="text-brand-600">{preview.toFixed(2)}%</span> : pct(p.score)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs">{edit
                        ? <span className="text-emerald-600">Open until {day(results[q]!.openUntil)}</span>
                        : <Chip size="sm" variant="flat" color="default">Locked · closed {day(results[q]!.openUntil)}</Chip>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
      {editable && (
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="light" size="sm" onPress={onClose}>Cancel</Button>
          <Button color="primary" size="sm" isLoading={busy} isDisabled={!changed.length || bad} onPress={save}>Save changes</Button>
        </div>
      )}
    </div>
  );
}

/** PMS Weightage: one page for an Executive Leader (edits) or a Super Admin (views) */
export function WeightagePage() {
  const [who, setWho] = useState<{ id: number; access: "edit" | "view" } | null>(null);
  const [error, setError] = useState("");
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const years = Array.from({ length: thisYear + 1 - 2025 + 1 }, (_, i) => 2025 + i).reverse();
  useEffect(() => { axios.get(`${BASE}/weightage/context`).then((r) => setWho(data<{ viewer: { id: number; access: "edit" | "view" } }>(r).viewer)).catch((e) => setError(errText(e, "PMS Weightage is for Executive Leaders (a Super Admin can view it)."))); }, []);
  useCrumbs([{ label: "PMS Weightage" }]);
  return (
    <section className="flex flex-col gap-5">
      <div>
        <p className="eyebrow">PMS</p>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink-900 dark:text-white">PMS Weightage</h1>
        <p className="mt-1 text-sm text-ink-500">Goal / Target weight by quarter. Standard 60 / 40.</p>
      </div>
      {error && <p className="text-sm text-rose-600">{error}</p>}
      {!who && !error && <Spinner size="sm" />}
      {who && <WeightageView key={year} year={year} me={who.id} canEdit={who.access === "edit"}
        yearPicker={<Select label="Year" size="sm" className="w-32" disallowEmptySelection selectedKeys={new Set([String(year)])} onSelectionChange={(k) => setYear(Number(Array.from(k)[0]))}>{years.map((y) => <SelectItem key={String(y)}>{String(y)}</SelectItem>)}</Select>} />}
    </section>
  );
}
