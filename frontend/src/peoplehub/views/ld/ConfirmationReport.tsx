import { useState, useMemo } from "react";
import axios from "axios";
import {
  UserCheck, AlertTriangle, Clock, CheckCircle2, Search, ChevronDown, ChevronUp,
  FileDown, ArrowRight, Star, TrendingUp, TrendingDown, Minus,
} from "lucide-react";
import {
  Button, Card, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
  Select, SelectItem, Textarea, addToast,
} from "@/components/ui";
import { Header, Stat, Avatar, ok, fail, useLoad } from "@/peoplehub/views/hrms/common";
import { LD_BASE } from "./TrainingModules";

// ── Types ─────────────────────────────────────────────────────────────────────
type RMRecommendation = "Confirm" | "Extend" | "PIP";
type HRDecision = "Approved" | "Sent back" | null;
type ReportStatus = "Pending RM" | "Pending HR" | "Approved" | "Sent back";

interface MilestoneRating { milestone: string; avg: number }

interface ReportRow {
  id: number;
  employeeId: number;
  employeeName: string;
  department: string;
  joiningDate: string;
  probationEnd: string;
  trainer: string;
  reportingManager: string;
  // Auto-filled data
  moduleCompletion: number;        // % of assigned modules completed
  modulesCompleted: number;
  modulesTotal: number;
  milestoneRatings: MilestoneRating[]; // W2, 30, 60, 90
  candidateFeedbackAvg: number | null;
  attendancePct: number;
  atRiskFlags: number;             // count of "At risk" trainer feedbacks
  // RM decision
  rmRecommendation: RMRecommendation | null;
  rmRemarks: string;
  rmSubmittedOn: string | null;
  // HR decision
  hrDecision: HRDecision;
  hrRemarks: string;
  hrDecidedOn: string | null;
  status: ReportStatus;
}

// ── API types ─────────────────────────────────────────────────────────────────
interface ApiConfirmation {
  id: number; trainee_id: number; joining_date: string; department: string | null;
  employee_name: string; Designation: string | null; trainer_name: string | null; rm_name: string | null;
  rm_decision: string | null; rm_notes: string | null; rm_decided_at: string | null; rm_decided_by_name: string | null;
  hr_decision: string | null; hr_notes: string | null; hr_decided_at: string | null;
  status: string; completed_milestones: string | null; is_at_risk: number | null;
  days_since_joining: number;
}

function mapConfirmationToRow(c: ApiConfirmation): ReportRow {
  const milestoneRatings: MilestoneRating[] = [];
  const statusMap: Record<string, ReportStatus> = {
    "Pending": "Pending RM", "RM Done": "Pending HR",
    "Confirmed": "Approved", "Extended": "Approved", "PIP": "Approved",
  };
  return {
    id: c.id,
    employeeId: c.trainee_id,
    employeeName: c.employee_name,
    department: c.department ?? "—",
    joiningDate: c.joining_date.slice(0, 10),
    probationEnd: new Date(new Date(c.joining_date).getTime() + 90 * 86_400_000).toISOString().slice(0, 10),
    trainer: c.trainer_name ?? "—",
    reportingManager: c.rm_name ?? "—",
    moduleCompletion: 0,
    modulesCompleted: 0,
    modulesTotal: 0,
    milestoneRatings,
    candidateFeedbackAvg: null,
    attendancePct: 0,
    atRiskFlags: c.is_at_risk ?? 0,
    rmRecommendation: (c.rm_decision as RMRecommendation | null) ?? null,
    rmRemarks: c.rm_notes ?? "",
    rmSubmittedOn: c.rm_decided_at?.slice(0, 10) ?? null,
    hrDecision: c.hr_decision === "Confirm" ? "Approved" : c.hr_decision === "Extend" || c.hr_decision === "PIP" ? "Sent back" : null,
    hrRemarks: c.hr_notes ?? "",
    hrDecidedOn: c.hr_decided_at?.slice(0, 10) ?? null,
    status: (statusMap[c.status] ?? "Pending RM") as ReportStatus,
  };
}


const STATUS_COLOR: Record<ReportStatus, "default" | "warning" | "success" | "danger"> = {
  "Pending RM": "warning", "Pending HR": "warning", Approved: "success", "Sent back": "danger",
};

const REC_COLOR: Record<RMRecommendation, "success" | "warning" | "danger"> = {
  Confirm: "success", Extend: "warning", PIP: "danger",
};

// ── Trend icon ────────────────────────────────────────────────────────────────
function Trend({ ratings }: { ratings: MilestoneRating[] }) {
  if (ratings.length < 2) return <Minus size={14} className="text-ink-400" />;
  const last = ratings[ratings.length - 1]!.avg;
  const prev = ratings[ratings.length - 2]!.avg;
  if (last > prev) return <TrendingUp size={14} className="text-emerald-500" />;
  if (last < prev) return <TrendingDown size={14} className="text-rose-500" />;
  return <Minus size={14} className="text-ink-400" />;
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function ConfirmationReport() {
  const { d: rawReports, load: reloadReports } = useLoad<ApiConfirmation[]>(LD_BASE + "/confirmation");
  const reports = useMemo<ReportRow[]>(() => {
    if (!rawReports?.length) return [];
    return rawReports.map((c) => mapConfirmationToRow(c));
  }, [rawReports]);

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [rmModalId, setRmModalId] = useState<number | null>(null);
  const [hrModalId, setHrModalId] = useState<number | null>(null);
  const [pipModalId, setPipModalId] = useState<number | null>(null);

  const filtered = useMemo(() => reports.filter((r) => {
    if (search && !r.employeeName.toLowerCase().includes(search.toLowerCase())) return false;
    if (filterStatus && r.status !== filterStatus) return false;
    return true;
  }), [reports, search, filterStatus]);

  const approved = reports.filter((r) => r.status === "Approved").length;
  const pendingHr = reports.filter((r) => r.status === "Pending HR").length;
  const pendingRm = reports.filter((r) => r.status === "Pending RM").length;
  const atRisk = reports.filter((r) => r.atRiskFlags > 0).length;

  const rmReport = rmModalId !== null ? reports.find((r) => r.id === rmModalId) ?? null : null;
  const hrReport = hrModalId !== null ? reports.find((r) => r.id === hrModalId) ?? null : null;
  const pipReport = pipModalId !== null ? reports.find((r) => r.id === pipModalId) ?? null : null;

  return (
    <section className="flex flex-col gap-6">
      <Header eyebrow="L&D" title="Confirmation Report" sub="Auto-compiled probation summary per employee. Reporting manager recommends; HR approves or sends back.">
        <Button size="sm" variant="flat" startContent={<FileDown size={15} />}>Export all PDF</Button>
      </Header>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Confirmed" value={approved} icon={CheckCircle2} tone="emerald" />
        <Stat label="Pending HR" value={pendingHr} icon={Clock} tone="amber" />
        <Stat label="Pending RM" value={pendingRm} icon={UserCheck} />
        <Stat label="At-risk flags" value={atRisk} icon={AlertTriangle} tone="rose" />
      </div>

      <Card className="p-0">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-ink-100 dark:border-white/10">
          <Input size="sm" placeholder="Search employees…" startContent={<Search size={14} className="text-ink-400" />}
            className="w-52" value={search} onValueChange={setSearch} />
          <Select size="sm" placeholder="Status" className="w-40"
            selectedKeys={filterStatus ? [filterStatus] : []}
            onSelectionChange={(k) => setFilterStatus(Array.from(k)[0] as string ?? "")}>
            {(["Pending RM", "Pending HR", "Approved", "Sent back"] as ReportStatus[]).map((s) => (
              <SelectItem key={s}>{s}</SelectItem>
            ))}
          </Select>
          {(search || filterStatus) && (
            <button className="text-xs text-brand-600 hover:underline" onClick={() => { setSearch(""); setFilterStatus(""); }}>Clear</button>
          )}
        </div>

        {/* Report rows */}
        <div className="flex flex-col divide-y divide-ink-50 dark:divide-white/5">
          {filtered.map((r) => (
            <div key={r.id}>
              {/* Summary row */}
              <div
                className="flex items-center gap-3 px-4 py-3 hover:bg-ink-50 dark:hover:bg-white/5 cursor-pointer transition-colors"
                onClick={() => setExpanded(expanded === r.id ? null : r.id)}
              >
                <Avatar name={r.employeeName} size={34} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-ink-900 dark:text-white">{r.employeeName}</p>
                    <Chip size="sm" variant="flat" color={STATUS_COLOR[r.status]}>{r.status}</Chip>
                    {r.atRiskFlags > 0 && (
                      <Chip size="sm" variant="flat" color="danger" startContent={<AlertTriangle size={10} />}>
                        {r.atRiskFlags} flag{r.atRiskFlags > 1 ? "s" : ""}
                      </Chip>
                    )}
                  </div>
                  <p className="text-xs text-ink-400 mt-0.5">
                    {r.department} · Joined {r.joiningDate} · Probation ends {r.probationEnd} · RM: {r.reportingManager}
                  </p>
                </div>
                {/* Quick stats */}
                <div className="hidden sm:flex items-center gap-6 text-xs text-ink-500">
                  <span className="flex items-center gap-1">
                    <CheckCircle2 size={12} className="text-emerald-500" />
                    {r.modulesCompleted}/{r.modulesTotal} modules
                  </span>
                  <span className="flex items-center gap-1">
                    <Star size={12} className="text-amber-400 fill-amber-400" />
                    {r.milestoneRatings.length > 0
                      ? (r.milestoneRatings.reduce((a, m) => a + m.avg, 0) / r.milestoneRatings.length).toFixed(1)
                      : "—"}/5 avg
                  </span>
                  <Trend ratings={r.milestoneRatings} />
                </div>
                {expanded === r.id ? <ChevronUp size={16} className="shrink-0 text-ink-400" /> : <ChevronDown size={16} className="shrink-0 text-ink-400" />}
              </div>

              {/* Expanded detail */}
              {expanded === r.id && (
                <div className="border-t border-ink-100 dark:border-white/10 bg-ink-50/50 dark:bg-white/2 px-6 py-5 flex flex-col gap-6">
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {/* Module completion */}
                    <Panel title="Module completion">
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-2 bg-ink-100 dark:bg-white/10 overflow-hidden">
                          <div className={`h-full ${r.moduleCompletion === 100 ? "bg-emerald-500" : "bg-brand-500"}`}
                            style={{ width: `${r.moduleCompletion}%` }} />
                        </div>
                        <span className="text-sm font-bold tabular-nums">{r.moduleCompletion}%</span>
                      </div>
                      <p className="text-xs text-ink-500 mt-1">{r.modulesCompleted} of {r.modulesTotal} modules completed</p>
                    </Panel>

                    {/* Attendance */}
                    <Panel title="Attendance">
                      <p className={`text-2xl font-extrabold tabular-nums ${r.attendancePct < 85 ? "text-rose-600" : "text-ink-900 dark:text-white"}`}>
                        {r.attendancePct}%
                      </p>
                      {r.attendancePct < 85 && (
                        <p className="text-xs text-rose-600 mt-1 flex items-center gap-1"><AlertTriangle size={11} /> Below 85% threshold</p>
                      )}
                    </Panel>

                    {/* Candidate feedback */}
                    <Panel title="Candidate feedback avg">
                      {r.candidateFeedbackAvg !== null ? (
                        <p className="text-2xl font-extrabold tabular-nums text-ink-900 dark:text-white flex items-center gap-2">
                          <Star size={18} className="text-amber-400 fill-amber-400" />
                          {r.candidateFeedbackAvg}/5
                        </p>
                      ) : (
                        <p className="text-sm text-ink-400">Not submitted yet</p>
                      )}
                    </Panel>
                  </div>

                  {/* Milestone trend */}
                  {r.milestoneRatings.length > 0 && (
                    <Panel title="Trainer feedback trend (avg rating per milestone)">
                      <div className="flex items-end gap-4 h-20">
                        {r.milestoneRatings.map((m, i) => {
                          const pct = (m.avg / 5) * 100;
                          const prev = i > 0 ? r.milestoneRatings[i - 1]!.avg : m.avg;
                          const color = m.avg >= prev ? "bg-emerald-500" : "bg-rose-500";
                          return (
                            <div key={m.milestone} className="flex flex-col items-center gap-1">
                              <span className="text-xs font-bold tabular-nums text-ink-700 dark:text-ink-200">{m.avg}</span>
                              <div className="w-10 bg-ink-100 dark:bg-white/10 flex items-end" style={{ height: 48 }}>
                                <div className={`w-full ${color}`} style={{ height: `${pct}%` }} />
                              </div>
                              <span className="text-xs text-ink-400">{m.milestone}</span>
                            </div>
                          );
                        })}
                      </div>
                    </Panel>
                  )}

                  {/* Flags */}
                  {r.atRiskFlags > 0 && (
                    <div className="flex items-start gap-2 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-4 py-3">
                      <AlertTriangle size={15} className="mt-0.5 shrink-0 text-rose-600" />
                      <p className="text-sm text-rose-700 dark:text-rose-300">
                        {r.atRiskFlags} "At risk" flag{r.atRiskFlags > 1 ? "s" : ""} raised by trainer — review the Employee Feedback page for details.
                      </p>
                    </div>
                  )}

                  {/* RM decision */}
                  {r.rmRecommendation ? (
                    <Panel title={`RM recommendation — ${r.reportingManager} · ${r.rmSubmittedOn}`}>
                      <Chip size="sm" variant="flat" color={REC_COLOR[r.rmRecommendation]}>{r.rmRecommendation}</Chip>
                      {r.rmRemarks && <p className="text-sm text-ink-700 dark:text-ink-200 mt-2 whitespace-pre-line">{r.rmRemarks}</p>}
                    </Panel>
                  ) : (
                    <Panel title="RM recommendation">
                      <p className="text-sm text-ink-400">Awaiting recommendation from {r.reportingManager}.</p>
                    </Panel>
                  )}

                  {/* HR decision */}
                  {r.hrDecision && (
                    <Panel title={`HR decision · ${r.hrDecidedOn}`}>
                      <Chip size="sm" variant="flat" color={r.hrDecision === "Approved" ? "success" : "danger"}>{r.hrDecision}</Chip>
                      {r.hrRemarks && <p className="text-sm text-ink-700 dark:text-ink-200 mt-2 whitespace-pre-line">{r.hrRemarks}</p>}
                    </Panel>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {r.status === "Pending RM" && (
                      <Button size="sm" color="primary" onPress={() => setRmModalId(r.id)}>Submit RM recommendation</Button>
                    )}
                    {r.status === "Pending HR" && (
                      <Button size="sm" color="primary" onPress={() => setHrModalId(r.id)}>HR review</Button>
                    )}
                    {r.rmRecommendation === "PIP" && r.status !== "Approved" && (
                      <Button size="sm" color="danger" variant="flat" startContent={<ArrowRight size={13} />}
                        onPress={() => setPipModalId(r.id)}>
                        Move to PIP
                      </Button>
                    )}
                    <Button size="sm" variant="flat" startContent={<FileDown size={13} />}>Export PDF</Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      {rmReport && <RmModal report={rmReport} onClose={() => { setRmModalId(null); reloadReports(); }} onPip={() => { setRmModalId(null); setPipModalId(rmReport.id); }} />}
      {hrReport && <HrModal report={hrReport} onClose={() => { setHrModalId(null); reloadReports(); }} />}
      {pipReport && <PipModal report={pipReport} onClose={() => setPipModalId(null)} />}
    </section>
  );
}

// ── Panel wrapper ─────────────────────────────────────────────────────────────
function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-2">{title}</p>
      {children}
    </div>
  );
}

// ── RM recommendation modal ───────────────────────────────────────────────────
function RmModal({ report: r, onClose, onPip }: { report: ReportRow; onClose: () => void; onPip: () => void }) {
  const [rec, setRec] = useState<RMRecommendation | "">("");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!rec) { addToast({ title: "Select a recommendation", color: "danger" }); return; }
    setSaving(true);
    try {
      await axios.post(`${LD_BASE}/confirmation/${r.employeeId}/rm`, { decision: rec, notes: remarks || undefined });
      ok("Recommendation submitted", `${rec} recommendation recorded for ${r.employeeName}.`);
      if (rec === "PIP") onPip();
      else onClose();
    } catch (e) { fail("Could not submit")(e); }
    finally { setSaving(false); }
  }

  return (
    <Modal isOpen onClose={onClose} size="lg" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader>RM Recommendation — {r.employeeName}</ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-2">
            {(["Confirm", "Extend", "PIP"] as RMRecommendation[]).map((opt) => (
              <button key={opt} onClick={() => setRec(opt)}
                className={`py-3 text-sm font-semibold border-2 transition-colors ${rec === opt
                  ? opt === "Confirm" ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : opt === "Extend" ? "border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                    : "border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                  : "border-ink-200 dark:border-white/10 text-ink-600 hover:bg-ink-50 dark:hover:bg-white/5"}`}>
                {opt}
              </button>
            ))}
          </div>
          {rec === "PIP" && (
            <div className="flex items-start gap-2 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-4 py-3">
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-rose-600" />
              <p className="text-sm text-rose-700 dark:text-rose-300">
                Selecting PIP will open the PIP form with this employee and your remarks pre-filled.
              </p>
            </div>
          )}
          <Textarea label="Remarks" placeholder="Explain your recommendation in detail…" minRows={3}
            value={remarks} onValueChange={setRemarks} />
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onPress={onClose}>Cancel</Button>
          <Button color="primary" isLoading={saving} onPress={submit}>Submit recommendation</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ── HR review modal ───────────────────────────────────────────────────────────
function HrModal({ report: r, onClose }: { report: ReportRow; onClose: () => void }) {
  const [decision, setDecision] = useState<"Approved" | "Sent back" | "">("");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!decision) { addToast({ title: "Select a decision", color: "danger" }); return; }
    setSaving(true);
    try {
      const hrDecision = decision === "Approved" ? "Confirm" : "Extend";
      await axios.post(`${LD_BASE}/confirmation/${r.employeeId}/hr`, { decision: hrDecision, notes: remarks || undefined });
      ok(`Report ${decision.toLowerCase()}`, `${r.employeeName}'s confirmation report has been ${decision.toLowerCase()}.`);
      onClose();
    } catch (e) { fail("Could not submit")(e); }
    finally { setSaving(false); }
  }

  return (
    <Modal isOpen onClose={onClose} size="lg" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader>HR Review — {r.employeeName}</ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <div className="bg-ink-50 dark:bg-white/5 border border-ink-100 dark:border-white/10 px-4 py-3 text-sm">
            <p className="font-semibold text-ink-900 dark:text-white mb-1">RM: {r.reportingManager} recommends
              <Chip size="sm" variant="flat" color={r.rmRecommendation ? REC_COLOR[r.rmRecommendation] : "default"} className="ml-2">
                {r.rmRecommendation}
              </Chip>
            </p>
            {r.rmRemarks && <p className="text-ink-600 dark:text-ink-300 whitespace-pre-line">{r.rmRemarks}</p>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(["Approved", "Sent back"] as const).map((opt) => (
              <button key={opt} onClick={() => setDecision(opt)}
                className={`py-3 text-sm font-semibold border-2 transition-colors ${decision === opt
                  ? opt === "Approved" ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                  : "border-ink-200 dark:border-white/10 text-ink-600 hover:bg-ink-50 dark:hover:bg-white/5"}`}>
                {opt}
              </button>
            ))}
          </div>
          <Textarea label="Remarks" placeholder={decision === "Sent back" ? "What needs to be clarified or added?" : "Optional approval note…"}
            minRows={3} value={remarks} onValueChange={setRemarks} />
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onPress={onClose}>Cancel</Button>
          <Button color="primary" isLoading={saving} onPress={submit}>Submit decision</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ── Move to PIP modal ─────────────────────────────────────────────────────────
function PipModal({ report: r, onClose }: { report: ReportRow; onClose: () => void }) {
  const [goals, setGoals] = useState(r.rmRemarks || "");
  const [duration, setDuration] = useState("30 days");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!goals.trim()) { addToast({ title: "Add improvement goals", color: "danger" }); return; }
    setSaving(true);
    try {
      ok("PIP created", `Performance Improvement Plan created for ${r.employeeName}.`);
      onClose();
    } catch (e) { fail("Could not create PIP")(e); }
    finally { setSaving(false); }
  }

  return (
    <Modal isOpen onClose={onClose} size="lg" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="flex items-center gap-2 text-rose-600">
          <AlertTriangle size={18} /> Move to PIP — {r.employeeName}
        </ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
            This will create a Performance Improvement Plan for {r.employeeName}. The report will be linked to this PIP.
            Source: Confirmation Report #{r.id}.
          </div>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div><p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-1">Employee</p><p className="text-ink-900 dark:text-white">{r.employeeName}</p></div>
            <div><p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-1">Department</p><p className="text-ink-900 dark:text-white">{r.department}</p></div>
            <div><p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-1">Reporting manager</p><p className="text-ink-900 dark:text-white">{r.reportingManager}</p></div>
            <div><p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-1">Trainer</p><p className="text-ink-900 dark:text-white">{r.trainer}</p></div>
          </div>
          <Select label="PIP duration" selectedKeys={[duration]}
            onSelectionChange={(k) => setDuration(Array.from(k)[0] as string ?? "30 days")}>
            <SelectItem key="30 days">30 days</SelectItem>
            <SelectItem key="60 days">60 days</SelectItem>
            <SelectItem key="90 days">90 days</SelectItem>
          </Select>
          <Textarea label="Improvement goals" isRequired placeholder="Specific, measurable goals the employee must meet…"
            minRows={3} value={goals} onValueChange={setGoals} />
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onPress={onClose}>Cancel</Button>
          <Button color="danger" isLoading={saving} onPress={submit}>Create PIP</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
