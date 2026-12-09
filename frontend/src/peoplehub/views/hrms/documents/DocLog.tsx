/**
 * Document log: everything that happened to one employee document, as a conversation. The HR Team's request or the
 * document it sent, every upload and signed copy with its files and note, approvals, send-backs (with the reason),
 * publishing and the acknowledgement, each with its time. The viewer's own messages are on the right (employee: theirs;
 * HR Team: the HR Team's). Files open and download from the chat; a file removed after a send back keeps its name.
 */
import { useEffect, useRef } from "react";
import { BadgeCheck, CheckCircle2, Download, Eye, EyeOff, FileText, Globe, Inbox, Lock, MessagesSquare, PenLine, Undo2, Upload, X, type LucideIcon } from "lucide-react";
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner } from "@/components/ui";
import { BASE, downloadFile, sizeText, useLoad, viewHrFile } from "../common";
import { FileBadge } from "./parts";
import type { Doc } from "./types";

type LogFile = { id: number; name: string; size: number; removed: boolean };
type LogEvent = { id: number; kind: string; side: "hr" | "employee"; who: string; at: string; note: string; detail: string | null; files: LogFile[] };
type Log = { title: string; owner: string; events: LogEvent[] };

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
const dayHead = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
const dueText = (ymd: string) => new Date(`${ymd}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

/** What a step says, its icon and colour. `hr`: the HR Team is reading (it also sees "kept with the HR Team"). */
function say(e: LogEvent, hr: boolean): { text: string; icon: LucideIcon; tone: "plain" | "good" | "back" | "info" } {
  const where = e.detail === "PUBLISHED" ? (hr ? " · published to employee" : " · in your My Documents") : e.detail === "KEPT" && hr ? " · kept with the HR Team" : "";
  switch (e.kind) {
    case "REQUESTED": return { text: `Asked for this document${e.detail ? ` · needed by ${dueText(e.detail)}` : ""}`, icon: Inbox, tone: "info" };
    case "CANCELLED": return { text: "Cancelled the request", icon: X, tone: "back" };
    case "UPLOADED_HR": return { text: `Sent the document${hr && e.detail === "KEPT" ? " · kept with the HR Team" : ""}`, icon: FileText, tone: "plain" };
    case "UPLOADED_HR_SIGN": return { text: `Sent the document · signed copy needed${hr && e.detail === "KEPT" ? " · kept with the HR Team" : ""}`, icon: FileText, tone: "plain" };
    case "UPLOADED_EMP": return { text: "Uploaded the document", icon: Upload, tone: "plain" };
    case "APPROVED": return { text: `Approved the document${where}`, icon: BadgeCheck, tone: "good" };
    case "SENT_BACK": return { text: "Sent the document back · upload it again", icon: Undo2, tone: "back" };
    case "REPLY_SENT": return { text: "Sent the signed copy", icon: PenLine, tone: "plain" };
    case "REPLY_APPROVED": return { text: `Approved the signed copy${where}`, icon: BadgeCheck, tone: "good" };
    case "REPLY_SENT_BACK": return { text: "Sent the signed copy back · send it again", icon: Undo2, tone: "back" };
    case "PUBLISHED": return { text: hr ? "Published to employee" : "Added to your My Documents", icon: Globe, tone: "info" };
    case "UNPUBLISHED": return { text: hr ? "Unpublished · hidden from employee" : "Taken off your My Documents", icon: hr ? EyeOff : Lock, tone: "info" };
    case "ACKNOWLEDGED": return { text: "Acknowledged the document", icon: CheckCircle2, tone: "good" };
    default: return { text: e.kind, icon: MessagesSquare, tone: "plain" };
  }
}
const TONE = {
  plain: "text-ink-900 dark:text-white",
  good: "text-emerald-700 dark:text-emerald-300",
  back: "text-rose-700 dark:text-rose-300",
  info: "text-ink-700 dark:text-ink-200",
};
/** status-only steps are a centred line, not a bubble */
const LINE = new Set(["PUBLISHED", "UNPUBLISHED", "ACKNOWLEDGED", "CANCELLED"]);

function FileRow({ f, title }: { f: LogFile; title: string }) {
  return (
    <li className="flex min-w-0 items-center gap-2 border border-ink-200 bg-white px-2 py-1.5 dark:border-white/10 dark:bg-white/5">
      <FileBadge name={f.name} />
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[13px] font-semibold ${f.removed ? "text-ink-400 line-through" : "text-ink-800 dark:text-ink-100"}`} title={f.name}>{f.name}</span>
        <span className="block text-[11px] text-ink-500">{f.removed ? "Removed after it was sent back" : sizeText(f.size)}</span>
      </span>
      {!f.removed && (
        <span className="flex shrink-0 gap-1">
          <button type="button" aria-label={`View ${f.name}`} data-act="log-view" onClick={() => viewHrFile(f.id, f.name, title)} className="flex h-7 w-7 items-center justify-center border border-brand-500 bg-brand-500 text-white hover:bg-brand-600"><Eye size={14} /></button>
          <button type="button" aria-label={`Download ${f.name}`} onClick={() => downloadFile(f.id, f.name)} className="flex h-7 w-7 items-center justify-center border border-ink-300 bg-white text-ink-700 hover:border-ink-900 dark:border-white/20 dark:bg-transparent dark:text-ink-100"><Download size={14} /></button>
        </span>
      )}
    </li>
  );
}

export function DocLogModal({ doc, hr, onClose }: { doc: Doc; hr?: boolean; onClose: () => void }) {
  const l = useLoad<Log>(`${BASE}/documents/${doc.id}/log`);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [l.d]);
  const mineSide = hr ? "hr" : "employee";
  const events = l.d?.events ?? [];
  return (
    <Modal isOpen onOpenChange={(o) => { if (!o) onClose(); }} size="2xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="flex flex-col gap-0.5 border-b border-ink-200 dark:border-white/10">
          <span className="flex items-center gap-2"><MessagesSquare size={18} className="text-brand-600" />Document log · {doc.title}</span>
          <span className="text-xs font-normal text-ink-500">{hr ? `${l.d?.owner ?? doc.owner ?? "Employee"} and the HR Team` : "You and the HR Team"} · every step with its time, oldest first</span>
        </ModalHeader>
        <ModalBody className="bg-ink-50 py-4 dark:bg-white/[.02]">
          {l.loading && !l.d ? <div className="flex justify-center py-10"><Spinner /></div> : l.error ? <p className="text-sm text-rose-600">{l.error}</p> : !events.length ? (
            <p className="py-10 text-center text-sm text-ink-500">Nothing logged for this document yet.</p>
          ) : (
            <div data-testid="doc-log" className="flex flex-col gap-3">
              {events.map((e, i) => {
                const s = say(e, !!hr);
                const newDay = i === 0 || dayHead(events[i - 1].at) !== dayHead(e.at);
                const mine = e.side === mineSide;
                return (
                  <div key={e.id} className="flex flex-col gap-3">
                    {newDay && <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-ink-500"><span className="h-px flex-1 bg-ink-200 dark:bg-white/10" />{dayHead(e.at)}<span className="h-px flex-1 bg-ink-200 dark:bg-white/10" /></div>}
                    {LINE.has(e.kind) ? (
                      <div data-kind={e.kind} className="flex justify-center">
                        <span className={`inline-flex items-center gap-1.5 border border-ink-200 bg-white px-3 py-1 text-xs dark:border-white/10 dark:bg-white/5 ${TONE[s.tone]}`}>
                          <s.icon size={13} className="shrink-0" /><b className="font-semibold">{e.who}</b> · {s.text} · <span className="text-ink-500">{time(e.at)}</span>
                        </span>
                      </div>
                    ) : (
                      <div data-kind={e.kind} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div className={`w-[85%] border px-3 py-2.5 ${e.side === "hr" ? "border-brand-200 bg-brand-50 dark:border-brand-500/30 dark:bg-brand-500/10" : "border-sky-200 bg-sky-50 dark:border-sky-500/30 dark:bg-sky-500/10"}`}>
                          <div className="flex items-baseline justify-between gap-3">
                            <span className={`truncate text-xs font-bold ${e.side === "hr" ? "text-brand-700 dark:text-brand-300" : "text-sky-700 dark:text-sky-300"}`}>{e.who}</span>
                            <span className="shrink-0 text-[11px] text-ink-500">{time(e.at)}</span>
                          </div>
                          <p className={`mt-1 flex items-center gap-1.5 text-sm font-semibold ${TONE[s.tone]}`}><s.icon size={15} className="shrink-0" />{s.text}</p>
                          {e.note && <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-ink-700 dark:text-ink-200">{e.kind.endsWith("SENT_BACK") ? <b className="font-semibold">Reason: </b> : null}{e.note}</p>}
                          {e.files.length > 0 && <ul className="mt-2 flex flex-col gap-1.5">{e.files.map((f) => <FileRow key={f.id} f={f} title={`${doc.title}`} />)}</ul>}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={end} />
            </div>
          )}
        </ModalBody>
        <ModalFooter className="border-t border-ink-200 dark:border-white/10"><Button variant="bordered" onPress={onClose}>Close</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}
