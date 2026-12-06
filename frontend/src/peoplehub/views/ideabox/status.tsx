/** Idea status: its label, colours and badge (shared by My Ideas, All Ideas and the idea window) */
import { CheckCircle2, CircleDot, Eye, XCircle, type LucideIcon } from "lucide-react";
import type { IdeaStatus } from "./api";

export const STATUS: Record<IdeaStatus, { label: string; icon: LucideIcon; chip: string; bar: string }> = {
  SUBMITTED: { label: "Submitted", icon: CircleDot, chip: "bg-ink-100 text-ink-700 ring-ink-200 dark:bg-white/10 dark:text-white/80 dark:ring-white/15", bar: "bg-ink-400" },
  IN_REVIEW: { label: "In review", icon: Eye, chip: "bg-amber-50 text-amber-800 ring-amber-300 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/30", bar: "bg-amber-500" },
  IMPLEMENTED: { label: "Implemented", icon: CheckCircle2, chip: "bg-emerald-50 text-emerald-800 ring-emerald-300 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/30", bar: "bg-emerald-500" },
  REJECTED: { label: "Rejected", icon: XCircle, chip: "bg-rose-50 text-rose-800 ring-rose-300 dark:bg-rose-400/10 dark:text-rose-300 dark:ring-rose-400/30", bar: "bg-rose-500" },
};
export const STATUS_ORDER: IdeaStatus[] = ["SUBMITTED", "IN_REVIEW", "IMPLEMENTED", "REJECTED"];

export function StatusBadge({ status, size = "md" }: { status: IdeaStatus; size?: "sm" | "md" }) {
  const s = STATUS[status] ?? STATUS.SUBMITTED;
  const Icon = s.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 font-bold ring-1 ${s.chip} ${size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"}`}>
      <Icon size={size === "sm" ? 12 : 13} />{s.label}
    </span>
  );
}
