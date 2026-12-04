import { useRef, useState } from "react";
import axios from "axios";
import { CheckCircle2, Download, FileSpreadsheet, Upload, XCircle } from "lucide-react";
import { addToast, Button } from "@/components/ui";
import type { AddOptions } from "@/peoplehub/views/pms/TargetGoals";

/**
 * Bulk upload of the signed-in person's own target or goal entries from the Excel template (everyone, Admins too).
 * The file is read in the browser; every row is checked here and again on the server, and nothing is saved while
 * any row is wrong. Server: POST /target-goals/target/bulk and /goal/bulk.
 */
const BASE = "/t2.0/authentificationUtilization/target-goals";
const MAX_ROWS = 1000;
const PERIODS = ["Daily", "Weekly", "Monthly", "Quarterly", "Annually"];
/** "daily", "Weekly ", "annual" / "yearly" → the period the server expects, or "" */
const toPeriod = (v: unknown) => { const t = String(v ?? "").trim().toLowerCase(); if (!t) return ""; if (/^(annual|annually|yearly|year)$/.test(t)) return "ANNUALLY"; const p = PERIODS.find((x) => x.toLowerCase() === t || x.toLowerCase().replace(/ly$/, "") === t); return p ? p.toUpperCase() : ""; };

const T_HEAD = ["Emp ID", "Sub Department", "Target", "Period", "Expected", "Achieved", "Remarks"];
const G_HEAD = ["Emp ID", "Sub Department", "Goal", "Period", "Expected", "Achieved", "Comment"];

interface Parsed { row: number; empId: string; itemId: number | null; itemName: string; period: string; expected: number | null; achieved: number | null; note: string; error: string }
const toNum = (v: unknown): number | null => { if (v === "" || v == null) return null; const n = Number(String(v).replace(/,/g, "").trim()); return Number.isFinite(n) ? n : NaN; };

/** `part`: the template to download, or the drop zone and the check of the file (the two tabs of the Add form) */
export function BulkEntryUpload({ kind, opts, onDone, part }: { kind: "target" | "goal"; opts: AddOptions; onDone: (saved: number) => void; part: "template" | "upload" }) {
  const isTarget = kind === "target";
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<Parsed[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [over, setOver] = useState(false);

  const items = isTarget ? opts.targets : opts.goals;

  const downloadTemplate = async () => {
    const XLSX = await import("xlsx");
    const sheet = (aoa: unknown[][]) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = aoa[0]!.map((_, i) => ({ wch: Math.min(45, Math.max(12, ...aoa.map((r) => String(r[i] ?? "").length + 2))) })); return ws; };
    const wb = XLSX.utils.book_new();
    const what = isTarget ? "Target" : "Goal", list = isTarget ? opts.targets : opts.goals;
    XLSX.utils.book_append_sheet(wb, sheet([isTarget ? T_HEAD : G_HEAD]), isTarget ? "Targets" : "Goals");
    XLSX.utils.book_append_sheet(wb, sheet([["Sub Department", what, "Expected (Department Management)", "Frequency"], ...list.map((t) => [t.subDepartment, t.name, t.unit ?? "", t.frequency ?? ""])]), isTarget ? "Your targets" : "Your goals");
    XLSX.utils.book_append_sheet(wb, sheet([[`How to fill the ${isTarget ? "Targets" : "Goals"} sheet`],
      [`One row per entry. Emp ID: your own Employee ID${opts.empId ? ` (${opts.empId})` : ""}. Entries are saved for you.`],
      [`${what}: the name exactly as in the "${isTarget ? "Your targets" : "Your goals"}" sheet. If the same name is in two of your sub departments, fill Sub Department too.`],
      [`Expected: the value set for the ${what.toLowerCase()} in Department Management (leave it empty to use it). A different value is rejected.`],
      ["Period: Daily, Weekly, Monthly, Quarterly or Annually. The entry is dated the day you upload it."],
      ["Achieved: a number, 0 or more."],
      ...(isTarget ? [] : [["The same goal and period saved on the same day replaces the earlier value."]]),
      ["If any row is wrong, nothing is saved and the wrong rows are listed so you can fix them."]]), "How to fill");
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
      const c = { emp: col("emp"), sub: col("sub department"), item: head.findIndex((h) => h === (isTarget ? "target" : "goal")), period: col("period"), exp: col("expected"), ach: col("achieved"), note: col(isTarget ? "remark" : "comment") };
      if (c.emp < 0 || c.period < 0 || c.ach < 0 || c.item < 0) {
        setErr(`The columns were not found. Use the template: ${(isTarget ? T_HEAD : G_HEAD).join(", ")}.`); return;
      }
      const at = (r: unknown[], i: number | undefined) => (i == null || i < 0 ? "" : r[i]);
      const out: Parsed[] = [];
      aoa.slice(1).forEach((r, i) => {
        if (!r.some((x) => String(x ?? "").trim() !== "")) return;
        const p: Parsed = { row: i + 2, empId: String(at(r, c.emp) ?? "").trim(), itemId: null, itemName: "", period: "", expected: null, achieved: null, note: String(at(r, c.note) ?? "").trim(), error: "" };
        const errs: string[] = [];
        const what = isTarget ? "Target" : "Goal";
        if (opts.empId && p.empId.toLowerCase() !== opts.empId.toLowerCase()) errs.push(`Emp ID ${p.empId ? `"${p.empId}"` : "is missing"}: your Emp ID is ${opts.empId}`);
        const name = String(at(r, c.item) ?? "").trim().toLowerCase(), sub = String(at(r, c.sub) ?? "").trim().toLowerCase();
        let found = items.filter((x) => x.name.trim().toLowerCase() === name);
        if (sub) found = found.filter((x) => x.subDepartment.trim().toLowerCase() === sub);
        const item = found.length === 1 ? found[0] : undefined;
        if (!name) errs.push(`${what} missing`);
        else if (!found.length) errs.push(`${what} "${String(at(r, c.item)).trim()}" is not in your ${what.toLowerCase()}s${sub ? ` for ${String(at(r, c.sub)).trim()}` : ""}`);
        else if (found.length > 1) errs.push(`"${String(at(r, c.item)).trim()}" is in more than one of your sub departments: fill Sub Department`);
        else { p.itemId = item!.id; p.itemName = item!.name; }
        p.period = toPeriod(at(r, c.period));
        if (!p.period) errs.push("Period must be Daily, Weekly, Monthly, Quarterly or Annually");
        const ex = toNum(at(r, c.exp)), ac = toNum(at(r, c.ach));
        p.expected = ex ?? item?.unit ?? null; p.achieved = ac;
        if (p.expected == null || Number.isNaN(p.expected) || p.expected < 0) errs.push("Expected must be a number, 0 or more");
        else if (item?.unit != null && Math.abs(p.expected - item.unit) > 1e-9) errs.push(`Expected ${p.expected} does not match this ${what.toLowerCase()}'s Expected ${item.unit} in Department Management`);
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
      ? { rows: rows.map((r) => ({ row: r.row, empId: r.empId || null, targetId: r.itemId, period: r.period, expected: r.expected, achieved: r.achieved, remarks: r.note || null })) }
      : { rows: rows.map((r) => ({ row: r.row, empId: r.empId || null, goalId: r.itemId, period: r.period, expected: r.expected, achieved: r.achieved, comment: r.note || null })) };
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
      {part === "template" && (
        <div className="flex flex-col items-start gap-2 border border-ink-200 bg-ink-50 p-4 text-sm text-ink-700 dark:border-white/10 dark:bg-white/5 dark:text-ink-200">
          <p className="font-semibold">Get the Excel template</p>
          <p className="text-xs text-ink-500">{isTarget ? "It lists your targets by sub department with their Expected value." : "It lists your goals by sub department with their Expected value."} Fill one row per entry, with your Emp ID, then upload it in the Bulk upload tab.</p>
          <Button size="sm" color="primary" startContent={<Download size={14} />} onPress={downloadTemplate}>Download template</Button>
        </div>
      )}
      {part === "upload" && (
        <div
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); read(e.dataTransfer.files?.[0]); }}
          className={`flex flex-col items-center gap-2 border-2 border-dashed px-4 py-8 text-center transition-colors ${over ? "border-brand-500 bg-brand-50 dark:bg-brand-500/10" : "border-ink-300 bg-ink-50 dark:border-white/20 dark:bg-white/5"}`}>
          <Upload size={26} className="text-brand-600" aria-hidden />
          <p className="text-sm font-semibold text-ink-800 dark:text-ink-100">Drag and drop your filled Excel file here</p>
          <p className="text-xs text-ink-500">or</p>
          <Button size="sm" color="primary" variant="flat" startContent={<FileSpreadsheet size={14} />} onPress={() => input.current?.click()}>Choose file</Button>
          <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => read(e.target.files?.[0])} />
          <p className="text-[11px] text-ink-500">{fileName ? <>Selected: <b className="text-ink-700 dark:text-ink-200">{fileName}</b></> : ".xlsx, .xls or .csv, up to 1000 rows. No template yet? Use the Download template tab."}</p>
        </div>
      )}

      {part === "upload" && rows.length > 0 && (
        <>
          <p className="text-sm">
            <b>{rows.length}</b> row{rows.length === 1 ? "" : "s"} read ·{" "}
            {bad ? <span className="font-semibold text-rose-600">{bad} need fixing (nothing is saved until all rows are right)</span> : <span className="font-semibold text-emerald-600">all rows are ready</span>}
          </p>
          <div className="max-h-72 overflow-auto border border-ink-200 dark:border-white/10">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-ink-50 dark:bg-ink-800">
                <tr className="text-left">{["Row", "Emp ID", isTarget ? "Target" : "Goal", "Period", "Expected", "Achieved", ""].map((h, i) => <th key={i} className="whitespace-nowrap px-2 py-2">{h}</th>)}</tr>
              </thead>
              <tbody>
                {[...rows].sort((a, b) => Number(!!b.error) - Number(!!a.error) || a.row - b.row).map((r) => (
                  <tr key={r.row} className="border-t border-ink-100 align-top dark:border-white/5">
                    <td className="px-2 py-1.5 tabular-nums">{r.row}</td>
                    <td className="whitespace-nowrap px-2 py-1.5">{r.empId || "—"}</td>
                    <td className="px-2 py-1.5">{r.itemName || "—"}</td>
                    <td className="whitespace-nowrap px-2 py-1.5">{r.period ? r.period.charAt(0) + r.period.slice(1).toLowerCase() : "—"}</td>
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
