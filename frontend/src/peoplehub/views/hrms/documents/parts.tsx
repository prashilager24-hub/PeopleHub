/**
 * Document Centre building blocks: a folder tile, a file badge coloured by type, a document card (grid), a document row
 * (HR's list), a request row, the breadcrumb and the explorer frame every tab sits in.
 */
import type { ReactNode } from "react";
import { BadgeCheck, CheckCircle2, ChevronRight, Clock, Download, Eye, Folder, MessageSquareReply, Send, Trash2, Undo2, Upload, X, type LucideIcon } from "lucide-react";
import { Button, Tooltip } from "@/components/ui";
import { Avatar, day, downloadFile, sizeText, viewHrFile } from "../common";
import type { Doc, Req } from "./types";

// ── small pieces ────────────────────────────────────────────────────────────────────────────────

const EXT: Record<string, string> = {
  pdf: "bg-rose-600", doc: "bg-sky-600", docx: "bg-sky-600", xls: "bg-emerald-600", xlsx: "bg-emerald-600", ppt: "bg-orange-600", pptx: "bg-orange-600",
  jpg: "bg-violet-600", jpeg: "bg-violet-600", png: "bg-violet-600", gif: "bg-violet-600", txt: "bg-ink-500",
};
/** A little page with the file type on it (PDF red, Word blue, Excel green, slides orange, pictures violet) */
export function FileBadge({ name, small }: { name: string; small?: boolean }) {
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  return (
    <span aria-hidden className={`relative flex shrink-0 flex-col justify-end border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-800 ${small ? "h-10 w-8" : "h-12 w-10"}`}>
      <span className="absolute right-0 top-0 h-2.5 w-2.5 border-b border-l border-ink-200 bg-ink-50 dark:border-white/10 dark:bg-ink-700" />
      <span className={`${EXT[ext] ?? "bg-ink-400"} py-px text-center text-[9px] font-bold uppercase leading-tight text-white`}>{(ext || "file").slice(0, 4)}</span>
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
  <span title={title} className={`inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${PILL[tone]}`}>{Icon && <Icon size={12} />}{children}</span>
);

/** Where a document stands: not published / waiting for HR / verified / sent back */
export function DocStatus({ x }: { x: Doc }) {
  if (!x.published) return <Pill tone="amber" icon={Clock}>Not published</Pill>;
  if (x.status === "REJECTED") return <Pill tone="rose" icon={Undo2} title={x.remarks}>Sent back</Pill>;
  if (x.status === "SUBMITTED") return <Pill tone="sky" icon={Clock}>Waiting for HR</Pill>;
  return <Pill tone="emerald" icon={BadgeCheck}>{x.verifiedBy ? "Verified" : "Published"}</Pill>;
}
/** Acknowledgement: HR sees how many acknowledged a company document; everyone else sees their own state */
export function AckStatus({ x, hr }: { x: Doc; hr?: boolean }) {
  if (!x.ackRequired) return null;
  if (hr && x.userId == null) return <Pill tone="emerald" icon={BadgeCheck}>{x.ackCount ?? 0} acknowledged</Pill>;
  if (!x.published) return <Pill tone="ink">Needs acknowledgement</Pill>;
  return x.acknowledgedAt ? <Pill tone="emerald" icon={BadgeCheck}>Acknowledged {day(x.acknowledgedAt.slice(0, 10))}</Pill> : <Pill tone="amber" icon={Clock}>Acknowledgement pending</Pill>;
}

export const ReqStatus = ({ x }: { x: Req }) =>
  x.status === "FULFILLED" ? <Pill tone="emerald" icon={CheckCircle2}>Uploaded {day((x.fulfilledAt ?? "").slice(0, 10))}</Pill>
    : x.status === "CANCELLED" ? <Pill tone="ink" icon={X}>Cancelled</Pill>
    : x.overdue ? <Pill tone="rose" icon={Clock}>Overdue</Pill>
    : <Pill tone="amber" icon={Clock}>Waiting for upload</Pill>;

// ── folders ─────────────────────────────────────────────────────────────────────────────────────

const FOLDER: Record<Tone, string> = {
  brand: "text-brand-500 fill-brand-100 dark:fill-brand-500/20", amber: "text-amber-500 fill-amber-100 dark:fill-amber-500/20", sky: "text-sky-500 fill-sky-100 dark:fill-sky-500/20",
  rose: "text-rose-500 fill-rose-100 dark:fill-rose-500/20", emerald: "text-emerald-500 fill-emerald-100 dark:fill-emerald-500/20", ink: "text-ink-400 fill-ink-100 dark:fill-white/10",
};
export interface FolderInfo { key: string; label: string; count: number; sub?: string; tone?: Tone; icon?: LucideIcon; alert?: number }
/** A folder you open with a click: name, how many files, and a badge when something waits in it */
export function FolderTile({ f, onOpen }: { f: FolderInfo; onOpen: () => void }) {
  const Icon = f.icon;
  const tone = f.tone ?? "brand";
  return (
    <button type="button" onClick={onOpen} data-folder={f.key}
      className="group relative flex min-w-0 items-center gap-3 border border-ink-200 bg-white p-3.5 text-left transition hover:-translate-y-px hover:border-brand-400 hover:shadow-[0_6px_18px_-10px_rgba(255,106,31,.55)] focus-ring dark:border-white/10 dark:bg-ink-900 dark:hover:border-brand-500/60">
      <span className="relative shrink-0">
        <Folder size={40} strokeWidth={1.4} className={FOLDER[tone]} />
        {Icon && <Icon size={14} className={`absolute left-1/2 top-[57%] -translate-x-1/2 -translate-y-1/2 ${FOLDER[tone].split(" ")[0]}`} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink-900 dark:text-white">{f.label}</span>
        <span className="block truncate text-xs text-ink-500">{f.sub ?? `${f.count} ${f.count === 1 ? "file" : "files"}`}</span>
      </span>
      {!!f.alert && <span className="flex h-5 min-w-5 shrink-0 items-center justify-center bg-brand-500 px-1.5 text-[11px] font-bold text-white">{f.alert}</span>}
      <ChevronRight size={16} className="shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
    </button>
  );
}

export const FolderGrid = ({ children }: { children: ReactNode }) => <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{children}</div>;

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <p className="font-secondary text-[11px] font-semibold uppercase tracking-label text-ink-500">{children}</p>
      {right}
    </div>
  );
}

/** Document Centre / Company / Policies: each part but the last takes you back up */
export function Crumbs({ parts }: { parts: { label: string; onClick?: () => void }[] }) {
  return (
    <nav aria-label="Folder path" className="flex min-w-0 flex-wrap items-center gap-1 text-sm">
      {parts.map((p, i) => (
        <span key={i} className="flex min-w-0 items-center gap-1">
          {i > 0 && <ChevronRight size={14} className="shrink-0 text-ink-300" />}
          {p.onClick && i < parts.length - 1
            ? <button type="button" onClick={p.onClick} className="truncate font-medium text-ink-500 hover:text-brand-600 hover:underline">{p.label}</button>
            : <span className="truncate font-bold text-ink-900 dark:text-white">{p.label}</span>}
        </span>
      ))}
    </nav>
  );
}

// ── documents ───────────────────────────────────────────────────────────────────────────────────

export const IconBtn = ({ label, icon: Icon, onPress, danger }: { label: string; icon: LucideIcon; onPress: () => void; danger?: boolean }) => (
  <Tooltip content={label} closeDelay={0}>
    <Button isIconOnly size="sm" variant="light" aria-label={label} onPress={onPress} className={danger ? "text-ink-400 hover:text-rose-600" : "text-ink-500 hover:text-brand-600"}><Icon size={16} /></Button>
  </Tooltip>
);

/** A square, bordered icon button for a file (View solid orange, Download outlined), with its name as a tooltip */
const FileIconBtn = ({ label, icon: Icon, onPress, primary }: { label: string; icon: LucideIcon; onPress: () => void; primary?: boolean }) => (
  <Tooltip content={label} closeDelay={0}>
    <button type="button" aria-label={label} onClick={onPress}
      className={`flex h-8 w-8 items-center justify-center border transition focus-ring ${primary ? "border-brand-500 bg-brand-500 text-white hover:bg-brand-600" : "border-ink-300 bg-white text-ink-700 hover:border-ink-900 hover:text-ink-900 dark:border-white/20 dark:bg-transparent dark:text-ink-100"}`}>
      <Icon size={15} />
    </button>
  </Tooltip>
);

/** The signed copy an employee sent back, with where it stands */
const REPLY_STATE: Record<string, { tone: Tone; label: string }> = {
  SUBMITTED: { tone: "sky", label: "Waiting for HR" }, VERIFIED: { tone: "emerald", label: "Approved" }, REJECTED: { tone: "rose", label: "Sent back" },
};
export function ReplyBox({ x, hr, onApprove, onSendBack }: { x: Doc; hr?: boolean; onApprove?: () => void; onSendBack?: () => void }) {
  const r = x.reply!;
  const st = REPLY_STATE[r.status] ?? REPLY_STATE.SUBMITTED!;
  const who = hr ? "signed copy" : "your signed copy";
  return (
    <section className="border border-ink-200 bg-ink-50/70 text-xs dark:border-white/10 dark:bg-white/[.03]" data-reply={x.id} aria-label={hr ? "Signed copy" : "Your signed copy"}>
      <div className="flex items-center justify-between gap-2 border-b border-ink-200 px-2.5 py-1.5 dark:border-white/10">
        <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-500"><MessageSquareReply size={12} className="text-brand-600" />{hr ? "Signed copy from employee" : "Your signed copy"}</span>
        <Pill tone={st.tone}>{st.label}</Pill>
      </div>
      <div className="flex items-center gap-2 px-2.5 py-2">
        <button type="button" onClick={() => viewHrFile(r.file.id, r.file.name, `Signed copy · ${x.title}`)} className="min-w-0 flex-1 text-left" aria-label={`Open ${who}`}>
          <span className="block truncate font-semibold text-ink-800 hover:text-brand-700 dark:text-ink-100">{r.file.name}</span>
          {r.note && <span className="block truncate text-ink-500">“{r.note}”</span>}
        </button>
        <span className="flex shrink-0 gap-1.5" data-reply-actions>
          <FileIconBtn label={`View ${who}`} icon={Eye} primary onPress={() => viewHrFile(r.file.id, r.file.name, `Signed copy · ${x.title}`)} />
          <FileIconBtn label={`Download ${who}`} icon={Download} onPress={() => downloadFile(r.file.id, r.file.name)} />
        </span>
      </div>

      {r.status === "REJECTED" && r.remarks && <p className="mx-2.5 mb-2 border-l-2 border-rose-400 bg-rose-50 px-2 py-1 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">HR Team: {r.remarks}</p>}
      {(onApprove || onSendBack) && r.status === "SUBMITTED" && (
        <div className="flex flex-wrap justify-end gap-1.5 border-t border-ink-200 px-2.5 py-2 dark:border-white/10">
          {onSendBack && <Button size="sm" variant="bordered" startContent={<Undo2 size={13} />} onPress={onSendBack}>Send back</Button>}
          {onApprove && <Button size="sm" color="primary" startContent={<CheckCircle2 size={13} />} onPress={onApprove}>Approve</Button>}
        </div>
      )}
    </section>
  );
}

/** A document as a card: what it is, one clear View / Download pair for the document, where it stands, then the signed copy (if any) */
export function DocTile({ x, hr, onDelete, onReply, showOwner }: { x: Doc; hr?: boolean; onDelete?: () => void; onReply?: () => void; showOwner?: boolean }) {
  const view = () => viewHrFile(x.file.id, x.file.name, x.title);
  const canReply = onReply && (!x.reply || x.reply.status === "REJECTED");
  const mineWithCopy = !!x.reply && !hr && x.scope !== "COMPANY";
  return (
    <article className="flex min-w-0 flex-col border border-ink-200 bg-white transition hover:border-ink-300 hover:shadow-[0_8px_22px_-14px_rgba(15,23,42,.35)] dark:border-white/10 dark:bg-ink-900" data-doc={x.id}>
      <div className="flex items-start gap-2 p-4 pb-3">
        <button type="button" onClick={view} className="flex min-w-0 flex-1 gap-3 text-left" aria-label={`Open ${x.title}`}>
          <FileBadge name={x.file.name} />
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink-900 hover:text-brand-700 dark:text-white">{x.title}</h3>
            <p className="mt-0.5 truncate text-xs text-ink-500">{x.categoryLabel} · {day(x.uploadedAt.slice(0, 10))}</p>
            {showOwner && x.owner && <p className="truncate text-xs text-ink-500">{x.owner}</p>}
          </div>
        </button>
        {/* the employee's own card with a signed copy: the document's buttons sit top right, the signed copy's inside its box */}
        {mineWithCopy && (
          <span className="flex shrink-0 gap-1.5" data-doc-top-actions>
            <FileIconBtn label={`View ${x.title}`} icon={Eye} primary onPress={view} />
            <FileIconBtn label={`Download ${x.title}`} icon={Download} onPress={() => downloadFile(x.file.id, x.file.name)} />
          </span>
        )}
      </div>
      {x.description && <p className="line-clamp-2 px-4 text-xs leading-relaxed text-ink-600 dark:text-ink-300">{x.description}</p>}
      {x.status === "REJECTED" && x.remarks && <p className="mx-4 mt-2 border-l-2 border-rose-400 bg-rose-50 px-2 py-1 text-xs text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">HR Team: {x.remarks}</p>}
      <div className="flex flex-wrap gap-1.5 px-4 pt-3">
        {x.scope !== "COMPANY" && <DocStatus x={x} />}
        <AckStatus x={x} hr={hr} />
      </div>
      {x.reply && <div className="mx-4 mt-3"><ReplyBox x={x} /></div>}
      {canReply && (
        <div className="mx-4 mt-3">
          <Button size="sm" variant="bordered" className="w-full" startContent={<MessageSquareReply size={14} />} onPress={onReply}>{x.reply ? "Send the signed copy again" : "Send the signed copy"}</Button>
        </div>
      )}
      <div className="min-h-3 flex-1" />
      <div className="flex min-h-[40px] items-center justify-between gap-2 border-t border-ink-100 px-3 py-1 dark:border-white/5">
        <span className="min-w-0 truncate pl-1 text-[11px] text-ink-400">{sizeText(x.file.size)} · by {x.uploadedBy}</span>
        <span className="flex shrink-0 items-center" data-doc-actions>
          {!mineWithCopy && <>
            <Button size="sm" variant="light" startContent={<Eye size={14} />} onPress={view} className="min-w-0 px-2">View</Button>
            <Button size="sm" variant="light" startContent={<Download size={14} />} onPress={() => downloadFile(x.file.id, x.file.name)} className="min-w-0 px-2">Download</Button>
          </>}
          {onDelete && <IconBtn label={`Remove ${x.title}`} icon={Trash2} onPress={onDelete} danger />}
        </span>
      </div>
    </article>
  );
}

export const TileGrid = ({ children }: { children: ReactNode }) => <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{children}</div>;

/** HR's row for one employee document: the file, whose it is, where it stands, and the next step */
export function DocRow({ x, onPublish, onVerify, onSendBack, onDelete, onApproveReply, onSendBackReply }: {
  x: Doc; onPublish: () => void; onVerify: () => void; onSendBack: () => void; onDelete: () => void; onApproveReply: () => void; onSendBackReply: () => void;
}) {
  const waiting = x.published && x.status === "SUBMITTED";
  return (
    <div className="border-b border-ink-100 px-4 py-3 last:border-b-0 hover:bg-ink-50/60 dark:border-white/5 dark:hover:bg-white/[.03]" data-doc={x.id}>
      <div className="grid items-center gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,auto)_auto]">
        <button type="button" onClick={() => viewHrFile(x.file.id, x.file.name, x.title)} className="flex min-w-0 items-center gap-3 text-left" aria-label={`View ${x.title}`}>
          <FileBadge name={x.file.name} small />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink-900 hover:text-brand-700 dark:text-white">{x.title}</p>
            <p className="truncate text-xs text-ink-500">{x.categoryLabel} · {day(x.uploadedAt.slice(0, 10))} · {sizeText(x.file.size)} · by {x.uploadedBy}</p>
            {x.description && <p className="truncate text-xs text-ink-400">{x.description}</p>}
          </div>
        </button>
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar name={x.owner ?? "?"} size={30} />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink-800 dark:text-ink-100">{x.owner}</p>
            <p className="truncate text-xs text-ink-500" title={x.department}>{x.department || "—"}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <DocStatus x={x} />
          <AckStatus x={x} />
        </div>
        <div className="flex items-center justify-end gap-1">
          {!x.published && <Button size="sm" color="primary" startContent={<Send size={13} />} onPress={onPublish}>Publish</Button>}
          {waiting && <Button size="sm" color="primary" startContent={<CheckCircle2 size={13} />} onPress={onVerify}>Verify</Button>}
          {waiting && <IconBtn label="Send back" icon={Undo2} onPress={onSendBack} />}
          <IconBtn label={`View ${x.title}`} icon={Eye} onPress={() => viewHrFile(x.file.id, x.file.name, x.title)} />
          <IconBtn label={`Download ${x.file.name}`} icon={Download} onPress={() => downloadFile(x.file.id, x.file.name)} />
          <IconBtn label={`Remove ${x.title}`} icon={Trash2} onPress={onDelete} danger />
        </div>
      </div>
      {x.reply && <div className="mt-2.5 md:ml-11"><ReplyBox x={x} hr onApprove={onApproveReply} onSendBack={onSendBackReply} /></div>}
    </div>
  );
}

/** One request: what was asked, from whom (HR's view), by when, and Upload / Cancel */
export function ReqRow({ x, hr, onUpload, onCancel }: { x: Req; hr?: boolean; onUpload?: () => void; onCancel?: () => void }) {
  const open = x.status === "OPEN";
  return (
    <div className="grid items-center gap-3 border-b border-ink-100 px-4 py-3 last:border-b-0 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto_auto] dark:border-white/5" data-req={x.id}>
      <div className="flex min-w-0 items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center ${open ? (x.overdue ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-600") : "bg-ink-100 text-ink-400"} dark:bg-white/5`}><Upload size={17} /></span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink-900 dark:text-white">{x.title}</p>
          <p className="line-clamp-2 text-xs text-ink-500">{x.categoryLabel} · asked by {x.requestedBy} on {day(x.requestedAt.slice(0, 10))}</p>
          {x.note && <p className="line-clamp-2 text-xs text-ink-600 dark:text-ink-300">“{x.note}”</p>}
        </div>
      </div>
      {hr ? (
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar name={x.employee} size={30} />
          <div className="min-w-0"><p className="truncate text-sm font-medium">{x.employee}</p><p className="truncate text-xs text-ink-500">{x.department || "—"}</p></div>
        </div>
      ) : <span className="text-xs text-ink-500">{x.dueDate ? <>Needed by <b className="text-ink-800 dark:text-ink-100">{day(x.dueDate)}</b></> : "No due date"}</span>}
      <div className="flex flex-wrap items-center gap-1.5">
        <ReqStatus x={x} />
        {hr && x.dueDate && <span className="text-[11px] text-ink-500">due {day(x.dueDate)}</span>}
      </div>
      <div className="flex justify-end gap-1">
        {onUpload && open && <Button size="sm" color="primary" startContent={<Upload size={13} />} onPress={onUpload}>Upload</Button>}
        {onCancel && open && <Button size="sm" variant="light" onPress={onCancel}>Cancel</Button>}
      </div>
    </div>
  );
}

/** The frame a list sits in, so lists look the same everywhere */
export const ListBox = ({ children }: { children: ReactNode }) => <div className="border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-900">{children}</div>;
