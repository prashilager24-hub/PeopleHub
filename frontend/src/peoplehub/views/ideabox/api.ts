/** Idea Box API (server: nodejs-backend/src/modules/ideabox). Everything the Idea Box needs from the server is here. */
import axios from "axios";

const BASE = "/t2.0/authentificationUtilization/ideabox";

export const IDEA_MIN = 10;
export const IDEA_MAX = 2000;

export interface Idea {
  id: number;
  text: string;
  createdAt: string;
  by: { userId: number; name: string; photo: string | null; department: string };
}

const data = <T,>(r: { data?: any }): T => r.data?.response ?? r.data?.data ?? r.data;
export const errText = (e: any, fallback: string): string => e?.response?.data?.message ?? fallback;

export const ideaApi = {
  mine: () => axios.get(`${BASE}/mine`).then((r) => data<Idea[]>(r)),
  all: () => axios.get(`${BASE}/all`).then((r) => data<Idea[]>(r)),
  submit: (text: string) => axios.post(`${BASE}`, { idea: text }).then((r) => data<Idea>(r)),
};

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
