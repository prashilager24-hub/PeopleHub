import { Fragment, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { Activity, AlertTriangle, ChevronDown, ChevronRight, Download, LogIn, RefreshCw, Search, Trash2, Users } from "lucide-react";

import { PageHeader, Panel, Segmented } from "@/components/layout/Page";
import { Autocomplete, AutocompleteItem, Button, Input, Pagination, Select, SelectItem, Spinner } from "@/components/ui";
import { deviceName } from "@/components/common/GeoCells";

/**
 * Admin → Master Log (server /master-log, Access Management id "masterLog"; Super Admin and Admin by default).
 * Every change anyone makes, newest first: who, the module, what they did (with the document / reason where the page
 * adds one), whether it worked, the IP and device. A row opens to show what was sent (passwords and codes hidden).
 * Filters: dates, person, module, outcome and a search; 50 a page; Excel exports what the filters show (up to 5000).
 */
const API = "/t2.0/authentificationUtilization/master-log";
interface LogRow {
  id: number; at: string; userId: number | null; name: string | null; email: string | null; employeeId: string | null;
  module: string; action: string; method: string; path: string; entity: string | null; note: string | null; detail: string | null;
  status: number; ok: boolean; error: string | null; ip: string | null; userAgent: string | null; ms: number | null;
}
interface Page { total: number; page: number; size: number; rows: LogRow[] }
interface FilterData { modules: string[]; people: { userId: number; name: string; employeeId: string | null }[]; today: { actions: number; people: number; failed: number; signIns: number; deletes: number } }

const data = <T,>(r: { data?: any }): T => r.data?.response ?? r.data?.data ?? r.data;
const SIZE = 50;
/** The start of a local day as an instant ("2026-12-09" → its midnight here, in UTC) */
const dayStart = (ymd: string, plus = 0) => { const d = new Date(`${ymd}T00:00:00`); d.setDate(d.getDate() + plus); return d.toISOString(); };
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const when = (s: string) => {
  const d = new Date(s);
  if (isNaN(+d)) return { day: s, time: "" };
  return { day: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }), time: d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) };
};
/** The sent fields as label / value pairs */
function fields(detail: string | null): [string, string][] {
  if (!detail) return [];
  try {
    const o = JSON.parse(detail);
    if (!o || typeof o !== "object") return [["Value", String(o)]];
    return Object.entries(o).map(([k, v]) => [k.replace(/([a-z])([A-Z])/g, "$1 $2"), typeof v === "object" && v !== null ? JSON.stringify(v) : String(v)]);
  } catch { return [["Sent", detail]]; }
}
const ACTION_TONE = (a: string) => (/^Deleted|Removed|Cancelled|Archived/.test(a) ? "text-rose-700 dark:text-rose-300" : /^Approved|Signed in|Published/.test(a) ? "text-emerald-700 dark:text-emerald-400" : /Sent back|Rejected|Unpublished/.test(a) ? "text-amber-700 dark:text-amber-300" : "text-ink-900 dark:text-white");

function Stat({ icon: Icon, label, value, hint, tone }: { icon: typeof Users; label: string; value: number | string; hint?: string; tone?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border border-ink-200 bg-white p-4 dark:border-white/10 dark:bg-ink-900">
      <div className="min-w-0">
        <p className="eyebrow">{label}</p>
        <p className={`mt-1.5 text-2xl font-extrabold tabular-nums leading-none ${tone ?? "text-ink-900 dark:text-white"}`}>{value}</p>
        {hint && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
      </div>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"><Icon size={17} /></span>
    </div>
  );
}

export default function MasterLogPage() {
  const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 6);
  const [from, setFrom] = useState(isoDay(weekAgo));
  const [to, setTo] = useState(isoDay(new Date()));
  const [userId, setUserId] = useState<string | null>(null);
  const [module, setModule] = useState("all");
  const [outcome, setOutcome] = useState<"all" | "ok" | "failed">("all");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Page | null>(null);
  const [filters, setFilters] = useState<FilterData | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // the search waits until typing stops
  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [search]);
  const params = useCallback((p: number, size: number) => ({
    from: from ? dayStart(from) : undefined, to: to ? dayStart(to, 1) : undefined, userId: userId ?? undefined, module: module === "all" ? undefined : module,
    outcome: outcome === "all" ? undefined : outcome, q: q || undefined, page: p, size,
  }), [from, to, userId, module, outcome, q]);

  const load = useCallback(() => {
    setLoading(true); setError("");
    Promise.all([axios.get(API, { params: params(page, SIZE) }), axios.get(`${API}/filters`, { params: { since: dayStart(isoDay(new Date())) } })])
      .then(([l, f]) => { setRows(data<Page>(l)); setFilters(data<FilterData>(f)); })
      .catch((e) => setError(e?.response?.data?.message ?? "Could not load the Master Log. Please try again."))
      .finally(() => setLoading(false));
  }, [params, page]);
  useEffect(() => { load(); }, [load]);

  const exportExcel = async () => {
    const all = data<Page>(await axios.get(API, { params: params(1, 5000) }));
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(all.rows.map((r) => ({
      When: `${when(r.at).day} ${when(r.at).time}`, Who: r.name ?? r.email ?? "", "Employee ID": r.employeeId ?? "", Module: r.module, Action: r.action, Note: r.note ?? "",
      Outcome: r.ok ? "Done" : `Failed (${r.status})`, Error: r.error ?? "", Record: r.entity ?? "", Sent: r.detail ?? "", IP: r.ip ?? "", Device: deviceName(r.userAgent), Address: `${r.method} ${r.path}`,
    }))), "Master Log");
    XLSX.writeFile(wb, `master-log-${from || "start"}-to-${to || "today"}.xlsx`);
  };
  const reset = () => { const w = new Date(); w.setDate(w.getDate() - 6); setFrom(isoDay(w)); setTo(isoDay(new Date())); setUserId(null); setModule("all"); setOutcome("all"); setSearch(""); setPage(1); };
  const t = filters?.today;
  const pages = rows ? Math.max(1, Math.ceil(rows.total / SIZE)) : 1;
  const set = <T,>(f: (v: T) => void) => (v: T) => { f(v); setPage(1); };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Master Log" subtitle="Every change anyone makes: who did it, what, when, from where, and whether it worked.">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="bordered" startContent={loading ? <Spinner size="sm" /> : <RefreshCw size={14} />} onPress={load} isDisabled={loading}>Refresh</Button>
          <Button size="sm" variant="bordered" startContent={<Download size={14} />} onPress={() => void exportExcel()} isDisabled={!rows?.total}>Excel</Button>
        </div>
      </PageHeader>

      {error && <p className="border-l-2 border-red-500 bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat icon={Activity} label="Actions today" value={t?.actions ?? "—"} hint="changes, uploads, approvals …" />
        <Stat icon={Users} label="People today" value={t?.people ?? "—"} hint="made at least one change" />
        <Stat icon={LogIn} label="Sign-ins today" value={t?.signIns ?? "—"} tone="text-emerald-600 dark:text-emerald-400" />
        <Stat icon={Trash2} label="Deletes today" value={t?.deletes ?? "—"} tone={t?.deletes ? "text-rose-600 dark:text-rose-400" : undefined} />
        <Stat icon={AlertTriangle} label="Failed today" value={t?.failed ?? "—"} hint="refused or went wrong" tone={t?.failed ? "text-amber-600 dark:text-amber-400" : undefined} />
      </div>

      <div className="flex flex-col gap-3 border border-ink-200 bg-white p-4 dark:border-white/10 dark:bg-ink-900">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Input size="sm" type="date" label="From" value={from} max={to || undefined} onValueChange={set(setFrom)} data-testid="ml-from" />
          <Input size="sm" type="date" label="To" value={to} min={from || undefined} onValueChange={set(setTo)} data-testid="ml-to" />
          <Autocomplete aria-label="Person" label="Person" size="sm" className="xl:col-span-2" placeholder="Everyone" selectedKey={userId} onSelectionChange={(k) => set(setUserId)(k ? String(k) : null)} defaultItems={filters?.people ?? []} data-testid="ml-person">
            {(p) => <AutocompleteItem key={String(p.userId)} textValue={p.name}>{p.name}{p.employeeId ? <span className="text-ink-400"> [{p.employeeId}]</span> : null}</AutocompleteItem>}
          </Autocomplete>
          <Select aria-label="Module" label="Module" size="sm" selectedKeys={[module]} onSelectionChange={(k) => set(setModule)(String([...k][0] ?? "all"))} data-testid="ml-module">
            {[<SelectItem key="all">All modules</SelectItem>, ...(filters?.modules ?? []).map((m) => <SelectItem key={m}>{m}</SelectItem>)]}
          </Select>
          <Input size="sm" label="Search" placeholder="Action, document, reason, IP" startContent={<Search size={14} />} value={search} onValueChange={setSearch} isClearable onClear={() => setSearch("")} data-testid="ml-search" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-500">
          <div className="flex items-center gap-3">
            <Segmented size="sm" label="Outcome" value={outcome} onChange={set(setOutcome)} options={[{ key: "all", label: "All" }, { key: "ok", label: "Done" }, { key: "failed", label: "Failed" }]} />
            <span>{rows ? `${rows.total.toLocaleString("en-IN")} ${rows.total === 1 ? "action" : "actions"}` : ""}</span>
          </div>
          <button type="button" onClick={reset} className="font-semibold text-brand-600 hover:underline">Clear filters</button>
        </div>
      </div>

      <Panel flush>
        {!rows ? <div className="flex justify-center py-16"><Spinner /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] table-fixed text-sm" data-testid="master-log">
              <thead><tr className="border-b border-ink-200 bg-ink-50 text-left dark:border-white/10 dark:bg-white/5">
                <th className="w-9" />
                <th className="w-[130px] whitespace-nowrap px-3 py-2.5">When</th>
                <th className="w-[190px] whitespace-nowrap px-3 py-2.5">Who</th>
                <th className="w-[150px] whitespace-nowrap px-3 py-2.5">Module</th>
                <th className="px-3 py-2.5">What they did</th>
                <th className="w-[110px] whitespace-nowrap px-3 py-2.5">Outcome</th>
                <th className="w-[170px] whitespace-nowrap px-3 py-2.5">From</th>
              </tr></thead>
              <tbody>
                {rows.rows.map((r) => {
                  const w = when(r.at);
                  const on = open === r.id;
                  const f = fields(r.detail);
                  return (
                    <Fragment key={r.id}>
                      <tr data-log={r.id} onClick={() => setOpen(on ? null : r.id)} className={`cursor-pointer border-b border-ink-100 align-top hover:bg-brand-50/30 dark:border-white/5 dark:hover:bg-white/5 ${on ? "bg-brand-50/40 dark:bg-white/5" : ""}`}>
                        <td className="py-3 pl-3 text-ink-400">{on ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs"><p className="font-medium text-ink-800 dark:text-ink-100">{w.day}</p><p className="text-ink-500">{w.time}</p></td>
                        <td className="px-3 py-3">
                          {r.userId ? <Link to={`/profile/${r.userId}`} onClick={(e) => e.stopPropagation()} className="block truncate font-semibold text-ink-900 hover:text-brand-700 hover:underline dark:text-white">{r.name ?? r.email}</Link>
                            : <p className="truncate font-semibold text-ink-500">{r.email ?? "Not signed in"}</p>}
                          {r.employeeId && <p className="text-[11px] text-ink-500">{r.employeeId}</p>}
                        </td>
                        <td className="px-3 py-3"><span className="inline-block max-w-full truncate border border-ink-200 bg-ink-50 px-1.5 py-0.5 text-[11px] font-medium text-ink-600 dark:border-white/15 dark:bg-white/5 dark:text-ink-300">{r.module}</span></td>
                        <td className="px-3 py-3">
                          <p className={`font-semibold ${ACTION_TONE(r.action)}`}>{r.action}</p>
                          {r.note && <p className="mt-0.5 truncate text-xs text-ink-600 dark:text-ink-300" title={r.note}>{r.note}</p>}
                        </td>
                        <td className="px-3 py-3 text-xs">
                          {r.ok ? <span className="font-semibold text-emerald-700 dark:text-emerald-400">Done</span>
                            : <><span className="font-semibold text-rose-700 dark:text-rose-300">Failed · {r.status}</span>{r.error && <p className="mt-0.5 line-clamp-2 text-ink-500" title={r.error}>{r.error}</p>}</>}
                        </td>
                        <td className="px-3 py-3 text-xs"><p className="truncate text-ink-800 dark:text-ink-100">{r.ip ?? "—"}</p><p className="truncate text-ink-500">{deviceName(r.userAgent)}</p></td>
                      </tr>
                      {on && (
                        <tr className="border-b border-ink-100 bg-ink-50/60 dark:border-white/5 dark:bg-white/[.03]" data-log-detail={r.id}>
                          <td />
                          <td colSpan={6} className="px-3 pb-4 pt-1">
                            <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
                              <div className="min-w-0">
                                <p className="eyebrow mb-1.5">What was sent</p>
                                {f.length ? (
                                  <dl className="grid grid-cols-[minmax(110px,max-content)_1fr] gap-x-4 gap-y-1 text-xs">
                                    {f.map(([k, v]) => <Fragment key={k}><dt className="text-ink-500">{k}</dt><dd className="break-words font-medium text-ink-800 dark:text-ink-100">{v}</dd></Fragment>)}
                                  </dl>
                                ) : <p className="text-xs text-ink-500">Nothing besides the address.</p>}
                                {r.note && <p className="mt-2 text-xs"><span className="text-ink-500">Note: </span><span className="font-medium text-ink-800 dark:text-ink-100">{r.note}</span></p>}
                              </div>
                              <dl className="grid grid-cols-[max-content_1fr] content-start gap-x-3 gap-y-1 text-xs">
                                <dt className="text-ink-500">Record</dt><dd className="font-medium">{r.entity ?? "—"}</dd>
                                <dt className="text-ink-500">Address</dt><dd className="break-all font-mono text-[11px]">{r.method} {r.path}</dd>
                                <dt className="text-ink-500">Took</dt><dd>{r.ms != null ? `${r.ms} ms` : "—"}</dd>
                                <dt className="text-ink-500">Email</dt><dd className="break-all">{r.email ?? "—"}</dd>
                                <dt className="text-ink-500">Log no.</dt><dd>{r.id}</dd>
                              </dl>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {!rows.rows.length && <tr><td colSpan={7} className="px-4 py-12 text-center text-sm text-ink-500">Nothing was done that matches these filters.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {pages > 1 && <div className="flex justify-center"><Pagination showControls page={page} total={pages} onChange={setPage} variant="light" /></div>}
    </div>
  );
}
