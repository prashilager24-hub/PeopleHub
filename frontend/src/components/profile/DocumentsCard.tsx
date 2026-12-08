/** My Profile → Documents: the mandatory documents and where each stands, plus every other verified document (from Document Centre) */
import { Link } from "react-router-dom";
import { CheckCircle2, Clock, Download, Eye, FileCheck2, FileText, Send, Undo2, Upload } from "lucide-react";
import { cn } from "@heroui/theme";

import { downloadFile, viewHrFile } from "@/peoplehub/views/hrms/common";
import type { Docs, Mandatory } from "./api";

const STATE: Record<Mandatory["status"], { label: string; tone: string; icon: typeof Clock }> = {
    VERIFIED: { label: "Verified", tone: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300", icon: CheckCircle2 },
    SUBMITTED: { label: "Waiting for HR", tone: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300", icon: Clock },
    REQUESTED: { label: "Requested by HR", tone: "bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-500/10 dark:text-brand-300", icon: Send },
    REJECTED: { label: "Sent back", tone: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300", icon: Undo2 },
    MISSING: { label: "Not uploaded", tone: "bg-ink-50 text-ink-500 ring-ink-200 dark:bg-white/5 dark:text-ink-400", icon: FileText },
};
const when = (s: string | null) => (s ? new Date(s.length === 10 ? `${s}T00:00:00` : s).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "");

export function DocumentsCard({ docs, own }: { docs: Docs | null; own: boolean }) {
    const done = docs?.mandatory.filter((m) => m.status === "VERIFIED").length ?? 0;
    const all = docs?.mandatory.length ?? 8;
    return (
        <section id="documents" className="scroll-mt-20 border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-900">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-3.5 dark:border-white/10">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"><FileCheck2 size={18} /></span>
                    <div className="min-w-0">
                        <h2 className="text-[15px] font-bold text-ink-900 dark:text-white">Documents</h2>
                        <p className="text-xs text-ink-500">Verified by HR in Document Centre. {own ? "Upload a document when HR requests it." : ""}</p>
                    </div>
                </div>
                <div className="flex min-w-[180px] items-center gap-3">
                    <div className="h-2 flex-1 bg-ink-100 dark:bg-white/10"><div className="h-full bg-emerald-500 transition-all" style={{ width: `${(done / all) * 100}%` }} /></div>
                    <span className="whitespace-nowrap text-xs font-bold text-ink-700 dark:text-ink-200">{done} of {all} verified</span>
                </div>
            </header>
            <div className="px-5 py-5">
                {!docs ? <p className="text-sm text-ink-500">Loading documents…</p> : (
                    <>
                        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-700 dark:text-ink-200">Mandatory documents</p>
                        <ul className="grid gap-2 md:grid-cols-2">
                            {docs.mandatory.map((m, i) => {
                                const s = STATE[m.status], Icon = s.icon;
                                return (
                                    <li key={m.code} className={cn("flex items-center gap-3 border px-3 py-2.5", m.status === "VERIFIED" ? "border-emerald-200 dark:border-emerald-500/30" : "border-ink-100 dark:border-white/10")}>
                                        <span className="w-5 shrink-0 text-center text-xs font-bold text-ink-400">{i + 1}</span>
                                        <div className="min-w-0 flex-1">
                                            <p className="line-clamp-2 text-sm leading-snug font-semibold text-ink-900 dark:text-white">{m.name}</p>
                                            <p className="truncate text-[11px] text-ink-500">
                                                {m.status === "VERIFIED" ? `Verified ${when(m.at)}` : m.status === "SUBMITTED" ? `Uploaded ${when(m.at)}` : m.status === "REQUESTED" ? (m.at ? `Needed by ${when(m.at)}` : "Upload it in Document Centre") : m.status === "REJECTED" ? (m.remarks || "Upload it again when HR asks") : "HR will request it"}
                                            </p>
                                        </div>
                                        <span className={cn("inline-flex shrink-0 items-center gap-1 px-2 py-0.5 text-[11px] font-bold ring-1", s.tone)}><Icon size={12} />{s.label}</span>
                                        {m.file && <button type="button" onClick={() => viewHrFile(m.file!.id, m.file!.name, m.name)} aria-label={`View ${m.name}`} title="View" className="flex h-8 w-8 shrink-0 items-center justify-center text-ink-500 hover:bg-ink-100 hover:text-brand-600 focus-ring dark:hover:bg-white/10"><Eye size={15} /></button>}
                                        {m.file && <button type="button" onClick={() => void downloadFile(m.file!.id, m.file!.name)} aria-label={`Download ${m.name}`} title="Download" className="flex h-8 w-8 shrink-0 items-center justify-center text-ink-500 hover:bg-ink-100 hover:text-brand-600 focus-ring dark:hover:bg-white/10"><Download size={15} /></button>}
                                        {own && m.status === "REQUESTED" && <Link to="/hub/hrms/documents?tab=mine" className="inline-flex h-8 shrink-0 items-center gap-1 bg-brand-500 px-2.5 text-[11px] font-bold uppercase text-white hover:bg-brand-600 focus-ring"><Upload size={12} />Upload</Link>}
                                    </li>
                                );
                            })}
                        </ul>

                        <p className="mb-2 mt-6 text-xs font-bold uppercase tracking-wider text-ink-700 dark:text-ink-200">Other approved documents {docs.others.length > 0 && <span className="text-ink-400">({docs.others.length})</span>}</p>
                        {docs.others.length ? (
                            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                                {docs.others.map((d) => (
                                    <li key={d.id} className="flex flex-col gap-2 border border-ink-100 px-3 py-2.5 dark:border-white/10">
                                        <div className="flex items-center gap-3">
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-ink-50 text-ink-500 dark:bg-white/5"><FileText size={17} /></span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block line-clamp-2 text-sm leading-snug font-semibold text-ink-900 dark:text-white">{d.title}</span>
                                                <span className="block truncate text-[11px] text-ink-500">{d.category}{d.at && ` · ${when(d.at)}`}</span>
                                            </span>
                                            <button type="button" onClick={() => viewHrFile(d.file.id, d.file.name, d.title)} aria-label={`View ${d.title}`} title="View" className="flex h-8 w-8 shrink-0 items-center justify-center text-ink-500 hover:bg-ink-100 hover:text-brand-600 focus-ring dark:hover:bg-white/10"><Eye size={15} /></button>
                                            <button type="button" onClick={() => void downloadFile(d.file.id, d.file.name)} aria-label={`Download ${d.title}`} title="Download" className="flex h-8 w-8 shrink-0 items-center justify-center text-ink-500 hover:bg-ink-100 hover:text-brand-600 focus-ring dark:hover:bg-white/10"><Download size={15} /></button>
                                        </div>
                                        {d.signed && (
                                            <div className="flex items-center gap-2 border-t border-dashed border-ink-100 pt-2 text-xs dark:border-white/10">
                                                <FileCheck2 size={14} className="shrink-0 text-emerald-600" />
                                                <span className="min-w-0 flex-1 truncate text-ink-700 dark:text-ink-200">Signed copy (approved)</span>
                                                <button type="button" onClick={() => viewHrFile(d.signed!.id, d.signed!.name, `Signed copy · ${d.title}`)} aria-label={`View signed copy of ${d.title}`} className="font-semibold text-brand-700 hover:underline">View</button>
                                                <button type="button" onClick={() => void downloadFile(d.signed!.id, d.signed!.name)} aria-label={`Download signed copy of ${d.title}`} className="font-semibold text-brand-700 hover:underline">Download</button>
                                            </div>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        ) : <p className="text-sm text-ink-500">Letters, pay slips and other documents appear here once HR has approved them.</p>}
                    </>
                )}
            </div>
        </section>
    );
}
