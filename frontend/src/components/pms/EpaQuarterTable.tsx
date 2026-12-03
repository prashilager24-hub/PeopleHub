import { PenLine } from "lucide-react";
import { Button, Spinner } from "@/components/ui";
import { PctChip, pct } from "@/pages/performanceReport";

/** One quarter of a person's EPA Review (server: modules/epa epaRows) */
export interface EpaRow {
  year?: number; quarter: number; label: string; goalPct: number | null; targetPct: number | null; score: number | null;
  selfComments: string; biggestAchievement: string; biggestFailure: string; selfUpdatedAt: string | null;
  managerFeedback: string; managerBy: string | null; managerAt: string | null;
  hrFeedback: string; hrBy: string | null; hrAt: string | null;
}

const clip = (s: string) => (s ? <span className="line-clamp-3 whitespace-pre-wrap" title={s}>{s}</span> : <span className="text-ink-400">—</span>);
const MONTHS = ["", "Jan – Mar", "Apr – Jun", "Jul – Sep", "Oct – Dec"];
const HEADS = ["Quarter", "Avg % Goals", "Avg % Targets", "PMS Score", "Self comments", "Biggest achievement", "Biggest failure", "Manager feedback", "HR feedback"];

/**
 * The EPA quarter table: Quarter | Avg % Goals | Avg % Targets | PMS Score | Self comments | Biggest achievement |
 * Biggest failure | Manager feedback | HR feedback. Used by EPA Review (with an Edit button per quarter) and, read-only,
 * by Appraisal and Variable Pay ("Goals and targets by quarter").
 */
export function EpaQuarterTable({ rows, loading, onOpen, editLabel = "Edit", canOpen, total, notReady = "Opens when the Goal %, Target % and PMS Score are ready.", empty = "No quarters yet." }: { rows: EpaRow[] | null; loading?: boolean; onOpen?: (r: EpaRow) => void; editLabel?: string; /** when given, a quarter opens only if this says so (otherwise `notReady` shows) */ canOpen?: (r: EpaRow) => boolean; notReady?: string; empty?: string; /** the whole period worked out like the PMS Dashboard (one score from the period's Goal % and Target %) */ total?: { goalPct: number | null; targetPct: number | null; score: number | null } | null }) {
  const cols = HEADS.length + (onOpen ? 1 : 0);
  return (
    <div className="overflow-x-auto border border-ink-200 dark:border-white/10">
      <table className="w-full min-w-[1100px] text-sm">
        <thead className="bg-ink-50 dark:bg-ink-800">
          <tr className="text-left">
            {HEADS.map((h, i) => <th key={h} className={`whitespace-nowrap px-3 py-2.5 ${i >= 1 && i <= 3 ? "text-right" : ""}`}>{h}</th>)}
            {onOpen && <th className={`whitespace-nowrap px-3 py-2.5 text-right sticky right-0 z-[1] bg-ink-50 shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.15)] dark:bg-ink-800`}>Action</th>}
          </tr>
        </thead>
        <tbody>
          {loading && !rows && <tr><td colSpan={cols} className="px-3 py-6 text-center text-ink-500"><Spinner size="sm" /></td></tr>}
          {rows && !rows.length && <tr><td colSpan={cols} className="px-3 py-6 text-center text-ink-500">{empty}</td></tr>}
          {rows?.map((x) => (
            <tr key={x.label} className={`border-t border-ink-100 align-top dark:border-white/5 ${onOpen && (!canOpen || canOpen(x)) ? "cursor-pointer hover:bg-brand-50/40 dark:hover:bg-white/5" : ""}`} onClick={onOpen && (!canOpen || canOpen(x)) ? () => onOpen(x) : undefined}>
              <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-ink-900 dark:text-white">{x.label}<span className="block text-[11px] font-normal text-ink-500">{MONTHS[x.quarter] ?? ""}</span></td>
              <td className="px-3 py-2.5 text-right"><PctChip v={x.goalPct} /></td>
              <td className="px-3 py-2.5 text-right"><PctChip v={x.targetPct} /></td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">{pct(x.score)}</td>
              <td className="max-w-[200px] px-3 py-2.5">{clip(x.selfComments)}</td>
              <td className="max-w-[200px] px-3 py-2.5">{clip(x.biggestAchievement)}</td>
              <td className="max-w-[200px] px-3 py-2.5">{clip(x.biggestFailure)}</td>
              <td className="max-w-[200px] px-3 py-2.5">{clip(x.managerFeedback)}</td>
              <td className="max-w-[200px] px-3 py-2.5">{clip(x.hrFeedback)}</td>
              {onOpen && (
                <td className="px-3 py-2.5 text-right sticky right-0 z-[1] bg-white shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.15)] dark:bg-ink-900">
                  {!canOpen || canOpen(x)
                    ? <Button size="sm" variant="bordered" startContent={<PenLine size={13} />} onPress={() => onOpen(x)}>{editLabel}</Button>
                    : (
                      <div className="flex flex-col items-end gap-1">
                        <Button size="sm" variant="bordered" isDisabled startContent={<PenLine size={13} />}>{editLabel}</Button>
                        <span className="w-[210px] whitespace-normal text-right text-[11px] leading-snug text-ink-500">{notReady}</span>
                      </div>
                    )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
        {/* a read-only table (Appraisal, Variable Pay) ends with the period total, worked out like the PMS Dashboard */}
        {!onOpen && rows && rows.length > 0 && total && (
          <tfoot>
            <tr className="border-t-2 border-ink-300 bg-ink-50 font-semibold dark:border-white/20 dark:bg-ink-800">
              <td className="whitespace-nowrap px-3 py-2.5 text-ink-900 dark:text-white">Total<span className="block text-[11px] font-normal text-ink-500">all quarters</span></td>
              <td className="px-3 py-2.5 text-right"><PctChip v={total.goalPct} /></td>
              <td className="px-3 py-2.5 text-right"><PctChip v={total.targetPct} /></td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{pct(total.score)}</td>
              <td colSpan={cols - 4} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
