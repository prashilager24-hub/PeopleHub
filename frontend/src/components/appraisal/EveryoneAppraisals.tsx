/**
 * My Appraisal → Everyone's appraisals (Admin / Super Administrator only): every person's appraisal in any cycle,
 * with no April / October date limits. Open one to see the appeal, PMS quarters, hike and requests.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Spinner } from "@heroui/react";
import { Panel } from "@/components/layout/Page";
import { Chip, addToast } from "@/components/ui";
import { appraisalApi, errorText, type CycleListItem } from "./api";
import { LEVEL_LABEL, STATUS_LABEL, periodLabel } from "./format";

export default function EveryoneAppraisals() {
    const [rows, setRows] = useState<CycleListItem[] | null>(null);
    const [q, setQ] = useState("");
    const [cycle, setCycle] = useState("ALL");
    useEffect(() => {
        appraisalApi.all().then(setRows).catch((e) => { addToast({ title: "Could not load everyone's appraisals", description: errorText(e), color: "danger" }); setRows([]); });
    }, []);
    const cycles = useMemo(() => [...new Set((rows ?? []).map((r) => r.start.slice(0, 7) + "-01"))].sort().reverse(), [rows]);
    const shown = (rows ?? []).filter((r) => (cycle === "ALL" || r.start.slice(0, 7) === cycle.slice(0, 7))
        && (!q || `${r.name} ${r.employeeId ?? ""} ${r.department ?? ""}`.toLowerCase().includes(q.toLowerCase())));

    return (
        <Panel title="Everyone's appraisals">
            <p className="mb-3 text-sm text-ink-500">Admin view: every person's appraisal in every cycle. Open one to see their appeal, PMS quarters, hike and requests.</p>
            {!rows ? <div className="flex justify-center py-10"><Spinner /></div> : (
                <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        {["ALL", ...cycles].map((c) => (
                            <button key={c} type="button" onClick={() => setCycle(c)} className={`border px-3 py-1 text-xs font-semibold ${cycle === c ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 text-ink-600 hover:border-ink-400 dark:border-white/10 dark:text-ink-300"}`}>
                                {c === "ALL" ? `All cycles (${rows.length})` : periodLabel(c)}
                            </button>
                        ))}
                        <input aria-label="Search appraisals" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, ID or department" className="ml-auto w-full max-w-xs border border-ink-200 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-brand-500 dark:border-white/10" />
                    </div>
                    <div className="max-h-[420px] overflow-auto border border-ink-200 dark:border-white/10">
                        <table className="w-full min-w-[640px] text-sm">
                            <thead className="sticky top-0 bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr>{["Person", "Department", "Cycle", "Appeal", "Status"].map((h) => <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>)}</tr></thead>
                            <tbody>
                                {shown.map((r) => (
                                    <tr key={r.cycleId} className="border-t border-ink-100 dark:border-white/5">
                                        <td className="px-4 py-2.5"><Link to={`/appraisal/person/${r.cycleId}`} className="font-semibold text-ink-900 hover:text-brand-700 hover:underline dark:text-white">{r.name}</Link><p className="text-xs text-ink-500">{[r.employeeId, LEVEL_LABEL[r.level]].filter(Boolean).join(" · ")}</p></td>
                                        <td className="px-4 py-2.5 text-ink-600 dark:text-ink-300">{r.department ?? "—"}</td>
                                        <td className="px-4 py-2.5 text-ink-600 dark:text-ink-300">{periodLabel(r.start)}</td>
                                        <td className="px-4 py-2.5">{r.appealed ? <Chip size="sm" color="success" variant="flat">Appealed</Chip> : <span className="text-xs text-ink-500">Not yet</span>}</td>
                                        <td className="px-4 py-2.5">{STATUS_LABEL[r.status] ?? r.status}</td>
                                    </tr>
                                ))}
                                {!shown.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-ink-500">No appraisals match.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </Panel>
    );
}
