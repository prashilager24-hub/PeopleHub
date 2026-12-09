/**
 * Document Centre building blocks, all for tables: the table frame and cells, a file badge coloured by type, the file
 * cell (every file with View and Download), status pills (state, portal, acknowledgement, request), action icon buttons,
 * the filter bar and the pager.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BadgeCheck, CheckCircle2, Clock, Download, Eye, Folder, Globe, MessageSquareText, MessagesSquare, PenLine, Lock, Undo2, Upload as UploadIcon, X, type LucideIcon } from "lucide-react";
import { Pagination, Tooltip } from "@/components/ui";
import { day, downloadFile, sizeText, viewHrFile } from "../common";
import type { Doc, FileRef, Req } from "./types";

// ── small pieces ────────────────────────────────────────────────────────────────────────────────

const EXT: Record<string, string> = {
  pdf: "bg-rose-600", doc: "bg-sky-600", docx: "bg-sky-600", xls: "bg-emerald-600", xlsx: "bg-emerald-600", ppt: "bg-orange-600", pptx: "bg-orange-600",
  jpg: "bg-violet-600", jpeg: "bg-violet-600", png: "bg-violet-600", gif: "bg-violet-600", txt: "bg-ink-500",
};
/** A little page with the file type on it (PDF red, Word blue, Excel green, slides orange, pictures violet) */
export function FileBadge({ name }: { name: string }) {
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  return (
    <span aria-hidden className="relative flex h-9 w-7 shrink-0 flex-col justify-end border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-800">
      <span className="absolute right-0 top-0 h-2 w-2 border-b border-l border-ink-200 bg-ink-50 dark:border-white/10 dark:bg-ink-700" />
      <span className={`${EXT[ext] ?? "bg-ink-400"} py-px text-center text-[8px] font-bold uppercase leading-tight text-white`}>{(ext || "file").slice(0, 4)}</span>
    </span>
  );
}

export type Tone = "brand" | "amber" | "sky" | "rose" | "emerald" | "ink";
const PILL: Record<Tone, string> = {
  brand: "bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30",
  amber: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30",
  sky: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30",
  rose: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30",
  ink: "bg-ink-100 text-ink-600 ring-ink-200 dark:bg-white/10 dark:text-ink-300 dark:ring-white/10",
};
export const Pill = ({ tone, icon: Icon, children, title }: { tone: Tone; icon?: LucideIcon; children: ReactNode; title?: string }) => (
  <span title={title} className={`inline-flex max-w-full items-center gap-1 px-2 py-0.5 text-left text-[11px] font-semibold leading-tight ring-1 ring-inset ${PILL[tone]}`}>{Icon && <Icon size={12} className="shrink-0" />}<span className="min-w-0">{children}</span></span>
);

/** Date and time on two lines (every upload is tracked to the minute) */
export function Stamp({ at, sub }: { at: string | null | undefined; sub?: ReactNode }) {
  if (!at) return <span className="text-ink-400">—</span>;
  const d = new Date(at);
  return (
    <span className="block leading-tight">
      <span className="block whitespace-nowrap text-[13px] font-medium text-ink-900 dark:text-white">{d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</span>
      <span className="block text-[11px] text-ink-500">{d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}{sub ? <> · {sub}</> : null}</span>
    </span>
  );
}

/** Where an employee document stands */
export function DocStatus({ x }: { x: Doc }) {
  if (x.status === "REJECTED") return <Pill tone="rose" icon={Undo2} title={x.remarks}>Sent back</Pill>;
  if (x.byEmployee && x.status === "SUBMITTED") return <Pill tone="amber" icon={Clock}>Approval pending</Pill>;
  // two different states: the HR Team uploaded it (orange) / the HR Team approved what the employee uploaded (green)
  return x.byEmployee ? <Pill tone="emerald" icon={BadgeCheck}>Approved</Pill> : <Pill tone="brand" icon={UploadIcon}>Uploaded by HR Team</Pill>;
}
/** Can the employee see this document in their My Documents? An approved signed copy kept with the HR Team hides it. */
export const seenByEmployee = (x: Doc) => x.published && !(x.reply?.status === "VERIFIED" && !x.reply.published);
export const PortalStatus = ({ x }: { x: Doc }) =>
  seenByEmployee(x) ? <Pill tone="emerald" icon={Globe}>Published to employee</Pill>
    : <Pill tone="amber" icon={Lock} title="Kept with the HR Team: the employee does not see this document">Not published to employee</Pill>;
/** One person's acknowledgement (theirs, or the owner's on Employee Documents) */
export function AckStatus({ x }: { x: Doc }) {
  if (!x.ackRequired) return <span className="text-xs text-ink-400">Not needed</span>;
  if (x.acknowledgedAt) return (
    <span className="flex flex-col items-start gap-0.5">
      <Pill tone="emerald" icon={BadgeCheck}>Acknowledged</Pill>
      <span className="text-[11px] text-ink-500">on {day(x.acknowledgedAt.slice(0, 10))}</span>
    </span>
  );
  const late = !!x.ackDeadline && x.ackDeadline < new Date().toISOString().slice(0, 10);
  return (
    <span className="flex flex-col items-start gap-0.5">
      <Pill tone={late ? "rose" : "amber"} icon={Clock}>{late ? "Overdue" : "Pending"}</Pill>
      {x.ackDeadline && <span className="text-[11px] text-ink-500">by {day(x.ackDeadline)}</span>}
    </span>
  );
}
export const ReqStatus = ({ x }: { x: Req }) =>
  x.status === "FULFILLED" ? <Pill tone="emerald" icon={CheckCircle2}>Uploaded {day((x.fulfilledAt ?? "").slice(0, 10))}</Pill>
    : x.status === "CANCELLED" ? <Pill tone="ink" icon={X}>Cancelled</Pill>
    : x.overdue ? <Pill tone="rose" icon={Clock}>Overdue</Pill>
    : <Pill tone="amber" icon={Clock}>Waiting for upload</Pill>;

// ── actions ─────────────────────────────────────────────────────────────────────────────────────

const ACT: Record<string, string> = {
  view: "border-brand-500 bg-brand-500 text-white hover:bg-brand-600",
  plain: "border-ink-300 bg-white text-ink-700 hover:border-ink-900 hover:text-ink-900 dark:border-white/20 dark:bg-transparent dark:text-ink-100 dark:hover:border-white",
  good: "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700",
  warn: "border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-200",
  danger: "border-ink-300 bg-white text-ink-500 hover:border-rose-500 hover:bg-rose-50 hover:text-rose-600 dark:border-white/20 dark:bg-transparent",
};
/** A square icon button with its name as a tooltip (View orange, Approve green, Send back amber, Delete red on hover) */
export const Act = ({ label, icon: Icon, onPress, kind = "plain", testId, text }: { label: string; icon: LucideIcon; onPress: () => void; kind?: keyof typeof ACT; testId?: string; text?: string }) =>
  text ? (
    // table actions: icon and name, so every button says what it does
    <button type="button" aria-label={label} title={label === text ? undefined : label} data-act={testId} onClick={onPress}
      className={`flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap border px-2.5 text-xs font-semibold transition focus-ring ${ACT[kind]}`}><Icon size={14} className="shrink-0" />{text}</button>
  ) : (
    <Tooltip content={label} closeDelay={0}>
      <button type="button" aria-label={label} data-act={testId} onClick={onPress} className={`flex h-8 w-8 shrink-0 items-center justify-center border transition focus-ring ${ACT[kind]}`}><Icon size={15} /></button>
    </Tooltip>
  );
/** The Document log button: labelled, so people see where the conversation is */
export const LogButton = ({ onPress }: { onPress: () => void }) => (
  <button type="button" data-act="log" aria-label="Document log" onClick={onPress}
    className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap border border-brand-500 bg-white px-2.5 text-xs font-semibold text-brand-700 transition hover:bg-brand-50 focus-ring dark:bg-transparent dark:text-brand-300">
    <MessagesSquare size={14} />Log
  </button>
);
export const Acts = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center justify-end gap-1.5">{children}</div>;

/** Every file of a document: badge, name and size, with View and Download */
export function FilesCell({ files, title }: { files: FileRef[]; title: string }) {
  if (!files.length) return <span className="text-xs text-ink-400">No file</span>;
  return (
    <ul className="flex flex-col gap-2">
      {files.map((f) => (
        <li key={f.id} className="flex min-w-0 items-center gap-2.5">
          <FileBadge name={f.name} />
          <button type="button" onClick={() => viewHrFile(f.id, f.name, title)} className="min-w-0 flex-1 text-left" title={f.name}>
            <span className="block truncate text-[13px] font-semibold text-ink-800 hover:text-brand-700 hover:underline dark:text-ink-100">{f.name}</span>
            <span className="block text-[11px] text-ink-500">{sizeText(f.size)}</span>
          </button>
          <span className="flex shrink-0 gap-1">
            <Act label={`View ${f.name}`} icon={Eye} kind="view" testId="view" onPress={() => viewHrFile(f.id, f.name, title)} />
            <Act label={`Download ${f.name}`} icon={Download} testId="download" onPress={() => downloadFile(f.id, f.name)} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** "08 Dec 2026, 12:03 am" */
const short = (iso: string) => { const d = new Date(iso); return `${d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`; };

/** The signed copy the employee uploaded (who and when), as one more file under the document's own (its state is in the Status column) */
export function SignedCopy({ x }: { x: Doc; hr?: boolean }) {
  const r = x.reply;
  if (!r?.file || r.status === "REJECTED") return null;
  return (
    <div className="mt-2.5 border-t border-dashed border-ink-200 pt-2.5 dark:border-white/10" data-reply={x.id}>
      <p className="text-[11px] font-bold uppercase tracking-wider text-ink-500">Signed copy</p>
      <p className="mb-1.5 text-[11px] text-ink-500">Uploaded by {x.owner || "the employee"} · {short(r.at)}</p>
      <FilesCell files={[r.file]} title={`Signed copy · ${x.title}`} />
    </div>
  );
}

/** Where the signed copy stands, for the Status column */
export function ReplyStatus({ x, hr }: { x: Doc; hr?: boolean }) {
  const r = x.reply;
  // asked for a signed copy and none sent yet
  if (!r) return x.signedCopyRequired && !x.byEmployee ? <Pill tone="amber" icon={PenLine}>{hr ? "Waiting for signed copy" : "Signed copy needed"}</Pill> : null;
  if (r.status === "VERIFIED") return (
    <span className="flex flex-col items-start gap-1">
      <Pill tone="emerald" icon={BadgeCheck}>Signed copy approved</Pill>
      {r.verifiedAt && <span className="text-[11px] text-ink-500">on {short(r.verifiedAt)}</span>}
    </span>
  );
  if (r.status === "REJECTED") return <span className="flex flex-col items-start gap-0.5"><Pill tone="rose" icon={Undo2}>Signed copy sent back</Pill>{r.remarks && <span className="text-[11px] text-rose-700 dark:text-rose-300">{r.remarks}</span>}</span>;
  // still with the HR Team: say plainly that approval is pending
  return <Pill tone="amber" icon={Clock}>Signed copy: approval pending</Pill>;
}

// ── table frame ─────────────────────────────────────────────────────────────────────────────────

export const TH = ({ children, right, w }: { children?: ReactNode; right?: boolean; w?: string }) => (
  <th scope="col" className={`whitespace-nowrap px-4 py-3.5 text-[11px] font-bold uppercase tracking-wider text-white ${right ? "text-right" : "text-left"} ${w ?? ""}`}>{children}</th>
);
export const TD = ({ children, right, className = "", rowSpan }: { children?: ReactNode; right?: boolean; className?: string; rowSpan?: number }) => (
  <td rowSpan={rowSpan} className={`whitespace-normal px-4 py-4 align-top ${right ? "text-right" : ""} ${className}`}>{children}</td>
);
/** `fixed`: columns keep the widths their headers set (w-[…]) and the first one takes what is left, so nothing is pushed off the side */
export function Table({ head, children, testId, fixed, minW = "min-w-[1000px]" }: { head: ReactNode; children: ReactNode; testId?: string; fixed?: boolean; minW?: string }) {
  return (
    <div className="overflow-x-auto border border-ink-300 bg-white dark:border-white/15 dark:bg-ink-900">
      <table className={`border-collapse [&_th]:border [&_th]:border-white/20 [&_td]:border [&_td]:border-ink-300 dark:[&_td]:border-white/15 w-full text-sm ${fixed ? `${minW} table-fixed` : "min-w-[820px]"}`} data-testid={testId}>
        <thead className="bg-ink-900 dark:bg-black/40"><tr>{head}</tr></thead>
        <tbody className="divide-y divide-ink-100 dark:divide-white/5">{children}</tbody>
      </table>
    </div>
  );
}
/** One note on one line: who wrote it, then the text; "More" opens it when it is cut off (measured, right at any width) */
function NoteLine({ who, text }: { who: string; text: string }) {
  const hr = who === "HR" || who === "About"; // the HR Team orange, the employee blue
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const check = () => setCut(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check); ro.observe(el);
    return () => ro.disconnect();
  }, [open, text]);
  return (
    <div data-testid="doc-note" className={`flex min-w-0 items-start gap-1.5 border-l-2 px-2 py-1 ${hr ? "border-brand-400 bg-brand-50/60 dark:bg-brand-500/10" : "border-sky-400 bg-sky-50/70 dark:bg-sky-500/10"}`}>
      <p ref={ref} className={`min-w-0 flex-1 break-words text-xs leading-5 text-ink-700 dark:text-ink-200 ${open ? "" : "line-clamp-1"}`}>
        <MessageSquareText size={12} className={`mr-1 inline -translate-y-px ${hr ? "text-brand-600" : "text-sky-600"}`} />
        <b className={`font-semibold ${hr ? "text-brand-700 dark:text-brand-300" : "text-sky-700 dark:text-sky-300"}`}>{who}:</b> {text}
      </p>
      {(cut || open) && <button type="button" onClick={() => setOpen(!open)} className={`shrink-0 text-[11px] font-semibold leading-5 hover:underline ${hr ? "text-brand-600" : "text-sky-600"}`}>{open ? "Less" : "More"}</button>}
    </div>
  );
}

/**
 * Document cell: the name and its category as a small grey tag. Company Documents also shows its description on one
 * line ("About:"). Notes between the HR Team and the employee are in the Document log (the chat), not in the table.
 */
export function DocName({ x, company }: { x: Doc; mine?: boolean; company?: boolean }) {
  const notes: [string, string][] = company ? [["About", x.description]] : [];
  const shown = notes.filter(([, t]) => t && t.trim());
  return (
    <div className="min-w-0">
      <p className="break-words font-semibold text-ink-900 dark:text-white">{x.title}</p>
      <span className="mt-1.5 inline-flex max-w-full items-center gap-1 border border-ink-200 bg-ink-50 px-1.5 py-0.5 text-[11px] font-medium text-ink-600 dark:border-white/15 dark:bg-white/5 dark:text-ink-300">
        <Folder size={11} className="shrink-0" /><span className="truncate">{x.categoryLabel}</span>
      </span>
      {shown.length > 0 && <div className="mt-2 flex flex-col gap-1">{shown.map(([who, t]) => <NoteLine key={who} who={who} text={t} />)}</div>}
    </div>
  );
}

/** The filter row: the fields, then how many shown and a reset */
export function Filters({ children, shown, total, onReset, noun = "document" }: { children: ReactNode; shown: number; total: number; onReset?: () => void; noun?: string }) {
  return (
    <div className="flex flex-col gap-3 border border-ink-200 bg-white p-4 dark:border-white/10 dark:bg-ink-900">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
      <div className="flex items-center justify-between text-xs text-ink-500">
        <span>{shown === total ? `${total} ${total === 1 ? noun : `${noun}s`}` : `${shown} of ${total} ${total === 1 ? noun : `${noun}s`}`}</span>
        {onReset && <button type="button" onClick={onReset} className="font-semibold text-brand-600 hover:underline">Clear filters</button>}
      </div>
    </div>
  );
}
export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (n: number) => void }) {
  return pages > 1 ? <div className="flex justify-center"><Pagination showControls page={page} total={pages} onChange={onPage} variant="light" /></div> : null;
}

