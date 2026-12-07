import { useEffect, useMemo, useState, useCallback, useRef } from "react"
import axios from "axios"
import { renderAsync } from "docx-preview"
import mammoth from "mammoth"
import { CalendarDays, X, Activity, Mail, Phone, MapPin, Briefcase, Clock, Link2, FileText, Loader2, Users, ExternalLink, MessageSquare, AlertCircle, Send, ArrowLeft } from "lucide-react"
import { NativeSelect, PageHeader, StatGrid } from "@/peoplehub/blocks/page"
import { PersonAvatar } from "@/peoplehub/blocks/person-cell"
import { cn, toast } from "@/peoplehub/ui"
const BASE = "/t2.0/authentificationUtilization/applications"

function useCurrentUserName(): string {
  try {
    const raw = localStorage.getItem("authUserLD")
    if (!raw) return ""
    const { token } = JSON.parse(raw)
    if (!token) return ""
    const payload = JSON.parse(atob(token.split(".")[1]!))
    return payload.username ?? payload.name ?? ""
  } catch {
    return ""
  }
}

type UserOption = { id: number; name: string }
let _usersCache: UserOption[] | null = null
let _elCache: UserOption[] | null = null
let _taCache: UserOption[] | null = null

function useUsers(): UserOption[] {
  const [users, setUsers] = useState<UserOption[]>(_usersCache ?? [])
  useEffect(() => {
    if (_usersCache) return
    axios.get("/api/users").then(r => {
      const raw = (r.data as any)?.response ?? (r.data as any)?.data ?? r.data ?? []
      const list: UserOption[] = (Array.isArray(raw) ? raw : []).map((u: any) => ({ id: u.UserID ?? u.id, name: u.Name ?? u.name }))
      _usersCache = list
      setUsers(list)
    }).catch(() => {})
  }, [])
  return users
}

function useTalentUsers(): UserOption[] {
  const [users, setUsers] = useState<UserOption[]>(_taCache ?? [])
  useEffect(() => {
    if (_taCache) return
    axios.get("/api/users?primaryDepartment=Talent+Acquisition").then(r => {
      const raw = (r.data as any)?.response ?? (r.data as any)?.data ?? r.data ?? []
      const list: UserOption[] = (Array.isArray(raw) ? raw : []).map((u: any) => ({ id: u.UserID ?? u.id, name: u.Name ?? u.name }))
      _taCache = list
      setUsers(list)
    }).catch(() => {})
  }, [])
  return users
}

function useElManagers(): UserOption[] {
  const [els, setEls] = useState<UserOption[]>(_elCache ?? [])
  useEffect(() => {
    if (_elCache) return
    axios.get("/api/users").then(r => {
      const raw = (r.data as any)?.response ?? (r.data as any)?.data ?? r.data ?? []
      const arr: any[] = Array.isArray(raw) ? raw : []
      const seen = new Set<number>()
      const list: UserOption[] = []
      for (const u of arr) {
        const id = u.ElManagerId
        const name = u.ElManagerName
        if (id && name && !seen.has(id)) { seen.add(id); list.push({ id, name }) }
      }
      list.sort((a, b) => a.name.localeCompare(b.name))
      _elCache = list
      setEls(list)
    }).catch(() => {})
  }, [])
  return els
}

type LogEntry = { id: number; entityType: string; entityId: number; action: string; details: string | null; actor: string; createdAt: string }

type App = {
  id: number; fullName: string; roleTitle: string;
  totalExperience: string | null; relevantExperience: string | null;
  currentCompany: string | null; currentDesignation: string | null;
  email: string; phone: string; currentLocation: string | null;
  linkedinUrl: string | null; resumePath: string | null;
  currentCtc: string | null; expectedCtc: string | null; noticePeriod: string | null;
  source: string | null; internalNotes: string | null;
  sourcedBy: string | null; screenedBy: string | null; screeningNotes: string | null;
  referralEmployeeId: string | null;
  rejectionReason: string | null; rejectedAtStage: string | null;
  finalStatus: string | null; offeredCtc: string | null; expectedDoj: string | null;
  currentRoundDate: string | null; currentRoundInterviewer: string | null; currentRoundStatus: string | null;
  interviewStage: StageKey; status: string;
}

type Round = {
  id?: number; roundNumber: number; interviewDate: string;
  interviewerName: string; interviewLink: string; mode?: string; venue?: string;
  status: string; feedback: string; managerFeedback?: string;
}

const STAGES = [
  { key: "applied",  label: "Applied",      hint: "Incoming",          color: "bg-sky-500" },
  { key: "screened", label: "Screened",     hint: "Sourced & Screened", color: "bg-teal-500" },
  { key: "l1",       label: "Interview 1",  hint: "1st Interview",     color: "bg-amber-500" },
  { key: "l2",       label: "Interview 2",  hint: "2nd Interview",     color: "bg-violet-500" },
  { key: "l3",       label: "Interview 3",  hint: "3rd Interview",     color: "bg-emerald-500" },
  { key: "offer",    label: "Offer",        hint: "Final / Offer",     color: "bg-brand-500" },
  { key: "rejected", label: "Rejected",     hint: "Not moving forward", color: "bg-rose-500" },
] as const
type StageKey = (typeof STAGES)[number]["key"]

const ROUND_STATUSES = ["Scheduled", "Selected", "Rejected", "On Hold", "No-Show", "Rescheduled"]
const EXP_OPTIONS = [
  { label: "Any experience", value: "" },
  { label: "0–2 yrs", value: "0-2" },
  { label: "3–5 yrs", value: "3-5" },
  { label: "6–8 yrs", value: "6-8" },
  { label: "9+ yrs", value: "9+" },
]

function matchExp(raw: string | null, f: string) {
  if (!f || !raw) return true
  const n = parseInt(raw); if (isNaN(n)) return false
  if (f === "0-2") return n <= 2; if (f === "3-5") return n >= 3 && n <= 5
  if (f === "6-8") return n >= 6 && n <= 8; if (f === "9+") return n >= 9
  return true
}

function TabBar({ tabs, active, onChange }: { tabs: { key: string; label: string }[]; active: string; onChange: (k: string) => void }) {
  return (
    <div className="flex border-b border-ink-200 dark:border-white/[0.08]">
      {tabs.map(t => (
        <button key={t.key} onClick={() => onChange(t.key)} className={cn(
          "px-5 py-3 text-xs font-bold uppercase tracking-widest transition-colors",
          active === t.key ? "border-b-2 border-brand-500 text-ink-900 dark:text-white" : "text-ink-400 hover:text-ink-600 dark:hover:text-ink-200"
        )}>{t.label}</button>
      ))}
    </div>
  )
}

function RoundStatusPill({ status }: { status: string }) {
  const cls =
    status === "Selected"    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" :
    status === "Rejected"    ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" :
    status === "On Hold"     ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300" :
    status === "No-Show"     ? "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300" :
    status === "Rescheduled" ? "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300" :
                               "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300"
  return <span className={cn("px-2 py-0.5 text-[10px] font-bold rounded-full", cls)}>{status}</span>
}

function RoundCard({ appId, round, onSaved }: { appId: number; round: Round; onSaved: (r: Round[]) => void }) {
  const [editing, setEditing] = useState(false)
  const [date, setDate] = useState(round.interviewDate ?? "")
  const [interviewer, setInterviewer] = useState(round.interviewerName ?? "")
  const [link, setLink] = useState(round.interviewLink ?? "")
  const [status, setStatus] = useState(round.status ?? "Pending")
  const [feedback, setFeedback] = useState(round.feedback ?? "")
  const [saving, setSaving] = useState(false)
  const isEmpty = !round.interviewDate && !round.interviewerName && !round.feedback

  async function save() {
    setSaving(true)
    try {
      const res = await axios.put(`${BASE}/${appId}/rounds/${round.roundNumber}`, { interviewDate: date, interviewerName: interviewer, interviewLink: link, status, feedback })
      onSaved((res.data as { data: Round[] }).data)
      setEditing(false)
      toast.success(`Round ${round.roundNumber} saved.`)
    } catch { toast.error("Failed to save round.") }
    finally { setSaving(false) }
  }

  return (
    <div className="border border-ink-200 dark:border-white/[0.08] bg-white dark:bg-ink-800 rounded-lg overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 bg-ink-50 dark:bg-ink-900/60 border-b border-ink-100 dark:border-white/[0.06]">
        <span className="text-xs font-bold uppercase tracking-widest text-ink-500">Round {round.roundNumber}</span>
        <div className="flex items-center gap-2">
          <RoundStatusPill status={status} />
          <button onClick={() => setEditing(e => !e)} className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline">
            {editing ? "Cancel" : (isEmpty ? "+ Add" : "Edit")}
          </button>
        </div>
      </div>
      {!editing ? (
        <div className="px-4 py-3 space-y-1.5">
          {isEmpty ? <p className="text-xs text-ink-400 italic">No details yet.</p> : (
            <>
              {round.interviewDate && <div className="flex items-center gap-2 text-xs text-ink-600 dark:text-ink-300"><CalendarDays className="size-3 text-ink-400" />{round.interviewDate.replace("T", " · ")}</div>}
              {round.interviewerName && <div className="flex items-center gap-2 text-xs text-ink-600 dark:text-ink-300"><Users className="size-3 text-ink-400" />{round.interviewerName}</div>}
              {round.interviewLink && <div className="flex items-center gap-2 text-xs"><Link2 className="size-3 text-ink-400" /><a href={round.interviewLink} target="_blank" rel="noreferrer" className="text-brand-600 dark:text-brand-400 hover:underline truncate">{round.interviewLink}</a></div>}
              {(round.feedback || round.managerFeedback) && (
                <div className="border-t border-ink-100 dark:border-white/[0.06] mt-2 pt-2 space-y-1.5">
                  {round.feedback && <p className="text-xs text-ink-500 dark:text-ink-400 leading-relaxed whitespace-pre-wrap"><span className="font-semibold text-ink-400">EL:</span> {round.feedback}</p>}
                  {round.managerFeedback && <p className="text-xs text-ink-500 dark:text-ink-400 leading-relaxed whitespace-pre-wrap"><span className="font-semibold text-ink-400">Raja:</span> {round.managerFeedback}</p>}
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="px-4 py-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Date</label>
              <input type="date" value={date} onChange={e => setDate(e.target.value)}
                className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Status</label>
              <select value={status} onChange={e => setStatus(e.target.value)}
                className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
                {ROUND_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Interviewer</label>
            <input value={interviewer} onChange={e => setInterviewer(e.target.value)}
              className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Meeting Link / Location</label>
            <input value={link} onChange={e => setLink(e.target.value)}
              className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Feedback</label>
            <textarea value={feedback} onChange={e => setFeedback(e.target.value)} rows={3}
              className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2 py-1.5 text-xs rounded resize-none focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <button onClick={save} disabled={saving}
            className="inline-flex items-center gap-1.5 bg-brand-600 text-white text-xs font-bold px-3 py-1.5 rounded hover:bg-brand-700 disabled:opacity-50 transition-colors">
            {saving && <Loader2 className="size-3 animate-spin" />}{saving ? "Saving…" : "Save Round"}
          </button>
        </div>
      )}
    </div>
  )
}

function InfoRow({ icon: Icon, label, value, link }: { icon: React.ElementType; label: string; value?: string | null; link?: string }) {
  if (!value?.trim()) return null
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-ink-100 dark:border-white/[0.06] last:border-0">
      <Icon className="size-3.5 shrink-0 text-ink-400 mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">{label}</p>
        {link
          ? <a href={link} target="_blank" rel="noreferrer" className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline break-all">{value}</a>
          : <p className="text-xs font-semibold text-ink-900 dark:text-white">{value}</p>
        }
      </div>
    </div>
  )
}

/* ── Stage-aware transition form ─────────────────────────────────────────────
   Shows relevant capture fields when moving to a specific stage.
   Each stage knows what data to collect and what APIs to call.           ── */

type TransitionData = {
  note?: string
  // screened
  sourcedBy?: string; screenedBy?: string; screeningNotes?: string
  expectedCtc?: string; noticePeriod?: string; referralEmployeeId?: string
  // rejection
  rejectionReason?: string
  // offer
  offeredCtc?: string; expectedDoj?: string
  // schedule (date, interviewer, link, mode, venue)
  r1Date?: string; r1Interviewer?: string; r1Link?: string; r1Mode?: string; r1Venue?: string
  r2Date?: string; r2Interviewer?: string; r2Link?: string; r2Mode?: string; r2Venue?: string
  r3Date?: string; r3Interviewer?: string; r3Link?: string; r3Mode?: string; r3Venue?: string
}

const ROUND_STATUSES_OPTS = ["Scheduled", "Selected", "Rejected", "On Hold", "No-Show", "Rescheduled"]
const OFFER_STATUSES = ["Offer Pending", "Offer Released", "Offer Accepted", "Offer Declined", "Joined", "Dropped"]

function TF({ label, value, onChange, placeholder, type = "text" }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2.5 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
    </div>
  )
}
function DateTimePicker({ label, value, onChange, required }: { label: string; value: string; onChange: (v: string) => void; required?: boolean }) {
  const datePart = value?.split("T")[0] ?? ""
  const timePart = value?.split("T")[1]?.slice(0, 5) ?? ""
  function update(d: string, t: string) { onChange(d && t ? `${d}T${t}` : d ? `${d}T` : "") }
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">
        {label}{required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
      <div className="flex gap-1.5">
        <input type="date" value={datePart} onChange={e => update(e.target.value, timePart)}
          className="flex-1 min-w-0 border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2.5 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
        <input type="time" value={timePart} onChange={e => update(datePart, e.target.value)}
          className="w-28 border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500" />
      </div>
    </div>
  )
}

function TA({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">{label}</label>
      <textarea value={value} onChange={e => onChange(e.target.value)} rows={2} placeholder={placeholder}
        className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2.5 py-1.5 text-xs rounded resize-none focus:outline-none focus:ring-2 focus:ring-brand-500" />
    </div>
  )
}
function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">{label}</label>
      <select value={value} onChange={e => onChange(e.target.value)}
        className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2.5 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  )
}

function ModeField({ mode, venue, onMode, onVenue }: { mode: string; venue: string; onMode: (v: string) => void; onVenue: (v: string) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex gap-1.5">
        {[["video_call", "Video Call"], ["phone_call", "Phone Call"], ["in_person", "In Person"]].map(([val, label]) => (
          <button key={val} type="button" onClick={() => onMode(val)}
            className={cn("px-2.5 py-1 text-xs font-bold rounded border transition-all",
              mode === val ? "bg-brand-600 text-white border-brand-600" : "border-ink-200 dark:border-white/10 text-ink-500 dark:text-ink-400 hover:border-ink-400")}>
            {label}
          </button>
        ))}
      </div>
      {mode !== "phone_call" && (
        mode === "video_call"
          ? <TF label="Meeting Link *" value={venue} onChange={onVenue} placeholder="https://meet.google.com/…" />
          : <TF label="Venue / Location *" value={venue} onChange={onVenue} placeholder="e.g. Office, Room 2A" />
      )}
    </div>
  )
}

function StageTransitionForm({ target, data, onChange, currentUser }: {
  target: StageKey; data: TransitionData; onChange: (d: TransitionData) => void; currentUser?: string
}) {
  const set = useCallback((patch: Partial<TransitionData>) => onChange({ ...data, ...patch }), [data, onChange])
  const talentUsers = useTalentUsers()
  const elManagers = useElManagers()

  if (target === "screened") return (
    <div className="space-y-3">
      <p className="text-[10px] font-bold uppercase tracking-widest text-teal-600 dark:text-teal-400">Screening Info</p>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-ink-500 dark:text-ink-400">Sourced From <span className="text-rose-500">*</span></label>
          <select
            value={data.sourcedBy || ""}
            onChange={e => set({ sourcedBy: e.target.value })}
            className="h-9 w-full rounded border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-900 px-2.5 text-sm text-ink-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            <option value="">— select —</option>
            {["LinkedIn", "Naukri", "Employee Referral", "Candidate Referral", "Walk-in candidate", "Campus"].map(p => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-ink-500 dark:text-ink-400">Screening By <span className="text-rose-500">*</span></label>
          <select
            value={data.screenedBy || currentUser || ""}
            onChange={e => set({ screenedBy: e.target.value })}
            className="h-9 w-full rounded border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-900 px-2.5 text-sm text-ink-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            <option value="">— select —</option>
            {talentUsers.map(u => <option key={u.id} value={u.name}>{u.name}</option>)}
          </select>
        </div>
      </div>
      {data.sourcedBy === "Employee Referral" && (
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-ink-500 dark:text-ink-400">
            Employee ID <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={data.referralEmployeeId ?? ""}
            onChange={e => set({ referralEmployeeId: e.target.value })}
            placeholder="e.g. EMP-1042"
            className="h-9 w-full rounded border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-900 px-2.5 text-sm text-ink-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <TF label="Expected CTC" value={data.expectedCtc ?? ""} onChange={v => set({ expectedCtc: v })} placeholder="e.g. 18 LPA" />
        <TF label="Notice Period (days)" value={data.noticePeriod ?? ""} onChange={v => set({ noticePeriod: v })} placeholder="e.g. 30" />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Screening Notes</label>
        <textarea value={data.screeningNotes ?? ""} onChange={e => set({ screeningNotes: e.target.value })} rows={5}
          placeholder="Observations, candidate summary, strengths, concerns…"
          className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-3 py-2.5 text-sm rounded resize-y focus:outline-none focus:ring-2 focus:ring-brand-500 leading-relaxed" />
      </div>
      <TA label="Additional Note (optional)" value={data.note ?? ""} onChange={v => set({ note: v })} placeholder="Any other notes…" />
    </div>
  )

  if (target === "l1") return (
    <div className="space-y-3">
      <p className="text-[10px] font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400">Schedule Interview 1</p>
      <div className="grid grid-cols-2 gap-2">
        <DateTimePicker label="Date & Time" value={data.r1Date ?? ""} onChange={v => set({ r1Date: v })} required />
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Interviewer (EL) <span className="text-rose-500">*</span></label>
          <select value={data.r1Interviewer ?? ""} onChange={e => set({ r1Interviewer: e.target.value })}
            className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2.5 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="">— select EL —</option>
            {elManagers.map(u => <option key={u.id} value={u.name}>{u.name}</option>)}
          </select>
        </div>
      </div>
      <ModeField mode={data.r1Mode ?? "video_call"} venue={data.r1Link ?? ""} onMode={v => set({ r1Mode: v })} onVenue={v => set({ r1Link: v })} />
      <TA label="Note (optional)" value={data.note ?? ""} onChange={v => set({ note: v })} placeholder="Any notes…" />
    </div>
  )

  if (target === "l2") return (
    <div className="space-y-3">
      <p className="text-[10px] font-bold uppercase tracking-widest text-violet-600 dark:text-violet-400">Schedule Interview 2</p>
      <div className="grid grid-cols-2 gap-2">
        <DateTimePicker label="Date & Time" value={data.r2Date ?? ""} onChange={v => set({ r2Date: v })} required />
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Interviewer (EL) <span className="text-rose-500">*</span></label>
          <select value={data.r2Interviewer ?? ""} onChange={e => set({ r2Interviewer: e.target.value })}
            className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2.5 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="">— select EL —</option>
            {elManagers.map(u => <option key={u.id} value={u.name}>{u.name}</option>)}
          </select>
        </div>
      </div>
      <ModeField mode={data.r2Mode ?? "video_call"} venue={data.r2Link ?? ""} onMode={v => set({ r2Mode: v })} onVenue={v => set({ r2Link: v })} />
      <TA label="Note (optional)" value={data.note ?? ""} onChange={v => set({ note: v })} placeholder="Any notes…" />
    </div>
  )

  if (target === "l3") return (
    <div className="space-y-3">
      <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">Schedule Interview 3</p>
      <div className="grid grid-cols-2 gap-2">
        <DateTimePicker label="Date & Time" value={data.r3Date ?? ""} onChange={v => set({ r3Date: v })} required />
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Interviewer (EL) <span className="text-rose-500">*</span></label>
          <select value={data.r3Interviewer ?? ""} onChange={e => set({ r3Interviewer: e.target.value })}
            className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2.5 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="">— select EL —</option>
            {elManagers.map(u => <option key={u.id} value={u.name}>{u.name}</option>)}
          </select>
        </div>
      </div>
      <ModeField mode={data.r3Mode ?? "video_call"} venue={data.r3Link ?? ""} onMode={v => set({ r3Mode: v })} onVenue={v => set({ r3Link: v })} />
      <TA label="Note (optional)" value={data.note ?? ""} onChange={v => set({ note: v })} placeholder="Any notes…" />
    </div>
  )

  if (target === "offer") return (
    <div className="space-y-3">
      <p className="text-[10px] font-bold uppercase tracking-widest text-brand-600 dark:text-brand-400">Move to Offer</p>
      <p className="text-xs text-ink-500 dark:text-ink-400">Interview 3 must be marked "Selected" to proceed. Optionally add offer details below.</p>
      <div className="grid grid-cols-2 gap-2">
        <TF label="Offered CTC (optional)" value={data.offeredCtc ?? ""} onChange={v => set({ offeredCtc: v })} placeholder="e.g. 24 LPA" />
        <TF label="Expected DOJ (optional)" value={data.expectedDoj ?? ""} onChange={v => set({ expectedDoj: v })} type="date" />
      </div>
      <TA label="Note (optional)" value={data.note ?? ""} onChange={v => set({ note: v })} placeholder="Offer details, joining instructions…" />
    </div>
  )

  if (target === "rejected") return (
    <div className="space-y-2">
      <p className="text-[10px] font-bold uppercase tracking-widest text-rose-600 dark:text-rose-400">Reject Candidate</p>
      <TA label="Reason for rejection *" value={data.rejectionReason ?? ""} onChange={v => set({ rejectionReason: v })} placeholder="e.g. Compensation mismatch, skill gap, no-show…" />
      <TA label="Additional notes (optional)" value={data.note ?? ""} onChange={v => set({ note: v })} placeholder="Any other context…" />
    </div>
  )

  // default (applied or fallback)
  return (
    <TA label="Note (optional)" value={data.note ?? ""} onChange={v => set({ note: v })} placeholder="Any notes…" />
  )
}

/* ── Feedback Modal ─────────────────────────────────────────────────────────── */

const ROUND_INTERVIEWER_LABEL: Record<number, string> = { 1: "Interviewer 1 (EL) Feedback", 2: "Naveen's Feedback", 3: "Raja's Feedback (Final)" }
const ROUND_MANAGER_LABEL: Record<number, string> = { 1: "Raja's Review (after Round 1)" }

const ROUND_SCHED_COLOR: Record<number, string> = {
  1: "text-amber-600 dark:text-amber-400",
  2: "text-violet-600 dark:text-violet-400",
  3: "text-emerald-600 dark:text-emerald-400",
}

function FeedbackModal({ app, roundNo, onClose, onSaved }: {
  app: App; roundNo: number; onClose: () => void
  onSaved: (rounds: Round[], updatedApp?: App) => void
}) {
  const currentUser = useCurrentUserName()
  const elManagers = useElManagers()
  const [loading, setLoading] = useState(true)
  const [step, setStep] = useState<1 | 2>(1)
  const [status, setStatus] = useState("Scheduled")
  const [feedback, setFeedback] = useState("")
  const [managerFeedback, setManagerFeedback] = useState("")
  // step 2 — reschedule schedule fields
  const [reschedDateTime, setReschedDateTime] = useState("")
  const [reschedInterviewer, setReschedInterviewer] = useState("")
  const [reschedMode, setReschedMode] = useState("video_call")
  const [reschedVenue, setReschedVenue] = useState("")
  const [reschedNote, setReschedNote] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    axios.get(`${BASE}/${app.id}/rounds`).then(r => {
      const rounds = (r.data as { data: Round[] }).data ?? []
      const existing = rounds.find(r => r.roundNumber === roundNo)
      if (existing) {
        setStatus(existing.status || "Scheduled")
        setFeedback(existing.feedback || "")
        setManagerFeedback(existing.managerFeedback || "")
        setReschedInterviewer(existing.interviewerName || "")
      }
    }).catch(() => {}).finally(() => setLoading(false))
  }, [app.id, roundNo])

  function goNext() {
    if (status === "Rescheduled") { setStep(2); return }
    save()
  }

  async function save() {
    if (status === "Rescheduled" && !reschedDateTime) { toast.error("Please pick a new date for the rescheduled interview."); return }
    setSaving(true)
    let newDate: string | undefined
    if (status === "Rescheduled" && reschedDateTime) {
      const [datePart, timePart] = reschedDateTime.split("T")
      const d = new Date(datePart)
      newDate = `${d.toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" })}${timePart ? " · " + timePart : ""}`
    }
    try {
      const res = await axios.put(`${BASE}/${app.id}/rounds/${roundNo}`, {
        status, feedback: feedback || undefined, managerFeedback: managerFeedback || undefined,
        submittedBy: currentUser,
        ...(newDate ? { interviewDate: newDate } : {}),
        ...(status === "Rescheduled" ? {
          interviewerName: reschedInterviewer || undefined,
          mode: reschedMode,
          interviewLink: reschedMode === "video_call" ? (reschedVenue || undefined) : undefined,
          venue: reschedMode === "in_person" ? (reschedVenue || undefined) : undefined,
        } : {}),
      })
      const rounds = (res.data as { data: Round[]; app?: App }).data ?? []
      const updatedApp = (res.data as any).app
      onSaved(rounds, updatedApp)
      toast.success(status === "Rejected" ? `${app.fullName} rejected after Round ${roundNo}` : `Round ${roundNo} feedback saved — status: ${status}`)
      onClose()
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "Failed to save feedback.")
    } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 bg-white dark:bg-ink-800 rounded-xl shadow-2xl w-full max-w-md border border-ink-200 dark:border-white/10 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-ink-200 dark:border-white/10 bg-ink-50 dark:bg-ink-900/60">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-ink-400">
              {status === "Rescheduled" ? `Reschedule · Step ${step} of 2` : "Submit Feedback"}
            </p>
            <h3 className="text-sm font-black text-ink-900 dark:text-white mt-0.5">Round {roundNo} · {app.fullName}</h3>
          </div>
          <button onClick={onClose} className="text-ink-400 hover:text-ink-700 dark:hover:text-white p-1"><X className="size-4" /></button>
        </div>

        {/* Step indicator */}
        {status === "Rescheduled" && (
          <div className="flex border-b border-ink-200 dark:border-white/10">
            {["Feedback", "New Schedule"].map((label, i) => (
              <div key={i} className={`flex-1 px-4 py-2 text-center text-xs font-bold uppercase tracking-widest transition-colors
                ${step === i + 1 ? "text-brand-600 border-b-2 border-brand-600" : "text-ink-400"}`}>
                <span className={`inline-flex items-center justify-center size-4 rounded-full text-[10px] mr-1.5
                  ${step === i + 1 ? "bg-brand-600 text-white" : "bg-ink-200 dark:bg-white/10 text-ink-500"}`}>{i + 1}</span>
                {label}
              </div>
            ))}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-10"><Loader2 className="size-5 animate-spin text-ink-400" /></div>
        ) : step === 1 ? (
          <div className="px-6 py-5 space-y-4">
            <Select label="Interview Status *" value={status} onChange={v => { setStatus(v); setStep(1) }} options={ROUND_STATUSES_OPTS} />
            {status === "Rejected" && (
              <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 rounded flex items-center gap-2">
                <AlertCircle className="size-3.5 shrink-0" /> This will auto-reject the candidate.
              </p>
            )}
            {status === "Rescheduled" && (
              <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 rounded flex items-center gap-2">
                <AlertCircle className="size-3.5 shrink-0" /> Next step: set the new interview schedule.
              </p>
            )}
            <TA label={ROUND_INTERVIEWER_LABEL[roundNo] ?? "Interviewer Feedback"} value={feedback} onChange={setFeedback} placeholder="Interviewer's assessment of this round…" />
            {ROUND_MANAGER_LABEL[roundNo] && (
              <TA label={ROUND_MANAGER_LABEL[roundNo]} value={managerFeedback} onChange={setManagerFeedback} placeholder="Manager's overall assessment after round 1…" />
            )}
          </div>
        ) : (
          <div className="px-6 py-5 space-y-3">
            <p className={`text-[10px] font-bold uppercase tracking-widest ${ROUND_SCHED_COLOR[roundNo] ?? "text-brand-600 dark:text-brand-400"}`}>
              Schedule Interview {roundNo}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <DateTimePicker label="Date & Time" value={reschedDateTime} onChange={setReschedDateTime} />
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Interviewer (EL)</label>
                <select value={reschedInterviewer} onChange={e => setReschedInterviewer(e.target.value)}
                  className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2.5 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
                  <option value="">— select EL —</option>
                  {elManagers.map(u => <option key={u.id} value={u.name}>{u.name}</option>)}
                </select>
              </div>
            </div>
            <ModeField mode={reschedMode} venue={reschedVenue} onMode={setReschedMode} onVenue={setReschedVenue} />
            <TA label="Note (optional)" value={reschedNote} onChange={setReschedNote} placeholder="Any notes…" />
          </div>
        )}

        <div className="flex items-center gap-3 px-6 py-4 border-t border-ink-200 dark:border-white/10 bg-ink-50 dark:bg-ink-900/40">
          {step === 2 && (
            <button onClick={() => setStep(1)} className="px-4 py-2 text-xs font-semibold text-ink-500 hover:text-ink-900 dark:hover:text-white transition-colors border border-ink-200 dark:border-white/10 rounded">
              ← Back
            </button>
          )}
          <button onClick={step === 1 ? goNext : save} disabled={saving || loading}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-bold bg-brand-600 text-white rounded hover:bg-brand-700 disabled:opacity-50 transition-colors">
            {saving && <Loader2 className="size-4 animate-spin" />}
            {saving ? "Saving…" : step === 1 && status === "Rescheduled" ? "Next →" : "Save Feedback"}
          </button>
          {step === 1 && (
            <button onClick={onClose} className="px-5 py-2 text-sm font-semibold text-ink-500 hover:text-ink-900 dark:hover:text-white transition-colors">Cancel</button>
          )}
        </div>
      </div>
    </div>
  )
}

function CandidateDrawer({ app, onClose, onMoved, onAppUpdated, initialMoveTarget, roundsRefreshKey }: {
  app: App; onClose: () => void
  onMoved: (id: number, stage: StageKey) => void
  onAppUpdated: (updated: App) => void
  initialMoveTarget?: StageKey
  roundsRefreshKey?: number
}) {
  const [rounds, setRounds] = useState<Round[]>([])
  const [offerStatus, setOfferStatus] = useState("")
  const [savingOffer, setSavingOffer] = useState(false)

  useEffect(() => {
    if (!app) return
    setOfferStatus(app.finalStatus ?? "")
    axios.get(`${BASE}/${app.id}/rounds`)
      .then(r => setRounds((r.data as { data: Round[] }).data ?? []))
      .catch(() => {})
  }, [app?.id, initialMoveTarget, roundsRefreshKey])

  if (!app) return null

  const stageIdx = STAGES.findIndex(s => s.key === app.interviewStage)
  const nextStage = app.interviewStage === "rejected" ? undefined : STAGES[stageIdx + 1]
  const prevStage = (stageIdx > 0 && app.interviewStage !== "rejected") ? STAGES[stageIdx - 1] : null

  async function saveOfferStatus() {
    if (!offerStatus) return
    setSavingOffer(true)
    try {
      const res = await axios.patch(`${BASE}/${app!.id}/final-status`, { finalStatus: offerStatus })
      onAppUpdated((res.data as { data: App }).data)
      toast.success(`Final status → ${offerStatus}`)
    } catch { toast.error("Failed to update offer status.") }
    finally { setSavingOffer(false) }
  }


  const F_BASE = "" // same site: /uploads/... goes through the Vite proxy / nginx
  const fileUrl = app.resumePath ? (app.resumePath.startsWith("http") ? app.resumePath : `${F_BASE}${app.resumePath}`) : null
  const resumeExt = app.resumePath ? app.resumePath.toLowerCase().split(".").pop() ?? "" : ""
  const resumeIsPdf = resumeExt === "pdf"
  const resumeIsDocx = resumeExt === "docx"
  const resumeIsDoc = resumeExt === "doc"
  const [resumeBlobUrl, setResumeBlobUrl] = useState<string | null>(null)
  const [resumeHtml, setResumeHtml] = useState<string | null>(null)
  const [resumeLoading, setResumeLoading] = useState(false)
  const [resumeFailed, setResumeFailed] = useState(false)
  const resumeContainerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!fileUrl) return
    setResumeBlobUrl(null); setResumeHtml(null); setResumeFailed(false); setResumeLoading(true)
    if (resumeIsPdf) {
      fetch(fileUrl)
        .then(r => { if (!r.ok) throw new Error(); return r.blob(); })
        .then(b => setResumeBlobUrl(URL.createObjectURL(b)))
        .catch(() => setResumeFailed(true))
        .finally(() => setResumeLoading(false))
    } else if (resumeIsDocx) {
      const timer = setTimeout(() => {
        fetch(fileUrl)
          .then(r => { if (!r.ok) throw new Error(); return r.arrayBuffer(); })
          .then(async buf => {
            const el = resumeContainerRef.current; if (!el) return
            el.innerHTML = ""
            await renderAsync(buf, el, undefined, { className: "docx-preview-wrap", inWrapper: true })
            setResumeLoading(false)
          })
          .catch(() => { setResumeFailed(true); setResumeLoading(false) })
      }, 0)
      return () => clearTimeout(timer)
    } else if (resumeIsDoc) {
      fetch(fileUrl)
        .then(r => { if (!r.ok) throw new Error(); return r.arrayBuffer(); })
        .then(async buf => {
          const result = await mammoth.convertToHtml({ arrayBuffer: buf })
          setResumeHtml(result.value); setResumeLoading(false)
        })
        .catch(() => { setResumeFailed(true); setResumeLoading(false) })
    } else {
      setResumeLoading(false)
    }
  }, [fileUrl])

  return (
    <div className="flex h-full">

      {/* ── LEFT COLUMN ── breadcrumb + header + info */}
      <div className="w-[550px] shrink-0 flex flex-col border-r border-ink-200 dark:border-white/[0.08] bg-ink-50 dark:bg-ink-900">

        {/* Breadcrumb */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-ink-200 dark:border-white/10 bg-ink-50 dark:bg-ink-900 shrink-0">
          <button onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-500 hover:text-ink-900 dark:hover:text-white transition-colors">
            <ArrowLeft className="size-4" /> Pipeline
          </button>
          <span className="text-ink-300 dark:text-white/20">/</span>
          <span className="text-xs font-bold text-ink-900 dark:text-white truncate">{app.fullName}</span>
        </div>

        {/* Applicant header */}
        <div className="shrink-0 bg-ink-900 dark:bg-ink-950 px-5 pt-4 pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink-700 ring-2 ring-white/10 font-black text-white text-sm">
              {app.fullName.trim().split(" ").slice(0, 2).map(w => w[0]?.toUpperCase()).join("")}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-black text-white leading-tight truncate">{app.fullName}</h2>
              <p className="text-xs text-white/50 truncate">{app.roleTitle}</p>
            </div>
          </div>
          {(() => {
            const s = STAGES.find(st => st.key === app.interviewStage)
            return s ? (
              <div className="mt-2">
                <span className={cn("inline-flex px-2.5 py-0.5 text-xs font-bold rounded-full text-white", s.color)}>{s.label}</span>
              </div>
            ) : null
          })()}
        </div>

        {/* Scrollable info content */}
        <div className="flex-1 min-h-0 overflow-y-auto">
            <div className="px-5 py-4 space-y-4">
              {/* Offer stage: final status panel — shown first */}
              {app.interviewStage === "offer" && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400 mb-1.5">Offer Status</p>
                  <div className="bg-white dark:bg-ink-800 border border-ink-200 dark:border-white/[0.08] p-4 space-y-3">
                    <InfoRow icon={FileText} label="Current Status" value={app.finalStatus} />
                    {app.offeredCtc && <InfoRow icon={FileText} label="Offered CTC" value={app.offeredCtc} />}
                    {app.expectedDoj && <InfoRow icon={CalendarDays} label="Expected DOJ" value={app.expectedDoj} />}
                    <div className="flex gap-2 items-end">
                      <div className="flex-1 flex flex-col gap-1">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Update Status</label>
                        <select value={offerStatus} onChange={e => setOfferStatus(e.target.value)}
                          className="w-full border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-700 text-ink-900 dark:text-white px-2.5 py-1.5 text-xs rounded focus:outline-none focus:ring-2 focus:ring-brand-500">
                          <option value="">— select —</option>
                          {OFFER_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <button onClick={saveOfferStatus} disabled={savingOffer || !offerStatus || offerStatus === app.finalStatus}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-brand-600 text-white rounded hover:bg-brand-700 disabled:opacity-40 transition-colors">
                        {savingOffer && <Loader2 className="size-3 animate-spin" />} Save
                      </button>
                    </div>
                  </div>
                </div>
              )}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400 mb-1.5">Contact</p>
                <div className="bg-white dark:bg-ink-800 border border-ink-200 dark:border-white/[0.08] px-4">
                  <InfoRow icon={Mail} label="Email" value={app.email} link={`mailto:${app.email}`} />
                  <InfoRow icon={Phone} label="Phone" value={app.phone} />
                  <InfoRow icon={MapPin} label="Location" value={app.currentLocation} />
                </div>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400 mb-1.5">Professional</p>
                <div className="bg-white dark:bg-ink-800 border border-ink-200 dark:border-white/[0.08] px-4">
                  <InfoRow icon={Briefcase} label="Current Company" value={app.currentCompany} />
                  <InfoRow icon={Briefcase} label="Designation" value={app.currentDesignation} />
                  <InfoRow icon={Clock} label="Total Experience" value={app.totalExperience} />
                  <InfoRow icon={Clock} label="Relevant Experience" value={app.relevantExperience} />
                  <InfoRow icon={Clock} label="Notice Period (days)" value={app.noticePeriod} />
                  <InfoRow icon={FileText} label="Current CTC" value={app.currentCtc} />
                  <InfoRow icon={FileText} label="Expected CTC" value={app.expectedCtc} />
                  <InfoRow icon={Link2} label="LinkedIn" value={app.linkedinUrl} link={app.linkedinUrl ?? undefined} />
                </div>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400 mb-1.5">ATS Info</p>
                <div className="bg-white dark:bg-ink-800 border border-ink-200 dark:border-white/[0.08] px-4">
                  <InfoRow icon={Users} label="Source" value={app.source} />
                  <InfoRow icon={Users} label="Screened By" value={app.screenedBy} />
                  <InfoRow icon={FileText} label="Screening Notes" value={app.screeningNotes} />
                  {app.rejectionReason && (
                    <div className="py-2.5 border-b border-ink-100 dark:border-white/[0.06] last:border-0">
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-rose-500 mb-1">Rejection Reason</p>
                      <p className="text-xs text-rose-700 dark:text-rose-300 leading-relaxed">{app.rejectionReason}</p>
                    </div>
                  )}
                  {app.internalNotes && (
                    <div className="py-2.5 border-b border-ink-100 dark:border-white/[0.06] last:border-0">
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-400 mb-1">Internal Notes</p>
                      <p className="text-xs text-ink-700 dark:text-ink-300 leading-relaxed">{app.internalNotes}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
        </div>
      </div>{/* end left column */}

      {/* ── RIGHT COLUMN ── resume, full height */}
      <div className="flex-1 relative overflow-hidden bg-ink-100 dark:bg-ink-950">
            {fileUrl && (
              <div className="absolute top-3 right-3 z-10 flex gap-2">
                <a href={fileUrl} download
                  className="inline-flex items-center gap-1.5 bg-ink-900/80 backdrop-blur text-white px-3 py-1.5 text-xs font-bold rounded hover:bg-ink-900 transition-colors">
                  Download
                </a>
                <a href={fileUrl} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1.5 bg-ink-900/80 backdrop-blur text-white px-3 py-1.5 text-xs font-bold rounded hover:bg-ink-900 transition-colors">
                  <ExternalLink className="size-3" /> Open
                </a>
              </div>
            )}
            <div className="relative w-full h-full">
              {resumeLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-ink-400 z-10">
                  <FileText className="size-8 animate-pulse opacity-40" />
                  <p className="text-xs">Loading resume…</p>
                </div>
              )}
              {!resumeLoading && resumeFailed && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-ink-400">
                  <FileText className="size-10 opacity-30" />
                  <p className="text-sm">Preview unavailable — use Download.</p>
                </div>
              )}
              {/* DOCX — always mounted */}
              <div ref={resumeContainerRef} className="w-full h-full overflow-auto bg-white p-2"
                style={{ display: !resumeIsDocx || resumeLoading || resumeFailed ? "none" : undefined }} />
              {/* DOC */}
              {resumeIsDoc && !resumeLoading && !resumeFailed && resumeHtml !== null && (
                <div className="w-full h-full overflow-auto bg-white p-6 prose prose-sm max-w-none"
                  dangerouslySetInnerHTML={{ __html: resumeHtml }} />
              )}
              {/* PDF */}
              {resumeIsPdf && !resumeLoading && !resumeFailed && resumeBlobUrl && (
                <object data={`${resumeBlobUrl}#toolbar=0&navpanes=0&view=FitH`} type="application/pdf" className="w-full h-full block">
                  <div className="flex flex-col items-center justify-center h-full gap-2 text-ink-400">
                    <p className="text-sm">Cannot preview PDF.</p>
                    <a href={resumeBlobUrl} target="_blank" rel="noreferrer" className="text-xs underline text-brand-600">Open file</a>
                  </div>
                </object>
              )}
              {/* No file */}
              {!fileUrl && !resumeLoading && (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-ink-400">
                  <FileText className="size-12 opacity-20" />
                  <p className="text-sm font-medium">No resume uploaded</p>
                </div>
              )}
            </div>
      </div>

    </div>
  )
}

/* ── Kanban card ─────────────────────────────────────────────────────────────── */

function KanbanCard({ app, stageIdx, onSelect, onOpenWithMove, onFeedback }: {
  app: App; stageIdx: number
  onSelect: () => void
  onOpenWithMove: (stage: StageKey) => void
  onFeedback: () => void
}) {
  const nextStage = STAGES[stageIdx + 1]
  const isInterviewStage = ["l1", "l2", "l3"].includes(app.interviewStage)
  const roundSelected = app.currentRoundStatus === "Selected"
  const feedbackPending = isInterviewStage && app.currentRoundDate && app.currentRoundStatus === "Scheduled"
    && new Date(app.currentRoundDate) < new Date()

  return (
    <article
      className="rounded-lg border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-900 transition-shadow hover:shadow-md"
    >
      {/* Top strip — click to open drawer */}
      <div className="p-3.5 pb-2" onClick={onSelect}>
        <div className="flex items-start gap-2.5">
          <PersonAvatar name={app.fullName} />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink-900 dark:text-white truncate">{app.fullName}</p>
            <p className="text-xs text-ink-500 dark:text-ink-400 truncate">{app.roleTitle}</p>
          </div>
        </div>

        {/* Key fields — role & experience only */}
        <div className="mt-2 ml-7 space-y-1">
          {(app.totalExperience || app.relevantExperience) && (
            <div className="flex items-center gap-1 text-xs text-ink-500 dark:text-ink-400">
              <Clock className="size-3 shrink-0" />
              <span>{app.totalExperience ? `${app.totalExperience} yrs` : ""}{app.relevantExperience ? ` · ${app.relevantExperience} rel.` : ""}</span>
            </div>
          )}
          {feedbackPending && (
            <span className="inline-flex px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300">Feedback Pending</span>
          )}
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex gap-2 border-t border-ink-200 dark:border-white/10 px-3.5 py-2.5" onClick={e => e.stopPropagation()}>
        {isInterviewStage ? (
          <div className="flex w-full flex-col items-end gap-1.5">
            {nextStage && roundSelected && (
              <button onClick={() => onOpenWithMove(nextStage.key as StageKey)}
                className="w-full inline-flex items-center justify-center gap-1 text-xs font-bold border border-brand-600 text-brand-600 dark:text-brand-400 px-2.5 py-1 rounded hover:bg-brand-50 dark:hover:bg-brand-500/10 transition-colors">
                {nextStage.label} →
              </button>
            )}
            <button onClick={onFeedback}
              className="w-full inline-flex items-center justify-center gap-1 text-xs font-bold bg-brand-600 text-white px-2.5 py-1 rounded hover:bg-brand-700 transition-colors">
              <MessageSquare className="size-3" /> {roundSelected ? "Edit Feedback" : "Feedback"}
            </button>
          </div>
        ) : app.interviewStage === "offer" ? (
          <a href={`/hub/talent/offer-letter?applicantId=${app.id}&name=${encodeURIComponent(app.fullName)}&role=${encodeURIComponent(app.roleTitle)}&location=${encodeURIComponent(app.currentLocation ?? "")}&ctc=${encodeURIComponent(app.offeredCtc ?? app.expectedCtc ?? "")}`}
            className="ml-auto inline-flex items-center gap-1.5 text-xs font-bold bg-brand-600 text-white px-3 py-1.5 rounded hover:bg-brand-700 transition-colors">
            <Send className="size-3" /> Send Offer →
          </a>
        ) : nextStage ? (
          <button onClick={() => onOpenWithMove(nextStage.key as StageKey)}
            className="ml-auto inline-flex items-center gap-1 text-xs font-bold bg-brand-600 text-white px-2.5 py-1 rounded hover:bg-brand-700 transition-colors">
            {nextStage.label} →
          </button>
        ) : null}
      </div>
    </article>
  )
}

/* ── Standalone stage-move modal (kanban card quick-move, no drawer) ─────────── */

function StageMoveModal({ app, target, data, onChange, moving, onMove, onClose }: {
  app: App; target: StageKey
  data: TransitionData; onChange: (d: TransitionData) => void
  moving: boolean; onMove: () => void; onClose: () => void
}) {
  const currentUser = useCurrentUserName()
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 bg-white dark:bg-ink-800 rounded-xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden border border-ink-200 dark:border-white/10">
        <div className="flex items-center justify-between px-6 py-4 border-b border-ink-200 dark:border-white/10">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400">Move to stage</p>
            <h3 className={cn("text-sm font-black mt-0.5", target === "rejected" ? "text-rose-600 dark:text-rose-400" : "text-ink-900 dark:text-white")}>
              {target === "rejected" ? "Reject Candidate" : `→ ${STAGES.find(s => s.key === target)?.label}`}
            </h3>
            <p className="text-[10px] text-ink-400 mt-0.5">{app.fullName} · {app.roleTitle}</p>
          </div>
          <button onClick={onClose}
            className="size-7 rounded-full bg-ink-100 dark:bg-white/10 hover:bg-ink-200 dark:hover:bg-white/20 flex items-center justify-center text-ink-500 dark:text-ink-300 transition-colors">
            <X className="size-3.5" />
          </button>
        </div>
        <div className="overflow-y-auto max-h-[60vh] px-6 py-5">
          <StageTransitionForm target={target} data={data} onChange={onChange} currentUser={currentUser} />
        </div>
        <div className="flex items-center gap-3 px-6 py-4 border-t border-ink-200 dark:border-white/10">
          <button onClick={onMove} disabled={moving}
            className={cn("inline-flex items-center gap-2 px-5 py-2 text-sm font-bold rounded transition-colors disabled:opacity-50",
              target === "rejected" ? "bg-rose-600 hover:bg-rose-700 text-white" : "bg-brand-600 hover:bg-brand-700 text-white")}>
            {moving && <Loader2 className="size-4 animate-spin" />}
            {moving ? "Moving…" : target === "rejected" ? "Confirm Rejection" : "Confirm & Move"}
          </button>
          <button onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-ink-500 hover:text-ink-900 dark:hover:text-white transition-colors">
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

/* ── Main page ───────────────────────────────────────────────────────────────── */

export function InterviewStages() {
  const [apps, setApps] = useState<App[]>([])
  const [selected, setSelected] = useState<App | null>(null)
  const [drawerMoveTarget, setDrawerMoveTarget] = useState<StageKey | undefined>(undefined)
  const [moveModal, setMoveModal] = useState<{ app: App; target: StageKey } | null>(null)
  const [moveModalMoving, setMoveModalMoving] = useState(false)
  const [moveModalData, setMoveModalData] = useState<TransitionData>({})
  const [feedbackTarget, setFeedbackTarget] = useState<{ app: App; roundNo: number } | null>(null)
  const [roundsRefreshKey, setRoundsRefreshKey] = useState(0)
  const [filterRole, setFilterRole] = useState("")
  const [filterStage, setFilterStage] = useState("")
  const [filterExp, setFilterExp] = useState("")
  const [view, setView] = useState("pipeline")
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [loading, setLoading] = useState(true)

  async function load() {
    try {
      const res = await axios.get(BASE)
      setApps((res.data as { data: App[] }).data ?? [])
    } catch { toast.error("Could not load candidates.") }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])
  useEffect(() => {
    if (view !== "activity") return
    axios.get("/t2.0/authentificationUtilization/talent-logs")
      .then(r => setLogs((r.data as { data: LogEntry[] }).data ?? [])).catch(() => {})
  }, [view])

  const roles = useMemo(() => {
    const seen = new Set<string>(); apps.forEach(a => { if (a.roleTitle) seen.add(a.roleTitle) }); return [...seen].sort()
  }, [apps])

  const pipelineApps = useMemo(() => apps, [apps])

  const visible = useMemo(() => pipelineApps.filter(a => {
    if (filterRole && a.roleTitle !== filterRole) return false
    if (filterStage && a.interviewStage !== filterStage) return false
    if (!matchExp(a.totalExperience, filterExp)) return false
    return true
  }), [pipelineApps, filterRole, filterStage, filterExp])

  const hasFilter = !!(filterRole || filterStage || filterExp)

  function handleMoved(id: number, stage: StageKey) {
    setApps(prev => prev.map(a => a.id === id ? { ...a, interviewStage: stage, currentRoundStatus: null, currentRoundDate: null, currentRoundInterviewer: null } : a))
    setSelected(prev => prev?.id === id ? { ...prev, interviewStage: stage } : prev)
  }

  function handleAppUpdated(updated: App) {
    setApps(prev => prev.map(a => a.id === updated.id ? updated : a))
    setSelected(prev => prev?.id === updated.id ? updated : prev)
  }

  function handleFeedbackSaved(_rounds: Round[], updatedApp?: App) {
    setRoundsRefreshKey(k => k + 1)
    if (updatedApp) {
      handleAppUpdated(updatedApp)
      if (updatedApp.interviewStage === "rejected") setSelected(null)
    } else {
      load()
    }
  }

  async function quickMove(app: App, stage: StageKey) {
    // Optimistic update — move card immediately, revert on failure
    const prevStage = app.interviewStage
    handleMoved(app.id, stage)
    try {
      await axios.patch(`${BASE}/${app.id}/interview-stage`, { stage })
      toast.success(`${app.fullName} → ${stage === "rejected" ? "Rejected" : STAGES.find(s => s.key === stage)?.label}`)
    } catch {
      handleMoved(app.id, prevStage)
      toast.error("Failed to move — reverted.")
    }
  }


  const stats = [
    { label: "Active candidates", value: String(apps.filter(a => a.interviewStage !== "rejected").length) },
    { label: "Screened", value: String(apps.filter(a => ["screened","l1","l2","l3","offer"].includes(a.interviewStage)).length) },
    { label: "In Interviews", value: String(apps.filter(a => ["l1","l2","l3"].includes(a.interviewStage)).length) },
    { label: "At Offer", value: String(apps.filter(a => a.interviewStage === "offer").length) },
  ]

  if (selected) {
    return (
      <div className="-mx-6 -mt-6 flex flex-col overflow-hidden" style={{ height: "calc(100vh - 56px)" }}>
        <CandidateDrawer
          app={selected}
          initialMoveTarget={drawerMoveTarget}
          onClose={() => { setSelected(null); setDrawerMoveTarget(undefined) }}
          onMoved={(id, stage) => { handleMoved(id, stage); setSelected(null); setDrawerMoveTarget(undefined) }}
          onAppUpdated={handleAppUpdated}
          roundsRefreshKey={roundsRefreshKey}
        />
        {feedbackTarget && (
          <FeedbackModal
            app={feedbackTarget.app}
            roundNo={feedbackTarget.roundNo}
            onClose={() => setFeedbackTarget(null)}
            onSaved={(rounds, updatedApp) => { handleFeedbackSaved(rounds, updatedApp); setFeedbackTarget(null) }}
          />
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Talent Acquisition" title="Interview Tracker"
        description="Drag candidates between stages or use the quick-move buttons. Click a card for full details & interview rounds." />
      <StatGrid stats={stats} />

      <TabBar tabs={[{ key: "pipeline", label: "Pipeline" }, { key: "activity", label: "Activity Log" }]} active={view} onChange={setView} />

      {view === "pipeline" && (
        <>
          <div className="border border-ink-200 dark:border-white/10 bg-white dark:bg-ink-900 px-5 py-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-widest text-ink-500 dark:text-ink-400">Filters</span>
              {hasFilter && <button onClick={() => { setFilterRole(""); setFilterStage(""); setFilterExp("") }}
                className="text-xs font-semibold uppercase tracking-widest text-brand-600 dark:text-brand-400 hover:opacity-80">Reset</button>}
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Role</label>
                <NativeSelect value={filterRole} onChange={e => setFilterRole(e.target.value)} aria-label="Role">
                  <option value="">All roles</option>
                  {roles.map(r => <option key={r} value={r}>{r}</option>)}
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Stage</label>
                <NativeSelect value={filterStage} onChange={e => setFilterStage(e.target.value)} aria-label="Stage">
                  <option value="">All stages</option>
                  {STAGES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">Experience</label>
                <NativeSelect value={filterExp} onChange={e => setFilterExp(e.target.value)} aria-label="Experience">
                  {EXP_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </NativeSelect>
              </div>
            </div>
            {hasFilter && <p className="mt-3 text-xs text-ink-400 tabular-nums">{visible.length} of {pipelineApps.length} candidates</p>}
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20 text-sm text-ink-400 gap-2">
              <Loader2 className="size-4 animate-spin" /> Loading candidates…
            </div>
          ) : (
            <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
              <div className="grid min-w-[1200px] grid-cols-6 gap-4">
                {STAGES.filter(s => s.key !== "rejected").map((s, si) => {
                  const list = visible.filter(a => a.interviewStage === s.key)
                  return (
                    <section key={s.key}
                      className="flex flex-col rounded-xl border border-ink-200 dark:border-white/10 bg-ink-50 dark:bg-white/[0.03]">
                      <header className="flex items-center justify-between border-b border-ink-200 dark:border-white/10 px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className={cn("size-2 rounded-full", s.color)} />
                          <div>
                            <h2 className="text-sm font-semibold">{s.label}</h2>
                            <p className="text-xs text-ink-500 dark:text-ink-400">{s.hint}</p>
                          </div>
                        </div>
                        <span className="tabular-nums rounded-full bg-white dark:bg-ink-900 px-2 py-0.5 text-xs font-semibold">{list.length}</span>
                      </header>
                      <div className="flex flex-1 flex-col gap-3 p-3 min-h-[200px]">
                        {list.length === 0 && (
                          <p className="py-8 text-center text-xs text-ink-500 dark:text-ink-400">No candidates</p>
                        )}
                        {list.map(a => (
                          <KanbanCard key={a.id} app={a} stageIdx={si}
                            onSelect={() => { setDrawerMoveTarget(undefined); setSelected(a) }}
                            onOpenWithMove={(stage) => {
                              setMoveModalData({
                                sourcedBy: a.source ?? "",
                                screenedBy: a.screenedBy ?? "",
                                expectedCtc: a.expectedCtc ?? "",
                                noticePeriod: a.noticePeriod ?? "",
                                referralEmployeeId: a.referralEmployeeId ?? "",
                              })
                              setMoveModal({ app: a, target: stage })
                            }}
                            onFeedback={() => {
                              const roundNo = { l1: 1, l2: 2, l3: 3 }[a.interviewStage as string] ?? 1
                              setFeedbackTarget({ app: a, roundNo })
                            }}
                          />
                        ))}
                      </div>
                    </section>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}

      {view === "activity" && (
        <div className="bg-white dark:bg-ink-900 border border-ink-200 dark:border-white/10">
          {logs.length === 0 ? (
            <div className="flex items-center gap-2 px-6 py-10 text-sm text-ink-400">
              <Activity className="size-4" /> No activity recorded yet.
            </div>
          ) : logs.map((l, i) => (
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
      )}

      {/* Stage move modal — opened from kanban card buttons, never opens the drawer */}
      {moveModal && (
        <StageMoveModal
          app={moveModal.app}
          target={moveModal.target}
          data={moveModalData}
          onChange={setMoveModalData}
          moving={moveModalMoving}
          onMove={async () => {
            const { app: mApp, target } = moveModal
            if (target === "rejected" && !moveModalData.rejectionReason?.trim()) {
              toast.error("Please enter a reason for rejection."); return
            }
            if (target === "screened") {
              if (!moveModalData.sourcedBy?.trim()) { toast.error("Please select a source platform."); return }
              if (moveModalData.sourcedBy === "Employee Referral" && !moveModalData.referralEmployeeId?.trim()) { toast.error("Please enter the referring employee's ID."); return }
              if (!moveModalData.screenedBy?.trim()) { toast.error("Please select who is screening."); return }
            }
            if (target === "l1") {
              if (!moveModalData.r1Date?.trim()) { toast.error("Please select a date & time for Interview 1."); return }
              if (!moveModalData.r1Interviewer?.trim()) { toast.error("Please select an interviewer for Interview 1."); return }
              if ((moveModalData.r1Mode ?? "video_call") !== "phone_call" && !moveModalData.r1Link?.trim()) { toast.error("Please enter a meeting link / venue for Interview 1."); return }
            }
            if (target === "l2") {
              if (!moveModalData.r2Date?.trim()) { toast.error("Please select a date & time for Interview 2."); return }
              if (!moveModalData.r2Interviewer?.trim()) { toast.error("Please select an interviewer for Interview 2."); return }
              if ((moveModalData.r2Mode ?? "video_call") !== "phone_call" && !moveModalData.r2Link?.trim()) { toast.error("Please enter a meeting link / venue for Interview 2."); return }
            }
            if (target === "l3") {
              if (!moveModalData.r3Date?.trim()) { toast.error("Please select a date & time for Interview 3."); return }
              if (!moveModalData.r3Interviewer?.trim()) { toast.error("Please select an interviewer for Interview 3."); return }
              if ((moveModalData.r3Mode ?? "video_call") !== "phone_call" && !moveModalData.r3Link?.trim()) { toast.error("Please enter a meeting link / venue for Interview 3."); return }
            }
            setMoveModalMoving(true)
            try {
              await axios.patch(`${BASE}/${mApp.id}/interview-stage`, {
                stage: target,
                note: moveModalData.note?.trim() || undefined,
                sourcedBy: moveModalData.sourcedBy?.trim() || undefined,
                referralEmployeeId: moveModalData.referralEmployeeId?.trim() || undefined,
                screenedBy: moveModalData.screenedBy?.trim() || undefined,
                screeningNotes: moveModalData.screeningNotes?.trim() || undefined,
                expectedCtc: moveModalData.expectedCtc?.trim() || undefined,
                noticePeriod: moveModalData.noticePeriod?.trim() || undefined,
                rejectionReason: moveModalData.rejectionReason?.trim() || undefined,
                offeredCtc: moveModalData.offeredCtc?.trim() || undefined,
                expectedDoj: moveModalData.expectedDoj?.trim() || undefined,
                // interview schedule fields
                interviewDate: (target === "l1" ? moveModalData.r1Date : target === "l2" ? moveModalData.r2Date : target === "l3" ? moveModalData.r3Date : undefined) || undefined,
                interviewerName: (target === "l1" ? moveModalData.r1Interviewer : target === "l2" ? moveModalData.r2Interviewer : target === "l3" ? moveModalData.r3Interviewer : undefined) || undefined,
                interviewMode: (target === "l1" ? moveModalData.r1Mode : target === "l2" ? moveModalData.r2Mode : target === "l3" ? moveModalData.r3Mode : undefined) || undefined,
                interviewLink: (target === "l1" ? moveModalData.r1Link : target === "l2" ? moveModalData.r2Link : target === "l3" ? moveModalData.r3Link : undefined) || undefined,
              })
              handleMoved(mApp.id, target)
              toast.success(`${mApp.fullName} → ${target === "rejected" ? "Rejected" : STAGES.find(s => s.key === target)?.label}`)
              setMoveModal(null)
            } catch (e: any) {
              toast.error(e?.response?.data?.message ?? "Failed to move stage.")
            } finally { setMoveModalMoving(false) }
          }}
          onClose={() => setMoveModal(null)}
        />
      )}

      {feedbackTarget && (
        <FeedbackModal
          app={feedbackTarget.app}
          roundNo={feedbackTarget.roundNo}
          onClose={() => setFeedbackTarget(null)}
          onSaved={(rounds, updatedApp) => { handleFeedbackSaved(rounds, updatedApp); setFeedbackTarget(null) }}
        />
      )}
    </div>
  )
}
