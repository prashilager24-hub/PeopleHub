/**
 * Idea Box → All Ideas: every idea from everyone as a table: who, department, the idea, files, status, when.
 * Filters: search, date range, quarter, year, department, status. View (or a click on the row) opens the idea window with
 * the idea laid out and its files read in place; an Executive Leader (or the Super Admin) also decides there
 * (In review / Implemented / Rejected, with a reason). Super Admin, HR and Executive Leaders only.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Eye, History, Lightbulb, Lock, Paperclip, RotateCcw, Search, Users } from "lucide-react";
import { Button, Input, Pagination, Select, SelectItem, Spinner } from "@/components/ui";
import { UserPhoto } from "@/components/common/UserPhoto";
import DateRangeField from "@/components/common/DateRangeField";
import { myUserId } from "@/lib/permissions";
import { IdeaModal } from "./IdeaModal";
import { FileBadge } from "./files";
import { ideaHeadline } from "./IdeaText";
import { StatusBadge, STATUS, STATUS_ORDER } from "./status";
import { type Idea, type IdeaStatus, ago, errText, ideaApi, quarterOf, when } from "./api";
import { canReviewIdeas, canSeeAllIdeas, isIdeaSuperAdmin } from "./pages";
import { IdeaActivity } from "./IdeaActivity";

const ALL = "__all";
const PER_PAGE = 15;

export function AllIdeas() {
  if (!canSeeAllIdeas()) {
    return (
      <div className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 border border-ink-200 bg-white p-8 text-center dark:border-white/10 dark:bg-ink-800">
        <Lock size={28} className="text-brand-500" />
        <p className="text-lg font-bold text-ink-900 dark:text-white">All Ideas is for HR and leaders</p>
        <p className="text-sm text-ink-500">Your own ideas are in My Ideas.</p>
      </div>
    );
  }
  return <AllIdeasList />;
}

function AllIdeasList() {
  const me = myUserId();
  const canReview = canReviewIdeas();
  const superAdmin = isIdeaSuperAdmin();
  const [log, setLog] = useState<number | null>(null);
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [dept, setDept] = useState(ALL);
  const [sort, setSort] = useState<"new" | "old">("new");
  const [filesOnly, setFilesOnly] = useState(false);
  const [status, setStatus] = useState(ALL);
  const [year, setYear] = useState(ALL);
  const [quarter, setQuarter] = useState(ALL);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [openAt, setOpenAt] = useState<number | null>(null);

  const load = useCallback(() => {
    setErr("");
    ideaApi.all().then(setIdeas).catch((e) => setErr(errText(e, "Could not load ideas.")));
  }, []);
  useEffect(load, [load]);

  const years = useMemo(() => [...new Set((ideas ?? []).map((i) => i.createdAt.slice(0, 4)))].sort().reverse(), [ideas]);
  // every department, not only those that already have an idea
  const [allDepts, setAllDepts] = useState<string[]>([]);
  useEffect(() => { ideaApi.departments().then(setAllDepts).catch(() => setAllDepts([])); }, []);
  const depts = useMemo(() => [...new Set([...allDepts, ...(ideas ?? []).map((i) => i.by.department || "No department")])].sort(), [allDepts, ideas]);
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = (ideas ?? []).filter((i) => {
      if (dept !== ALL && (i.by.department || "No department") !== dept) return false;
      if (filesOnly && !i.files.length) return false;
      if (status !== ALL && i.status !== status) return false;
      if (year !== ALL && !i.createdAt.startsWith(year)) return false;
      if (quarter !== ALL && quarterOf(i.createdAt) !== Number(quarter)) return false;
      const day = i.createdAt.slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
      const hay = `${i.title} ${i.text} ${i.by.name} ${i.files.map((f) => f.name).join(" ")}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    return sort === "new" ? list : [...list].reverse();
  }, [ideas, q, dept, sort, filesOnly, status, year, quarter, from, to]);
  useEffect(() => setPage(1), [q, dept, sort, filesOnly, status, year, quarter, from, to]);
  const filtered = q.trim() !== "" || dept !== ALL || filesOnly || status !== ALL || year !== ALL || quarter !== ALL || !!from || !!to;
  const clear = () => { setQ(""); setDept(ALL); setFilesOnly(false); setStatus(ALL); setYear(ALL); setQuarter(ALL); setFrom(""); setTo(""); };
  const changed = (idea: Idea) => setIdeas((list) => (list ?? []).map((x) => (x.id === idea.id ? idea : x)));
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const rows = shown.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const stats = useMemo(() => {
    const list = ideas ?? [];
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    return [
      { k: "Ideas", v: list.length, icon: Lightbulb },
      { k: "People", v: new Set(list.map((i) => i.by.userId)).size, icon: Users },
      { k: "This month", v: list.filter((i) => i.createdAt.startsWith(ym)).length, icon: CalendarDays },
      { k: "In review", v: list.filter((i) => i.status === "IN_REVIEW").length, icon: Eye },
      { k: "Implemented", v: list.filter((i) => i.status === "IMPLEMENTED").length, icon: Lightbulb },
    ];
  }, [ideas]);

  return (
    <div className="flex flex-col gap-5">
      {/* ── header band ── */}
      <section className="relative overflow-hidden bg-ink-900 px-5 py-5 text-white">
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_88%_0%,rgba(255,106,31,0.35),transparent_50%),radial-gradient(circle_at_0%_100%,rgba(255,106,31,0.15),transparent_45%)]" />
        <img src="/Tapmind.ico" alt="" aria-hidden className="pointer-events-none absolute -bottom-12 right-4 h-44 w-44 rotate-[-12deg] select-none opacity-[0.1]" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-400">TapMind Idea Box</p>
            <h1 className="mt-0.5 text-3xl font-extrabold tracking-tight">All Ideas</h1>
            <p className="mt-1 text-sm text-white/60">Every idea dropped in the box. Open one to read it with its files.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {stats.map(({ k, v, icon: Icon }) => (
              <div key={k} className="min-w-[96px] bg-white/[0.07] px-3 py-2 ring-1 ring-white/10">
                <p className="flex items-center gap-1.5 text-[11px] text-white/60"><Icon size={12} className="text-brand-400" />{k}</p>
                <p className="text-xl font-extrabold leading-tight">{ideas ? v : "—"}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── filters ── */}
      <div className="flex flex-col gap-3 border border-ink-200 bg-white p-3 dark:border-white/10 dark:bg-ink-800">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <Input aria-label="Search ideas" placeholder="Search ideas, names or file names" value={q} onValueChange={setQ} startContent={<Search size={15} className="text-ink-400" />} isClearable onClear={() => setQ("")} />
          <div className="flex gap-2">
            <button type="button" onClick={() => setFilesOnly(!filesOnly)} aria-pressed={filesOnly}
              className={`inline-flex h-10 items-center justify-center gap-1.5 border px-3 text-sm font-semibold transition ${filesOnly ? "border-brand-500 bg-brand-500 text-white" : "border-ink-200 bg-white text-ink-700 hover:border-brand-500 dark:border-white/10 dark:bg-ink-800 dark:text-white/80"}`}>
              <Paperclip size={14} />With files
            </button>
            {filtered && <button type="button" onClick={clear} className="inline-flex h-10 items-center gap-1.5 border border-ink-200 px-3 text-sm font-semibold text-ink-700 transition hover:border-brand-500 hover:text-brand-600 dark:border-white/10 dark:text-white/80"><RotateCcw size={14} />Clear</button>}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <div className="flex min-w-0 flex-col sm:col-span-2 xl:col-span-1">
            <span className="pb-1.5 font-secondary text-[10.5px] font-medium uppercase tracking-label text-ink-500 dark:text-ink-400">Date range</span>
            <DateRangeField matchSelect value={{ start: from, end: to }} onChange={(r) => { setFrom(r.start); setTo(r.end); }} />
          </div>
          <Select aria-label="Quarter" label="Quarter" labelPlacement="outside" size="sm" selectedKeys={[quarter]} onSelectionChange={(k) => setQuarter(String([...k][0] ?? ALL))}>
            {[<SelectItem key={ALL}>All quarters</SelectItem>, ...["1", "2", "3", "4"].map((n) => <SelectItem key={n}>{`Q${n}`}</SelectItem>)]}
          </Select>
          <Select aria-label="Year" label="Year" labelPlacement="outside" size="sm" selectedKeys={[year]} onSelectionChange={(k) => setYear(String([...k][0] ?? ALL))}>
            {[<SelectItem key={ALL}>All years</SelectItem>, ...years.map((y) => <SelectItem key={y}>{y}</SelectItem>)]}
          </Select>
          <Select aria-label="Department" label="Department" labelPlacement="outside" size="sm" selectedKeys={[dept]} onSelectionChange={(k) => setDept(String([...k][0] ?? ALL))}>
            {[<SelectItem key={ALL}>All departments</SelectItem>, ...depts.map((d) => <SelectItem key={d}>{d}</SelectItem>)]}
          </Select>
          <Select aria-label="Status" label="Status" labelPlacement="outside" size="sm" selectedKeys={[status]} onSelectionChange={(k) => setStatus(String([...k][0] ?? ALL))}>
            {[<SelectItem key={ALL}>All statuses</SelectItem>, ...STATUS_ORDER.map((s) => <SelectItem key={s}>{STATUS[s].label}</SelectItem>)]}
          </Select>
          <Select aria-label="Sort" label="Sort" labelPlacement="outside" size="sm" selectedKeys={[sort]} onSelectionChange={(k) => setSort(([...k][0] as "new" | "old") ?? "new")}>
            <SelectItem key="new">Newest first</SelectItem>
            <SelectItem key="old">Oldest first</SelectItem>
          </Select>
        </div>
      </div>

      {err ? (
        <div className="flex items-center gap-3 border border-rose-500/40 bg-rose-500/5 p-4 text-sm"><span className="flex-1">{err}</span><Button size="sm" variant="bordered" onPress={load}>Retry</Button></div>
      ) : !ideas ? (
        <div className="flex justify-center p-10"><Spinner /></div>
      ) : shown.length === 0 ? (
        <div className="border border-dashed border-ink-300 p-10 text-center text-sm text-ink-500 dark:border-white/15">
          {ideas.length === 0 ? "No ideas in the box yet." : "No ideas match these filters."}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="overflow-x-auto border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-800">
            <table className="border-collapse [&_th]:border [&_th]:border-white/20 [&_td]:border [&_td]:border-ink-300 dark:[&_td]:border-white/15 w-full min-w-[1000px] table-fixed text-sm">
              <thead className="bg-ink-900 text-left text-[11px] uppercase tracking-wider text-white">
                <tr>
                  <th className="w-[64px] px-4 py-3 font-bold text-white">#</th>
                  <th className="w-[190px] px-4 py-3 font-bold text-white">Submitted by</th>
                  <th className="px-4 py-3 font-bold text-white">Idea</th>
                  <th className="w-[100px] px-4 py-3 font-bold text-white">Files</th>
                  <th className="w-[150px] px-4 py-3 font-bold text-white">Status</th>
                  <th className="w-[150px] px-4 py-3 font-bold text-white">Submitted on</th>
                  <th className={`${superAdmin ? "w-[200px]" : "w-[100px]"} px-4 py-3 text-right font-bold text-white`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => {
                  const at = shown.indexOf(i);
                  const [day, time] = when(i.createdAt).split(" · ");
                  return (
                    <tr key={i.id} onClick={() => setOpenAt(at)} className="group cursor-pointer border-t border-ink-100 transition hover:bg-[#fff6ee] dark:border-white/5 dark:hover:bg-white/5">
                      <td className="relative px-4 py-3 align-middle">
                        <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-brand-500 opacity-0 transition group-hover:opacity-100" />
                        <span className="font-mono text-xs font-bold text-ink-500">#{i.id}</span>
                      </td>
                      <td className="px-4 py-3 align-middle">
                        <div className="flex min-w-0 items-center gap-3">
                          <UserPhoto userId={i.by.userId} name={i.by.name} photo={i.by.photo} size={36} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-ink-900 dark:text-white">
                              {i.by.name}{i.by.userId === me && <span className="ml-1.5 bg-brand-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-700">You</span>}
                            </p>
                            <p className="truncate text-xs text-ink-500">{i.by.department || "No department"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 align-middle">
                        <p className="truncate font-semibold text-ink-900 dark:text-white" title={i.title || ideaHeadline(i.text)} data-testid="idea-title-cell">{i.title || ideaHeadline(i.text)}</p>
                      </td>
                      <td className="px-4 py-3 align-middle">
                        {i.files.length ? (
                          <span className="flex items-center gap-1" title={i.files.map((f) => f.name).join("\n")}>
                            {i.files.slice(0, 3).map((f) => <FileBadge key={f.id} name={f.name} size={22} />)}
                            {i.files.length > 3 && <span className="text-xs font-semibold text-ink-500">+{i.files.length - 3}</span>}
                          </span>
                        ) : <span className="text-xs text-ink-400">—</span>}
                      </td>
                      <td className="px-4 py-3 align-middle"><StatusBadge status={i.status as IdeaStatus} size="sm" /></td>
                      <td className="px-4 py-3 align-middle">
                        <p className="font-medium text-ink-800 dark:text-white/85">{day}</p>
                        <p className="text-xs text-ink-500">{time} · {ago(i.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3 text-right align-middle">
                        <span className="inline-flex flex-nowrap items-center justify-end gap-2">
                          {superAdmin && (
                            <button type="button" data-testid="activity-log" title="See every step of this idea" onClick={(e) => { e.stopPropagation(); setLog(i.id); }}
                              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap border border-ink-300 bg-white px-3 text-xs font-semibold text-ink-700 transition hover:border-brand-500 hover:bg-brand-50 hover:text-brand-700 dark:border-white/20 dark:bg-transparent dark:text-white">
                              <History size={14} />Activity
                            </button>
                          )}
                          <button type="button" data-testid="idea-view" onClick={(e) => { e.stopPropagation(); setOpenAt(at); }}
                            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap border border-brand-500 bg-brand-500 px-3 text-xs font-semibold text-white transition hover:border-brand-600 hover:bg-brand-600">
                            <Eye size={14} />View
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
            <span>Showing {(page - 1) * PER_PAGE + 1}–{Math.min(page * PER_PAGE, shown.length)} of {shown.length}</span>
            {pages > 1 && <Pagination showControls page={page} total={pages} onChange={setPage} variant="light" />}
          </div>
        </div>
      )}

      {log != null && <IdeaActivity ideaId={log} onClose={() => setLog(null)} />}
      {openAt != null && shown[openAt] && (
        <IdeaModal ideas={shown} index={openAt} onIndex={setOpenAt} onClose={() => setOpenAt(null)} showPerson numberOf={(i) => i.id} meId={me} canReview={canReview} onChanged={changed} />
      )}
    </div>
  );
}
