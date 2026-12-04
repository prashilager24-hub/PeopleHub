import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { COUNTRY_LIST, COUNTRIES_CITIES, SPECIAL_LOCATIONS, parseLocation, formatLocation } from "@/peoplehub/data/countryCity";
import { Plus, Activity, Briefcase, Users, Clock, User, FileText, Download, ExternalLink, ArrowLeft } from "lucide-react";
import { renderAsync } from "docx-preview";
import mammoth from "mammoth";

// Uploaded files (/uploads/...) are served by the backend through the same site (Vite proxy locally, nginx on the server)
const FILES_BASE = "";

function DocViewer({ fileUrl, height }: { fileUrl: string; height: number | string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const isDocx = fileUrl.toLowerCase().endsWith(".docx");

  useEffect(() => {
    setLoading(true);
    setFailed(false);
    setHtml(null);
    if (isDocx) {
      // containerRef must be in DOM before we can render into it
      // so we defer until after mount
      const timer = setTimeout(() => {
        fetch(fileUrl)
          .then(r => { if (!r.ok) throw new Error(); return r.arrayBuffer(); })
          .then(async buf => {
            const el = containerRef.current;
            if (!el) return;
            el.innerHTML = "";
            await renderAsync(buf, el, undefined, { className: "docx-preview-wrap", inWrapper: true });
            setLoading(false);
          })
          .catch(() => { setFailed(true); setLoading(false); });
      }, 0);
      return () => clearTimeout(timer);
    } else {
      fetch(fileUrl)
        .then(r => { if (!r.ok) throw new Error(); return r.arrayBuffer(); })
        .then(async buf => {
          const result = await mammoth.convertToHtml({ arrayBuffer: buf });
          setHtml(result.value);
          setLoading(false);
        })
        .catch(() => { setFailed(true); setLoading(false); });
    }
  }, [fileUrl]);

  const minH = typeof height === "number" ? height : 300;
  return (
    <div className="relative w-full" style={{ height }}>
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center gap-2 text-xs text-ink-400 bg-white dark:bg-ink-900">
          <FileText className="size-4 animate-pulse" /> Loading preview…
        </div>
      )}
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-ink-400" style={{ minHeight: minH }}>
          Preview unavailable — use Download.
        </div>
      )}
      {/* Always mount the docx container so containerRef is available */}
      {isDocx && <div ref={containerRef} className="w-full h-full overflow-auto bg-white" style={{ display: loading || failed ? "none" : undefined }} />}
      {!isDocx && html !== null && (
        <div className="w-full h-full overflow-auto bg-white p-4 prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: html }} />
      )}
    </div>
  );
}

function JdViewer({ jdPath, roleId, onUpdated, fullHeight }: { jdPath?: string | null; roleId?: number; onUpdated?: (newPath: string) => void; fullHeight?: boolean }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const fileUrl = jdPath ? (jdPath.startsWith("http") ? jdPath : `${FILES_BASE}${jdPath}`) : null;
  const isPdf = !!fileUrl && fileUrl.toLowerCase().includes(".pdf");
  const isDoc = !!fileUrl && !isPdf && (fileUrl.toLowerCase().endsWith(".doc") || fileUrl.toLowerCase().endsWith(".docx"));

  useEffect(() => {
    setBlobUrl(null);
    setFailed(false);
    if (!fileUrl || !isPdf) return;
    setLoading(true);
    fetch(fileUrl)
      .then(r => { if (!r.ok) throw new Error(); return r.blob(); })
      .then(blob => setBlobUrl(URL.createObjectURL(blob)))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [fileUrl]);

  async function handleReplace(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !roleId) return;
    e.target.value = "";
    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    if (![".pdf", ".doc", ".docx"].includes(ext)) {
      toast.error("Only PDF, DOC or DOCX files are accepted.");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("description", file);
      const res = await axios.put(`${BASE}/${roleId}`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      const newDesc = (res.data as { data: { description?: string } }).data?.description;
      if (newDesc) onUpdated?.(newDesc);
      toast.success("Job description updated.");
    } catch {
      toast.error("Failed to update JD. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  if (fullHeight) {
    return (
      <div className="relative w-full h-full">
        {/* Floating action bar */}
        <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
          {fileUrl && (
            <>
              <a href={fileUrl} download
                className="inline-flex items-center gap-1.5 bg-black/50 hover:bg-black/70 text-white text-xs font-bold px-3 py-1.5 rounded-full backdrop-blur-sm transition-colors">
                <Download className="size-3.5" /> Download
              </a>
              <a href={fileUrl} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-1.5 bg-black/50 hover:bg-black/70 text-white text-xs font-bold px-3 py-1.5 rounded-full backdrop-blur-sm transition-colors">
                <ExternalLink className="size-3" /> Open
              </a>
            </>
          )}
          {!!roleId && hasModuleAccess("hub_talent_open_roles", "update") && (
            <>
              <input ref={fileRef} type="file" accept=".doc,.docx" className="sr-only" onChange={handleReplace} />
              <button onClick={() => fileRef.current?.click()} disabled={uploading}
                className="inline-flex items-center gap-1.5 bg-black/50 hover:bg-black/70 text-white text-xs font-bold px-3 py-1.5 rounded-full backdrop-blur-sm transition-colors disabled:opacity-50">
                <FileText className="size-3.5" /> {uploading ? "Uploading…" : fileUrl ? "Replace" : "Upload JD"}
              </button>
            </>
          )}
        </div>
        {fileUrl && isPdf && loading && (
          <div className="flex h-full items-center justify-center gap-2 text-xs text-ink-400">
            <FileText className="size-4 animate-pulse" /> Loading…
          </div>
        )}
        {fileUrl && isPdf && !loading && blobUrl && (
          <object data={`${blobUrl}#toolbar=0&navpanes=0&view=FitH`} type="application/pdf" className="w-full h-full block">
            <p className="p-4 text-sm text-ink-500">Cannot preview — <a href={blobUrl} target="_blank" rel="noreferrer" className="underline text-brand-600">open file</a></p>
          </object>
        )}
        {fileUrl && isPdf && !loading && failed && (
          <div className="flex h-full items-center justify-center text-xs text-ink-400">Preview unavailable — use Download or Open.</div>
        )}
        {fileUrl && isDoc && <DocViewer fileUrl={fileUrl} height="100%" />}
        {!fileUrl && (
          <div className="flex h-full items-center justify-center text-xs text-ink-400">No JD attached.</div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {fileUrl && (
          <>
            <a href={fileUrl} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1.5 border border-ink-200 dark:border-white/15 px-3 py-1.5 text-xs font-bold text-ink-700 dark:text-ink-200 hover:bg-ink-50 dark:hover:bg-white/5 transition-colors">
              <Download className="size-3.5" /> Download
            </a>
            <a href={fileUrl} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline">
              <ExternalLink className="size-3" /> Open
            </a>
          </>
        )}
        {!!roleId && hasModuleAccess("hub_talent_open_roles", "update") && (
          <>
            <input ref={fileRef} type="file" accept=".doc,.docx" className="sr-only" onChange={handleReplace} />
            <button onClick={() => fileRef.current?.click()} disabled={uploading}
              className="inline-flex items-center gap-1.5 border border-dashed border-ink-300 dark:border-white/20 px-3 py-1.5 text-xs font-bold text-ink-500 dark:text-ink-400 hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-colors disabled:opacity-50">
              <FileText className="size-3.5" /> {uploading ? "Uploading…" : fileUrl ? "Replace JD" : "Upload JD"}
            </button>
          </>
        )}
      </div>
      {fileUrl && isPdf && loading && (
        <div className="flex items-center gap-2 py-4 text-xs text-ink-400">
          <FileText className="size-4 animate-pulse" /> Loading preview…
        </div>
      )}
      {fileUrl && isPdf && !loading && blobUrl && (
        <object data={blobUrl} type="application/pdf" className="w-full border border-ink-200 dark:border-white/10 rounded" style={{ height: 500 }}>
          <p className="p-4 text-sm text-ink-500">Cannot preview — <a href={blobUrl} target="_blank" rel="noreferrer" className="underline text-brand-600">open file</a></p>
        </object>
      )}
      {fileUrl && isPdf && !loading && failed && (
        <p className="text-xs text-ink-400">Preview unavailable — use Download or Open above.</p>
      )}
      {fileUrl && isDoc && (
        <div className="border border-ink-200 dark:border-white/10 rounded overflow-hidden">
          <DocViewer fileUrl={fileUrl} height={500} />
        </div>
      )}
      {!fileUrl && !roleId && (
        <p className="text-xs text-ink-400">No JD attached.</p>
      )}
    </div>
  );
}

type AllLogEntry = { id: number; entityType: string; entityId: number; action: string; details: string | null; actor: string; createdAt: string };
import { Button, toast, cn } from "@/peoplehub/ui";
import { PageHeader, StatGrid } from "@/peoplehub/blocks/page";
import { DataTable } from "@/peoplehub/blocks/data-table";
import { FormDialog } from "@/peoplehub/blocks/form-dialog";
import { hasModuleAccess } from "@/lib/permissions";
import type { Column, Row, FormConfig } from "@/peoplehub/modules/types";

const ACCESS = "hub_talent_open_roles";

type UserOption = { id: number; name: string };
const _usersCache: Record<string, UserOption[]> = {};

function useUsers(primaryDept?: string): UserOption[] {
  const key = primaryDept ?? "__all__";
  const [users, setUsers] = useState<UserOption[]>(_usersCache[key] ?? []);
  useEffect(() => {
    if (_usersCache[key]) return;
    const url = primaryDept ? `/api/users?primaryDepartment=${encodeURIComponent(primaryDept)}` : "/api/users";
    axios.get(url).then(r => {
      const raw = (r.data as any)?.response ?? (r.data as any)?.data ?? r.data ?? [];
      const list: UserOption[] = (Array.isArray(raw) ? raw : []).map((u: any) => ({ id: u.UserID ?? u.id, name: u.Name ?? u.name }));
      _usersCache[key] = list;
      setUsers(list);
    }).catch(() => {});
  }, [key]);
  return users;
}

function UserSelect({ label, value, onChange, primaryDept }: { label: string; value: string; onChange: (v: string) => void; primaryDept?: string }) {
  const users = useUsers(primaryDept);
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { setQuery(value); }, [value]);

  useEffect(() => {
    function h(e: MouseEvent) { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const filtered = users.filter(u => u.name.toLowerCase().includes(query.toLowerCase()));

  function pick(name: string) { onChange(name); setQuery(name); setOpen(false); }

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">{label}</label>
      <div ref={ref} className="relative">
        <div className="flex items-center border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 rounded focus-within:ring-2 focus-within:ring-brand-500">
          <input type="text" value={query} placeholder="Search…" autoComplete="off"
            className="flex-1 bg-transparent px-3 py-2 text-sm text-ink-900 dark:text-white placeholder:text-ink-400 focus:outline-none"
            onChange={e => { setQuery(e.target.value); onChange(""); setOpen(true); }}
            onFocus={() => setOpen(true)} />
          <svg className={cn("size-4 mr-2 text-ink-400 shrink-0 transition-transform", open && "rotate-180")} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
        </div>
        {open && (
          <div className="absolute z-50 mt-1 w-full max-h-48 overflow-y-auto border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-800 shadow-lg rounded">
            {filtered.length === 0 ? (
              <p className="px-3 py-2 text-xs text-ink-400">No matches</p>
            ) : filtered.map(u => (
              <button key={u.id} type="button" onMouseDown={() => pick(u.name)}
                className={cn("w-full text-left px-3 py-2 text-sm transition-colors", u.name === value ? "bg-brand-50 dark:bg-brand-500/20 text-brand-700 dark:text-brand-300 font-semibold" : "text-ink-900 dark:text-white hover:bg-ink-50 dark:hover:bg-white/5")}>
                {u.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

type LogEntry = { id: number; action: string; details: string | null; actor: string; createdAt: string };
type RoleData = Record<string, unknown>;

const STATUS_PILL: Record<string, string> = {
  OPEN:    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  ON_HOLD: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  CLOSED:  "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
  REVOKED: "bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300",
};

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

function LogTimeline({ logs }: { logs: LogEntry[] }) {
  if (!logs.length) return (
    <div className="flex items-center gap-2 py-6 text-xs text-ink-400">
      <Activity className="size-3.5" /> No activity yet
    </div>
  );
  return (
    <div>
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

const ROLE_DRAWER_TABS = [
  { key: "details", label: "Details" },
  { key: "edit", label: "Edit" },
];

function PageActivityLog() {
  const [logs, setLogs] = useState<AllLogEntry[]>([]);
  useEffect(() => {
    axios.get("/t2.0/authentificationUtilization/talent-logs")
      .then(r => {
        const all = (r.data as { data: AllLogEntry[] }).data ?? [];
        setLogs(all.filter(l => l.entityType === "OPEN_ROLE"));
      })
      .catch(() => {});
  }, []);

  if (!logs.length) return (
    <div className="bg-white dark:bg-ink-900 border border-ink-200 dark:border-white/10 px-6 py-10 flex items-center gap-2 text-sm text-ink-400">
      <Activity className="size-4" /> No role activity recorded yet.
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

const STATUS_OPTIONS = [
  { value: "OPEN",    label: "Open",    ring: "ring-emerald-400" },
  { value: "ON_HOLD", label: "On Hold", ring: "ring-amber-400" },
  { value: "CLOSED",  label: "Closed",  ring: "ring-rose-400" },
  { value: "REVOKED", label: "Revoked", ring: "ring-purple-400" },
];

function RoleDetailPage({ roleData, onBack, onStatusChange, onJdUpdated, onRoleUpdated }: {
  roleData: RoleData;
  onBack: () => void;
  onStatusChange: (id: number, status: string) => Promise<void>;
  onJdUpdated?: (id: number, path: string) => void;
  onRoleUpdated?: (updated: RoleData) => void;
}) {
  const [tab, setTab] = useState("details");
  const [status, setStatus] = useState(String(roleData.status ?? "OPEN"));
  const [busy, setBusy] = useState("");
  const [editTitle, setEditTitle] = useState(String(roleData.title ?? ""));
  const [editDept, setEditDept] = useState(String(roleData.department ?? ""));
  const [deptOptions, setDeptOptions] = useState<string[]>([]);
  const _parsedLoc = parseLocation(String(roleData.location ?? ""));
  const [editCountry, setEditCountry] = useState(_parsedLoc.country);
  const [editCity, setEditCity] = useState(_parsedLoc.city);
  const [editCountryQuery, setEditCountryQuery] = useState(_parsedLoc.country);
  const [editCityQuery, setEditCityQuery] = useState(_parsedLoc.city);
  const [editCountryOpen, setEditCountryOpen] = useState(false);
  const [editCityOpen, setEditCityOpen] = useState(false);
  const editCountryRef = useRef<HTMLDivElement>(null);
  const editCityRef = useRef<HTMLDivElement>(null);
  function parseExp(val: string) {
    const range = val.match(/^(\d+)\s*[-–]\s*(\d+)/);
    if (range) return { min: range[1], max: range[2] };
    const plus = val.match(/^(\d+)\s*\+/);
    if (plus) return { min: plus[1], max: "" };
    return { min: "", max: "" };
  }
  const parsedExp = parseExp(String(roleData.experience ?? ""));
  const [editExpMin, setEditExpMin] = useState(parsedExp.min);
  const [editExpMax, setEditExpMax] = useState(parsedExp.max);
  const [editType, setEditType] = useState(String(roleData.employmentType ?? ""));
  const [editOpenings, setEditOpenings] = useState(String(roleData.openings ?? ""));
  const [editHm, setEditHm] = useState(String(roleData.hiringManager ?? ""));
  const [editRecruiter, setEditRecruiter] = useState(String((roleData as any).recruiter ?? ""));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const token = (() => { try { return JSON.parse(localStorage.getItem("authUserLD") ?? "{}").token ?? ""; } catch { return ""; } })();
    fetch("/t2.0/authentificationUtilization/dept-mgmt/names", { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (Array.isArray(d?.response)) setDeptOptions(d.response.map((x: any) => x.name as string).filter(Boolean).sort()); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (editCountryRef.current && !editCountryRef.current.contains(e.target as Node)) setEditCountryOpen(false);
      if (editCityRef.current && !editCityRef.current.contains(e.target as Node)) setEditCityOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    setTab("details");
    setStatus(String(roleData.status ?? "OPEN"));
    setEditTitle(String(roleData.title ?? ""));
    setEditDept(String(roleData.department ?? ""));
    const rploc = parseLocation(String(roleData.location ?? ""));
    setEditCountry(rploc.country); setEditCity(rploc.city);
    setEditCountryQuery(rploc.country); setEditCityQuery(rploc.city);
    const rp = parseExp(String(roleData.experience ?? ""));
    setEditExpMin(rp.min);
    setEditExpMax(rp.max);
    setEditType(String(roleData.employmentType ?? ""));
    setEditOpenings(String(roleData.openings ?? ""));
    setEditHm(String(roleData.hiringManager ?? ""));
    setEditRecruiter(String((roleData as any).recruiter ?? ""));
  }, [roleData.id]);

  async function saveEdit() {
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("title", editTitle);
      if (editDept) fd.append("department", editDept);
      fd.append("location", formatLocation(editCountry, editCity));
      const editExp = editExpMin ? (editExpMax ? `${editExpMin}-${editExpMax} years` : `${editExpMin}+ years`) : "";
      if (editExp) fd.append("experience", editExp);
      if (editType) fd.append("employmentType", editType);
      fd.append("openings", String(Number(editOpenings) || 1));
      if (editHm) fd.append("hiringManager", editHm);
      if (editRecruiter) fd.append("recruiter", editRecruiter);
      const res = await axios.put(`/t2.0/authentificationUtilization/open-roles/${roleData.id}`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      const updated = (res.data as { data: RoleData }).data;
      onRoleUpdated?.(updated);
      toast.success("Role updated.");
      setTab("details");
    } catch {
      toast.error("Failed to save changes.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(next: string) {
    if (busy || next === status) return;
    setBusy(next);
    await onStatusChange(Number(roleData.id), next);
    setStatus(next);
    setBusy("");
  }

  const jdPath = roleData.description ? String(roleData.description) : null;
  const DETAIL_TABS = ROLE_DRAWER_TABS.filter(t => t.key !== "edit" || hasModuleAccess(ACCESS, "update"));

  return (
    <div className="flex h-full">

      {/* ── LEFT COLUMN ── breadcrumb + header + tabs + content */}
      <div className="w-[550px] shrink-0 flex flex-col border-r border-ink-200 dark:border-white/[0.08] bg-white dark:bg-ink-900">

        {/* Breadcrumb / back bar */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-ink-200 dark:border-white/10 bg-ink-50 dark:bg-ink-900 shrink-0">
          <button onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-500 hover:text-ink-900 dark:hover:text-white transition-colors">
            <ArrowLeft className="size-4" /> Open Roles
          </button>
          <span className="text-ink-300 dark:text-white/20">/</span>
          <span className="text-xs font-bold text-ink-900 dark:text-white truncate">{String(roleData.title ?? "")}</span>
        </div>

        {/* Role identity header */}
        <div className="shrink-0 bg-ink-900 dark:bg-ink-950 px-5 py-3">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span className="text-xs font-bold tracking-widest text-white/40 uppercase shrink-0">{String(roleData.roleId ?? "")}</span>
              <span className="text-white/20">·</span>
              <h2 className="text-sm font-black text-white leading-tight truncate">{String(roleData.title ?? "")}</h2>
            </div>
            <p className="text-xs text-white/50">{String(roleData.department ?? "")} · {String(roleData.location ?? "")}</p>
            <div>
              <span className={cn("inline-flex items-center px-2.5 py-0.5 text-xs font-bold rounded-full", STATUS_PILL[status] ?? STATUS_PILL.OPEN)}>
                {status.replace("_", " ")}
              </span>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <TabBar tabs={DETAIL_TABS} active={tab} onChange={setTab} />

        {/* Tab content — scrollable */}
        <div className="flex-1 min-h-0 overflow-y-auto">

          {/* ── DETAILS ── */}
          {tab === "details" && (
            <div className="px-5 py-5">
                <div className="bg-ink-50 dark:bg-ink-800 border border-ink-200 dark:border-white/[0.08] divide-y divide-ink-100 dark:divide-white/[0.06]">
                  {!!roleData.openings && (
                    <div className="flex items-center gap-3 px-4 py-3">
                      <Users className="size-4 text-ink-400 shrink-0" />
                      <span className="text-xs text-ink-400 w-28 uppercase tracking-widest font-semibold">Openings</span>
                      <span className="text-sm font-semibold text-ink-900 dark:text-white">{String(roleData.openings)}</span>
                    </div>
                  )}
                  {!!roleData.experience && (
                    <div className="flex items-center gap-3 px-4 py-3">
                      <Clock className="size-4 text-ink-400 shrink-0" />
                      <span className="text-xs text-ink-400 w-28 uppercase tracking-widest font-semibold">Experience</span>
                      <span className="text-sm font-semibold text-ink-900 dark:text-white">{String(roleData.experience)}</span>
                    </div>
                  )}
                  {!!roleData.employmentType && (
                    <div className="flex items-center gap-3 px-4 py-3">
                      <Briefcase className="size-4 text-ink-400 shrink-0" />
                      <span className="text-xs text-ink-400 w-28 uppercase tracking-widest font-semibold">Type</span>
                      <span className="text-sm font-semibold text-ink-900 dark:text-white">{String(roleData.employmentType)}</span>
                    </div>
                  )}
                  {!!roleData.hiringManager && (
                    <div className="flex items-center gap-3 px-4 py-3">
                      <User className="size-4 text-ink-400 shrink-0" />
                      <span className="text-xs text-ink-400 w-28 uppercase tracking-widest font-semibold">Hiring Manager</span>
                      <span className="text-sm font-semibold text-ink-900 dark:text-white">{String(roleData.hiringManager)}</span>
                    </div>
                  )}
                  {!!(roleData as any).recruiter && (
                    <div className="flex items-center gap-3 px-4 py-3">
                      <User className="size-4 text-ink-400 shrink-0" />
                      <span className="text-xs text-ink-400 w-28 uppercase tracking-widest font-semibold">Recruiter</span>
                      <span className="text-sm font-semibold text-ink-900 dark:text-white">{String((roleData as any).recruiter)}</span>
                    </div>
                  )}
                </div>
            </div>
          )}

          {/* ── EDIT ── */}
          {tab === "edit" && (
            <div className="px-5 py-5 space-y-5 w-full">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400 mb-2">Change Status</p>
                <div className="flex gap-2">
                  {STATUS_OPTIONS.map(s => (
                    <button key={s.value} onClick={() => changeStatus(s.value)}
                      disabled={s.value === status || !!busy}
                      className={cn(
                        "px-3 py-1 text-xs font-bold rounded-full border transition-all",
                        s.value === status
                          ? cn(STATUS_PILL[s.value], "ring-2", s.ring)
                          : "border-ink-200 dark:border-white/10 text-ink-500 hover:border-ink-400 dark:hover:border-white/30 disabled:opacity-40"
                      )}>
                      {busy === s.value ? "…" : s.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="border-t border-ink-100 dark:border-white/[0.06]" />
              <div className="grid grid-cols-1 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Role Title *</label>
                  <input value={editTitle} onChange={e => setEditTitle(e.target.value)}
                    className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Department</label>
                  <select value={editDept} onChange={e => setEditDept(e.target.value)}
                    className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
                    <option value="">—</option>
                    {deptOptions.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Location</label>
                    {/* Country selector */}
                    <div ref={editCountryRef} className="relative">
                      <div className="flex items-center border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 rounded">
                        <input type="text" value={editCountryQuery} placeholder="Country…" autoComplete="off"
                          className="flex-1 bg-transparent px-3 py-2 text-sm text-ink-900 dark:text-white placeholder:text-ink-400 focus:outline-none"
                          onChange={e => { setEditCountryQuery(e.target.value); setEditCountry(""); setEditCity(""); setEditCityQuery(""); setEditCountryOpen(true); }}
                          onFocus={() => setEditCountryOpen(true)} />
                        <svg className={`size-4 mr-2 text-ink-400 shrink-0 transition-transform${editCountryOpen ? " rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg>
                      </div>
                      {editCountryOpen && (
                        <div className="absolute z-50 mt-1 w-full max-h-48 overflow-y-auto border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-800 shadow-lg rounded text-sm">
                          {[...SPECIAL_LOCATIONS, ...COUNTRY_LIST].filter(c => c.toLowerCase().includes(editCountryQuery.toLowerCase())).map(c => (
                            <button key={c} type="button" onMouseDown={() => { setEditCountry(c); setEditCountryQuery(c); setEditCity(""); setEditCityQuery(""); setEditCountryOpen(false); }}
                              className={`w-full text-left px-3 py-2 transition-colors ${c === editCountry ? "bg-brand-50 dark:bg-brand-500/20 text-brand-700 dark:text-brand-300 font-semibold" : "text-ink-900 dark:text-white hover:bg-ink-50 dark:hover:bg-white/5"}${SPECIAL_LOCATIONS.includes(c) ? " font-medium text-brand-600 dark:text-brand-400" : ""}`}>
                              {c}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {/* City selector — shown only when a real country is selected */}
                    {editCountry && !SPECIAL_LOCATIONS.includes(editCountry) && (
                      <div ref={editCityRef} className="relative mt-1">
                        <div className="flex items-center border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 rounded">
                          <input type="text" value={editCityQuery} placeholder="City…" autoComplete="off"
                            className="flex-1 bg-transparent px-3 py-2 text-sm text-ink-900 dark:text-white placeholder:text-ink-400 focus:outline-none"
                            onChange={e => { setEditCityQuery(e.target.value); setEditCity(""); setEditCityOpen(true); }}
                            onFocus={() => setEditCityOpen(true)} />
                          <svg className={`size-4 mr-2 text-ink-400 shrink-0 transition-transform${editCityOpen ? " rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg>
                        </div>
                        {editCityOpen && (
                          <div className="absolute z-50 mt-1 w-full max-h-48 overflow-y-auto border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-800 shadow-lg rounded text-sm">
                            {(COUNTRIES_CITIES[editCountry] ?? []).filter(c => c.toLowerCase().includes(editCityQuery.toLowerCase())).map(c => (
                              <button key={c} type="button" onMouseDown={() => { setEditCity(c); setEditCityQuery(c); setEditCityOpen(false); }}
                                className={`w-full text-left px-3 py-2 transition-colors ${c === editCity ? "bg-brand-50 dark:bg-brand-500/20 text-brand-700 dark:text-brand-300 font-semibold" : "text-ink-900 dark:text-white hover:bg-ink-50 dark:hover:bg-white/5"}`}>
                                {c}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Openings</label>
                    <input type="number" min={1} value={editOpenings} onChange={e => setEditOpenings(e.target.value)}
                      className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Experience</label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 flex flex-col gap-1">
                      <span className="text-[10px] text-ink-400">Min yrs</span>
                      <input type="number" value={editExpMin} min={0} placeholder="e.g. 2"
                        onChange={e => setEditExpMin(e.target.value)}
                        className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
                    </div>
                    <span className="mt-5 text-ink-400 select-none">–</span>
                    <div className="flex-1 flex flex-col gap-1">
                      <span className="text-[10px] text-ink-400">Max yrs <span className="text-ink-300">(opt)</span></span>
                      <input type="number" value={editExpMax} min={0} placeholder="e.g. 5"
                        onChange={e => setEditExpMax(e.target.value)}
                        className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
                    </div>
                  </div>
                  {(editExpMin || editExpMax) && <p className="text-[10px] text-ink-400">→ <span className="font-medium text-ink-600 dark:text-ink-200">{editExpMin ? (editExpMax ? `${editExpMin}-${editExpMax} years` : `${editExpMin}+ years`) : ""}</span></p>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Type</label>
                    <select value={editType} onChange={e => setEditType(e.target.value)}
                      className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2 text-sm rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
                      <option value="">—</option>
                      {["Full Time", "Part Time", "Contract", "Internship"].map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                </div>
                <UserSelect label="Hiring Manager" value={editHm} onChange={setEditHm} />
                <UserSelect label="Recruiter" value={editRecruiter} onChange={setEditRecruiter} primaryDept="Talent Acquisition" />
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={saveEdit} disabled={saving || !editTitle}
                  className="inline-flex items-center gap-2 bg-brand-600 text-white text-sm font-bold px-5 py-2 rounded hover:bg-brand-700 disabled:opacity-50 transition-colors">
                  {saving ? "Saving…" : "Save Changes"}
                </button>
                <button onClick={() => setTab("details")}
                  className="text-sm font-semibold text-ink-500 hover:text-ink-900 dark:hover:text-white transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          )}

        </div>{/* end tab content */}
      </div>{/* end left column */}

      {/* ── RIGHT COLUMN ── JD document, full height */}
      <div className="flex-1 overflow-hidden relative">
        <JdViewer
          jdPath={jdPath}
          roleId={Number(roleData.id)}
          onUpdated={path => onJdUpdated?.(Number(roleData.id), path)}
          fullHeight
        />
      </div>

    </div>
  );
}


const BASE = "/t2.0/authentificationUtilization/open-roles";

const COLUMNS: Column[] = [
  { key: "roleId", label: "Role ID", minor: true },
  { key: "title", label: "Role" },
  { key: "department", label: "Department" },
  { key: "location", label: "Location" },
  { key: "experience", label: "Experience", minor: true },
  { key: "employmentType", label: "Type", minor: true },
  { key: "openings", label: "Openings", type: "number" },
  { key: "status", label: "Status", type: "status" },
];

const CREATE_FORM: FormConfig = {
  title: "Create Open Role",
  description: "Post a new job opening for the talent team.",
  submitLabel: "Post Role",
  fields: [
    { name: "title", label: "Role Title", type: "text", required: true, placeholder: "e.g. Senior Frontend Engineer" },
    { name: "department", label: "Department", type: "select", required: true, fetchOptions: "departments" },
    { name: "location", label: "Location", type: "location", required: true },
    { name: "openings", label: "Number of Openings", type: "number", required: true, placeholder: "1", defaultValue: "1" },
    { name: "experience", label: "Experience", type: "experience-range", required: true },
    { name: "employmentType", label: "Employment Type", type: "select", required: true, options: ["Full Time", "Part Time", "Contract", "Internship"] },
    { name: "hiringManager", label: "Hiring Manager", type: "searchable-select", required: true, fetchOptions: "users", placeholder: "Search manager…" },
    { name: "recruiter", label: "Recruiter", type: "select", required: true, fetchOptions: "talent-users" },
    { name: "description", label: "Job Description", type: "file", required: true, full: true, hint: "DOC or DOCX · max 10 MB", accept: ".doc,.docx" },
  ],
};

function toRow(r: Record<string, unknown>): Row {
  return {
    id: String(r.id),
    roleId: (r.roleId as string) || "—",
    title: r.title,
    department: r.department,
    location: r.location,
    experience: (r.experience as string) || "—",
    employmentType: (r.employmentType as string) || "Full Time",
    openings: r.openings,
    status: r.status,
  };
}

export function OpenRoles() {
  // Access Management → Open Roles (the server checks the same)
  const canCreate = hasModuleAccess(ACCESS, "create");

  const [allRoleData, setAllRoleData] = useState<RoleData[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState<RoleData | null>(null);
  const [pageView, setPageView] = useState("roles");
  const [showDeleted, setShowDeleted] = useState(false);
  const [rowConfirm, setRowConfirm] = useState<{ type: "delete" | "revoke"; id: number; title: string } | null>(null);

  async function load(includeDeleted = false) {
    try {
      const url = includeDeleted ? `${BASE}?includeDeleted=true` : BASE;
      const res = await axios.get(url);
      const data = (res.data as { data: RoleData[] }).data ?? [];
      setAllRoleData(data);
      setRows(data.map(toRow));
    } catch {
      toast.error("Could not load open roles.");
    }
  }

  useEffect(() => { load(showDeleted); }, [showDeleted]);

  async function handleStatusChange(id: number, status: string) {
    try {
      await axios.put(`${BASE}/${id}`, { status });
      toast.success(`Status updated to ${status.replace("_", " ")}`);
      setRows(prev => prev.map(r => String(r.id) === String(id) ? { ...r, status } : r));
      setAllRoleData(prev => prev.map(d => String(d.id) === String(id) ? { ...d, status } : d));
    } catch {
      toast.error("Failed to update status.");
    }
  }

  async function handleRestore(id: number) {
    try {
      await axios.post(`${BASE}/${id}/restore`)
      toast.success("Role restored.")
      load(showDeleted)
    } catch {
      toast.error("Failed to restore role.")
    }
  }

  async function handleRowDelete(id: number) {
    try {
      await axios.delete(`${BASE}/${id}`)
      toast.success("Role deleted.")
      setRows(prev => prev.filter(r => String(r.id) !== String(id)))
      setAllRoleData(prev => prev.filter(d => String(d.id) !== String(id)))
    } catch {
      toast.error("Failed to delete role.")
    }
  }

  async function handleRowRevoke(id: number) {
    await handleStatusChange(id, "REVOKED")
  }

  async function handleCreate(values: Record<string, string | File>) {
    try {
      const fd = new FormData();
      fd.append("title", String(values.title));
      fd.append("department", String(values.department));
      fd.append("location", String(values.location));
      fd.append("openings", String(Number(values.openings) || 1));
      if (values.experience) fd.append("experience", String(values.experience));
      if (values.employmentType) fd.append("employmentType", String(values.employmentType));
      if (values.hiringManager) fd.append("hiringManager", String(values.hiringManager));
      if (values.recruiter) fd.append("recruiter", String(values.recruiter));
      if (values.description instanceof File) fd.append("description", values.description);

      await axios.post(BASE, fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("Role posted successfully.");
      await load();
    } catch {
      toast.error("Failed to post the role. Please try again.");
    }
  }

  const deletedIds = new Set(allRoleData.filter(d => d.deletedAt).map(d => String(d.id)))
  const activeRows = rows.filter(r => !deletedIds.has(String(r.id)))
  const stats = [
    { label: "Open Roles", value: String(activeRows.filter((r) => r.status === "OPEN").length) },
    { label: "On Hold", value: String(activeRows.filter((r) => r.status === "ON_HOLD").length) },
    { label: "Revoked", value: String(activeRows.filter((r) => r.status === "REVOKED").length) },
    { label: "Total Posted", value: String(activeRows.length) },
  ];

  // ── Detail page view (replaces the whole list view) ──
  if (selectedRole) {
    return (
      <div className="-mx-6 -mt-6 flex flex-col overflow-hidden" style={{ height: "calc(100vh - 56px)" }}>
        <RoleDetailPage
          roleData={selectedRole}
          onBack={() => setSelectedRole(null)}
          onStatusChange={handleStatusChange}
          onJdUpdated={(id, path) => {
            setAllRoleData(prev => prev.map(d => String(d.id) === String(id) ? { ...d, description: path } : d));
            setSelectedRole(prev => prev && String(prev.id) === String(id) ? { ...prev, description: path } : prev);
          }}
          onRoleUpdated={(updated) => {
            setAllRoleData(prev => prev.map(d => String(d.id) === String(updated.id) ? updated : d));
            setRows(prev => prev.map(r => String(r.id) === String(updated.id) ? toRow(updated) : r));
            setSelectedRole(updated);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Talent"
        title="Open Roles"
        description="All active job openings posted by the talent team."
        actions={canCreate ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus />
            Create Open Role
          </Button>
        ) : undefined}
      />

      <StatGrid stats={stats} />

      {/* ── Page-level tabs ── */}
      <PageTabBar
        tabs={[{ key: "roles", label: "Roles" }, { key: "activity", label: "Activity Log" }]}
        active={pageView}
        onChange={v => setPageView(v)}
      />

      {/* ── Roles view ── */}
      {pageView === "roles" && (
        <>
          <DataTable
            title="Roles"
            columns={COLUMNS}
            rows={activeRows}
            tabsOn="status"
            onRowClick={r => setSelectedRole(allRoleData.find(d => String(d.id) === String(r.id)) ?? null)}
            rowActionsMenu={r => {
              const curStatus = String(r.status ?? "");
              const id = Number(r.id);
              const title = String(r.title ?? "Role");
              return [
                { label: "Set to Open",    disabled: curStatus === "OPEN",    onClick: () => handleStatusChange(id, "OPEN") },
                { label: "Set to On Hold", disabled: curStatus === "ON_HOLD", onClick: () => handleStatusChange(id, "ON_HOLD") },
                { label: "Set to Closed",  disabled: curStatus === "CLOSED",  onClick: () => handleStatusChange(id, "CLOSED") },
                { label: "Revoke Role",    disabled: curStatus === "REVOKED", onClick: () => setRowConfirm({ type: "revoke", id, title }) },
                { label: "", separator: true, onClick: () => {} },
                { label: "Delete Role", danger: true, onClick: () => setRowConfirm({ type: "delete", id, title }) },
              ];
            }}
          />

          {/* ── Inline confirm dialog for row actions ── */}
          {rowConfirm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setRowConfirm(null)}>
              <div className="bg-white dark:bg-ink-900 border border-ink-200 dark:border-white/10 rounded-xl shadow-2xl w-80 p-6 space-y-4" onClick={e => e.stopPropagation()}>
                <div>
                  <p className="text-sm font-bold text-ink-900 dark:text-white mb-1">
                    {rowConfirm.type === "delete" ? "Delete Role" : "Revoke Role"}
                  </p>
                  <p className="text-xs text-ink-500 dark:text-ink-400">
                    {rowConfirm.type === "delete"
                      ? <>Soft-delete <strong>{rowConfirm.title}</strong>? It can be restored by an admin.</>
                      : <>Withdraw <strong>{rowConfirm.title}</strong> from the public site? It can be re-opened anytime.</>}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      const c = rowConfirm; setRowConfirm(null);
                      if (c.type === "delete") await handleRowDelete(c.id);
                      else await handleRowRevoke(c.id);
                    }}
                    className={cn("flex-1 py-2 text-xs font-bold rounded transition-colors",
                      rowConfirm.type === "delete"
                        ? "bg-rose-600 hover:bg-rose-700 text-white"
                        : "bg-purple-600 hover:bg-purple-700 text-white")}>
                    {rowConfirm.type === "delete" ? "Delete" : "Revoke"}
                  </button>
                  <button onClick={() => setRowConfirm(null)}
                    className="flex-1 py-2 text-xs font-bold rounded border border-ink-200 dark:border-white/15 text-ink-700 dark:text-ink-200 hover:bg-ink-50 dark:hover:bg-white/5 transition-colors">
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── Deleted Roles ── */}
          {canCreate && (
            <div className="space-y-3">
              <button
                onClick={() => setShowDeleted(v => !v)}
                className="text-xs font-semibold text-ink-400 hover:text-rose-500 dark:hover:text-rose-400 transition-colors flex items-center gap-1.5">
                <span className={cn("size-2 rounded-full inline-block", showDeleted ? "bg-rose-500" : "bg-ink-300")} />
                {showDeleted ? "Hide deleted roles" : "Show deleted roles"}
              </button>
              {showDeleted && (() => {
                const deleted = allRoleData.filter(d => d.deletedAt);
                if (!deleted.length) return <p className="text-xs text-ink-400 pl-4">No deleted roles.</p>;
                return (
                  <div className="border border-rose-200 dark:border-rose-500/20 rounded-lg overflow-hidden">
                    <div className="bg-rose-50 dark:bg-rose-500/10 px-4 py-2 border-b border-rose-200 dark:border-rose-500/20">
                      <span className="text-xs font-bold uppercase tracking-widest text-rose-600 dark:text-rose-400">Deleted Roles</span>
                    </div>
                    <div className="divide-y divide-rose-100 dark:divide-rose-500/10">
                      {deleted.map(d => (
                        <div key={String(d.id)} className="flex items-center justify-between px-4 py-3">
                          <div>
                            <p className="text-sm font-semibold text-ink-900 dark:text-white line-through opacity-60">{String(d.title ?? "")}</p>
                            <p className="text-xs text-ink-400">{String(d.department ?? "")} · {String(d.location ?? "")}</p>
                          </div>
                          <button onClick={() => handleRestore(Number(d.id))}
                            className="text-xs font-bold px-3 py-1.5 border border-brand-400 text-brand-600 dark:text-brand-400 rounded hover:bg-brand-50 dark:hover:bg-brand-500/10 transition-colors shrink-0">
                            Restore
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </>
      )}

      {/* ── Activity Log view ── */}
      {pageView === "activity" && <PageActivityLog />}

      {canCreate && (
        <FormDialog
          config={CREATE_FORM}
          open={createOpen}
          onOpenChange={setCreateOpen}
          onSubmit={handleCreate}
        />
      )}
    </div>
  );
}
