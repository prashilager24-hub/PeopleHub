import { useState } from "react";
import axios from "axios";
import { Plus, Trash2, Upload } from "lucide-react";
import { addToast, Button, Input, Select, SelectItem } from "@/components/ui";
import type { AddOptions } from "@/peoplehub/views/pms/TargetGoals";

/**
 * Several target or goal entries in one go: pick, fill and "Add to list" as many as needed, check them in the preview,
 * then save them all together. Same checks as the Excel upload (server: POST /target-goals/target/bulk and /goal/bulk);
 * if one is wrong nothing is saved and it is marked.
 */
const BASE = "/t2.0/authentificationUtilization/target-goals";
const PERIOD_OPTIONS = [["DAILY", "Daily"], ["WEEKLY", "Weekly"], ["MONTHLY", "Monthly"], ["QUARTERLY", "Quarterly"], ["ANNUALLY", "Annually"]] as const;
const periodOf = (f: string | null | undefined) => { const t = String(f ?? "").toLowerCase(); if (/^(annual|yearly|year)/.test(t)) return "ANNUALLY"; return PERIOD_OPTIONS.find(([, n]) => n.toLowerCase().replace(/ly$/, "") === t.replace(/ly$/, ""))?.[0] ?? "DAILY"; };
const label = (p: string) => PERIOD_OPTIONS.find(([k]) => k === p)?.[1] ?? p;

const numErr = (v: string) => (v.trim() === "" ? "" : Number.isNaN(Number(v)) ? "Enter a number" : Number(v) < 0 ? "Must be 0 or more" : "");

interface Staged { key: number; itemId: number; name: string; sub: string; period: string; expected: number; achieved: number; note: string; error?: string }

export function MultiEntryForm({ kind, opts, onDone }: { kind: "target" | "goal"; opts: AddOptions; onDone: (saved: number) => void }) {
  const isTarget = kind === "target", what = isTarget ? "Target" : "Goal";
  const items = isTarget ? opts.targets : opts.goals;
  const [itemId, setItemId] = useState("");
  const [period, setPeriod] = useState("DAILY");
  const [expected, setExpected] = useState("");
  const [achieved, setAchieved] = useState("");
  const [note, setNote] = useState("");
  const [list, setList] = useState<Staged[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const item = items.find((i) => String(i.id) === itemId);
  const fixed = item?.unit != null; // the Expected value is set in Department Management

  const pick = (id: string) => {
    setItemId(id);
    const it = items.find((i) => String(i.id) === id);
    setExpected(it?.unit != null ? String(it.unit) : ""); setPeriod(periodOf(it?.frequency));
  };
  const dup = !!item && list.some((x) => x.itemId === item.id && x.period === period);
  const ready = !!item && expected !== "" && achieved !== "" && Number(expected) >= 0 && Number(achieved) >= 0 && !dup;
  const add = () => {
    if (!ready || !item) return;
    setList((l) => [...l, { key: Date.now() + l.length, itemId: item.id, name: item.name, sub: item.subDepartment, period, expected: Number(expected), achieved: Number(achieved), note: note.trim() }]);
    setItemId(""); setExpected(""); setAchieved(""); setNote(""); setErr("");
  };

  const save = () => {
    if (!list.length) return;
    setBusy(true); setErr("");
    const rows = list.map((x, i) => ({ row: i + 1, empId: opts.empId ?? null, [isTarget ? "targetId" : "goalId"]: x.itemId, period: x.period, expected: x.expected, achieved: x.achieved, [isTarget ? "remarks" : "comment"]: x.note || null }));
    axios.post(`${BASE}/${kind}/bulk`, { rows })
      .then(() => { addToast({ title: `${list.length} ${what.toLowerCase()} ${list.length === 1 ? "entry" : "entries"} saved`, description: isTarget ? "The figures refresh in a few seconds." : undefined, color: "success" }); onDone(list.length); })
      .catch((e) => {
        const errs = e?.response?.data?.errors as { row: number; message: string }[] | undefined;
        if (errs?.length) setList((l) => l.map((x, i) => ({ ...x, error: errs.filter((m) => m.row === i + 1).map((m) => m.message).join("; ") || undefined })));
        setErr(e?.response?.data?.message ?? "Could not save. Please try again.");
      })
      .finally(() => setBusy(false));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 border border-ink-200 bg-ink-50 p-3 dark:border-white/10 dark:bg-white/5">
        <Select label={what} size="sm" selectedKeys={itemId ? new Set([itemId]) : new Set<string>()} onSelectionChange={(k) => pick(String(Array.from(k)[0] ?? ""))}
          description={!items.length ? `No active ${what.toLowerCase()}s for your sub departments.` : item ? `${item.subDepartment}${item.frequency ? ` · ${item.frequency}` : ""}` : undefined}>
          {items.map((i) => <SelectItem key={String(i.id)} textValue={i.name}>{i.name}<span className="ml-2 text-xs text-ink-400">{i.subDepartment}</span></SelectItem>)}
        </Select>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Select label="Period" size="sm" disallowEmptySelection selectedKeys={new Set([period])} onSelectionChange={(k) => setPeriod(String(Array.from(k)[0] ?? "DAILY"))}>
            {PERIOD_OPTIONS.map(([k, l]) => <SelectItem key={k}>{l}</SelectItem>)}
          </Select>
          <Input type="number" label="Expected" size="sm" min={0} value={expected} isReadOnly={fixed} onValueChange={setExpected} isInvalid={!!numErr(expected)} errorMessage={numErr(expected)} description={fixed ? "Set in Department Management" : undefined} />
          <Input type="number" label="Achieved" size="sm" min={0} value={achieved} onValueChange={setAchieved} isInvalid={!!numErr(achieved)} errorMessage={numErr(achieved)} />
        </div>
        <Input label={isTarget ? "Remarks" : "Comment"} size="sm" value={note} onValueChange={setNote} />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-rose-600">{dup ? `This ${what.toLowerCase()} and period is already in the list` : ""}</span>
          <Button size="sm" color="primary" variant="flat" startContent={<Plus size={14} />} isDisabled={!ready} onPress={add}>Add to list</Button>
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-sm font-semibold text-ink-800 dark:text-ink-100">Preview · {list.length} {list.length === 1 ? "entry" : "entries"}</p>
        {list.length ? (
          <div className="max-h-64 overflow-auto border border-ink-200 dark:border-white/10">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-ink-50 dark:bg-ink-800"><tr className="text-left">{["#", what, "Period", "Expected", "Achieved", "%", isTarget ? "Remarks" : "Comment", ""].map((h, i) => <th key={i} className="whitespace-nowrap px-2 py-2">{h}</th>)}</tr></thead>
              <tbody>
                {list.map((x, i) => (
                  <tr key={x.key} className="border-t border-ink-100 align-top dark:border-white/5">
                    <td className="px-2 py-1.5 tabular-nums">{i + 1}</td>
                    <td className="px-2 py-1.5"><p className="font-semibold">{x.name}</p><p className="text-ink-500">{x.sub}</p>{x.error && <p className="mt-0.5 text-rose-600">{x.error}</p>}</td>
                    <td className="whitespace-nowrap px-2 py-1.5">{label(x.period)}</td>
                    <td className="px-2 py-1.5 tabular-nums">{x.expected}</td>
                    <td className="px-2 py-1.5 tabular-nums">{x.achieved}</td>
                    <td className="px-2 py-1.5 tabular-nums">{x.expected > 0 ? `${((x.achieved * 100) / x.expected).toFixed(2)}%` : "—"}</td>
                    <td className="px-2 py-1.5">{x.note || "—"}</td>
                    <td className="px-2 py-1.5"><button type="button" aria-label="Remove" onClick={() => setList((l) => l.filter((y) => y.key !== x.key))} className="text-ink-500 hover:text-rose-600 focus-ring"><Trash2 size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-xs text-ink-500">Nothing added yet. Fill the fields above and use Add to list.</p>}
      </div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex justify-end">
        <Button color="primary" startContent={<Upload size={15} />} isDisabled={!list.length} isLoading={busy} onPress={save}>Save {list.length || ""} {list.length === 1 ? "entry" : "entries"}</Button>
      </div>
    </div>
  );
}
