import { useMemo, useRef, useState } from "react";
import axios from "axios";
import { CheckCircle2, Download, FileSpreadsheet, Upload, XCircle } from "lucide-react";
import { addToast, Button } from "@/components/ui";
import type { AddOptions } from "@/peoplehub/views/pms/TargetGoals";

/**
 * Bulk upload of target entries (an employee's own) or goal entries (Admins, for anyone) from the Excel template.
 * The file is read in the browser; every row is checked here and again on the server, and nothing is saved while
 * any row is wrong. Server: POST /target-goals/target/bulk and /goal/bulk.
 */
const BASE = "/t2.0/authentificationUtilization/target-goals";
const MAX_ROWS = 1000;
const pad = (n: number) => String(n).padStart(2, "0");
const todayIso = () => { const t = new Date(); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };

const T_HEAD = ["Target ID", "Target", "Date (YYYY-MM-DD)", "Expected", "Achieved", "Remarks"];
const G_HEAD = ["Associate ID", "Associate", "Goal ID", "Goal", "Date (YYYY-MM-DD)", "Expected", "Achieved", "Comment"];

interface Parsed { row: number; itemId: number | null; itemName: string; userId: number | null; userName: string; workDate: string; expected: number | null; achieved: number | null; note: string; error: string }

/** A date cell: an Excel date number, or text like 2026-01-31, 31-01-2026 or 31/01/2026 */
function toIso(v: unknown, XLSX: typeof import("xlsx")): string {
  if (typeof v === "number" && v > 0) { const d = XLSX.SSF.parse_date_code(v); return d ? `${d.y}-${pad(d.m)}-${pad(d.d)}` : ""; }
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  return "";
}
/** a real calendar day (rejects 2026-02-30) */
const validIso = (s: string) => { const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return false; const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])); return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]); };
const toNum = (v: unknown): number | null => { if (v === "" || v == null) return null; const n = Number(String(v).replace(/,/g, "").trim()); return Number.isFinite(n) ? n : NaN; };

export function BulkEntryUpload({ kind, opts, onDone }: { kind: "target" | "goal"; opts: AddOptions; onDone: (saved: number) => void }) {
  const isTarget = kind === "target";
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<Parsed[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const items = isTarget ? opts.targets : opts.goals;
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const byName = useMemo(() => new Map(items.map((i) => [i.name.trim().toLowerCase(), i])), [items]);
  const people = useMemo(() => new Map(opts.people.map((p) => [p.id, p])), [opts]);
  const peopleByName = useMemo(() => new Map(opts.people.map((p) => [p.name.trim().toLowerCase(), p])), [opts]);

  const downloadTemplate = async () => {
    const XLSX = await import("xlsx");
    const sheet = (aoa: unknown[][]) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = aoa[0]!.map((_, i) => ({ wch: Math.min(45, Math.max(12, ...aoa.map((r) => String(r[i] ?? "").length + 2))) })); return ws; };
    const wb = XLSX.utils.book_new();
    if (isTarget) {
      XLSX.utils.book_append_sheet(wb, sheet([T_HEAD]), "Targets");
      XLSX.utils.book_append_sheet(wb, sheet([["Target ID", "Target", "Sub Department", "Expected (default)", "Frequency"], ...opts.targets.map((t) => [t.id, t.name, t.subDepartment, t.unit ?? "", t.frequency ?? ""])]), "Your targets");
      XLSX.utils.book_append_sheet(wb, sheet([["How to fill the Targets sheet"],
        ["One row per entry. Copy the Target ID (and name) from the \"Your targets\" sheet."],
        ["Date: the day the work was done, as YYYY-MM-DD (e.g. 2026-01-31). It cannot be in the future."],
        ["Expected and Achieved: numbers, 0 or more. If Expected is empty, the target's default is used."],
        ["Remarks: optional."],
        ["If any row is wrong, nothing is saved and the wrong rows are listed so you can fix them."]]), "How to fill");
    } else {
      XLSX.utils.book_append_sheet(wb, sheet([G_HEAD]), "Goals");
      XLSX.utils.book_append_sheet(wb, sheet([["Associate ID", "Associate"], ...[...opts.people].sort((a, b) => a.name.localeCompare(b.name)).map((p) => [p.id, p.name])]), "Associates");
      XLSX.utils.book_append_sheet(wb, sheet([["Goal ID", "Goal", "Sub Department", "Expected (default)", "Frequency"], ...opts.goals.map((g) => [g.id, g.name, g.subDepartment, g.unit ?? "", g.frequency ?? ""])]), "Goal list");
      XLSX.utils.book_append_sheet(wb, sheet([["How to fill the Goals sheet"],
        ["One row per entry. Copy the Associate ID from \"Associates\" and the Goal ID from \"Goal list\"."],
        ["The goal must belong to one of the associate's sub departments."],
        ["Date: as YYYY-MM-DD (e.g. 2026-01-31)."],
        ["Expected and Achieved: numbers, 0 or more. If Expected is empty, the goal's default is used."],
        ["The same goal for the same person and date replaces the earlier value."],
        ["If any row is wrong, nothing is saved and the wrong rows are listed so you can fix them."]]), "How to fill");
    }
    XLSX.writeFile(wb, isTarget ? "target-entries-template.xlsx" : "goal-entries-template.xlsx");
  };

  const read = async (file: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!file) return;
    setErr(""); setRows([]); setFileName(file.name);
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) { setErr("Use the .xlsx template (or a .xls / .csv with the same columns)."); return; }
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer());
      const ws = wb.Sheets[isTarget ? "Targets" : "Goals"] ?? wb.Sheets[wb.SheetNames[0]!];
      const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws!, { header: 1, defval: "", raw: true, blankrows: false });
      const head = (aoa[0] ?? []).map((h) => String(h).trim().toLowerCase());
      const col = (name: string) => head.findIndex((h) => h.startsWith(name));
      const c = isTarget
        ? { itemId: col("target id"), item: head.findIndex((h) => h === "target"), date: col("date"), exp: col("expected"), ach: col("achieved"), note: col("remark") }
        : { userId: col("associate id"), user: head.findIndex((h) => h === "associate"), itemId: col("goal id"), item: head.findIndex((h) => h === "goal"), date: col("date"), exp: col("expected"), ach: col("achieved"), note: col("comment") };
      if (c.date < 0 || c.ach < 0 || (c.itemId < 0 && c.item < 0) || (!isTarget && (c as { userId: number }).userId < 0 && (c as { user: number }).user < 0)) {
        setErr(`The columns were not found. Use the template: ${(isTarget ? T_HEAD : G_HEAD).join(", ")}.`); return;
      }
      const at = (r: unknown[], i: number | undefined) => (i == null || i < 0 ? "" : r[i]);
      const today = todayIso();
      const out: Parsed[] = [];
      aoa.slice(1).forEach((r, i) => {
        if (!r.some((x) => String(x ?? "").trim() !== "")) return;
        const p: Parsed = { row: i + 2, itemId: null, itemName: "", userId: null, userName: "", workDate: "", expected: null, achieved: null, note: String(at(r, c.note) ?? "").trim(), error: "" };
        const errs: string[] = [];
        if (!isTarget) {
          const gc = c as { userId: number; user: number };
          const uid = toNum(at(r, gc.userId));
          const person = uid != null && !Number.isNaN(uid) ? people.get(uid) : peopleByName.get(String(at(r, gc.user)).trim().toLowerCase());
          if (!person) errs.push(uid != null ? `Associate ID ${at(r, gc.userId)} not found` : "Associate missing");
          else { p.userId = person.id; p.userName = person.name; }
        }
        const iid = toNum(at(r, c.itemId));
        const item = iid != null && !Number.isNaN(iid) ? byId.get(iid) : byName.get(String(at(r, c.item)).trim().toLowerCase());
        const what = isTarget ? "Target" : "Goal";
        if (!item) errs.push(iid != null ? `${what} ID ${at(r, c.itemId)} is not in your list` : `${what} missing`);
        else {
          p.itemId = item.id; p.itemName = item.name;
          if (!isTarget && p.userId != null && !people.get(p.userId)!.subDepartmentIds.includes(item.subDepartmentId)) errs.push(`Goal is not in ${p.userName}'s sub departments`);
        }
        p.workDate = toIso(at(r, c.date), XLSX);
        if (!p.workDate || !validIso(p.workDate)) errs.push("Date missing or not like 2026-01-31");
        else if (p.workDate > today) errs.push("Date is in the future");
        const ex = toNum(at(r, c.exp)), ac = toNum(at(r, c.ach));
        p.expected = ex ?? item?.unit ?? null; p.achieved = ac;
        if (p.expected == null || Number.isNaN(p.expected) || p.expected < 0) errs.push("Expected must be a number, 0 or more");
        if (p.achieved == null || Number.isNaN(p.achieved) || p.achieved < 0) errs.push("Achieved must be a number, 0 or more");
        if (p.note.length > 2000) errs.push("Remarks are longer than 2000 characters");
        p.error = errs.join("; ");
        out.push(p);
      });
      if (!out.length) { setErr("No rows found under the headings."); return; }
      if (out.length > MAX_ROWS) { setErr(`Up to ${MAX_ROWS} rows at a time; this file has ${out.length}. Split it into smaller files.`); return; }
      setRows(out);
    } catch {
      setErr("Could not read this file. Use the template.");
    }
  };

  const bad = rows.filter((r) => r.error).length;
  const save = () => {
    if (!rows.length || bad) return;
    setBusy(true); setErr("");
    const body = isTarget
      ? { rows: rows.map((r) => ({ row: r.row, targetId: r.itemId, workDate: r.workDate, expected: r.expected, achieved: r.achieved, remarks: r.note || null })) }
      : { rows: rows.map((r) => ({ row: r.row, userId: r.userId, goalId: r.itemId, workDate: r.workDate, expected: r.expected, achieved: r.achieved, comment: r.note || null })) };
    axios.post(`${BASE}/${kind}/bulk`, body)
      .then((r) => { const n = Number((r.data?.response ?? r.data?.data ?? r.data)?.saved ?? rows.length); addToast({ title: `${n} ${isTarget ? "target" : "goal"} ${n === 1 ? "entry" : "entries"} saved`, description: isTarget ? "The figures refresh in a few seconds." : undefined, color: "success" }); onDone(n); })
      .catch((e) => {
        const list = e?.response?.data?.errors as { row: number; message: string }[] | undefined;
        if (list?.length) setRows((rs) => rs.map((r) => { const m = list.filter((x) => x.row === r.row).map((x) => x.message).join("; "); return m ? { ...r, error: m } : r; }));
        setErr(e?.response?.data?.message ?? "Could not save. Please try again.");
      })
      .finally(() => setBusy(false));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="border border-ink-200 bg-ink-50 p-3 text-sm text-ink-700 dark:border-white/10 dark:bg-white/5 dark:text-ink-200">
        <p className="font-semibold">1. Download the template</p>
        <p className="mt-0.5 text-xs text-ink-500">{isTarget ? "It lists your targets with their IDs." : "It lists the associates and goals with their IDs."} Fill one row per entry.</p>
        <Button size="sm" variant="bordered" className="mt-2" startContent={<Download size={14} />} onPress={downloadTemplate}>Download template</Button>
        <p className="mt-3 font-semibold">2. Upload the filled file</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button size="sm" color="primary" variant="flat" startContent={<FileSpreadsheet size={14} />} onPress={() => input.current?.click()}>Choose file</Button>
          {fileName && <span className="truncate text-xs text-ink-500">{fileName}</span>}
          <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => read(e.target.files?.[0])} />
        </div>
      </div>

      {rows.length > 0 && (
        <>
          <p className="text-sm">
            <b>{rows.length}</b> row{rows.length === 1 ? "" : "s"} read ·{" "}
            {bad ? <span className="font-semibold text-rose-600">{bad} need fixing (nothing is saved until all rows are right)</span> : <span className="font-semibold text-emerald-600">all rows are ready</span>}
          </p>
          <div className="max-h-72 overflow-auto border border-ink-200 dark:border-white/10">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-ink-50 dark:bg-ink-800">
                <tr className="text-left">{["Row", ...(isTarget ? [] : ["Associate"]), isTarget ? "Target" : "Goal", "Date", "Expected", "Achieved", ""].map((h, i) => <th key={i} className="whitespace-nowrap px-2 py-2">{h}</th>)}</tr>
              </thead>
              <tbody>
                {[...rows].sort((a, b) => Number(!!b.error) - Number(!!a.error) || a.row - b.row).map((r) => (
                  <tr key={r.row} className="border-t border-ink-100 align-top dark:border-white/5">
                    <td className="px-2 py-1.5 tabular-nums">{r.row}</td>
                    {!isTarget && <td className="px-2 py-1.5">{r.userName || "—"}</td>}
                    <td className="px-2 py-1.5">{r.itemName || "—"}</td>
                    <td className="whitespace-nowrap px-2 py-1.5">{r.workDate || "—"}</td>
                    <td className="px-2 py-1.5 tabular-nums">{r.expected == null || Number.isNaN(r.expected) ? "—" : r.expected}</td>
                    <td className="px-2 py-1.5 tabular-nums">{r.achieved == null || Number.isNaN(r.achieved) ? "—" : r.achieved}</td>
                    <td className="px-2 py-1.5">{r.error ? <span className="flex gap-1 text-rose-600"><XCircle size={13} className="mt-px shrink-0" />{r.error}</span> : <CheckCircle2 size={13} className="text-emerald-600" />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end">
            <Button color="primary" startContent={<Upload size={15} />} isDisabled={!!bad} isLoading={busy} onPress={save}>Save {rows.length} {rows.length === 1 ? "entry" : "entries"}</Button>
          </div>
        </>
      )}
      {err && <p className="text-sm text-rose-600">{err}</p>}
    </div>
  );
}
