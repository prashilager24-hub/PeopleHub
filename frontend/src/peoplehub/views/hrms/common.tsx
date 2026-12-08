/** Shared pieces for the People Hub → HRMS pages (server: /hrms, see nodejs-backend/src/modules/hrms) */
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { Download, Eye, Paperclip, X, type LucideIcon } from "lucide-react";
import { viewFile } from "@/components/files/FileViewer";
import { addToast, Autocomplete, AutocompleteItem, Button, Card, Chip } from "@/components/ui";

export const BASE = "/t2.0/authentificationUtilization/hrms";

export const data = <T,>(r: { data?: any }): T => r.data?.response ?? r.data?.data ?? r.data;
export const errText = (e: any, f = "Please try again.") => e?.response?.data?.message ?? f;
export const fail = (title: string) => (e: any) => addToast({ title, description: errText(e), color: "danger" });
export const ok = (title: string, description?: string) => addToast({ title, description, color: "success" });

export function useLoad<T>(url: string | null, params?: Record<string, unknown>) {
  const [d, setD] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const key = JSON.stringify(params ?? {});
  const load = useCallback(() => {
    if (!url) { setLoading(false); return; }
    setLoading(true);
    axios.get(url, { params }).then((r) => { setD(data<T>(r)); setError(""); }).catch((e) => setError(errText(e, "Could not load. Please refresh."))).finally(() => setLoading(false));
  }, [url, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  return { d, setD, loading, error, load };
}

// ── Dates ──
export const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const day = (d: string | null | undefined) => (d ? `${d.slice(8, 10)} ${MON[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : "—");
export const shortDay = (d: string) => `${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1]}`;
export const when = (d: string | null | undefined) => (d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
export const todayIso = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
export const addDaysIso = (s: string, n: number) => { const [y, m, d] = s.split("-").map(Number); const x = new Date(y!, m! - 1, d! + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
export const diffDays = (a: string, b: string) => { const p = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y!, m! - 1, d!); }; return Math.round((p(b) - p(a)) / 86_400_000); };
export const weekdayOf = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y!, m! - 1, d!).getDay(); };
export const hours = (min: number) => (min ? `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, "0")}m` : "—");
export const monthLabel = (m: string) => `${MON[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
export const shiftMonth = (m: string, n: number) => { const x = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`; };

// ── Layout ──
export function Header({ eyebrow = "HRMS", title, sub, children }: { eyebrow?: string; title: string; sub: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink-900 dark:text-white">{title}</h1>
        <p className="mt-1 text-sm text-ink-500">{sub}</p>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, icon: Icon, tone = "brand" }: { label: string; value: React.ReactNode; hint?: React.ReactNode; icon: LucideIcon; tone?: "brand" | "emerald" | "amber" | "rose" | "ink" | "sky" }) {
  const toneCls: Record<string, string> = {
    brand: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300", emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15",
    amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/15", rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/15", ink: "bg-ink-100 text-ink-600 dark:bg-white/5 dark:text-ink-300", sky: "bg-sky-50 text-sky-600 dark:bg-sky-500/15",
  };
  return (
    <Card className="flex flex-row items-start justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="eyebrow">{label}</p>
        <p className="mt-1.5 truncate text-2xl font-extrabold tabular-nums leading-none text-ink-900 dark:text-white">{value}</p>
        {hint && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
      </div>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center ${toneCls[tone]}`}><Icon size={17} /></span>
    </Card>
  );
}

export function Empty({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 border border-dashed border-ink-300 px-6 py-10 text-center dark:border-white/20">
      <span className="flex h-12 w-12 items-center justify-center bg-ink-100 text-ink-500 dark:bg-white/5 dark:text-ink-300"><Icon size={22} /></span>
      <p className="text-base font-bold text-ink-900 dark:text-white">{title}</p>
      {text && <p className="max-w-[56ch] text-sm text-ink-500">{text}</p>}
      {children}
    </div>
  );
}

type Tone = "default" | "primary" | "success" | "warning" | "danger" | "secondary";
const STATUS: Record<string, { label: string; color: Tone }> = {
  PENDING: { label: "Pending", color: "warning" }, APPROVED: { label: "Approved", color: "success" }, REJECTED: { label: "Rejected", color: "danger" },
  CANCELLED: { label: "Cancelled", color: "default" }, ACCEPTED: { label: "Accepted", color: "primary" }, REVOKED: { label: "Revoked", color: "default" },
  WITHDRAWN: { label: "Withdrawn", color: "default" }, COMPLETED: { label: "Completed", color: "success" }, SUBMITTED: { label: "Submitted", color: "warning" },
  VERIFIED: { label: "Verified", color: "success" }, ON_PROBATION: { label: "On probation", color: "primary" }, EXTENDED: { label: "Extended", color: "warning" },
  APPEALED: { label: "Appealed", color: "secondary" }, CONFIRMED: { label: "Confirmed", color: "success" }, NOT_STARTED: { label: "Not started", color: "default" },
  IN_PROGRESS: { label: "In progress", color: "primary" }, CLEAR: { label: "Clear", color: "success" }, DISCREPANCY: { label: "Discrepancy", color: "danger" },
  SCHEDULED: { label: "Scheduled", color: "primary" }, SENT: { label: "Sent", color: "success" }, NONE: { label: "Not set", color: "default" },
};
export const StatusChip = ({ s, label }: { s: string; label?: string }) => (
  <Chip size="sm" variant="flat" color={STATUS[s]?.color ?? "default"}>{label ?? STATUS[s]?.label ?? s}</Chip>
);

/** Who / what / when, top to bottom */
export function Timeline({ items }: { items: { who: string; what: React.ReactNode; at: string; comment?: React.ReactNode; tone?: "brand" | "ink" }[] }) {
  return (
    <ol className="relative flex flex-col gap-4 border-l border-ink-200 pl-5 dark:border-white/10">
      {items.map((t, i) => (
        <li key={i} className="relative">
          <span className={`absolute -left-[27px] top-0.5 flex h-[14px] w-[14px] items-center justify-center border-2 border-white dark:border-ink-900 ${t.tone === "ink" ? "bg-ink-400" : "bg-brand-500"}`} />
          <p className="text-sm font-semibold text-ink-900 dark:text-white">{t.who}</p>
          <p className="text-xs text-ink-500">{t.what} · {when(t.at)}</p>
          {t.comment && <p className="mt-1 whitespace-pre-line text-sm text-ink-700 dark:text-ink-200">{t.comment}</p>}
        </li>
      ))}
    </ol>
  );
}

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  return <span className="flex shrink-0 items-center justify-center bg-brand-50 font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300" style={{ width: size, height: size, fontSize: size * 0.36 }}>{initials(name) || "?"}</span>;
}

// ── Files ──
export const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.jpg,.jpeg,.png";
export async function uploadFile(file: File): Promise<{ id: number; name: string; size: number }> {
  if (file.size > 5 * 1024 * 1024) throw { response: { data: { message: "Files can be up to 5 MB" } } };
  const r = await axios.post(`${BASE}/files`, file, { headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) } });
  return data(r);
}
export async function downloadFile(id: number, name: string) {
  try {
    const r = await axios.get(`${BASE}/files/${id}`, { responseType: "blob" });
    const url = URL.createObjectURL(r.data as Blob);
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch (e) { fail("Could not download the file")(e); }
}
/** Open an HRMS file in the viewer window (PDF, Word, pictures… shown in place) */
export const viewHrFile = (id: number, name: string, title?: string) =>
  viewFile({ name, title, load: () => axios.get(`${BASE}/files/${id}`, { responseType: "blob" }).then((r) => r.data as Blob) });
/** A file: its name opens it in the viewer; the icon beside it downloads it */
export const FileLink = ({ file }: { file: { id: number; name: string } }) => (
  <span className="inline-flex max-w-full items-center gap-1">
    <button type="button" onClick={() => viewHrFile(file.id, file.name)} title="View" className="inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">
      <Eye size={14} className="shrink-0" /><span className="truncate">{file.name}</span>
    </button>
    <button type="button" onClick={() => downloadFile(file.id, file.name)} aria-label={`Download ${file.name}`} title="Download" className="shrink-0 p-0.5 text-ink-400 hover:text-brand-600"><Download size={14} /></button>
  </span>
);
export const sizeText = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** Pick and upload one file; shows the chosen file with a remove button */
export function FilePicker({ value, onChange, label = "Attachment", accept = ACCEPT, hint = "pdf, doc(x), xls(x), ppt(x), txt, jpg, png · up to 5 MB" }: { value: { id: number; name: string } | null; onChange: (f: { id: number; name: string } | null) => void; label?: string; accept?: string; hint?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    uploadFile(f).then((r) => onChange({ id: r.id, name: r.name })).catch(fail("Could not upload")).finally(() => { setBusy(false); if (ref.current) ref.current.value = ""; });
  };
  return (
    <div className="flex flex-col gap-1">
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      {value ? (
        <span className="inline-flex items-center gap-2 text-sm">
          <Paperclip size={14} className="text-ink-400" /><span className="max-w-[260px] truncate font-semibold text-ink-800 dark:text-ink-100">{value.name}</span>
          <button type="button" aria-label="Remove file" className="text-ink-400 hover:text-rose-600" onClick={() => onChange(null)}><X size={14} /></button>
        </span>
      ) : (
        <Button size="sm" variant="light" className="self-start px-0 font-semibold text-brand-700 dark:text-brand-300" startContent={<Paperclip size={14} />} isLoading={busy} onPress={() => ref.current?.click()}>{label}</Button>
      )}
      <p className="text-[11px] text-ink-500">{hint}</p>
    </div>
  );
}

// ── People (HR pickers) ──
export interface PersonLite { userId: number; name: string; employeeId: string | null; department: string; joinedOn: string | null }
export function usePeople(enabled: boolean) {
  const [people, setPeople] = useState<PersonLite[]>([]);
  useEffect(() => { if (enabled) axios.get(`${BASE}/people`).then((r) => setPeople(data(r))).catch(() => setPeople([])); }, [enabled]);
  return people;
}
export function PersonPicker({ people, value, onChange, label = "Employee", className }: { people: PersonLite[]; value: number | null; onChange: (id: number | null) => void; label?: string; className?: string }) {
  return (
    <Autocomplete label={label} size="sm" className={className} selectedKey={value ? String(value) : null} onSelectionChange={(k) => onChange(k ? Number(k) : null)}
      defaultItems={people} placeholder="Search by name">
      {(p) => <AutocompleteItem key={String(p.userId)} textValue={p.name}>{p.name}{p.department ? <span className="text-ink-400"> · {p.department}</span> : null}</AutocompleteItem>}
    </Autocomplete>
  );
}

export const LEAVE_TONE: Record<string, string> = {
  brand: "bg-brand-500", rose: "bg-rose-500", violet: "bg-violet-500", amber: "bg-amber-500", sky: "bg-sky-500", ink: "bg-ink-500", emerald: "bg-emerald-500",
};
