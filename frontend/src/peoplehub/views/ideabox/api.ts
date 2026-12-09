/** Idea Box API (server: nodejs-backend/src/modules/ideabox). Everything the Idea Box needs from the server is here. */
import axios from "axios";

const BASE = "/t2.0/authentificationUtilization/ideabox";

/** the description must be more than 75 characters; the title is required */
export const IDEA_MIN = 76;
export const IDEA_MAX = 2000;
export const TITLE_MIN = 3;
export const TITLE_MAX = 80;
/** Supporting files: same limits as the server (ideabox.service.ts) */
export const FILE_MAX = 5;
export const FILE_MAX_MB = 25;
export const FILE_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.png,.jpg,.jpeg,.gif,.webp,.mp4,.mov,.webm";

export interface IdeaFile { id: number; name: string; mime: string | null; size: number }
export interface Idea {
  id: number;
  title: string;
  /** the description */
  text: string;
  createdAt: string;
  by: { userId: number; name: string; photo: string | null; department: string };
  files: IdeaFile[];
  status: IdeaStatus;
  /** why it was implemented or rejected */
  reason: string | null;
  statusBy: string | null;
  statusAt: string | null;
}
export interface IdeaEvent { id: number; status: IdeaStatus; reason: string | null; at: string; by: string; role: string | null }
export type IdeaStatus = "SUBMITTED" | "IN_REVIEW" | "IMPLEMENTED" | "REJECTED";
export interface Quota { limit: number; used: number; left: number }
export const REASON_MIN = 5;
export const REASON_MAX = 1000;

const data = <T,>(r: { data?: any }): T => r.data?.response ?? r.data?.data ?? r.data;
export const errText = (e: any, fallback: string): string => e?.response?.data?.message ?? fallback;

export const ideaApi = {
  mine: () => axios.get(`${BASE}/mine`).then((r) => data<{ ideas: Idea[]; quota: Quota }>(r)),
  all: () => axios.get(`${BASE}/all`).then((r) => data<Idea[]>(r)),
  departments: () => axios.get(`${BASE}/departments`).then((r) => data<string[]>(r)),
  submit: (title: string, text: string, files: File[] = []) => {
    const fd = new FormData();
    fd.append("title", title);
    fd.append("idea", text);
    files.forEach((f) => fd.append("files", f));
    return axios.post(`${BASE}`, fd).then((r) => data<Idea>(r));
  },
  /** An Executive Leader moves an idea along; Implemented and Rejected need a reason */
  setStatus: (id: number, status: Exclude<IdeaStatus, "SUBMITTED">, reason?: string) => axios.patch(`${BASE}/${id}/status`, { status, reason }).then((r) => data<Idea>(r)),
  /** Super Admin: every step of one idea, oldest first */
  activity: (id: number) => axios.get(`${BASE}/${id}/activity`).then((r) => data<{ idea: Idea; events: IdeaEvent[] }>(r)),
  /** An attached file's content (read through the API: the files are private) */
  file: (id: number) => axios.get(`${BASE}/files/${id}`, { responseType: "blob" }).then((r) => r.data as Blob),
};

export const sizeText = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
export const extOf = (name: string) => (name.match(/\.[^.]+$/)?.[0] ?? "").toLowerCase();

/** Checks the files picked for an idea; "" when they are fine */
export function checkFiles(files: File[]): string {
  const ok = new Set(FILE_ACCEPT.split(","));
  if (files.length > FILE_MAX) return `Up to ${FILE_MAX} files can be attached.`;
  const bad = files.find((f) => !ok.has(extOf(f.name)));
  if (bad) return `"${bad.name}" is not accepted. Attach PDF, Word, Excel, PowerPoint, text, images or videos.`;
  const big = files.find((f) => f.size > FILE_MAX_MB * 1048576);
  if (big) return `"${big.name}" is larger than ${FILE_MAX_MB} MB.`;
  return "";
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-12-05T16:30:00" → "05 Dec 2026 · 4:30 pm" */
export function when(iso: string): string {
  const [d, t = "00:00"] = iso.split("T");
  const [y, m, dd] = d!.split("-");
  const [hh, mm] = t.split(":").map(Number);
  const h12 = ((hh! + 11) % 12) + 1;
  return `${dd} ${MON[Number(m) - 1]} ${y} · ${h12}:${String(mm).padStart(2, "0")} ${hh! < 12 ? "am" : "pm"}`;
}


/** "just now", "5 min ago", "3 h ago", "2 days ago", else the date */
export function ago(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 7 * 86400) { const d = Math.round(s / 86400); return `${d} ${d === 1 ? "day" : "days"} ago`; }
  return when(iso).split(" · ")[0]!;
}

/** "2026-12-05T16:30:00" → 1..4 (calendar quarters: Q1 = Jan–Mar) */
export const quarterOf = (iso: string) => Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1;
