import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Spinner } from "@heroui/react";
import { cn } from "@heroui/theme";
import { AlertTriangle, CheckCircle2, Download, Search, Upload } from "lucide-react";
import * as XLSX from "xlsx";

import { Panel, SummaryBar } from "@/components/layout/Page";
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, addToast } from "@/components/ui";
import { appraisalApi, errorText, type CycleMonth, type Level, type PersonBody, type PersonSetup } from "./api";
import { LEVEL_LABEL, MAX_AMOUNT, day, inr, parseAmount, showAmount } from "./format";
import { StatusChip } from "./parts";

const inputCls = "h-9 w-full border border-ink-200 bg-transparent px-2.5 text-[13px] text-ink-900 outline-none focus:border-brand-500 dark:border-white/10 dark:bg-ink-900 dark:text-white";
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

// ── The April / October cycle: chosen here for each person (no joining date is asked) ───────────

const startIn = (month: CycleMonth, year: number) => `${year}-${month === "APRIL" ? "04" : "10"}-01`;
/** The latest 1 April / 1 October on or before today */
const currentStart = (month: CycleMonth, t: string) => { const s = startIn(month, Number(t.slice(0, 4))); return s <= t ? s : startIn(month, Number(t.slice(0, 4)) - 1); };
const MONTH_TEXT: Record<CycleMonth, string> = { APRIL: "April", OCTOBER: "October" };

const CycleTag = ({ month }: { month: CycleMonth | null }) => month
    ? <span className={cn("inline-flex px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider", month === "APRIL" ? "bg-sky-500/15 text-sky-700 dark:text-sky-300" : "bg-amber-500/15 text-amber-700 dark:text-amber-300")}>{MONTH_TEXT[month]}</span>
    : <span className="text-xs text-ink-400">Not set</span>;

/** Where the person's appraisal stands: running now, or what is missing for it to start */
function CycleState({ p, month, level }: { p: PersonSetup; month: CycleMonth | null; level: Level | "" }) {
    if (!month || !level) return <span className="text-xs text-ink-400">Needs {!month && !level ? "the appraisal cycle and level" : !month ? "the appraisal cycle" : "the level"}</span>;
    const cur = currentStart(month, today());
    if (p.latestCycle && p.latestCycle.start >= cur) return <div className="flex flex-col items-start gap-1"><StatusChip status={p.latestCycle.status} /><span className="text-[11px] text-ink-500">Started {day(p.latestCycle.start)}</span></div>;
    return <span className="text-xs text-ink-500">Starts when saved ({day(cur)} cycle)</span>;
}

interface Draft { level: Level | ""; ctc: string; cycle: CycleMonth | "" }
const draftOf = (p: PersonSetup): Draft => ({ level: p.level ?? "", ctc: showAmount(p.currentAnnualCtc), cycle: p.cycleMonth ?? "" });

function Row({ p, onSaved, edit }: { p: PersonSetup; onSaved: () => void; edit: boolean }) {
    const [d, setD] = useState<Draft>(draftOf(p));
    const [busy, setBusy] = useState(false);
    useEffect(() => setD(draftOf(p)), [p]);
    const initial = draftOf(p);
    const dirty = d.level !== initial.level || d.ctc !== initial.ctc || d.cycle !== initial.cycle;
    const save = async () => {
        setBusy(true);
        try {
            const out = await appraisalApi.savePerson(p.userId, { level: d.level || null, currentAnnualCtc: parseAmount(d.ctc), appraisalCycle: d.cycle || null });
            addToast({ title: `Saved ${p.name}`, description: out.cycleStarted ? "Their appraisal has started." : undefined, color: "success" });
            onSaved();
        } catch (e) { addToast({ title: "Could not save", description: errorText(e), color: "danger" }); }
        finally { setBusy(false); }
    };
    const who = <td className="px-4 py-2.5"><p className="font-semibold text-ink-900 dark:text-white">{p.name}</p><p className="text-xs text-ink-500">{[p.employeeId, p.roleName].filter(Boolean).join(" · ")}</p></td>;
    // read only (someone with read access but not update): the details as text, nothing to change
    if (!edit) return (
        <tr className="border-b border-ink-100 last:border-0 dark:border-white/5">
            {who}
            <td className="px-4 py-2.5">{p.level ? LEVEL_LABEL[p.level] : <span className="text-xs text-ink-400">Not set</span>}</td>
            <td className="px-4 py-2.5 tabular-nums">{p.currentAnnualCtc != null ? inr(p.currentAnnualCtc) : <span className="text-xs text-ink-400">Not set</span>}</td>
            <td className="px-4 py-2.5"><CycleTag month={p.cycleMonth} /></td>
            <td className="px-4 py-2.5"><CycleState p={p} month={p.cycleMonth} level={p.level ?? ""} /></td>
        </tr>
    );
    return (
        <tr className="border-b border-ink-100 last:border-0 dark:border-white/5">
            {who}
            <td className="w-44 px-4 py-2.5">
                <select aria-label={`Level of ${p.name}`} className={inputCls} value={d.level} onChange={(e) => setD({ ...d, level: e.target.value as Level | "" })}>
                    <option value="">Not set</option>
                    {(Object.keys(LEVEL_LABEL) as Level[]).map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
                </select>
            </td>
            <td className="w-44 px-4 py-2.5"><input aria-label={`Current annual CTC of ${p.name}`} inputMode="numeric" placeholder="₹ per year" className={inputCls} value={d.ctc} onChange={(e) => setD({ ...d, ctc: showAmount(parseAmount(e.target.value)) })} /></td>
            <td className="w-40 px-4 py-2.5">
                <select aria-label={`Appraisal cycle of ${p.name}`} className={inputCls} value={d.cycle} onChange={(e) => setD({ ...d, cycle: e.target.value as CycleMonth | "" })}>
                    <option value="">Not set</option>
                    <option value="APRIL">April</option>
                    <option value="OCTOBER">October</option>
                </select>
            </td>
            <td className="px-4 py-2.5"><CycleState p={p} month={d.cycle || null} level={d.level} /></td>
            <td className="px-4 py-2.5 text-right"><Button size="sm" color="primary" isLoading={busy} isDisabled={!dirty} onPress={save}>Save</Button></td>
        </tr>
    );
}

// ── Bulk upload: template with everyone's current details, edited in Excel and uploaded back ──────

const COLS = { id: "Employee ID", name: "Name", email: "Email", level: "Level", ctc: "Current CTC (₹ per year)", cycle: "Appraisal cycle (April or October)" };
const LEVEL_TEXT: Record<Level, string> = { ASSOCIATE: "Associate", MANAGER: "Manager / FL", HEAD_EL: "Head / EL" };

function downloadTemplate(people: PersonSetup[]) {
    const rows = people.map((p) => ({
        [COLS.id]: p.employeeId ?? "", [COLS.name]: p.name, [COLS.email]: p.email,
        [COLS.level]: p.level ? LEVEL_TEXT[p.level] : "", [COLS.ctc]: p.currentAnnualCtc ?? "", [COLS.cycle]: p.cycleMonth ? MONTH_TEXT[p.cycleMonth] : "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows, { header: Object.values(COLS) });
    ws["!cols"] = [{ wch: 14 }, { wch: 28 }, { wch: 34 }, { wch: 16 }, { wch: 22 }, { wch: 32 }];
    const help = XLSX.utils.aoa_to_sheet([
        ["How to fill the Appraisal setup template"],
        [],
        ["1", "Edit the rows of the people you want to change. Rows are matched by Email (or Employee ID if the email is empty). Do not change those two columns."],
        ["2", "Level: Associate, Manager / FL, or Head / EL. It sets the variable share of the hike (10%, 20%, 30%)."],
        ["3", "Current CTC: the yearly amount in rupees, for example 850000."],
        ["4", "Appraisal cycle: April or October. The appraisal starts when that cycle is due."],
        ["5", "Leave a cell empty to keep what is saved today."],
        ["6", "Upload the file on the Appraisal setup page. You see every row checked before anything is saved."],
    ]);
    help["!cols"] = [{ wch: 4 }, { wch: 120 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "People");
    XLSX.utils.book_append_sheet(wb, help, "How to fill");
    XLSX.writeFile(wb, `appraisal-setup-template-${today()}.xlsx`);
}

function readLevel(v: unknown): { value?: Level; error?: string } {
    const s = String(v ?? "").trim().toLowerCase();
    if (!s) return {};
    // "Executive Leader" before "Executive" (an associate role)
    if (/^(head|el\b|executive leader)/.test(s)) return { value: "HEAD_EL" };
    if (/^(manager|fl\b|functional|lead)/.test(s)) return { value: "MANAGER" };
    if (/^(associate|employee|intern|executive)/.test(s)) return { value: "ASSOCIATE" };
    return { error: `Level "${String(v).trim()}" is not Associate, Manager / FL or Head / EL` };
}

function readCycle(v: unknown): { value?: CycleMonth; error?: string } {
    const s = String(v ?? "").trim().toLowerCase();
    if (!s) return {};
    if (/^apr/.test(s)) return { value: "APRIL" };
    if (/^oct/.test(s)) return { value: "OCTOBER" };
    return { error: `Appraisal cycle "${String(v).trim()}" is not April or October` };
}

function readCtc(v: unknown): { value?: number; error?: string } {
    if (v === "" || v == null) return {};
    const n = typeof v === "number" ? v : Number(String(v).replace(/[₹,\s]/g, ""));
    if (!Number.isFinite(n) || n < 0 || n > MAX_AMOUNT) return { error: `Current CTC "${String(v).trim()}" is not an amount` };
    return { value: Math.round(n) };
}

interface Checked { line: number; person: PersonSetup | null; label: string; next: PersonBody | null; changed: boolean; errors: string[] }

/** Reads the uploaded sheet and checks every row against the people on the page; nothing is saved here */
async function checkFile(file: File, people: PersonSetup[]): Promise<Checked[]> {
    const wb = XLSX.read(await file.arrayBuffer());
    const ws = wb.Sheets[wb.SheetNames[0]];
    const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: "" });
    const head = (grid[0] ?? []).map((h) => String(h).trim().toLowerCase());
    const col = (start: string) => head.findIndex((h) => h.startsWith(start));
    const at = { id: col("employee id"), name: col("name"), email: col("email"), level: col("level"), ctc: col("current ctc"), cycle: col("appraisal cycle") };
    if (at.email < 0 && at.id < 0) throw new Error("The file has no Email or Employee ID column. Download the template and use that.");
    const byEmail = new Map(people.map((p) => [p.email.toLowerCase(), p]));
    const byId = new Map(people.filter((p) => p.employeeId).map((p) => [String(p.employeeId).trim().toLowerCase(), p]));
    const seen = new Set<number>();
    const out: Checked[] = [];
    grid.slice(1).forEach((r, i) => {
        const cell = (k: keyof typeof at) => (at[k] >= 0 ? r[at[k]] : "");
        if (r.every((c) => c === "" || c == null)) return;
        const email = String(cell("email")).trim().toLowerCase();
        const id = String(cell("id")).trim().toLowerCase();
        const person = (email && byEmail.get(email)) || (id && byId.get(id)) || null;
        const label = person?.name || String(cell("name")).trim() || email || id || "—";
        const errors: string[] = [];
        if (!person) errors.push(email || id ? "No active person with this email / employee ID" : "Email and Employee ID are empty");
        else if (seen.has(person.userId)) errors.push("This person is in the file twice");
        const level = readLevel(cell("level")); const ctc = readCtc(cell("ctc")); const cycle = readCycle(cell("cycle"));
        for (const x of [level, ctc, cycle]) if (x.error) errors.push(x.error);
        let next: PersonBody | null = null; let changed = false;
        if (person) {
            seen.add(person.userId);
            next = { level: level.value ?? person.level, currentAnnualCtc: ctc.value ?? person.currentAnnualCtc, appraisalCycle: cycle.value ?? person.cycleMonth };
            changed = next.level !== person.level || next.currentAnnualCtc !== person.currentAnnualCtc || next.appraisalCycle !== person.cycleMonth;
        }
        out.push({ line: i + 2, person, label, next, changed, errors });
    });
    return out;
}

function UploadPreview({ rows, onClose, onDone }: { rows: Checked[] | null; onClose: () => void; onDone: () => void }) {
    const [busy, setBusy] = useState(false);
    const [onlyIssues, setOnlyIssues] = useState(false);
    const list = rows ?? [];
    const ready = list.filter((r) => !r.errors.length && r.changed);
    const bad = list.filter((r) => r.errors.length);
    const same = list.length - ready.length - bad.length;
    const shown = onlyIssues ? bad : [...bad, ...ready, ...list.filter((r) => !r.errors.length && !r.changed)];
    const apply = async () => {
        setBusy(true);
        try {
            const out = await appraisalApi.savePeople(ready.map((r) => ({ userId: r.person!.userId, ...r.next! })));
            addToast({ title: `Saved ${out.saved} ${out.saved === 1 ? "person" : "people"}`, description: [out.started ? `${out.started} appraisal${out.started === 1 ? "" : "s"} started.` : "", out.failed.length ? `${out.failed.length} could not be saved: ${out.failed[0].message}` : ""].filter(Boolean).join(" ") || undefined, color: out.failed.length ? "warning" : "success" });
            onDone();
        } catch (e) { addToast({ title: "Could not save the upload", description: errorText(e), color: "danger" }); }
        finally { setBusy(false); }
    };
    const cellCls = (on: boolean) => cn("px-3 py-2 tabular-nums", on && "font-semibold text-brand-700 dark:text-brand-400");
    return (
        <Modal isOpen={!!rows} onOpenChange={(o) => !o && onClose()} size="5xl" scrollBehavior="inside">
            <ModalContent>
                <ModalHeader className="flex flex-col gap-1">Check the upload<span className="text-sm font-normal text-ink-500">Nothing is saved until you press Save. Changed values are highlighted.</span></ModalHeader>
                <ModalBody>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="border border-emerald-500/40 bg-emerald-500/10 px-4 py-3"><p className="eyebrow">Will be saved</p><p className="mt-1 text-2xl font-bold text-ink-900 dark:text-white">{ready.length}</p></div>
                        <div className="border border-ink-200 px-4 py-3 dark:border-white/10"><p className="eyebrow">No change</p><p className="mt-1 text-2xl font-bold text-ink-900 dark:text-white">{same}</p></div>
                        <div className={cn("border px-4 py-3", bad.length ? "border-rose-500/40 bg-rose-500/10" : "border-ink-200 dark:border-white/10")}><p className="eyebrow">Need fixing (skipped)</p><p className="mt-1 text-2xl font-bold text-ink-900 dark:text-white">{bad.length}</p></div>
                    </div>
                    {bad.length > 0 && <label className="flex items-center gap-2 text-sm text-ink-600 dark:text-ink-300"><input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} />Show only the rows that need fixing</label>}
                    <div className="overflow-x-auto border border-ink-200 dark:border-white/10">
                        <table className="w-full min-w-[760px] text-sm">
                            <thead><tr className="border-b border-ink-200 bg-ink-50 text-left dark:border-white/10 dark:bg-ink-800">{["Row", "Person", "Level", "Current CTC", "Appraisal cycle", "Result"].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
                            <tbody>
                                {shown.map((r) => (
                                    <tr key={r.line} className="border-b border-ink-100 align-top last:border-0 dark:border-white/5">
                                        <td className="px-3 py-2 text-xs text-ink-500">{r.line}</td>
                                        <td className="px-3 py-2 font-semibold text-ink-900 dark:text-white">{r.label}</td>
                                        <td className={cellCls(!!r.person && r.next?.level !== r.person.level)}>{r.next?.level ? LEVEL_LABEL[r.next.level] : "—"}</td>
                                        <td className={cellCls(!!r.person && r.next?.currentAnnualCtc !== r.person.currentAnnualCtc)}>{r.next?.currentAnnualCtc != null ? inr(r.next.currentAnnualCtc) : "—"}</td>
                                        <td className={cellCls(!!r.person && r.next?.appraisalCycle !== r.person.cycleMonth)}><CycleTag month={r.next?.appraisalCycle ?? null} /></td>
                                        <td className="px-3 py-2">{r.errors.length
                                            ? <ul className="flex flex-col gap-0.5 text-xs text-rose-600 dark:text-rose-400">{r.errors.map((e) => <li key={e} className="flex gap-1"><AlertTriangle size={12} className="mt-0.5 shrink-0" />{e}</li>)}</ul>
                                            : r.changed ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600"><CheckCircle2 size={13} />Will be saved</span> : <span className="text-xs text-ink-400">No change</span>}</td>
                                    </tr>
                                ))}
                                {!shown.length && <tr><td colSpan={6} className="px-3 py-10 text-center text-sm text-ink-500">The file has no rows.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </ModalBody>
                <ModalFooter>
                    <Button variant="bordered" onPress={onClose}>Cancel</Button>
                    <Button color="primary" isLoading={busy} isDisabled={!ready.length} onPress={apply}>Save {ready.length} {ready.length === 1 ? "person" : "people"}</Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}

// Appraisal setup: level, current CTC and the appraisal cycle (April or October), each an input. No joining date is
// asked: the appraisal starts on its own when the chosen cycle is due, so saving is all it takes. Only HR edits and
// uploads, and so do Admins and the Super Administrator; anyone else with read access sees the details only.
export default function PeopleSetup() {
    const [people, setPeople] = useState<PersonSetup[]>([]);
    const [loading, setLoading] = useState(true);
    const [query, setQuery] = useState("");
    const [checked, setChecked] = useState<Checked[] | null>(null);
    const [reading, setReading] = useState(false);
    const [edit, setEdit] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);
    useEffect(() => { appraisalApi.availability().then((a) => setEdit(!!a.setup.edit)).catch(() => setEdit(false)); }, []);
    const load = useCallback(async () => {
        try { setPeople(await appraisalApi.people()); }
        catch (e) { addToast({ title: "Could not load people", description: errorText(e), color: "danger" }); }
        finally { setLoading(false); }
    }, []);
    useEffect(() => { load(); }, [load]);

    const rows = useMemo(() => { const q = query.trim().toLowerCase(); return people.filter((p) => !q || p.name.toLowerCase().includes(q) || p.roleName.toLowerCase().includes(q) || (p.employeeId ?? "").toLowerCase().includes(q)); }, [people, query]);
    const onFile = async (f: File | undefined) => {
        if (!f) return;
        setReading(true);
        try { setChecked(await checkFile(f, people)); }
        catch (e) { addToast({ title: "Could not read the file", description: e instanceof Error ? e.message : String(e), color: "danger" }); }
        finally { setReading(false); if (fileRef.current) fileRef.current.value = ""; }
    };

    if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;
    return (
        <div className="flex flex-col gap-6">
            <SummaryBar className="mb-0" items={[
                { label: "People", value: people.length },
                { label: "April cycle", value: people.filter((p) => p.cycleMonth === "APRIL").length },
                { label: "October cycle", value: people.filter((p) => p.cycleMonth === "OCTOBER").length },
                { label: "Details missing", value: people.filter((p) => !p.cycleMonth || !p.level).length, hint: "No appraisal starts without a cycle and a level" },
            ]} />
            <Panel flush title="Level, CTC and appraisal cycle" actions={
                <div className="flex flex-wrap items-center gap-2">
                    <label className="relative block w-52">
                        <span className="sr-only">Find a person</span>
                        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a person" className="h-8 w-full border border-ink-200 bg-transparent pl-9 pr-3 text-[13px] text-ink-900 outline-none placeholder:text-ink-400 focus:border-brand-500 dark:border-white/10 dark:text-white" />
                    </label>
                    {edit && <>
                        <Button size="sm" variant="bordered" startContent={<Download size={14} />} onPress={() => downloadTemplate(people)}>Download template</Button>
                        <Button size="sm" color="primary" startContent={<Upload size={14} />} isLoading={reading} onPress={() => fileRef.current?.click()}>Bulk upload</Button>
                        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
                    </>}
                </div>}>
                <p className="border-b border-ink-200 px-5 py-3 text-xs text-ink-500 dark:border-white/10 dark:text-ink-400">{edit ? "Choose the level, the current CTC and the appraisal cycle (April or October) for each person and save. The appraisal starts on its own when the cycle is due." : "Read only: HR and Admins keep these details."}</p>
                <div className="max-h-[640px] overflow-auto">
                    <table className="w-full min-w-[900px] text-sm">
                        <thead className="sticky top-0 z-10"><tr className="border-b border-ink-200 bg-ink-50 dark:border-white/10 dark:bg-ink-800">{["Person", "Level", "Current CTC", "Appraisal cycle", "Appraisal", ...(edit ? [""] : [])].map((h, i) => <th key={`${h}${i}`} className="px-4 py-2.5 text-left text-[10.5px] font-semibold uppercase tracking-wider text-ink-500">{h}</th>)}</tr></thead>
                        <tbody>{rows.map((p) => <Row key={p.userId} p={p} onSaved={load} edit={edit} />)}{!rows.length && <tr><td colSpan={6} className="px-4 py-12 text-center text-sm text-ink-500">Nobody matches.</td></tr>}</tbody>
                    </table>
                </div>
            </Panel>
            <UploadPreview rows={checked} onClose={() => setChecked(null)} onDone={() => { setChecked(null); load(); }} />
        </div>
    );
}
