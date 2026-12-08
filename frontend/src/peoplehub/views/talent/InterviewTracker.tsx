import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import axios from "axios";
import { CalendarDays, Clock, Users, Ticket, FileText, ExternalLink, Mail, Phone, Briefcase, MapPin, Link2, Download, X, Activity, CalendarCheck, Upload, Loader2, UserPlus, CheckCircle2, AlertCircle, Files, ArrowLeft } from "lucide-react";
import { renderAsync } from "docx-preview";
import mammoth from "mammoth";
import { toast, cn, NativeSelect } from "@/peoplehub/ui";
import { PageHeader, StatGrid } from "@/peoplehub/blocks/page";
import { DataTable } from "@/peoplehub/blocks/data-table";
import type { Column, Row } from "@/peoplehub/modules/types";

type LogEntry = { id: number; action: string; details: string | null; actor: string; createdAt: string };
type AllLogEntry = { id: number; entityType: string; entityId: number; action: string; details: string | null; actor: string; createdAt: string };

function ActivityLog({ entityId, refreshKey }: { entityId: number; refreshKey: number }) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  useEffect(() => {
    axios.get(`/t2.0/authentificationUtilization/applications/${entityId}/logs`)
      .then(r => setLogs((r.data as { data: LogEntry[] }).data ?? []))
      .catch(() => {});
  }, [entityId, refreshKey]);

  if (!logs.length) return (
    <div className="flex items-center gap-2 py-3 text-xs text-ink-400">
      <Activity className="size-3.5" /> No activity yet
    </div>
  );

  return (
    <div className="space-y-0">
      {logs.map((l, i) => (
        <div key={l.id} className="flex gap-3 py-3 border-b border-ink-100 dark:border-white/[0.06] last:border-0">
          <div className="flex flex-col items-center pt-1">
            <span className="size-2 rounded-full bg-brand-500 shrink-0" />
            {i < logs.length - 1 && <span className="w-px flex-1 mt-1 bg-ink-200 dark:bg-white/[0.08]" />}
          </div>
          <div className="min-w-0 pb-1">
            <p className="text-xs font-semibold text-ink-900 dark:text-white">{l.action}</p>
            {l.details && <p className="text-xs text-ink-500 mt-0.5">{l.details}</p>}
            <p className="text-[10px] text-ink-400 mt-1">{l.actor} · {new Date(l.createdAt).toLocaleString()}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

const BASE = "/t2.0/authentificationUtilization/applications";
// Uploaded files (/uploads/...) are served by the backend through the same site (Vite proxy locally, nginx on the server)
const FILES_BASE = "";

const STAGES = [
  { value: "applied",  label: "Applied",     dot: "#38bdf8", ring: "ring-sky-400",     pill: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300" },
  { value: "screened", label: "Screened",    dot: "#2dd4bf", ring: "ring-teal-400",    pill: "bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300" },
  { value: "l1",       label: "Interview 1", dot: "#fbbf24", ring: "ring-amber-400",   pill: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300" },
  { value: "l2",       label: "Interview 2", dot: "#a78bfa", ring: "ring-violet-400",  pill: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300" },
  { value: "l3",       label: "Interview 3", dot: "#34d399", ring: "ring-emerald-400", pill: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" },
  { value: "offer",    label: "Offer",       dot: "#f97316", ring: "ring-orange-400",  pill: "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300" },
  { value: "rejected", label: "Rejected",    dot: "#f87171", ring: "ring-rose-400",    pill: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" },
];

function stageFor(value: string) {
  return STAGES.find(s => s.value === value?.toLowerCase()) ?? STAGES[0];
}

const COLUMNS: Column[] = [
  { key: "candidate", label: "Candidate" },
  { key: "role", label: "Role" },
  { key: "company", label: "Current Company", minor: true },
  { key: "experience", label: "Experience", minor: true },
  { key: "noticePeriod", label: "Notice Period", minor: true },
  { key: "appliedAt", label: "Applied", type: "date", minor: true },
  { key: "status", label: "Status", type: "status" },
];

type App = Record<string, unknown>;

function toRow(a: App): Row {
  return {
    id: String(a.id),
    candidate: a.fullName,
    role: a.roleTitle,
    experience: a.totalExperience ?? "—",
    noticePeriod: a.noticePeriod ?? "—",
    company: a.currentCompany ?? "—",
    appliedAt: a.appliedAt,
    status: stageFor(String(a.interviewStage ?? a.status ?? "applied")).label,
    internalNotes: a.internalNotes ?? "",
    // extra export-only columns (CDN URLs)
    resumeUrl: a.resumePath ?? "",
    jdUrl: a.jdUrl ?? "",
  };
}

/* ── Small helpers ─────────────────────────────────────────────────────────── */

function Avatar({ name }: { name: string }) {
  const [a, b] = String(name).trim().split(" ");
  return (
    <div className="flex size-16 shrink-0 items-center justify-center rounded-full bg-ink-800 ring-4 ring-white/10 text-2xl font-black text-white select-none">
      {(a?.[0] ?? "").toUpperCase()}{(b?.[0] ?? "").toUpperCase()}
    </div>
  );
}

function Field({ icon: Icon, label, value, link }: { icon: React.ElementType; label: string; value?: string | null; link?: string }) {
  if (!value || value === "—" || value === "null" || value === "undefined" || !value.trim()) return null;
  return (
    <div className="flex gap-3 py-3 border-b border-ink-100 dark:border-white/[0.06] last:border-0">
      <Icon className="size-4 mt-0.5 shrink-0 text-ink-400" />
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-400 mb-0.5">{label}</p>
        {link ? (
          <a href={link} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 dark:text-brand-400 hover:underline break-all">
            {value}<ExternalLink className="size-3 shrink-0" />
          </a>
        ) : (
          <p className="text-sm font-semibold text-ink-900 dark:text-white">{value}</p>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400 mb-2 px-4">{title}</p>
      <div className="bg-white dark:bg-ink-800 border border-ink-200 dark:border-white/[0.08] px-4">
        {children}
      </div>
    </div>
  );
}

function ResumeViewer({ path }: { path?: string | null }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hidden, setHidden] = useState(false);
  const fileUrl = path ? (path.startsWith("http") ? path : `${FILES_BASE}${path}`) : null;
  const isPdf = path ? path.toLowerCase().endsWith(".pdf") : false;

  useEffect(() => {
    if (!fileUrl || !isPdf) return;
    setBlobUrl(null); setFailed(false); setHidden(false);
    setLoading(true);
    fetch(fileUrl)
      .then(r => { if (!r.ok) throw new Error(); return r.blob(); })
      .then(b => setBlobUrl(URL.createObjectURL(b)))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [fileUrl]);

  if (!fileUrl) return (
    <div className="flex items-center gap-2 text-sm text-ink-400 py-1">
      <FileText className="size-4" /> No resume uploaded
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <a href={fileUrl} download
          className="inline-flex items-center gap-1.5 bg-ink-900 dark:bg-white text-white dark:text-ink-900 px-3 py-1.5 text-xs font-bold hover:opacity-80 transition-opacity">
          <Download className="size-3.5" /> Download
        </a>
        <a href={fileUrl} target="_blank" rel="noreferrer"
          className="inline-flex items-center gap-1.5 border border-ink-200 dark:border-white/15 px-3 py-1.5 text-xs font-bold text-ink-700 dark:text-ink-200 hover:bg-ink-50 dark:hover:bg-white/5 transition-colors">
          <ExternalLink className="size-3.5" /> Open
        </a>
        {blobUrl && (
          <button onClick={() => setHidden(h => !h)}
            className="inline-flex items-center gap-1.5 border border-ink-200 dark:border-white/15 px-3 py-1.5 text-xs font-bold text-ink-700 dark:text-ink-200 hover:bg-ink-50 dark:hover:bg-white/5 transition-colors">
            {hidden ? "Show preview" : "Hide preview"}
          </button>
        )}
      </div>
      {loading && <p className="text-xs text-ink-400 py-1">Loading preview…</p>}
      {!loading && failed && <p className="text-xs text-ink-400 py-1">Preview unavailable — use Download or Open.</p>}
      {!loading && !failed && !isPdf && (
        <p className="text-xs text-ink-400 py-1">Preview not available for this file type. <a href={fileUrl} target="_blank" rel="noreferrer" className="underline text-brand-600">Open file</a></p>
      )}
      {blobUrl && !hidden && (
        <object data={blobUrl} type="application/pdf" className="w-full border border-ink-200 dark:border-white/10 rounded" style={{ height: 500 }}>
          <p className="p-4 text-sm text-ink-500">Your browser cannot preview PDFs. <a href={blobUrl} target="_blank" rel="noreferrer" className="underline text-brand-600">Open file</a></p>
        </object>
      )}
    </div>
  );
}

function CoverLetterViewer({ path }: { path: string }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const fileUrl = path.startsWith("http") ? path : `${FILES_BASE}${path}`;
  const isPdf = path.toLowerCase().endsWith(".pdf");
  const ext = path.split(".").pop()?.toLowerCase() ?? "";

  useEffect(() => {
    if (!isPdf || !expanded) return;
    if (blobUrl) return;
    setFailed(false); setLoading(true);
    fetch(fileUrl)
      .then(r => { if (!r.ok) throw new Error(); return r.blob(); })
      .then(b => setBlobUrl(URL.createObjectURL(b)))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [fileUrl, isPdf, expanded]);

  return (
    <div className="py-3 space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs font-semibold text-ink-500 uppercase tracking-widest">Cover Letter File</span>
        <a href={fileUrl} download className="inline-flex items-center gap-1 text-xs font-bold text-ink-700 dark:text-ink-200 border border-ink-200 dark:border-white/15 px-2.5 py-1 hover:bg-ink-50 dark:hover:bg-white/5 transition-colors">
          <Download className="size-3" /> Download
        </a>
        <a href={fileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-ink-700 dark:text-ink-200 border border-ink-200 dark:border-white/15 px-2.5 py-1 hover:bg-ink-50 dark:hover:bg-white/5 transition-colors">
          <ExternalLink className="size-3" /> Open
        </a>
        {isPdf && (
          <button onClick={() => setExpanded(e => !e)} className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 border border-brand-300 dark:border-brand-500/40 px-2.5 py-1 hover:bg-brand-50 dark:hover:bg-brand-500/10 transition-colors">
            {expanded ? "Hide preview" : "Preview"}
          </button>
        )}
      </div>
      {expanded && isPdf && (
        <>
          {loading && <p className="text-xs text-ink-400">Loading preview…</p>}
          {failed && <p className="text-xs text-ink-400">Preview unavailable.</p>}
          {blobUrl && <object data={`${blobUrl}#toolbar=0&navpanes=0&view=FitH`} type="application/pdf" className="w-full border border-ink-200 dark:border-white/10 rounded" style={{ height: 400 }}></object>}
        </>
      )}
      {!isPdf && <p className="text-xs text-ink-400">.{ext} file — use Download or Open to view.</p>}
    </div>
  );
}

function ResumeViewerFull({ path }: { path?: string | null }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileUrl = path ? (path.startsWith("http") ? path : `${FILES_BASE}${path}`) : null;
  const ext = path ? path.toLowerCase().split(".").pop() ?? "" : "";
  const isPdf = ext === "pdf";
  const isDocx = ext === "docx";
  const isDoc = ext === "doc";

  useEffect(() => {
    if (!fileUrl) return;
    setBlobUrl(null); setHtml(null); setFailed(false);
    setLoading(true);
    if (isPdf) {
      fetch(fileUrl)
        .then(r => { if (!r.ok) throw new Error(); return r.blob(); })
        .then(b => setBlobUrl(URL.createObjectURL(b)))
        .catch(() => setFailed(true))
        .finally(() => setLoading(false));
    } else if (isDocx) {
      const timer = setTimeout(() => {
        fetch(fileUrl)
          .then(r => { if (!r.ok) throw new Error(); return r.arrayBuffer(); })
          .then(async buf => {
            const el = containerRef.current; if (!el) return;
            el.innerHTML = "";
            await renderAsync(buf, el, undefined, { className: "docx-preview-wrap", inWrapper: true });
            setLoading(false);
          })
          .catch(() => { setFailed(true); setLoading(false); });
      }, 0);
      return () => clearTimeout(timer);
    } else if (isDoc) {
      fetch(fileUrl)
        .then(r => { if (!r.ok) throw new Error(); return r.arrayBuffer(); })
        .then(async buf => {
          const result = await mammoth.convertToHtml({ arrayBuffer: buf });
          setHtml(result.value);
          setLoading(false);
        })
        .catch(() => { setFailed(true); setLoading(false); });
    } else {
      setLoading(false);
    }
  }, [fileUrl]);

  if (!fileUrl) return (
    <div className="flex flex-col items-center justify-center h-full gap-3 text-ink-400">
      <FileText className="size-10 opacity-30" />
      <p className="text-sm">No resume uploaded</p>
    </div>
  );

  // Single return keeps DOCX container always in DOM so containerRef is never null when renderAsync fires
  return (
    <div className="relative w-full h-full">
      {/* Loading overlay */}
      {loading && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-ink-400 z-10">
          <FileText className="size-8 animate-pulse opacity-40" />
          <p className="text-xs">Loading resume…</p>
        </div>
      )}
      {/* Failed overlay */}
      {!loading && failed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-ink-400">
          <FileText className="size-10 opacity-30" />
          <p className="text-sm">Preview unavailable — use Download.</p>
        </div>
      )}
      {/* DOCX — always mounted so containerRef is available to renderAsync */}
      <style>{`.docx-preview-wrap * { hyphens: none !important; -webkit-hyphens: none !important; word-break: normal !important; overflow-wrap: normal !important; }`}</style>
      <div ref={containerRef} className="w-full h-full overflow-auto bg-[#f4f4f4] p-4"
        style={{ display: !isDocx || loading || failed ? "none" : undefined }} />
      {/* DOC */}
      {isDoc && !loading && !failed && html !== null && (
        <div className="w-full h-full overflow-auto bg-white p-6 prose prose-sm max-w-none"
          dangerouslySetInnerHTML={{ __html: html }} />
      )}
      {/* PDF */}
      {isPdf && !loading && !failed && blobUrl && (
        <object data={blobUrl} type="application/pdf" className="w-full h-full block">
          <div className="flex flex-col items-center justify-center h-full gap-2 text-ink-400">
            <p className="text-sm">Cannot preview PDF in this browser.</p>
            <a href={blobUrl} target="_blank" rel="noreferrer" className="text-xs underline text-brand-600">Open file</a>
          </div>
        </object>
      )}
      {/* Unknown format */}
      {!isPdf && !isDocx && !isDoc && !loading && !failed && (
        <div className="flex flex-col items-center justify-center h-full gap-3 text-ink-400">
          <FileText className="size-10 opacity-30" />
          <p className="text-sm">Preview not available for this file type.</p>
        </div>
      )}
    </div>
  );
}

/* ── Tabs ──────────────────────────────────────────────────────────────────── */

function TabBar({ tabs, active, onChange }: { tabs: { key: string; label: string }[]; active: string; onChange: (k: string) => void }) {
  return (
    <div className="flex shrink-0 border-b border-ink-200 dark:border-white/[0.08] bg-white dark:bg-ink-800">
      {tabs.map(t => (
        <button key={t.key} onClick={() => onChange(t.key)}
          className={cn(
            "px-5 py-3 text-xs font-bold uppercase tracking-widest transition-colors",
            active === t.key
              ? "border-b-2 border-brand-500 text-ink-900 dark:text-white"
              : "text-ink-400 hover:text-ink-600 dark:hover:text-ink-200"
          )}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* ── Drawer ────────────────────────────────────────────────────────────────── */

const DRAWER_TABS = [
  { key: "details", label: "Details" },
  { key: "cover", label: "Cover Note" },
  { key: "edit", label: "Edit" },
];

const INTERVIEW_TYPES = ["Video Call", "Phone Call", "In-Person"];

type ElManager = { id: number; name: string }
let _trackerElCache: ElManager[] | null = null
function useElManagers(): ElManager[] {
  const [els, setEls] = useState<ElManager[]>(_trackerElCache ?? [])
  useEffect(() => {
    if (_trackerElCache) return
    axios.get("/api/users").then(r => {
      const raw = (r.data as any)?.response ?? (r.data as any)?.data ?? r.data ?? []
      const arr: any[] = Array.isArray(raw) ? raw : []
      const seen = new Set<number>()
      const list: ElManager[] = []
      for (const u of arr) {
        const id = u.ElManagerId; const name = u.ElManagerName
        if (id && name && !seen.has(id)) { seen.add(id); list.push({ id, name }) }
      }
      list.sort((a, b) => a.name.localeCompare(b.name))
      _trackerElCache = list; setEls(list)
    }).catch(() => {})
  }, [])
  return els
}

function TimePicker12h({ onChange }: { value: string; onChange: (v: string) => void }) {
  const [hour, setHour] = useState("12");
  const [minute, setMinute] = useState("00");
  const [ampm, setAmpm] = useState<"AM" | "PM">("AM");

  function emit(h: string, m: string, ap: "AM" | "PM") {
    onChange(`${h}:${m} ${ap}`);
  }

  return (
    <div className="flex items-center gap-1 w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 px-3 py-2 text-sm rounded focus-within:ring-2 focus-within:ring-brand-500">
      <select value={hour} onChange={e => { setHour(e.target.value); emit(e.target.value, minute, ampm); }}
        className="bg-transparent text-ink-900 dark:text-white focus:outline-none cursor-pointer">
        {Array.from({ length: 12 }, (_, i) => String(i + 1)).map(h => (
          <option key={h} value={h}>{h}</option>
        ))}
      </select>
      <span className="text-ink-400 font-bold">:</span>
      <select value={minute} onChange={e => { setMinute(e.target.value); emit(hour, e.target.value, ampm); }}
        className="bg-transparent text-ink-900 dark:text-white focus:outline-none cursor-pointer">
        {Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0")).map(m => (
          <option key={m} value={m}>{m}</option>
        ))}
      </select>
      <div className="flex gap-0.5 ml-auto">
        {(["AM", "PM"] as const).map(ap => (
          <button key={ap} type="button" onClick={() => { setAmpm(ap); emit(hour, minute, ap); }}
            className={cn("px-2 py-0.5 text-xs font-bold rounded transition-colors",
              ampm === ap ? "bg-brand-600 text-white" : "text-ink-400 hover:text-ink-900 dark:hover:text-white")}>
            {ap}
          </button>
        ))}
      </div>
    </div>
  );
}

function ScheduleForm({ app, onDone }: { app: App; onDone: (updatedStatus: string) => void }) {
  const elManagers = useElManagers()
  const [date, setDate] = useState("");
  const [time, setTime] = useState("12:00 AM");
  const [type, setType] = useState("Video Call");
  const [interviewer, setInterviewer] = useState(String((app as any).currentRoundInterviewer ?? ""));
  const [link, setLink] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!date) return;
    setBusy(true);
    try {
      await axios.post(`${BASE}/${app.id}/schedule-interview`, {
        interviewDate: new Date(date).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" }),
        interviewTime: time,
        interviewType: type,
        interviewerName: interviewer || undefined,
        meetingLink: link || undefined,
        notes: notes || undefined,
      });
      toast.success("Interview scheduled — candidate notified by email");
      onDone("SCREENING");
    } catch {
      toast.error("Failed to schedule interview");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 px-6 py-5">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Date *</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)} required
            className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Time *</label>
          <TimePicker12h value={time} onChange={setTime} />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Interviewer (EL)</label>
        <select value={interviewer} onChange={e => setInterviewer(e.target.value)}
          className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
          <option value="">— select EL —</option>
          {elManagers.map(el => <option key={el.id} value={el.name}>{el.name}</option>)}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Interview Type *</label>
        <div className="flex gap-2">
          {INTERVIEW_TYPES.map(t => (
            <button key={t} type="button" onClick={() => setType(t)}
              className={cn("px-3 py-1.5 text-xs font-bold rounded border transition-all",
                type === t
                  ? "bg-brand-600 text-white border-brand-600"
                  : "border-ink-200 dark:border-white/10 text-ink-500 dark:text-ink-400 hover:border-ink-400")}>
              {t}
            </button>
          ))}
        </div>
      </div>
      {type !== "Phone Call" && (
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">
            {type === "Video Call" ? "Meeting Link" : "Location / Address"}
          </label>
          <input type="text" value={link} onChange={e => setLink(e.target.value)}
            placeholder={type === "Video Call" ? "https://meet.google.com/..." : "Office address or room"}
            className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Notes for Candidate</label>
        <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
          placeholder="Any preparation tips or instructions…"
          className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded resize-none focus:outline-none focus:ring-2 focus:ring-brand-500" />
      </div>
      <div className="flex items-center gap-3 pt-1">
        <button type="submit" disabled={busy || !date || !time}
          className="inline-flex items-center gap-2 bg-brand-600 text-white text-xs font-bold px-4 py-2 rounded hover:bg-brand-700 transition-colors disabled:opacity-50">
          <CalendarCheck className="size-3.5" />
          {busy ? "Scheduling…" : "Confirm & Send Email"}
        </button>
        <p className="text-xs text-ink-400">An invite email will be sent to the candidate</p>
      </div>
    </form>
  );
}

/* ── Interview Rounds ──────────────────────────────────────────────────────── */

type Round = {
  id?: number;
  roundNumber: number;
  interviewDate: string;
  interviewerName: string;
  interviewLink: string;
  status: string;
  feedback: string;
};

const ROUND_STATUSES = ["Pending", "Cleared", "Rejected", "On Hold"];

function RoundStatusPill({ status }: { status: string }) {
  const cls =
    status === "Cleared"  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" :
    status === "Rejected" ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" :
    status === "On Hold"  ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300" :
                            "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300";
  return <span className={cn("px-2.5 py-0.5 text-xs font-bold rounded-full", cls)}>{status}</span>;
}

function RoundCard({ appId, round, onSaved }: { appId: number; round: Round; onSaved: (rounds: Round[]) => void }) {
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(round.interviewDate ?? "");
  const [interviewer, setInterviewer] = useState(round.interviewerName ?? "");
  const [link, setLink] = useState(round.interviewLink ?? "");
  const [status, setStatus] = useState(round.status ?? "Pending");
  const [feedback, setFeedback] = useState(round.feedback ?? "");
  const [saving, setSaving] = useState(false);
  const isEmpty = !round.interviewDate && !round.interviewerName && !round.feedback;

  async function save() {
    setSaving(true);
    try {
      const res = await axios.put(`${BASE}/${appId}/rounds/${round.roundNumber}`, {
        interviewDate: date, interviewerName: interviewer,
        interviewLink: link, status, feedback,
      });
      onSaved((res.data as { data: Round[] }).data);
      setEditing(false);
      toast.success(`Round ${round.roundNumber} saved.`);
    } catch { toast.error("Failed to save round."); }
    finally { setSaving(false); }
  }

  return (
    <div className="border border-ink-200 dark:border-white/[0.08] bg-white dark:bg-ink-800 rounded-lg overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-ink-100 dark:border-white/[0.06] bg-ink-50 dark:bg-ink-900/50">
        <span className="text-xs font-bold uppercase tracking-widest text-ink-500">Round {round.roundNumber}</span>
        <div className="flex items-center gap-2">
          <RoundStatusPill status={status} />
          <button onClick={() => setEditing(e => !e)}
            className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline">
            {editing ? "Cancel" : (isEmpty ? "+ Add" : "Edit")}
          </button>
        </div>
      </div>

      {!editing ? (
        <div className="px-4 py-3 space-y-2">
          {isEmpty ? (
            <p className="text-xs text-ink-400 italic">No details yet — click Add to fill in.</p>
          ) : (
            <>
              {round.interviewDate && (
                <div className="flex items-center gap-2 text-sm">
                  <CalendarDays className="size-3.5 text-ink-400 shrink-0" />
                  <span className="text-ink-700 dark:text-ink-200">{round.interviewDate}</span>
                </div>
              )}
              {round.interviewerName && (
                <div className="flex items-center gap-2 text-sm">
                  <Users className="size-3.5 text-ink-400 shrink-0" />
                  <span className="text-ink-700 dark:text-ink-200">{round.interviewerName}</span>
                </div>
              )}
              {round.interviewLink && (
                <div className="flex items-center gap-2 text-sm">
                  <Link2 className="size-3.5 text-ink-400 shrink-0" />
                  <a href={round.interviewLink} target="_blank" rel="noreferrer"
                    className="text-brand-600 dark:text-brand-400 hover:underline truncate">{round.interviewLink}</a>
                </div>
              )}
              {round.feedback && (
                <div className="pt-1 border-t border-ink-100 dark:border-white/[0.06] mt-2">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400 mb-1">Feedback</p>
                  <p className="text-sm text-ink-600 dark:text-ink-300 leading-relaxed whitespace-pre-wrap">{round.feedback}</p>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="px-4 py-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Date</label>
              <input type="date" value={date} onChange={e => setDate(e.target.value)}
                className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2 py-1.5 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Status</label>
              <NativeSelect value={status} onChange={e => setStatus(e.target.value)} aria-label="Round status">
                {ROUND_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </NativeSelect>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Interviewer</label>
            <input value={interviewer} onChange={e => setInterviewer(e.target.value)}
              className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2 py-1.5 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Meeting Link / Location</label>
            <input value={link} onChange={e => setLink(e.target.value)}
              className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2 py-1.5 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Feedback / Notes</label>
            <textarea value={feedback} onChange={e => setFeedback(e.target.value)} rows={3}
              className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2 py-1.5 text-sm rounded resize-none focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <button onClick={save} disabled={saving}
            className="inline-flex items-center gap-1.5 bg-brand-600 text-white text-xs font-bold px-4 py-2 rounded hover:bg-brand-700 transition-colors disabled:opacity-50">
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
            {saving ? "Saving…" : "Save Round"}
          </button>
        </div>
      )}
    </div>
  );
}

function InterviewRoundsTab({ appId }: { appId: number }) {
  const [rounds, setRounds] = useState<Round[]>([]);

  useEffect(() => {
    axios.get(`${BASE}/${appId}/rounds`)
      .then(r => setRounds((r.data as { data: Round[] }).data ?? []))
      .catch(() => {});
  }, [appId]);

  const filled: Round[] = [1, 2, 3].map(n => {
    const existing = rounds.find(r => r.roundNumber === n);
    return existing ?? { roundNumber: n, interviewDate: "", interviewerName: "", interviewLink: "", status: "Pending", feedback: "" };
  });

  return (
    <div className="px-6 py-5 space-y-4">
      {filled.map(r => (
        <RoundCard key={r.roundNumber} appId={appId} round={r} onSaved={setRounds} />
      ))}
    </div>
  );
}

const SOURCE_OPTIONS_TRACKER = ["LinkedIn", "Naukri", "Employee Referral", "Candidate Referral", "Walk-in candidate", "Campus", "Website"];

function AppDetailPage({ app, onBack, onMove, onScheduled, onUpdated }: { app: App; onBack: () => void; onMove: (id: number, s: string, note?: string) => Promise<void>; onScheduled?: (id: number) => void; onUpdated?: (updated: App) => void }) {
  const [status, setStatus] = useState("NEW");
  const [tab, setTab] = useState("details");
  const [scheduling, setScheduling] = useState(false);
  // edit form
  const [ef, setEf] = useState<Record<string, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [talentUsers, setTalentUsers] = useState<string[]>([]);
  // right panel
  const [rightTab, setRightTab] = useState<"resume" | "offer">("resume");

  useEffect(() => {
    const token = (() => { try { return JSON.parse(localStorage.getItem("authUserLD") ?? "{}").token ?? ""; } catch { return ""; } })();
    fetch("/api/users?primaryDepartment=Talent+Acquisition", { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(r => r.ok ? r.json() : null)
      .then(d => { const list = (d as any)?.response; if (Array.isArray(list)) setTalentUsers(list.map((u: any) => u.Name as string).filter(Boolean).sort()); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setRightTab("resume");
  }, [app?.id]);

  useEffect(() => {
    if (app) {
      setStatus(String(app.interviewStage ?? app.status ?? "applied"));
      setTab("details");
      setScheduling(false);
      setEf({
        fullName: String(app.fullName ?? ""),
        roleTitle: String(app.roleTitle ?? ""),
        email: String(app.email ?? ""),
        phone: String(app.phone ?? ""),
        currentCompany: String(app.currentCompany ?? ""),
        currentDesignation: String(app.currentDesignation ?? ""),
        totalExperience: String(app.totalExperience ?? ""),
        relevantExperience: String(app.relevantExperience ?? ""),
        currentCtc: String(app.currentCtc ?? ""),
        expectedCtc: String(app.expectedCtc ?? ""),
        noticePeriod: String(app.noticePeriod ?? ""),
        currentLocation: String(app.currentLocation ?? ""),
        preferredLocation: String((app as any).preferredLocation ?? ""),
        linkedinUrl: String(app.linkedinUrl ?? ""),
        githubUrl: String((app as any).githubUrl ?? ""),
        source: String(app.source ?? ""),
        sourcedBy: String(app.sourcedBy ?? ""),
        referralEmployeeId: String((app as any).referralEmployeeId ?? ""),
        internalNotes: String(app.internalNotes ?? ""),
      });
    }
  }, [app]);

  async function saveEdit() {
    if (!app) return;
    setSavingEdit(true);
    try {
      const payload: Record<string, string> = {};
      for (const [k, v] of Object.entries(ef)) { if (v !== undefined) payload[k] = v; }
      const res = await axios.patch(`${BASE}/${app.id}`, payload);
      const updated = (res.data as { data: App }).data;
      onUpdated?.(updated);
      toast.success("Applicant updated.");
      setTab("details");
    } catch {
      toast.error("Failed to save changes.");
    } finally {
      setSavingEdit(false);
    }
  }

  function editField(name: string, value: string) {
    setEf(prev => ({ ...prev, [name]: value }));
  }

  const stage = stageFor(status);

  return (
    <div className="flex h-full">

      {/* ── LEFT COLUMN ── breadcrumb + header + tabs + content */}
      <div className="w-[550px] shrink-0 flex flex-col border-r border-ink-200 dark:border-white/[0.08] bg-ink-50 dark:bg-ink-900">

        {/* Breadcrumb */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-ink-200 dark:border-white/10 bg-ink-50 dark:bg-ink-900 shrink-0">
          <button onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-500 hover:text-ink-900 dark:hover:text-white transition-colors">
            <ArrowLeft className="size-4" /> Applicants
          </button>
          <span className="text-ink-300 dark:text-white/20">/</span>
          <span className="text-xs font-bold text-ink-900 dark:text-white truncate">{String(app.fullName ?? "")}</span>
        </div>

        {/* Applicant header */}
        <div className="shrink-0 bg-ink-900 dark:bg-ink-950 px-5 pt-4 pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink-700 ring-2 ring-white/10 font-black text-white text-sm">
              {String(app.fullName ?? "").trim().split(" ").slice(0, 2).map(w => w[0]?.toUpperCase()).join("")}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-black text-white leading-tight truncate">{String(app.fullName ?? "")}</h2>
              <p className="text-xs text-white/50 truncate">{String(app.roleTitle ?? "")}</p>
            </div>
          </div>
          <div className="mt-2">
            <span className={cn("inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-bold rounded-full", stage.pill)}>
              <span className="size-1.5 rounded-full" style={{ background: stage.dot }} />
              {stage.label}
            </span>
          </div>
        </div>

        {/* Tabs */}
        <TabBar tabs={DRAWER_TABS} active={tab} onChange={setTab} />

        {/* Tab content — scrollable */}
        <div className="flex-1 min-h-0 overflow-y-auto">

          {tab === "details" && (
            <div className="space-y-5 px-5 py-5">
              <Section title="Contact">
                <Field icon={Mail} label="Email" value={String(app.email ?? "")} link={`mailto:${app.email}`} />
                <Field icon={Phone} label="Phone" value={String(app.phone ?? "")} />
                <Field icon={MapPin} label="Location" value={String(app.currentLocation ?? "")} />
                {!!(app as any).preferredLocation && <Field icon={MapPin} label="Preferred Location" value={String((app as any).preferredLocation ?? "")} />}
              </Section>

              <Section title="Professional">
                <Field icon={Briefcase} label="Current Company" value={String(app.currentCompany ?? "")} />
                <Field icon={Briefcase} label="Designation" value={String(app.currentDesignation ?? "")} />
                <Field icon={Clock} label="Experience" value={String(app.totalExperience ?? "")} />
                <Field icon={CalendarDays} label="Notice Period (days)" value={String(app.noticePeriod ?? "")} />
                <Field icon={Ticket} label="Current CTC" value={String(app.currentCtc ?? "")} />
                <Field icon={Ticket} label="Expected CTC" value={String(app.expectedCtc ?? "")} />
              </Section>

              {!!(app.linkedinUrl || (app as any).githubUrl || app.portfolioUrl) && (
                <Section title="Links">
                  {!!app.linkedinUrl && <Field icon={Link2} label="LinkedIn" value={String(app.linkedinUrl ?? "")} link={String(app.linkedinUrl ?? "")} />}
                  {!!(app as any).githubUrl && <Field icon={Link2} label="Other" value={String((app as any).githubUrl ?? "")} link={String((app as any).githubUrl ?? "")} />}
                  {!!app.portfolioUrl && <Field icon={Link2} label="Portfolio" value={String(app.portfolioUrl ?? "")} link={String(app.portfolioUrl ?? "")} />}
                </Section>
              )}

              {(!!(app.coverNote && String(app.coverNote).trim()) || !!(app as any).coverLetterPath) && (
                <Section title="Cover Note">
                  {!!(app.coverNote && String(app.coverNote).trim()) && (
                    <p className="py-3 text-sm leading-relaxed text-ink-700 dark:text-ink-300 border-b border-ink-100 dark:border-white/[0.06] last:border-0">
                      {String(app.coverNote)}
                    </p>
                  )}
                  {!!(app as any).coverLetterPath && (
                    <CoverLetterViewer path={String((app as any).coverLetterPath)} />
                  )}
                </Section>
              )}


              {(!!(app.source) || !!(app.internalNotes && String(app.internalNotes).trim())) && (
                <Section title="ATS Info">
                  <Field icon={Briefcase} label="Source Platform" value={String(app.source ?? "")} />
                  {!!(app.internalNotes && String(app.internalNotes).trim()) && (
                    <div className="flex gap-3 py-3 border-b border-ink-100 dark:border-white/[0.06] last:border-0">
                      <FileText className="size-4 mt-0.5 shrink-0 text-ink-400" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-400 mb-0.5">Internal Notes</p>
                        <p className="text-sm text-ink-700 dark:text-ink-300 leading-relaxed whitespace-pre-wrap">{String(app.internalNotes)}</p>
                      </div>
                    </div>
                  )}
                </Section>
              )}

            </div>
          )}

          {tab === "cover" && (
            <div className="px-5 py-5 space-y-4">
              {!!(app.coverNote && String(app.coverNote).trim()) && (
                <Section title="Cover Note (Text)">
                  <p className="py-3 text-sm leading-relaxed text-ink-700 dark:text-ink-300">
                    {String(app.coverNote)}
                  </p>
                </Section>
              )}
              {!!(app as any).coverLetterPath && (
                <Section title="Cover Letter File">
                  <CoverLetterViewer path={String((app as any).coverLetterPath)} />
                </Section>
              )}
              {!(app.coverNote && String(app.coverNote).trim()) && !(app as any).coverLetterPath && (
                <p className="py-6 text-center text-sm text-ink-400">No cover note or cover letter file provided.</p>
              )}
            </div>
          )}

          {tab === "edit" && (
            <div className="px-5 py-5 space-y-4">
              <div className="grid grid-cols-1 gap-3">
                {([
                  ["fullName", "Full Name *", "text"],
                  ["roleTitle", "Role Title *", "text"],
                  ["email", "Email", "email"],
                  ["phone", "Phone", "text"],
                  ["currentCompany", "Current Company", "text"],
                  ["currentDesignation", "Current Designation", "text"],
                  ["totalExperience", "Total Experience", "text"],
                  ["relevantExperience", "Relevant Experience", "text"],
                  ["currentCtc", "Current CTC", "text"],
                  ["expectedCtc", "Expected CTC", "text"],
                  ["noticePeriod", "Notice Period (days)", "text"],
                  ["currentLocation", "Location", "text"],
                  ["preferredLocation", "Preferred Location", "text"],
                  ["linkedinUrl", "LinkedIn URL", "text"],
                  ["githubUrl", "Other URL", "text"],
                ] as const).map(([name, label, type]) => (
                  <div key={name} className="flex flex-col gap-1">
                    <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">{label}</label>
                    <input type={type} value={ef[name] ?? ""} onChange={e => editField(name, e.target.value)}
                      className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
                  </div>
                ))}
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Screened By</label>
                  <select value={ef.sourcedBy ?? ""} onChange={e => editField("sourcedBy", e.target.value)}
                    className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
                    <option value="">—</option>
                    {talentUsers.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Source Platform</label>
                  <select value={ef.source ?? ""} onChange={e => { editField("source", e.target.value); if (e.target.value !== "Employee Referral") editField("referralEmployeeId", ""); }}
                    className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
                    <option value="">—</option>
                    {SOURCE_OPTIONS_TRACKER.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                {ef.source === "Employee Referral" && (
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">
                      Employee ID <span className="text-rose-500">*</span>
                    </label>
                    <input type="text" value={ef.referralEmployeeId ?? ""} onChange={e => editField("referralEmployeeId", e.target.value)}
                      placeholder="e.g. EMP-1042"
                      className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Internal Notes</label>
                <textarea value={ef.internalNotes ?? ""} onChange={e => editField("internalNotes", e.target.value)} rows={3}
                  className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded resize-none focus:outline-none focus:ring-2 focus:ring-brand-500" />
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={saveEdit} disabled={savingEdit || !ef.fullName || !ef.roleTitle}
                  className="inline-flex items-center gap-2 bg-brand-600 text-white text-sm font-bold px-5 py-2 rounded hover:bg-brand-700 disabled:opacity-50 transition-colors">
                  {savingEdit ? <Loader2 className="size-4 animate-spin" /> : null}
                  {savingEdit ? "Saving…" : "Save Changes"}
                </button>
                <button onClick={() => setTab("details")}
                  className="text-sm font-semibold text-ink-500 hover:text-ink-900 dark:hover:text-white transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          )}

        </div>
      </div>{/* end left column */}

      {/* ── RIGHT COLUMN ── resume / offer letter */}
      <div className="flex-1 overflow-hidden flex flex-col bg-white dark:bg-ink-800">
        <div className="shrink-0 flex items-center justify-between px-4 py-1.5 border-b border-ink-200 dark:border-white/[0.08]">
          <div className="flex items-center gap-5">
            <button onClick={() => setRightTab("resume")}
              className={cn("text-[10px] font-bold uppercase tracking-widest pb-0.5 transition-colors",
                rightTab === "resume"
                  ? "text-brand-600 dark:text-brand-400 border-b-2 border-brand-600 dark:border-brand-400"
                  : "text-ink-400 hover:text-ink-700 dark:hover:text-ink-200")}>
              Resume
            </button>
            {!!(app as any).offerLetterPath && (
              <button onClick={() => setRightTab("offer")}
                className={cn("text-[10px] font-bold uppercase tracking-widest pb-0.5 transition-colors",
                  rightTab === "offer"
                    ? "text-brand-600 dark:text-brand-400 border-b-2 border-brand-600 dark:border-brand-400"
                    : "text-ink-400 hover:text-ink-700 dark:hover:text-ink-200")}>
                Offer Letter
              </button>
            )}
          </div>

          {rightTab === "resume" && app.resumePath && (
            <div className="flex items-center gap-3">
              <a href={app.resumePath.toString().startsWith("http") ? String(app.resumePath) : `${FILES_BASE}${String(app.resumePath)}`} download
                className="inline-flex items-center gap-1.5 text-sm font-bold text-ink-500 dark:text-ink-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors">
                <Download className="size-4" /> Download
              </a>
              <a href={app.resumePath.toString().startsWith("http") ? String(app.resumePath) : `${FILES_BASE}${String(app.resumePath)}`} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-600 dark:text-brand-400 hover:underline">
                <ExternalLink className="size-4" /> Open
              </a>
            </div>
          )}

          {rightTab === "offer" && (app as any).offerLetterPath && (
            <div className="flex items-center gap-3">
              <a href={((app as any).offerLetterPath as string).startsWith("http") ? String((app as any).offerLetterPath) : `${FILES_BASE}${String((app as any).offerLetterPath)}`} download
                className="inline-flex items-center gap-1.5 text-sm font-bold text-ink-500 dark:text-ink-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors">
                <Download className="size-4" /> Download
              </a>
              <a href={`/hub/talent/offer-letter?applicationId=${app.id}&name=${encodeURIComponent(String(app.fullName ?? ""))}&role=${encodeURIComponent(String(app.roleTitle ?? ""))}&location=${encodeURIComponent(String(app.currentLocation ?? ""))}`}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-600 dark:text-brand-400 hover:underline">
                <ExternalLink className="size-4" /> Edit
              </a>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-hidden">
          {rightTab === "resume" && (
            <ResumeViewerFull path={app.resumePath ? String(app.resumePath) : null} />
          )}
          {rightTab === "offer" && (
            <ResumeViewerFull path={(app as any).offerLetterPath ? String((app as any).offerLetterPath) : null} />
          )}
        </div>
      </div>

    </div>
  );
}

/* ── Page ──────────────────────────────────────────────────────────────────── */

const EXP_OPTIONS = [
  { label: "Any experience", value: "" },
  { label: "0 – 1 year", value: "0-1" },
  { label: "1 – 3 years", value: "1-3" },
  { label: "3 – 5 years", value: "3-5" },
  { label: "5 – 8 years", value: "5-8" },
  { label: "8+ years", value: "8+" },
];

const NOTICE_OPTIONS = [
  { label: "Any notice period", value: "" },
  { label: "Immediate", value: "immediate" },
  { label: "≤ 15 days", value: "15" },
  { label: "≤ 30 days", value: "30" },
  { label: "≤ 60 days", value: "60" },
  { label: "90+ days", value: "90+" },
];

function matchExp(raw: unknown, filter: string): boolean {
  if (!filter) return true;
  const s = String(raw ?? "").toLowerCase().replace(/[^0-9]/g, " ").trim();
  const n = parseInt(s);
  if (isNaN(n)) return false;
  if (filter === "0-1") return n < 1;
  if (filter === "1-3") return n >= 1 && n < 3;
  if (filter === "3-5") return n >= 3 && n < 5;
  if (filter === "5-8") return n >= 5 && n < 8;
  if (filter === "8+") return n >= 8;
  return true;
}

function matchNotice(raw: unknown, filter: string): boolean {
  if (!filter) return true;
  const s = String(raw ?? "").toLowerCase();
  if (filter === "immediate") return s.includes("immediate") || s.includes("0");
  const n = parseInt(s);
  if (isNaN(n)) return false;
  if (filter === "15") return n <= 15;
  if (filter === "30") return n <= 30;
  if (filter === "60") return n <= 60;
  if (filter === "90+") return n >= 90;
  return true;
}

function PageActivityLog({ entityType }: { entityType: string }) {
  const [logs, setLogs] = useState<AllLogEntry[]>([]);
  useEffect(() => {
    axios.get("/t2.0/authentificationUtilization/talent-logs")
      .then(r => {
        const all = (r.data as { data: AllLogEntry[] }).data ?? [];
        setLogs(all.filter(l => l.entityType === entityType));
      })
      .catch(() => {});
  }, [entityType]);

  if (!logs.length) return (
    <div className="bg-white dark:bg-ink-900 border border-ink-200 dark:border-white/10 px-6 py-10 flex items-center gap-2 text-sm text-ink-400">
      <Activity className="size-4" /> No activity recorded yet.
    </div>
  );

  return (
    <div className="bg-white dark:bg-ink-900 border border-ink-200 dark:border-white/10">
      {logs.map((l, i) => (
        <div key={l.id} className="flex gap-4 px-6 py-4 border-b border-ink-100 dark:border-white/[0.06] last:border-0">
          <div className="flex flex-col items-center pt-1.5 shrink-0">
            <span className="size-2 rounded-full bg-brand-500" />
            {i < logs.length - 1 && <span className="w-px flex-1 mt-1 bg-ink-200 dark:bg-white/[0.08]" />}
          </div>
          <div className="min-w-0 pb-2 flex-1">
            <p className="text-sm font-semibold text-ink-900 dark:text-white">{l.action}</p>
            {l.details && <p className="text-xs text-ink-500 mt-0.5">{l.details}</p>}
            <p className="text-xs text-ink-400 mt-1">{l.actor} · {new Date(l.createdAt).toLocaleString()}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function PageTabBar({ tabs, active, onChange }: { tabs: { key: string; label: string }[]; active: string; onChange: (k: string) => void }) {
  return (
    <div className="flex border-b border-ink-200 dark:border-white/[0.08]">
      {tabs.map(t => (
        <button key={t.key} onClick={() => onChange(t.key)}
          className={cn(
            "px-5 py-3 text-xs font-bold uppercase tracking-widest transition-colors",
            active === t.key
              ? "border-b-2 border-brand-500 text-ink-900 dark:text-white"
              : "text-ink-400 hover:text-ink-600 dark:hover:text-ink-200"
          )}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

const SOURCE_OPTIONS = [
  { label: "All sources", value: "" },
  { label: "LinkedIn", value: "LinkedIn" },
  { label: "Naukri", value: "Naukri" },
  { label: "Employee Referral", value: "Employee Referral" },
  { label: "Candidate Referral", value: "Candidate Referral" },
  { label: "Walk-in candidate", value: "Walk-in candidate" },
  { label: "Campus", value: "Campus" },
  { label: "Website", value: "Website" },
];

const ADD_SOURCE_OPTIONS = ["LinkedIn", "Naukri", "Employee Referral", "Candidate Referral", "Walk-in candidate", "Campus", "Website"];

type OpenRole = { id: number; title: string; department: string };

function FormInput({ label, value, onChange, placeholder, type = "text", required }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; type?: string; required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">
        {label}{required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder} required={required}
        className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
    </div>
  );
}

/* ── Bulk Upload Panel ─────────────────────────────────────────────────────── */

type BulkStatus = "queued" | "parsing" | "ready" | "submitting" | "done" | "error";
type BulkFields = {
  fullName: string; email: string; phone: string;
  totalExperience: string; relevantExperience: string; currentCompany: string; currentDesignation: string;
  currentCtc: string; expectedCtc: string; noticePeriod: string;
  currentLocation: string; preferredLocation: string; linkedinUrl: string; githubUrl: string;
};
type BulkItem = {
  id: string;
  file: File;
  status: BulkStatus;
  parseError?: string;
  submitError?: string;
  fields: BulkFields;
};

const EMPTY_FIELDS: BulkFields = {
  fullName: "", email: "", phone: "", totalExperience: "", relevantExperience: "",
  currentCompany: "", currentDesignation: "", currentCtc: "",
  expectedCtc: "", noticePeriod: "", currentLocation: "", preferredLocation: "", linkedinUrl: "", githubUrl: "",
};

function BulkUploadPanel({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const dropRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [items, setItems] = useState<BulkItem[]>([]);
  const [step, setStep] = useState<"drop" | "review">("drop");
  const [openRoles, setOpenRoles] = useState<OpenRole[]>([]);
  const [openRoleId, setOpenRoleId] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    axios.get("/t2.0/authentificationUtilization/open-roles")
      .then(r => setOpenRoles((r.data as { data: OpenRole[] }).data ?? []))
      .catch(() => {});
  }, []);

  const updateItem = useCallback((id: string, patch: Partial<BulkItem>) => {
    setItems(prev => prev.map(it => it.id === id ? { ...it, ...patch } : it));
  }, []);

  const updateField = useCallback((id: string, key: keyof BulkFields, val: string) => {
    setItems(prev => prev.map(it => it.id === id ? { ...it, fields: { ...it.fields, [key]: val } } : it));
  }, []);

  async function parseFile(item: BulkItem) {
    updateItem(item.id, { status: "parsing" });
    try {
      const fd = new FormData();
      fd.append("resume", item.file);
      const res = await axios.post(`${BASE}/parse-resume`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      const d = (res.data as { data: BulkFields }).data ?? {};
      updateItem(item.id, {
        status: "ready",
        fields: {
          fullName: d.fullName || "",
          email: d.email || "",
          phone: d.phone || "",
          totalExperience: d.totalExperience || "",
          relevantExperience: "",
          currentCompany: d.currentCompany || "",
          currentDesignation: d.currentDesignation || "",
          currentCtc: d.currentCtc || "",
          expectedCtc: d.expectedCtc || "",
          noticePeriod: d.noticePeriod || "",
          currentLocation: d.currentLocation || "",
          preferredLocation: "",
          linkedinUrl: d.linkedinUrl || "",
          githubUrl: "",
        },
      });
    } catch {
      updateItem(item.id, { status: "ready", parseError: "Could not auto-parse — fill fields manually" });
    }
  }

  function addFiles(files: FileList | File[]) {
    const newItems: BulkItem[] = Array.from(files)
      .filter(f => [".pdf", ".doc", ".docx"].some(ext => f.name.toLowerCase().endsWith(ext)))
      .map(f => ({ id: `${Date.now()}-${Math.random()}`, file: f, status: "queued" as BulkStatus, fields: { ...EMPTY_FIELDS } }));
    if (!newItems.length) { toast.error("Only PDF, DOC, or DOCX files accepted."); return; }
    setItems(prev => [...prev, ...newItems]);
    newItems.forEach(it => parseFile(it));
  }

  function goReview() {
    const title = openRoles.find(r => String(r.id) === openRoleId)?.title ?? roleTitle;
    if (!title) { toast.error("Select or enter a role before reviewing."); return; }
    if (items.length === 0) { toast.error("Add at least one resume."); return; }
    if (items.some(it => it.status === "parsing")) { toast("Still parsing — please wait."); return; }
    // Auto-expand first item with missing required fields
    const first = items.find(it => !it.fields.fullName || !it.fields.email);
    setExpanded(first?.id ?? items[0]?.id ?? null);
    setStep("review");
  }

  async function submitAll() {
    const title = openRoles.find(r => String(r.id) === openRoleId)?.title ?? roleTitle;
    // Validate required fields
    const invalid = items.filter(it => it.status !== "done" && (!it.fields.fullName.trim() || !it.fields.email.trim()));
    if (invalid.length) {
      setExpanded(invalid[0].id);
      toast.error(`${invalid.length} candidate${invalid.length !== 1 ? "s" : ""} missing name or email — please fill in.`);
      return;
    }
    setSubmitting(true);
    let done = 0, failed = 0;
    for (const it of items.filter(x => x.status !== "done")) {
      updateItem(it.id, { status: "submitting", submitError: undefined });
      try {
        const fd = new FormData();
        fd.append("resume", it.file);
        fd.append("roleTitle", title);
        if (openRoleId) fd.append("openRoleId", openRoleId);
        const f = it.fields;
        fd.append("fullName", f.fullName.trim());
        fd.append("email", f.email.trim());
        fd.append("phone", f.phone);
        if (f.totalExperience) fd.append("totalExperience", f.totalExperience);
        if (f.relevantExperience) fd.append("relevantExperience", f.relevantExperience);
        if (f.currentCompany) fd.append("currentCompany", f.currentCompany);
        if (f.currentDesignation) fd.append("currentDesignation", f.currentDesignation);
        if (f.currentCtc) fd.append("currentCtc", f.currentCtc);
        if (f.expectedCtc) fd.append("expectedCtc", f.expectedCtc);
        if (f.noticePeriod) fd.append("noticePeriod", f.noticePeriod);
        if (f.currentLocation) fd.append("currentLocation", f.currentLocation);
        if (f.preferredLocation) fd.append("preferredLocation", f.preferredLocation);
        if (f.linkedinUrl) fd.append("linkedinUrl", f.linkedinUrl);
        if (f.githubUrl) fd.append("githubUrl", f.githubUrl);
        await axios.post(`${BASE}/upload-applicant`, fd, { headers: { "Content-Type": "multipart/form-data" } });
        updateItem(it.id, { status: "done" });
        done++;
      } catch {
        updateItem(it.id, { status: "ready", submitError: "Submission failed — fix and retry" });
        failed++;
      }
    }
    setSubmitting(false);
    if (done) { toast.success(`${done} applicant${done !== 1 ? "s" : ""} added.`); onAdded(); }
    if (failed) toast.error(`${failed} failed — fix highlighted entries and submit again.`);
  }

  const parsingCount = items.filter(it => it.status === "parsing").length;
  const readyCount = items.filter(it => it.status === "ready").length;
  const doneCount = items.filter(it => it.status === "done").length;
  const missingCount = items.filter(it => it.status === "ready" && (!it.fields.fullName || !it.fields.email)).length;

  const inp = "w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2.5 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500";
  const inpErr = "w-full border border-rose-400 dark:border-rose-500 bg-rose-50 dark:bg-rose-500/10 text-ink-900 dark:text-white px-2.5 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-rose-500";

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 flex h-full w-full max-w-xl flex-col bg-ink-50 dark:bg-ink-900 shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="shrink-0 bg-ink-900 dark:bg-ink-950 px-6 py-5">
          <div className="flex items-start justify-between mb-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-brand-400 mb-1">Talent Acquisition</p>
              <h2 className="text-xl font-black text-white">Bulk Upload Resumes</h2>
            </div>
            <button onClick={onClose} className="text-white/40 hover:text-white transition-colors mt-1"><X className="size-5" /></button>
          </div>
          {/* Step indicator */}
          <div className="flex items-center gap-2 text-xs">
            <span className={cn("px-2.5 py-0.5 rounded-full font-bold", step === "drop" ? "bg-brand-600 text-white" : "bg-white/10 text-white/50")}>1 · Upload</span>
            <span className="text-white/20">→</span>
            <span className={cn("px-2.5 py-0.5 rounded-full font-bold", step === "review" ? "bg-brand-600 text-white" : "bg-white/10 text-white/50")}>2 · Review & Edit</span>
            <span className="text-white/20">→</span>
            <span className={cn("px-2.5 py-0.5 rounded-full font-bold", doneCount > 0 && doneCount === items.length ? "bg-emerald-600 text-white" : "bg-white/10 text-white/50")}>3 · Submit</span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">

          {/* ── STEP 1: Drop ── */}
          {step === "drop" && (
            <div className="p-6 space-y-5">
              {/* Role */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-widest text-ink-400">Role (applies to all)</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Open Role</label>
                    <NativeSelect value={openRoleId} onChange={e => {
                      setOpenRoleId(e.target.value);
                      const r = openRoles.find(o => String(o.id) === e.target.value);
                      if (r) setRoleTitle(r.title);
                    }} aria-label="Open Role">
                      <option value="">— select —</option>
                      {openRoles.map(r => <option key={r.id} value={String(r.id)}>{r.title}</option>)}
                    </NativeSelect>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Or type role title</label>
                    <input value={roleTitle} onChange={e => setRoleTitle(e.target.value)} placeholder="e.g. Frontend Developer"
                      className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
                  </div>
                </div>
              </div>

              {/* Drop zone */}
              <div
                onDragOver={e => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={e => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); }}
                onClick={() => dropRef.current?.click()}
                className={cn(
                  "border-2 border-dashed rounded-lg cursor-pointer transition-all px-8 py-10 flex flex-col items-center gap-3 select-none",
                  dragging ? "border-brand-500 bg-brand-50 dark:bg-brand-500/10" : "border-ink-200 dark:border-white/15 hover:border-ink-400 dark:hover:border-white/30 bg-white dark:bg-ink-800"
                )}>
                <input ref={dropRef} type="file" accept=".pdf,.doc,.docx" multiple className="hidden"
                  onChange={e => { if (e.target.files?.length) addFiles(e.target.files); e.target.value = ""; }} />
                <div className="size-12 rounded-full bg-brand-100 dark:bg-brand-500/20 flex items-center justify-center">
                  <Files className="size-5 text-brand-600 dark:text-brand-400" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-bold text-ink-900 dark:text-white">Drop multiple resumes here</p>
                  <p className="text-xs text-ink-400 mt-0.5">PDF, DOC, DOCX · up to 5 MB each</p>
                </div>
              </div>

              {/* Parsing list */}
              {items.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-widest text-ink-400">{items.length} file{items.length !== 1 ? "s" : ""}{parsingCount > 0 ? ` · parsing ${parsingCount}…` : readyCount > 0 ? ` · ${readyCount} ready` : ""}</p>
                  {items.map(it => (
                    <div key={it.id} className="flex items-center gap-3 bg-white dark:bg-ink-800 border border-ink-200 dark:border-white/10 rounded-lg px-4 py-3">
                      {it.status === "parsing" ? <Loader2 className="size-4 animate-spin text-brand-500 shrink-0" /> :
                       it.parseError ? <AlertCircle className="size-4 text-amber-500 shrink-0" /> :
                       <CheckCircle2 className="size-4 text-brand-500 shrink-0" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-ink-900 dark:text-white truncate">{it.file.name}</p>
                        {it.status === "parsing" && <p className="text-[10px] text-ink-400">Parsing…</p>}
                        {it.status === "ready" && !it.parseError && (
                          <p className="text-[10px] text-ink-500 truncate">
                            {it.fields.fullName || <span className="text-amber-600">Name missing</span>}
                            {it.fields.email ? ` · ${it.fields.email}` : <span className="text-amber-600"> · Email missing</span>}
                          </p>
                        )}
                        {it.parseError && <p className="text-[10px] text-amber-600">{it.parseError}</p>}
                      </div>
                      <button onClick={() => setItems(prev => prev.filter(x => x.id !== it.id))}
                        className="text-ink-300 dark:text-ink-600 hover:text-rose-500 transition-colors shrink-0">
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── STEP 2: Review & Edit ── */}
          {step === "review" && (
            <div className="p-6 space-y-3">
              {missingCount > 0 && (
                <div className="flex items-start gap-2 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg px-4 py-3">
                  <AlertCircle className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    <strong>{missingCount} candidate{missingCount !== 1 ? "s" : ""}</strong> missing required fields (highlighted in red). Fill them in before submitting.
                  </p>
                </div>
              )}

              {items.map((it, idx) => {
                const isOpen = expanded === it.id;
                const hasError = !it.fields.fullName.trim() || !it.fields.email.trim();
                return (
                  <div key={it.id}
                    className={cn("bg-white dark:bg-ink-800 border rounded-lg overflow-hidden",
                      it.status === "done" ? "border-emerald-200 dark:border-emerald-500/30" :
                      hasError ? "border-rose-300 dark:border-rose-500/40" :
                      "border-ink-200 dark:border-white/10")}>
                    {/* Card header — always visible */}
                    <button className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-ink-50 dark:hover:bg-white/[0.03] transition-colors"
                      onClick={() => setExpanded(isOpen ? null : it.id)}>
                      <span className="text-[10px] font-black text-ink-400 w-5 shrink-0">{idx + 1}</span>
                      {it.status === "done"
                        ? <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
                        : it.status === "submitting"
                        ? <Loader2 className="size-4 animate-spin text-brand-500 shrink-0" />
                        : hasError
                        ? <AlertCircle className="size-4 text-rose-500 shrink-0" />
                        : <CheckCircle2 className="size-4 text-brand-400 shrink-0" />}
                      <div className="min-w-0 flex-1">
                        <p className={cn("text-xs font-semibold truncate", it.fields.fullName ? "text-ink-900 dark:text-white" : "text-rose-500 italic")}>
                          {it.fields.fullName || "Name required"}
                        </p>
                        <p className={cn("text-[10px] truncate", it.fields.email ? "text-ink-500" : "text-rose-400 italic")}>
                          {it.fields.email || "Email required"}{it.fields.currentCompany ? ` · ${it.fields.currentCompany}` : ""}
                          {it.submitError ? ` · ⚠ ${it.submitError}` : ""}
                          {it.status === "done" ? " · ✓ Added" : ""}
                        </p>
                      </div>
                      <span className="text-ink-400 text-xs shrink-0">{isOpen ? "▲" : "▼"}</span>
                    </button>

                    {/* Expandable fields */}
                    {isOpen && it.status !== "done" && (
                      <div className="border-t border-ink-100 dark:border-white/[0.06] px-4 py-4 space-y-3">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400">{it.file.name}</p>
                        {it.parseError && (
                          <p className="text-[10px] text-amber-600 dark:text-amber-400">{it.parseError}</p>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Full Name <span className="text-rose-500">*</span></label>
                            <input value={it.fields.fullName} onChange={e => updateField(it.id, "fullName", e.target.value)}
                              placeholder="Full Name" className={!it.fields.fullName.trim() ? inpErr : inp} />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Email <span className="text-rose-500">*</span></label>
                            <input type="email" value={it.fields.email} onChange={e => updateField(it.id, "email", e.target.value)}
                              placeholder="email@example.com" className={!it.fields.email.trim() ? inpErr : inp} />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Phone</label>
                            <input value={it.fields.phone} onChange={e => updateField(it.id, "phone", e.target.value)}
                              placeholder="Phone number" className={inp} />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Total Exp (yrs)</label>
                            <input value={it.fields.totalExperience} onChange={e => updateField(it.id, "totalExperience", e.target.value)}
                              placeholder="e.g. 4" className={inp} />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Relevant Exp (yrs)</label>
                            <input value={it.fields.relevantExperience} onChange={e => updateField(it.id, "relevantExperience", e.target.value)}
                              placeholder="e.g. 2" className={inp} />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Current Company</label>
                            <input value={it.fields.currentCompany} onChange={e => updateField(it.id, "currentCompany", e.target.value)}
                              placeholder="Company" className={inp} />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Designation</label>
                            <input value={it.fields.currentDesignation} onChange={e => updateField(it.id, "currentDesignation", e.target.value)}
                              placeholder="Current title" className={inp} />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Current CTC</label>
                            <input value={it.fields.currentCtc} onChange={e => updateField(it.id, "currentCtc", e.target.value)}
                              placeholder="e.g. 8 LPA" className={inp} />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Expected CTC</label>
                            <input value={it.fields.expectedCtc} onChange={e => updateField(it.id, "expectedCtc", e.target.value)}
                              placeholder="e.g. 12 LPA" className={inp} />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Notice Period (days)</label>
                            <input value={it.fields.noticePeriod} onChange={e => updateField(it.id, "noticePeriod", e.target.value)}
                              placeholder="e.g. 30" className={inp} />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Location</label>
                            <input value={it.fields.currentLocation} onChange={e => updateField(it.id, "currentLocation", e.target.value)}
                              placeholder="City" className={inp} />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Preferred Location</label>
                            <input value={it.fields.preferredLocation} onChange={e => updateField(it.id, "preferredLocation", e.target.value)}
                              placeholder="City" className={inp} />
                          </div>
                          <div className="col-span-2 flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">LinkedIn URL</label>
                            <input value={it.fields.linkedinUrl} onChange={e => updateField(it.id, "linkedinUrl", e.target.value)}
                              placeholder="https://linkedin.com/in/..." className={inp} />
                          </div>
                          <div className="col-span-2 flex flex-col gap-1">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Other URL</label>
                            <input value={it.fields.githubUrl} onChange={e => updateField(it.id, "githubUrl", e.target.value)}
                              placeholder="https://..." className={inp} />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-ink-200 dark:border-white/[0.08] bg-white dark:bg-ink-800 px-6 py-4 flex items-center gap-3">
          {step === "drop" ? (
            <>
              <button onClick={goReview} disabled={items.length === 0 || parsingCount > 0}
                className="inline-flex items-center gap-2 bg-brand-600 text-white text-sm font-bold px-5 py-2.5 rounded hover:bg-brand-700 transition-colors disabled:opacity-50">
                Review {items.length > 0 ? items.length : ""} Candidate{items.length !== 1 ? "s" : ""} →
              </button>
              <p className="text-xs text-ink-400">
                {parsingCount > 0 ? `Parsing ${parsingCount}…` : items.length > 0 ? `${readyCount} parsed` : "Drop files to start"}
              </p>
            </>
          ) : (
            <>
              <button onClick={submitAll} disabled={submitting || items.every(it => it.status === "done")}
                className="inline-flex items-center gap-2 bg-brand-600 text-white text-sm font-bold px-5 py-2.5 rounded hover:bg-brand-700 transition-colors disabled:opacity-50">
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                {submitting ? "Submitting…" : `Submit ${items.filter(it => it.status !== "done").length} Applicant${items.filter(it => it.status !== "done").length !== 1 ? "s" : ""}`}
              </button>
              <button onClick={() => setStep("drop")} disabled={submitting}
                className="text-sm font-semibold text-ink-500 hover:text-ink-900 dark:hover:text-white transition-colors disabled:opacity-40">
                ← Back
              </button>
              {missingCount > 0 && <p className="text-xs text-rose-500 ml-auto">{missingCount} incomplete</p>}
              {doneCount > 0 && !submitting && <p className="text-xs text-emerald-600 ml-auto">{doneCount} done</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function AddApplicantPanel({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formFileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [step, setStep] = useState<"upload" | "form">("upload");
  const [dragging, setDragging] = useState(false);

  const [openRoles, setOpenRoles] = useState<OpenRole[]>([]);
  const [openRoleId, setOpenRoleId] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [totalExperience, setTotalExperience] = useState("");
  const [currentCompany, setCurrentCompany] = useState("");
  const [currentDesignation, setCurrentDesignation] = useState("");
  const [noticePeriod, setNoticePeriod] = useState("");
  const [currentCtc, setCurrentCtc] = useState("");
  const [expectedCtc, setExpectedCtc] = useState("");
  const [currentLocation, setCurrentLocation] = useState("");
  const [preferredLocation, setPreferredLocation] = useState("");
  const [relevantExperience, setRelevantExperience] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [coverNote, setCoverNote] = useState("");
  const [isFresher, setIsFresher] = useState(false);
  const [source, setSource] = useState("LinkedIn");
  const [referralEmployeeId, setReferralEmployeeId] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    axios.get("/t2.0/authentificationUtilization/open-roles")
      .then(r => setOpenRoles((r.data as { data: OpenRole[] }).data ?? []))
      .catch(() => {});
  }, []);

  async function handleFile(f: File) {
    const ext = f.name.toLowerCase().split(".").pop() ?? "";
    if (!["pdf", "doc", "docx"].includes(ext)) {
      toast.error("Only PDF, DOC, or DOCX files are accepted.");
      return;
    }
    setFile(f);
    setParsing(true);
    setStep("form");
    try {
      const fd = new FormData();
      fd.append("resume", f);
      const res = await axios.post(`${BASE}/parse-resume`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      const payload = res.data as {
        success: boolean; parseWarning?: string;
        data: {
          fullName: string; email: string; phone: string; totalExperience: string;
          linkedinUrl: string; currentLocation: string; currentCompany: string;
          currentDesignation: string; currentCtc: string; expectedCtc: string; noticePeriod: string;
          relevantExperience?: string; preferredLocation?: string; githubUrl?: string;
        }
      };
      const d = payload.data;
      if (d.fullName) setFullName(d.fullName);
      if (d.email) setEmail(d.email);
      if (d.phone) setPhone(d.phone);
      if (d.totalExperience) setTotalExperience(d.totalExperience);
      if (d.currentLocation) setCurrentLocation(d.currentLocation);
      if (d.linkedinUrl) setLinkedinUrl(d.linkedinUrl);
      if (d.currentCompany) setCurrentCompany(d.currentCompany);
      if (d.currentDesignation) setCurrentDesignation(d.currentDesignation);
      if (d.currentCtc) setCurrentCtc(d.currentCtc);
      if (d.expectedCtc) setExpectedCtc(d.expectedCtc);
      if (d.noticePeriod) setNoticePeriod(d.noticePeriod);
      if (d.relevantExperience) setRelevantExperience(d.relevantExperience);
      if (d.preferredLocation) setPreferredLocation(d.preferredLocation);
      if (d.githubUrl) setGithubUrl(d.githubUrl);

      const filled = [d.fullName, d.email, d.phone, d.totalExperience].filter(Boolean).length;
      if (payload.parseWarning || filled === 0) {
        toast(payload.parseWarning ?? "Could not auto-parse — fill in the fields manually.");
      } else {
        toast.success("Resume parsed — review and fill in any missing fields.");
      }
    } catch {
      toast("Could not auto-parse — fill in the fields manually.");
    } finally {
      setParsing(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) { toast.error("Full name is required."); return; }
    if (!email.trim()) { toast.error("Email is required."); return; }
    if (!phone.trim()) { toast.error("Phone number is required."); return; }
    if (!isFresher) {
      if (!currentCompany.trim()) { toast.error("Current company is required."); return; }
      if (!currentDesignation.trim()) { toast.error("Designation is required."); return; }
      if (!totalExperience.trim()) { toast.error("Total experience is required."); return; }
      if (!currentCtc.trim()) { toast.error("Current CTC is required."); return; }
      if (!noticePeriod.trim()) { toast.error("Notice period is required."); return; }
    }
    if (!expectedCtc.trim()) { toast.error("Expected CTC is required."); return; }
    if (!linkedinUrl.trim()) { toast.error("LinkedIn URL is required."); return; }
    const title = openRoles.find(r => String(r.id) === openRoleId)?.title ?? roleTitle;
    if (!title) { toast.error("Please select an open role."); return; }
    if (source === "Employee Referral" && !referralEmployeeId.trim()) { toast.error("Please enter the referring employee's ID."); return; }
    setSubmitting(true);
    try {
      const fd = new FormData();
      if (file) fd.append("resume", file);
      fd.append("fullName", fullName);
      fd.append("email", email);
      fd.append("phone", phone);
      fd.append("totalExperience", totalExperience);
      fd.append("currentCompany", currentCompany);
      fd.append("currentDesignation", currentDesignation);
      fd.append("noticePeriod", noticePeriod);
      fd.append("currentCtc", currentCtc);
      fd.append("expectedCtc", expectedCtc);
      fd.append("currentLocation", currentLocation);
      if (preferredLocation) fd.append("preferredLocation", preferredLocation);
      if (relevantExperience) fd.append("relevantExperience", relevantExperience);
      fd.append("linkedinUrl", linkedinUrl);
      if (githubUrl) fd.append("githubUrl", githubUrl);
      if (coverNote.trim()) fd.append("coverNote", coverNote.trim());
      fd.append("source", source);
      if (source === "Employee Referral" && referralEmployeeId.trim()) fd.append("referralEmployeeId", referralEmployeeId.trim());
      fd.append("internalNotes", internalNotes);
      fd.append("roleTitle", title);
      if (openRoleId) fd.append("openRoleId", openRoleId);
      await axios.post(`${BASE}/upload-applicant`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success(`${fullName} added to ATS.`);
      onAdded();
      onClose();
    } catch {
      toast.error("Failed to add applicant.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-ink-50 dark:bg-ink-900 shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="shrink-0 bg-ink-900 dark:bg-ink-950 px-6 py-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand-400 mb-1">Talent Acquisition</p>
            <h2 className="text-xl font-black text-white">Add Applicant</h2>
          </div>
          <button onClick={onClose} className="text-white/40 hover:text-white transition-colors">
            <X className="size-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {step === "upload" && (
            <div className="p-6 space-y-4">
              <p className="text-sm text-ink-500 dark:text-ink-400">Upload a resume to auto-fill the form (PDF, DOC, or DOCX), or skip to fill manually.</p>
              <div
                onDragOver={e => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={e => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  "border-2 border-dashed rounded-lg cursor-pointer transition-all px-8 py-12 flex flex-col items-center gap-4 select-none",
                  dragging
                    ? "border-brand-500 bg-brand-50 dark:bg-brand-500/10"
                    : "border-ink-200 dark:border-white/15 hover:border-ink-400 dark:hover:border-white/30 bg-white dark:bg-ink-800"
                )}>
                <input ref={fileInputRef} type="file" accept=".pdf,.doc,.docx" className="hidden"
                  onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
                <div className="size-12 rounded-full bg-brand-100 dark:bg-brand-500/20 flex items-center justify-center">
                  <Upload className="size-5 text-brand-600 dark:text-brand-400" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-bold text-ink-900 dark:text-white">Drop resume here</p>
                  <p className="text-xs text-ink-400 mt-0.5">PDF, DOC, or DOCX · up to 5 MB · PDF auto-parses fields</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="flex-1 h-px bg-ink-200 dark:bg-white/10" />
                <span className="text-xs text-ink-400">or</span>
                <span className="flex-1 h-px bg-ink-200 dark:bg-white/10" />
              </div>
              <button onClick={() => setStep("form")}
                className="w-full py-2.5 text-sm font-bold border border-ink-200 dark:border-white/15 text-ink-700 dark:text-ink-200 rounded hover:bg-ink-100 dark:hover:bg-white/5 transition-colors">
                Fill form manually
              </button>
            </div>
          )}

          {step === "form" && (
            <form onSubmit={submit} id="add-applicant-form" className="p-6 space-y-6">
              {/* File indicator */}
              {file && (
                <div className="flex items-center gap-3 bg-white dark:bg-ink-800 border border-ink-200 dark:border-white/10 px-4 py-3 rounded-lg">
                  <FileText className="size-4 text-rose-500 shrink-0" />
                  <p className="text-sm font-medium text-ink-700 dark:text-ink-200 flex-1 truncate">{file.name}</p>
                  {parsing
                    ? <Loader2 className="size-4 text-brand-500 animate-spin shrink-0" />
                    : <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">✓ Parsed</span>}
                </div>
              )}

              {/* Role */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-widest text-ink-400 border-b border-ink-100 dark:border-white/[0.06] pb-2">Role</p>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Open Role *</label>
                  <NativeSelect value={openRoleId} onChange={e => {
                    setOpenRoleId(e.target.value);
                    const r = openRoles.find(o => String(o.id) === e.target.value);
                    if (r) setRoleTitle(r.title);
                  }} aria-label="Open Role">
                    <option value="">— select —</option>
                    {openRoles.map(r => <option key={r.id} value={String(r.id)}>{r.title}</option>)}
                  </NativeSelect>
                </div>
              </div>

              {/* Resume upload (if not yet uploaded) */}
              {!file && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-widest text-ink-400 border-b border-ink-100 dark:border-white/[0.06] pb-2">Resume</p>
                  <div
                    onDragOver={e => { e.preventDefault(); setDragging(true); }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={e => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
                    onClick={() => formFileInputRef.current?.click()}
                    className={cn(
                      "border-2 border-dashed rounded-lg cursor-pointer transition-all px-6 py-6 flex items-center gap-4 select-none",
                      dragging ? "border-brand-500 bg-brand-50 dark:bg-brand-500/10" : "border-ink-200 dark:border-white/15 hover:border-ink-400 dark:hover:border-white/30 bg-white dark:bg-ink-800"
                    )}>
                    <input ref={formFileInputRef} type="file" accept=".pdf,.doc,.docx" className="hidden"
                      onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }} />
                    <Upload className="size-5 text-brand-500 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-ink-700 dark:text-ink-200">Drop resume to auto-fill</p>
                      <p className="text-xs text-ink-400">PDF, DOC, or DOCX · up to 5 MB</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Candidate */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-widest text-ink-400 border-b border-ink-100 dark:border-white/[0.06] pb-2">Candidate</p>
                {/* Fresher toggle */}
                <label className="flex items-center gap-2 cursor-pointer w-fit">
                  <input type="checkbox" checked={isFresher} onChange={e => { setIsFresher(e.target.checked); if (e.target.checked) { setCurrentCompany(""); setCurrentDesignation(""); setTotalExperience(""); setCurrentCtc(""); setNoticePeriod(""); } }}
                    className="size-4 rounded border-ink-300 accent-brand-600" />
                  <span className="text-sm text-ink-600 dark:text-ink-300">I'm a fresher</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <FormInput label="Full Name" value={fullName} onChange={setFullName} required />
                  <FormInput label="Email" value={email} onChange={setEmail} type="email" required />
                  <FormInput label="Phone" value={phone} onChange={setPhone} required />
                  {!isFresher && <>
                    <FormInput label="Current Company" value={currentCompany} onChange={setCurrentCompany} required />
                    <FormInput label="Designation" value={currentDesignation} onChange={setCurrentDesignation} required />
                    <FormInput label="Total Experience" value={totalExperience} onChange={setTotalExperience} required />
                    <FormInput label="Current CTC" value={currentCtc} onChange={setCurrentCtc} required />
                    <FormInput label="Notice Period (days)" value={noticePeriod} onChange={setNoticePeriod} required />
                  </>}
                  <FormInput label="Expected CTC" value={expectedCtc} onChange={setExpectedCtc} required />
                  <FormInput label="Location" value={currentLocation} onChange={setCurrentLocation} />
                  <FormInput label="Preferred Location" value={preferredLocation} onChange={setPreferredLocation} />
                  <FormInput label="Relevant Experience" value={relevantExperience} onChange={setRelevantExperience} placeholder={isFresher ? "e.g. 6-month internship, college projects" : undefined} />
                </div>
                <FormInput label="LinkedIn URL" value={linkedinUrl} onChange={setLinkedinUrl} required />
                <FormInput label="Other URL" value={githubUrl} onChange={setGithubUrl} />
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Cover Note</label>
                  <textarea value={coverNote} onChange={e => setCoverNote(e.target.value)} rows={3}
                    placeholder="Why are you a great fit for this role?"
                    className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded resize-none focus:outline-none focus:ring-2 focus:ring-brand-500" />
                </div>
              </div>

              {/* ATS */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-widest text-ink-400 border-b border-ink-100 dark:border-white/[0.06] pb-2">ATS Info</p>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">
                    Source Platform <span className="text-rose-500">*</span>
                  </label>
                  <NativeSelect value={source} onChange={e => { setSource(e.target.value); setReferralEmployeeId(""); }} aria-label="Source Platform">
                    {ADD_SOURCE_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                  </NativeSelect>
                </div>
                {source === "Employee Referral" && (
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">
                      Employee ID <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={referralEmployeeId}
                      onChange={e => setReferralEmployeeId(e.target.value)}
                      placeholder="e.g. EMP-1042"
                      className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>
                )}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Internal Notes</label>
                  <textarea value={internalNotes} onChange={e => setInternalNotes(e.target.value)} rows={3}
                    placeholder="Referred by Priya, strong fintech background…"
                    className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded resize-none focus:outline-none focus:ring-2 focus:ring-brand-500" />
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        {step === "form" && (
          <div className="shrink-0 border-t border-ink-200 dark:border-white/[0.08] bg-white dark:bg-ink-800 px-6 py-4 flex items-center gap-3">
            <button type="submit" form="add-applicant-form" disabled={submitting || parsing}
              className="inline-flex items-center gap-2 bg-brand-600 text-white text-sm font-bold px-5 py-2.5 rounded hover:bg-brand-700 transition-colors disabled:opacity-50">
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
              {submitting ? "Adding…" : "Add"}
            </button>
            <button type="button" onClick={() => setStep("upload")}
              className="text-sm font-semibold text-ink-500 hover:text-ink-900 dark:hover:text-white transition-colors">
              ← Back
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function InterviewTracker() {
  const [apps, setApps] = useState<App[]>([]);
  const [selected, setSelected] = useState<App | null>(null);
  const [filterStatus, setFilterStatus] = useState("");
  const [filterExp, setFilterExp] = useState("");
  const [filterNotice, setFilterNotice] = useState("");
  const [filterRole, setFilterRole] = useState("");
  const [filterSource, setFilterSource] = useState("");
  const [pageView, setPageView] = useState("applications");
  const [addingApplicant, setAddingApplicant] = useState(false);
  const [bulkUploading, setBulkUploading] = useState(false);

  async function load() {
    try {
      const res = await axios.get(BASE);
      setApps((res.data as { data: App[] }).data ?? []);
    } catch { toast.error("Could not load applications."); }
  }

  useEffect(() => { load(); }, []);

  async function handleMove(id: number, stage: string) {
    try {
      await axios.patch(`${BASE}/${id}/interview-stage`, { stage });
      toast.success(`Moved to ${stageFor(stage).label}`);
      setApps(prev => prev.map(a => Number(a.id) === id ? { ...a, interviewStage: stage } : a));
      setSelected(prev => prev && Number(prev.id) === id ? { ...prev, interviewStage: stage } : prev);
    } catch { toast.error("Failed to update status."); }
  }

  const roles = useMemo(() => {
    const seen = new Set<string>();
    apps.forEach(a => { const r = String(a.roleTitle ?? ""); if (r) seen.add(r); });
    return [...seen].sort();
  }, [apps]);

  const filtered = useMemo(() => apps.filter(a => {
    if (filterStatus && String(a.interviewStage ?? a.status ?? "applied") !== filterStatus) return false;
    if (filterRole && a.roleTitle !== filterRole) return false;
    if (!matchExp(a.totalExperience, filterExp)) return false;
    if (!matchNotice(a.noticePeriod, filterNotice)) return false;
    if (filterSource && a.source !== filterSource) return false;
    return true;
  }), [apps, filterStatus, filterRole, filterExp, filterNotice, filterSource]);

  const rows = useMemo(() => filtered.map(toRow), [filtered]);

  const hasFilter = filterStatus || filterExp || filterNotice || filterRole || filterSource;

  function resetFilters() {
    setFilterStatus(""); setFilterExp(""); setFilterNotice(""); setFilterRole(""); setFilterSource("");
  }

  async function handleImport(parsed: Record<string, string>[]) {
    const statusMap: Record<string, string> = {
      new: "NEW", screening: "SCREENING", shortlisted: "SHORTLISTED",
      rejected: "REJECTED", hired: "HIRED",
    };
    function resolveStatus(raw: string): string {
      const key = raw.trim().toLowerCase().replace(/\s+/g, "");
      return statusMap[key] ?? raw.trim().toUpperCase();
    }
    function rowId(r: Record<string, string>) {
      return (r["ID"] ?? r["id"] ?? r["Id"] ?? "").trim();
    }

    // CSV label → { appKey (matches toRow output), patchKey (backend field name) }
    const COL_MAP: { csv: string; appKey: keyof App; patchKey: string }[] = [
      { csv: "Candidate",      appKey: "fullName",          patchKey: "fullName" },
      { csv: "Role",           appKey: "roleTitle",         patchKey: "roleTitle" },
      { csv: "Current Company",appKey: "currentCompany",    patchKey: "currentCompany" },
      { csv: "Experience",     appKey: "totalExperience",   patchKey: "totalExperience" },
      { csv: "Notice Period",  appKey: "noticePeriod",      patchKey: "noticePeriod" },
    ];

    const updates: { id: string; patch: Record<string, string>; appChanges: Record<string, string> }[] = [];

    for (const r of parsed) {
      const id = rowId(r);
      if (!id) continue;
      const app = apps.find(a => String(a.id) === id);
      if (!app) continue;

      const patch: Record<string, string> = {};
      const appChanges: Record<string, string> = {};

      // Check each editable column for changes
      for (const { csv, appKey, patchKey } of COL_MAP) {
        const csvVal = (r[csv] ?? "").trim();
        const appVal = String(app[appKey] ?? "—").replace(/^—$/, "");
        if (csvVal && csvVal !== appVal) {
          patch[patchKey] = csvVal;
          appChanges[appKey as string] = csvVal;
        }
      }

      // Status — special case: needs label→value mapping
      const rawStatus = (r["Status"] ?? "").trim();
      if (rawStatus) {
        const mapped = resolveStatus(rawStatus);
        if (mapped !== String(app.status)) {
          patch["status"] = mapped;
          appChanges["status"] = mapped;
        }
      }

      if (Object.keys(patch).length) updates.push({ id, patch, appChanges });
    }

    if (!updates.length) { toast("No changes detected in the imported CSV."); return; }

    for (const { id, patch } of updates) {
      await axios.patch(`${BASE}/${id}`, patch);
    }

    setApps(prev => prev.map(a => {
      const u = updates.find(x => x.id === String(a.id));
      if (!u) return a;
      return { ...a, ...u.appChanges };
    }));

    toast.success(`${updates.length} applicant${updates.length !== 1 ? "s" : ""} updated.`);
  }

  const stats = [
    { label: "Total Applications", value: String(apps.length), icon: Users },
    { label: "Applied", value: String(apps.filter(a => a.interviewStage === "applied").length), icon: CalendarDays },
    { label: "In Interviews", value: String(apps.filter(a => ["l1","l2","l3"].includes(String(a.interviewStage))).length), icon: Clock },
    { label: "At Offer", value: String(apps.filter(a => a.interviewStage === "offer").length), icon: Ticket },
  ];

  // ── Detail page (replaces list view when applicant selected) ──
  if (selected) {
    return (
      <div className="-mx-6 -mt-6 flex flex-col overflow-hidden" style={{ height: "calc(100vh - 56px)" }}>
        <AppDetailPage
          app={selected}
          onBack={() => setSelected(null)}
          onMove={handleMove}
          onScheduled={(id) => {
            setApps(prev => prev.map(a => Number(a.id) === id ? { ...a, interviewStage: "screened" } : a));
            setSelected(prev => prev && Number(prev.id) === id ? { ...prev, interviewStage: "screened" } : prev);
          }}
          onUpdated={(updated) => {
            setApps(prev => prev.map(a => Number(a.id) === Number(updated.id) ? updated : a));
            setSelected(updated);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <PageHeader
          eyebrow="Talent Acquisition"
          title="Applicants"
          description="All candidate applications from the careers page. Click any row to review."
        />
        <div className="shrink-0 flex items-center gap-2 mt-1">
          <button
            onClick={() => setAddingApplicant(true)}
            className="inline-flex items-center gap-2 bg-brand-600 text-white text-sm font-bold px-4 py-2.5 rounded hover:bg-brand-700 transition-colors">
            <UserPlus className="size-4" />
            Add Applicant
          </button>
        </div>
      </div>
      <StatGrid stats={stats} />

      {/* ── Page-level tabs ── */}
      <PageTabBar
        tabs={[{ key: "applications", label: "Applications" }, { key: "activity", label: "Activity Log" }]}
        active={pageView}
        onChange={v => { setPageView(v); setSelected(null); }}
      />

      {/* ── Applications view ── */}
      {pageView === "applications" && (
        <>
          {/* Filters card */}
          <div className="border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-900 px-5 py-4">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold uppercase tracking-widest text-ink-500 dark:text-ink-400">Filters</span>
              {hasFilter && (
                <button onClick={resetFilters}
                  className="text-xs font-semibold uppercase tracking-widest text-brand-600 dark:text-brand-400 hover:opacity-80 transition-opacity">
                  Reset
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-5">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Status</label>
                <NativeSelect value={filterStatus} onChange={e => setFilterStatus(e.target.value)} aria-label="Status">
                  <option value="">All statuses</option>
                  {STAGES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Role</label>
                <NativeSelect value={filterRole} onChange={e => setFilterRole(e.target.value)} aria-label="Role">
                  <option value="">All roles</option>
                  {roles.map(r => <option key={r} value={r}>{r}</option>)}
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Experience</label>
                <NativeSelect value={filterExp} onChange={e => setFilterExp(e.target.value)} aria-label="Experience">
                  {EXP_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Notice Period (days)</label>
                <NativeSelect value={filterNotice} onChange={e => setFilterNotice(e.target.value)} aria-label="Notice Period (days)">
                  {NOTICE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Source</label>
                <NativeSelect value={filterSource} onChange={e => setFilterSource(e.target.value)} aria-label="Source">
                  {SOURCE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </NativeSelect>
              </div>
            </div>
            {hasFilter && (
              <p className="mt-3 text-xs text-ink-400 tabular-nums">{filtered.length} of {apps.length} candidates</p>
            )}
          </div>

          <DataTable
            title="Applications"
            columns={COLUMNS}
            rows={rows}
            tabsOn="status"
            onRowClick={r => setSelected(apps.find(a => String(a.id) === String(r.id)) ?? null)}
            exportExtras={[
              { key: "id", label: "ID" },
              { key: "resumeUrl", label: "Resume URL" },
              { key: "jdUrl", label: "JD URL" },
            ]}
            onImport={handleImport}
            searchExtras={["internalNotes"]}
          />
        </>
      )}

      {/* ── Activity Log view ── */}
      {pageView === "activity" && (
        <PageActivityLog entityType="APPLICATION" />
      )}

      {addingApplicant && (
        <AddApplicantPanel
          onClose={() => setAddingApplicant(false)}
          onAdded={() => { load(); setAddingApplicant(false); }}
        />
      )}
      {bulkUploading && (
        <BulkUploadPanel
          onClose={() => setBulkUploading(false)}
          onAdded={() => load()}
        />
      )}
    </div>
  );
}
