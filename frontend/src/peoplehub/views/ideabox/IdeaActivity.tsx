/**
 * Idea activity log (Super Admin, from All Ideas): every step of one idea as a timeline, from the moment it was dropped
 * in the box through each Executive Leader decision, with who, when, the reason and how long each step took.
 */
import { useEffect, useState } from "react";
import { CheckCircle2, Eye, History, Lightbulb, X, XCircle, type LucideIcon } from "lucide-react";
import { Modal, ModalBody, ModalContent, Spinner } from "@/components/ui";
import { StatusBadge } from "./status";
import { type Idea, type IdeaEvent, type IdeaStatus, errText, ideaApi, when } from "./api";

const STEP: Record<IdeaStatus, { label: string; icon: LucideIcon; dot: string }> = {
  SUBMITTED: { label: "Idea submitted", icon: Lightbulb, dot: "bg-brand-500" },
  IN_REVIEW: { label: "Moved to In review", icon: Eye, dot: "bg-sky-500" },
  IMPLEMENTED: { label: "Marked Implemented", icon: CheckCircle2, dot: "bg-emerald-600" },
  REJECTED: { label: "Rejected", icon: XCircle, dot: "bg-rose-600" },
};

/** "2 days 3 h", "45 min" between two times */
function gap(a: string, b: string) {
  const m = Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ${m % 60} min`;
  return `${Math.floor(h / 24)} ${Math.floor(h / 24) === 1 ? "day" : "days"}${h % 24 ? ` ${h % 24} h` : ""}`;
}

export function IdeaActivity({ ideaId, onClose }: { ideaId: number; onClose: () => void }) {
  const [d, setD] = useState<{ idea: Idea; events: IdeaEvent[] } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { ideaApi.activity(ideaId).then(setD).catch((e) => setErr(errText(e, "Could not load the activity log."))); }, [ideaId]);
  const final = d && (d.idea.status === "IMPLEMENTED" || d.idea.status === "REJECTED");
  return (
    <Modal isOpen onOpenChange={(o) => { if (!o) onClose(); }} size="2xl" scrollBehavior="inside" hideCloseButton placement="center" classNames={{ base: "!rounded-none max-h-[90vh]", body: "p-0" }}>
      <ModalContent>
        <header className="relative shrink-0 overflow-hidden bg-ink-900 px-6 py-5 text-white">
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_90%_0%,rgba(255,106,31,0.38),transparent_55%)]" />
          <div className="relative flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-brand-400"><History size={14} />Idea activity log · #{ideaId}</p>
              <h2 className="mt-1 truncate text-xl font-extrabold" data-testid="activity-title">{d?.idea.title || "…"}</h2>
              {d && <p className="mt-0.5 text-xs text-white/60">{d.idea.by.name}{d.idea.by.department ? ` · ${d.idea.by.department}` : ""}</p>}
            </div>
            {d && <StatusBadge status={d.idea.status} />}
            <button type="button" aria-label="Close" onClick={onClose} className="p-1.5 text-white/80 ring-1 ring-white/15 hover:bg-brand-500 hover:text-white"><X size={16} /></button>
          </div>
        </header>
        <ModalBody>
          {err ? <p className="p-6 text-sm text-rose-600">{err}</p> : !d ? <div className="flex justify-center p-10"><Spinner /></div> : (
            <div className="px-6 py-6">
              <ol className="relative flex flex-col gap-0" data-testid="activity-timeline">
                {d.events.map((e, i) => {
                  const s = STEP[e.status];
                  const last = i === d.events.length - 1;
                  return (
                    <li key={e.id} className="relative flex gap-4 pb-6 last:pb-0">
                      {!last && <span aria-hidden className="absolute left-[15px] top-8 h-[calc(100%-24px)] w-0.5 bg-ink-200 dark:bg-white/10" />}
                      <span className={`ib-rise relative z-10 flex h-8 w-8 shrink-0 items-center justify-center text-white ${s.dot}`} style={{ animationDelay: `${i * 90}ms` }}><s.icon size={16} /></span>
                      <div className="ib-rise min-w-0 flex-1 border border-ink-200 bg-white p-3 dark:border-white/10 dark:bg-ink-800" style={{ animationDelay: `${i * 90}ms` }}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="font-bold text-ink-900 dark:text-white">{s.label}</p>
                          <p className="text-xs text-ink-500">{when(e.at)}</p>
                        </div>
                        <p className="text-sm text-ink-600 dark:text-ink-300">by <b>{e.by || "—"}</b>{e.role ? ` (${e.role})` : e.status === "SUBMITTED" ? " (author)" : ""}</p>
                        {e.reason && <p className="mt-1.5 border-l-2 border-ink-300 pl-2 text-sm text-ink-700 dark:text-ink-200">“{e.reason}”</p>}
                        {i > 0 && <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-400">{gap(d.events[i - 1]!.at, e.at)} after the step before</p>}
                      </div>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-5 border-t border-ink-100 pt-3 text-xs text-ink-500 dark:border-white/10">
                {final ? `Final stage reached ${gap(d.events[0]!.at, d.events[d.events.length - 1]!.at)} after it was submitted.` : d.events.length === 1 ? "Waiting for an Executive Leader to look at it." : "Still open: waiting for the final decision."}
              </p>
            </div>
          )}
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
