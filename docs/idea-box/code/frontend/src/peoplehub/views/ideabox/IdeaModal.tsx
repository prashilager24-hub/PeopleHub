/**
 * The idea window: a TapMind dark header (who, when, numbers), the idea laid out for reading (title, sections, points),
 * and its supporting files read in place. Previous / next step through the list it was opened from (also ← →).
 */
import { useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock, Eye, FileText, Lightbulb, Paperclip, PartyPopper, Send, X, XCircle } from "lucide-react";
import { Button, Modal, ModalBody, ModalContent, Textarea, addToast } from "@/components/ui";
import { UserPhoto } from "@/components/common/UserPhoto";
import { IdeaText } from "./IdeaText";
import { Attachments } from "./files";
import { StatusBadge, STATUS } from "./status";
import { type Idea, REASON_MAX, REASON_MIN, ago, errText, ideaApi, when } from "./api";

/** Executive Leaders: In review / Implemented (with the reason) / Rejected (with the reason) */
type Decision = "IN_REVIEW" | "IMPLEMENTED" | "REJECTED";
const DONE: Record<Decision, { title: string; text: string; tone: string; icon: typeof CheckCircle2 }> = {
  IN_REVIEW: { title: "Marked in review", text: "is told by email and notification that their idea is being looked at.", tone: "border-sky-500 bg-sky-50 text-sky-900", icon: Eye },
  IMPLEMENTED: { title: "Idea implemented!", text: "is told by email and notification, and HR is told too. This is the final stage.", tone: "border-emerald-500 bg-emerald-50 text-emerald-900", icon: PartyPopper },
  REJECTED: { title: "Idea rejected", text: "is told by email and notification, with your reason. This is the final stage.", tone: "border-rose-500 bg-rose-50 text-rose-900", icon: XCircle },
};

/** Clear feedback right after a decision: what happened and who was told */
function DecisionDone({ status, who }: { status: Decision; who: string }) {
  const d = DONE[status];
  return (
    <div className={`ib-rise flex items-start gap-3 border-l-4 p-4 ${d.tone}`} role="status" data-testid="decision-done">
      <svg width="40" height="40" viewBox="0 0 56 56" aria-hidden className="shrink-0">
        <circle cx="28" cy="28" r="24" fill="currentColor" opacity=".12" />
        <circle className="ib-check-circle" cx="28" cy="28" r="24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" transform="rotate(-90 28 28)" />
        <path className="ib-check-tick" d="M17 29 L25 37 L40 21" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div><p className="flex items-center gap-2 text-base font-extrabold"><d.icon size={17} />{d.title}</p><p className="text-sm opacity-80">{who} {d.text}</p></div>
    </div>
  );
}

function ReviewPanel({ idea, onChanged }: { idea: Idea; onChanged: (i: Idea) => void }) {
  const [pick, setPick] = useState<"IMPLEMENTED" | "REJECTED" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<Decision | null>(null);
  useEffect(() => { setPick(null); setReason(""); setErr(""); setDone(null); }, [idea.id]);

  const send = async (status: Decision) => {
    if (status !== "IN_REVIEW" && reason.trim().length < REASON_MIN) return setErr(`Give a reason (at least ${REASON_MIN} characters).`);
    setBusy(true); setErr("");
    try {
      onChanged(await ideaApi.setStatus(idea.id, status, reason));
      setPick(null); setReason(""); setDone(status);
      addToast({ title: DONE[status].title, description: `${idea.by.name} ${DONE[status].text}`, color: status === "REJECTED" ? "warning" : "success" });
    } catch (e) { setErr(errText(e, "Could not update the idea. Try again.")); }
    finally { setBusy(false); }
  };

  // Implemented and Rejected are final: no more buttons, only what happened
  if (idea.status === "IMPLEMENTED" || idea.status === "REJECTED") return done ? <DecisionDone status={done} who={idea.by.name} /> : null;
  return (
    <section className="flex flex-col gap-3 border border-ink-200 bg-[#fff6ee] p-4 dark:border-white/10 dark:bg-white/5" data-testid="review-panel">
      {done && <DecisionDone status={done} who={idea.by.name} />}
      <h3 className="text-sm font-extrabold uppercase tracking-[0.14em] text-ink-900 dark:text-white">Your decision</h3>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="bordered" startContent={<Eye size={14} />} isDisabled={busy || idea.status === "IN_REVIEW"} onPress={() => void send("IN_REVIEW")}>Mark in review</Button>
        <Button size="sm" variant={pick === "IMPLEMENTED" ? "solid" : "bordered"} className={pick === "IMPLEMENTED" ? "!bg-emerald-600 !text-white" : ""} startContent={<CheckCircle2 size={14} />} isDisabled={busy} onPress={() => { setPick("IMPLEMENTED"); setErr(""); }}>Implemented</Button>
        <Button size="sm" variant={pick === "REJECTED" ? "solid" : "bordered"} className={pick === "REJECTED" ? "!bg-rose-600 !text-white" : ""} startContent={<XCircle size={14} />} isDisabled={busy} onPress={() => { setPick("REJECTED"); setErr(""); }}>Reject</Button>
      </div>
      {pick && (
        <div className="ib-rise flex flex-col gap-2">
          <Textarea aria-label={pick === "IMPLEMENTED" ? "Reason for implementing" : "Reason for rejecting"} minRows={2} maxRows={5} maxLength={REASON_MAX} value={reason} autoFocus
            label={pick === "IMPLEMENTED" ? "Why is this being implemented? *" : "Why is this being rejected? *"} labelPlacement="outside"
            placeholder={pick === "IMPLEMENTED" ? "What will change, and who will do it" : "Tell the person why, so they can learn from it"}
            onValueChange={(v) => { setReason(v); setErr(""); }} />
          <div className="flex gap-2">
            <Button size="sm" className={pick === "IMPLEMENTED" ? "!bg-emerald-600 !text-white" : "!bg-rose-600 !text-white"} startContent={<Send size={14} />} isLoading={busy} onPress={() => void send(pick)}>
              {pick === "IMPLEMENTED" ? "Confirm implemented" : "Confirm rejected"}
            </Button>
            <Button size="sm" variant="light" isDisabled={busy} onPress={() => { setPick(null); setErr(""); }}>Cancel</Button>
          </div>
        </div>
      )}
      {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
      <p className="text-xs text-ink-500">The person who dropped the idea is told by email and on the bell{pick === "IMPLEMENTED" ? ", and so is HR" : ""}.</p>
    </section>
  );
}

export function IdeaModal({ ideas, index, onIndex, onClose, showPerson, numberOf, meId, canReview, onChanged }: {
  ideas: Idea[]; index: number; onIndex: (i: number) => void; onClose: () => void;
  showPerson: boolean; numberOf: (idea: Idea, index: number) => number; meId?: number;
  /** Executive Leaders and the Super Admin: the decision panel; onChanged gets the updated idea */
  canReview?: boolean; onChanged?: (idea: Idea) => void;
}) {
  const idea = ideas[index];
  const prev = index > 0 ? index - 1 : null, next = index < ideas.length - 1 ? index + 1 : null;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input,textarea,select,video")) return;
      if (e.key === "ArrowLeft" && prev != null) onIndex(prev);
      if (e.key === "ArrowRight" && next != null) onIndex(next);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [prev, next, onIndex]);
  if (!idea) return null;

  const words = idea.text.trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.round(words / 200));
  const [day, time] = when(idea.createdAt).split(" · ");

  return (
    <Modal isOpen onOpenChange={(o) => { if (!o) onClose(); }} size="4xl" scrollBehavior="inside" hideCloseButton placement="center"
      classNames={{ base: "!rounded-none max-h-[92vh] overflow-hidden", body: "p-0 gap-0" }}>
      <ModalContent>
        {/* ── header (stays in view while the idea scrolls) ── */}
          <header className="relative shrink-0 overflow-hidden bg-ink-900 px-6 pb-5 pt-5 text-white">
            <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_90%_0%,rgba(255,106,31,0.38),transparent_55%),radial-gradient(circle_at_0%_100%,rgba(255,106,31,0.16),transparent_50%)]" />
            <img src="/Tapmind.ico" alt="" aria-hidden className="pointer-events-none absolute -bottom-10 -right-6 h-40 w-40 rotate-[-12deg] select-none opacity-[0.1]" />
            <div className="relative flex items-start justify-between gap-3">
              <span className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 bg-brand-500 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em]"><Lightbulb size={13} />Idea #{numberOf(idea, index)}</span>
                <StatusBadge status={idea.status} />
              </span>
              <div className="flex items-center gap-1">
                {ideas.length > 1 && <span className="mr-1 text-xs text-white/50">{index + 1} of {ideas.length}</span>}
                <button type="button" aria-label="Previous idea" disabled={prev == null} onClick={() => prev != null && onIndex(prev)} className="p-1.5 text-white/80 ring-1 ring-white/15 transition hover:bg-white/10 disabled:opacity-30"><ChevronLeft size={16} /></button>
                <button type="button" aria-label="Next idea" disabled={next == null} onClick={() => next != null && onIndex(next)} className="p-1.5 text-white/80 ring-1 ring-white/15 transition hover:bg-white/10 disabled:opacity-30"><ChevronRight size={16} /></button>
                <button type="button" aria-label="Close" onClick={onClose} className="ml-1 p-1.5 text-white/80 ring-1 ring-white/15 transition hover:bg-brand-500 hover:text-white hover:ring-brand-500"><X size={16} /></button>
              </div>
            </div>
            <div className="relative mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
              {showPerson && (
                <div className="flex min-w-0 items-center gap-3">
                  <span className="ring-2 ring-brand-500 ring-offset-2 ring-offset-ink-900"><UserPhoto userId={idea.by.userId} name={idea.by.name} photo={idea.by.photo} size={44} /></span>
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold">{idea.by.name}{meId === idea.by.userId && <span className="ml-2 bg-brand-500/25 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-300">You</span>}</p>
                    <p className="truncate text-xs text-white/60">{idea.by.department || "No department"}</p>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 bg-white/10 px-2.5 py-1.5 ring-1 ring-white/10"><CalendarDays size={13} className="text-brand-400" />{day}</span>
                <span className="inline-flex items-center gap-1.5 bg-white/10 px-2.5 py-1.5 ring-1 ring-white/10"><Clock size={13} className="text-brand-400" />{time} · {ago(idea.createdAt)}</span>
                <span className="inline-flex items-center gap-1.5 bg-white/10 px-2.5 py-1.5 ring-1 ring-white/10"><FileText size={13} className="text-brand-400" />{words} words · {mins} min read</span>
                {idea.files.length > 0 && <span className="inline-flex items-center gap-1.5 bg-white/10 px-2.5 py-1.5 ring-1 ring-white/10"><Paperclip size={13} className="text-brand-400" />{idea.files.length} {idea.files.length === 1 ? "file" : "files"}</span>}
              </div>
            </div>
          </header>

        <ModalBody>
          {/* ── the idea ── */}
          <div key={idea.id} className="ib-rise flex flex-col gap-6 bg-white px-6 py-6 dark:bg-ink-800">
            {idea.status !== "SUBMITTED" && (
              <div className={`ib-rise flex items-start gap-3 border-l-4 bg-ink-50 p-4 dark:bg-white/5 ${STATUS[idea.status].bar.replace("bg-", "border-")}`} role="status">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink-900 dark:text-white">
                    {idea.status === "IN_REVIEW" ? "This idea is being looked at" : idea.status === "IMPLEMENTED" ? "This idea is being implemented" : "This idea was not taken forward"}
                    {idea.statusBy && <span className="font-normal text-ink-500"> · {idea.statusBy}{idea.statusAt ? `, ${when(idea.statusAt).split(" · ")[0]}` : ""}</span>}
                  </p>
                  {idea.reason && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-700 dark:text-white/80"><span className="font-semibold">Reason: </span>{idea.reason}</p>}
                </div>
              </div>
            )}

            <article className="relative border border-ink-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-ink-900/40 sm:p-6">
              <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-brand-500" />
              {idea.title && <h2 className="mb-3 text-xl font-extrabold leading-snug text-ink-900 dark:text-white" data-testid="idea-modal-title">{idea.title}</h2>}
              <IdeaText text={idea.text} />
            </article>

            {canReview && onChanged && <ReviewPanel idea={idea} onChanged={onChanged} />}

            {idea.files.length > 0 && (
              <section className="flex flex-col gap-3">
                <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-[0.14em] text-ink-900 dark:text-white"><Paperclip size={15} className="text-brand-500" />Supporting documents <span className="text-ink-400">({idea.files.length})</span></h3>
                <Attachments files={idea.files} />
              </section>
            )}
          </div>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
