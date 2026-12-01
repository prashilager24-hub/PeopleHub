import { useEffect, useState } from "react"
import axios from "axios"
import { Users, Briefcase, CheckCircle, XCircle, Search, Download } from "lucide-react"
import { PersonAvatar } from "@/peoplehub/blocks/person-cell"
import { cn } from "@/peoplehub/ui"

const BASE = "/t2.0/authentificationUtilization/applications"

type Applicant = {
  id: number
  fullName: string
  email: string
  phone: string
  roleTitle: string
  currentLocation: string | null
  currentCompany: string | null
  currentDesignation: string | null
  totalExperience: string | null
  relevantExperience: string | null
  currentCtc: string | null
  expectedCtc: string | null
  noticePeriod: string | null
  linkedinUrl: string | null
  source: string | null
  sourcedBy: string | null
  screenedBy: string | null
  internalNotes: string | null
  status: string
  interviewStage: string
  finalStatus: string | null
  appliedAt: string
}

const STAGE_LABEL: Record<string, string> = {
  applied: "Applied", screened: "Screened", l1: "Interview 1",
  l2: "Interview 2", l3: "Interview 3", offer: "Offer", rejected: "Rejected",
}
const STAGE_COLOR: Record<string, string> = {
  applied: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  screened: "bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300",
  l1: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  l2: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
  l3: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  offer: "bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300",
  rejected: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
}

function fmtDate(d: string | null): string {
  if (!d) return "—"
  try { return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) }
  catch { return d }
}

function StatCard({ icon: Icon, label, value, color = "brand" }: { icon: React.ElementType; label: string; value: string | number; color?: string }) {
  return (
    <div className="bg-white dark:bg-ink-800 border border-ink-200 dark:border-white/[0.08] rounded-xl p-5 flex items-start gap-4">
      <div className={cn("p-2.5 rounded-lg", color === "rose" ? "bg-rose-50 dark:bg-rose-500/10" : color === "emerald" ? "bg-emerald-50 dark:bg-emerald-500/10" : "bg-brand-50 dark:bg-brand-500/10")}>
        <Icon className={cn("size-5", color === "rose" ? "text-rose-600 dark:text-rose-400" : color === "emerald" ? "text-emerald-600 dark:text-emerald-400" : "text-brand-600 dark:text-brand-400")} />
      </div>
      <div>
        <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400">{label}</p>
        <p className="text-2xl font-black text-ink-900 dark:text-white mt-0.5">{value}</p>
      </div>
    </div>
  )
}

export function ApplicantsDatabase() {
  const [applicants, setApplicants] = useState<Applicant[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [roleFilter, setRoleFilter] = useState("")
  const [stageFilter, setStageFilter] = useState("")
  const [page, setPage] = useState(1)
  const PER_PAGE = 10

  useEffect(() => {
    axios.get(BASE).then(r => {
      const raw = (r.data as any)?.data ?? []
      setApplicants(Array.isArray(raw) ? raw : [])
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const q = search.toLowerCase()
  const roles = [...new Set(applicants.map(a => a.roleTitle).filter(Boolean))].sort()
  const stages = [...new Set(applicants.map(a => a.interviewStage).filter(Boolean))]

  const filtered = applicants.filter(a => {
    if (roleFilter && a.roleTitle !== roleFilter) return false
    if (stageFilter && a.interviewStage !== stageFilter) return false
    if (!q) return true
    return [a.fullName, a.email, a.phone, a.roleTitle, a.currentCompany, a.currentDesignation, a.currentLocation, a.source, a.sourcedBy, a.internalNotes]
      .some(v => v?.toLowerCase().includes(q))
  })

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const paginated = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  const inPipeline = applicants.filter(a => a.interviewStage !== "rejected").length
  const shortlisted = applicants.filter(a => ["l1", "l2", "l3", "offer"].includes(a.interviewStage)).length
  const rejected = applicants.filter(a => a.interviewStage === "rejected").length

  function exportCsv() {
    const cols = ["Name", "Email", "Phone", "Role", "Company", "Designation", "Experience", "Current CTC", "Expected CTC", "Notice Period", "Location", "Source", "Stage", "Applied Date"]
    const rows = filtered.map(a => [
      a.fullName, a.email, a.phone, a.roleTitle,
      a.currentCompany ?? "", a.currentDesignation ?? "",
      a.totalExperience ?? "", a.currentCtc ?? "", a.expectedCtc ?? "",
      a.noticePeriod ?? "", a.currentLocation ?? "",
      a.source ?? "", STAGE_LABEL[a.interviewStage] ?? a.interviewStage,
      fmtDate(a.appliedAt),
    ])
    const csv = [cols, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
    a.download = "applicants.csv"
    a.click()
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-ink-400">Talent Acquisition</p>
        <h1 className="text-2xl font-black text-ink-900 dark:text-white mt-1">Applicants Database</h1>
        <p className="text-sm text-ink-500 mt-1">Full applicant directory — all submissions with every field.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={Users} label="Total Applicants" value={loading ? "—" : applicants.length} />
        <StatCard icon={Briefcase} label="In Pipeline" value={loading ? "—" : inPipeline} color="brand" />
        <StatCard icon={CheckCircle} label="Shortlisted" value={loading ? "—" : shortlisted} color="emerald" />
        <StatCard icon={XCircle} label="Rejected" value={loading ? "—" : rejected} color="rose" />
      </div>

      <div className="bg-white dark:bg-ink-800 border border-ink-200 dark:border-white/[0.08] rounded-xl overflow-hidden">
        {/* Toolbar */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-ink-100 dark:border-white/[0.06] flex-wrap">
          <span className="text-sm font-black uppercase tracking-widest text-ink-900 dark:text-white">Directory</span>
          <div className="flex-1" />
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-ink-400" />
            <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder="Search…"
              className="pl-8 pr-3 py-1.5 text-xs border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white rounded focus:outline-none focus:ring-2 focus:ring-brand-500 w-44" />
          </div>
          <select value={roleFilter} onChange={e => { setRoleFilter(e.target.value); setPage(1) }}
            className="text-xs border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2.5 py-1.5 rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="">All roles</option>
            {roles.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
          <select value={stageFilter} onChange={e => { setStageFilter(e.target.value); setPage(1) }}
            className="text-xs border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2.5 py-1.5 rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="">All stages</option>
            {stages.map(s => <option key={s} value={s}>{STAGE_LABEL[s] ?? s}</option>)}
          </select>
          <button onClick={exportCsv} className="inline-flex items-center gap-1.5 text-xs font-bold border border-ink-200 dark:border-white/10 text-ink-600 dark:text-ink-300 px-3 py-1.5 rounded hover:bg-ink-50 dark:hover:bg-white/5 transition-colors">
            <Download className="size-3.5" /> Export
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-ink-100 dark:border-white/[0.06]">
                {["Applicant", "Role", "Company", "Experience", "CTC (Curr / Exp)", "Notice", "Source", "Stage", "Applied"].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-ink-400 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-sm text-ink-400">Loading…</td></tr>
              ) : paginated.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-sm text-ink-400">No applicants found.</td></tr>
              ) : paginated.map(a => (
                <tr key={a.id} className="border-b border-ink-50 dark:border-white/[0.04] hover:bg-ink-50 dark:hover:bg-white/[0.02] transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <PersonAvatar name={a.fullName} size="sm" />
                      <div>
                        <p className="text-xs font-bold text-ink-900 dark:text-white whitespace-nowrap">{a.fullName}</p>
                        <p className="text-[10px] text-ink-400">{a.email}</p>
                        {a.phone && <p className="text-[10px] text-ink-400">{a.phone}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-700 dark:text-ink-200 max-w-[140px]">
                    <p className="truncate">{a.roleTitle}</p>
                    {a.currentLocation && <p className="text-[10px] text-ink-400 truncate">{a.currentLocation}</p>}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-700 dark:text-ink-200 max-w-[130px]">
                    <p className="truncate">{a.currentCompany ?? "—"}</p>
                    {a.currentDesignation && <p className="text-[10px] text-ink-400 truncate">{a.currentDesignation}</p>}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-500 whitespace-nowrap">
                    {a.totalExperience ? `${a.totalExperience} yrs` : "—"}
                    {a.relevantExperience ? <span className="text-ink-400"> / {a.relevantExperience} rel.</span> : null}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-500 whitespace-nowrap">
                    {a.currentCtc ?? "—"}{a.expectedCtc ? ` / ${a.expectedCtc}` : ""}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-500 whitespace-nowrap">{a.noticePeriod ? `${a.noticePeriod}d` : "—"}</td>
                  <td className="px-4 py-3 text-xs text-ink-500">{a.source ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className={cn("px-2 py-0.5 text-[10px] font-bold rounded-full whitespace-nowrap", STAGE_COLOR[a.interviewStage] ?? "bg-ink-100 text-ink-600")}>
                      {STAGE_LABEL[a.interviewStage] ?? a.interviewStage}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-500 whitespace-nowrap">{fmtDate(a.appliedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-t border-ink-100 dark:border-white/[0.06]">
          <span className="text-xs text-ink-400">
            Showing {filtered.length === 0 ? 0 : (page - 1) * PER_PAGE + 1}–{Math.min(page * PER_PAGE, filtered.length)} of {filtered.length}
          </span>
          <div className="flex items-center gap-1">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
              className={cn("px-2.5 py-1 text-xs rounded border", page === 1 ? "text-ink-300 dark:text-ink-600 border-ink-100 dark:border-white/[0.05] cursor-not-allowed" : "border-ink-200 dark:border-white/10 text-ink-600 dark:text-ink-300 hover:bg-ink-50 dark:hover:bg-white/5")}>‹</button>
            <span className="px-2 text-xs text-ink-500">{page} / {totalPages}</span>
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
              className={cn("px-2.5 py-1 text-xs rounded border", page === totalPages ? "text-ink-300 dark:text-ink-600 border-ink-100 dark:border-white/[0.05] cursor-not-allowed" : "border-ink-200 dark:border-white/10 text-ink-600 dark:text-ink-300 hover:bg-ink-50 dark:hover:bg-white/5")}>›</button>
          </div>
        </div>
      </div>
    </div>
  )
}
