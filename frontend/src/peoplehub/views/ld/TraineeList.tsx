import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Users, AlertTriangle, CheckCircle2, Search, Plus, Calendar } from "lucide-react";
import { Button, Card, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem } from "@/components/ui";
import { Header, Stat, Avatar, Empty, ok, fail, useLoad } from "@/peoplehub/views/hrms/common";
import { LD_BASE } from "./TrainingModules";

// ── Types ─────────────────────────────────────────────────────────────────────
type FeedbackStage = "W2" | "30" | "60" | "90" | "M3";
type StageStatus = "pending" | "done" | "overdue" | "upcoming";

interface FeedbackStatus {
  stage: FeedbackStage;
  status: StageStatus;
  dueDate: string;
  completedOn?: string;
}

interface TraineeRow {
  id: number;
  name: string;
  department: string;
  modules: { id: number; title: string; progress: number }[];
  trainer: string;
  reportingManager: string;
  joiningDate: string;
  probationDay: number;    // current day in probation
  probationTotal: number;  // e.g. 90
  overallProgress: number; // 0–100 across all modules
  nextFeedbackDue: string | null;
  feedback: FeedbackStatus[];
}

// ── API types ─────────────────────────────────────────────────────────────────
interface ApiTrainee {
  id: number; user_id: number; joining_date: string; department: string | null;
  status: string; trainer_name: string | null; rm_name: string | null;
  employee_name: string; days_since_joining: number;
  feedback_count: number; is_at_risk: number; confirmation_status: string | null;
}
interface ApiScheduleRule { id: number; milestone: string; label: string; trigger_day: number }
interface ApiFeedbackRec { trainee_id: number; milestone: string; type: string; submitted_at: string | null }

const DEFAULT_SCHEDULE: Record<string, number> = { W2: 14, "30": 30, "60": 60, "90": 90, M3: 85 };
const STAGES: FeedbackStage[] = ["W2", "30", "60", "90", "M3"];

function computeStages(trainee: ApiTrainee, feedbackRecs: ApiFeedbackRec[], scheduleMap: Record<string, number>): FeedbackStatus[] {
  const joiningMs = new Date(trainee.joining_date).getTime();
  const todayMs = Date.now();
  return STAGES.map((stage) => {
    const triggerDay = scheduleMap[stage] ?? DEFAULT_SCHEDULE[stage] ?? 30;
    const dueMs = joiningMs + triggerDay * 86_400_000;
    const dueDate = new Date(dueMs).toISOString().slice(0, 10);
    const done = feedbackRecs.some((f) => f.trainee_id === trainee.id && f.milestone === stage);
    const status: StageStatus = done ? "done"
      : dueMs < todayMs - 86_400_000 ? "overdue"
      : dueMs <= todayMs + 7 * 86_400_000 ? "pending"
      : "upcoming";
    return { stage, status, dueDate };
  });
}


// ── Stage chip ────────────────────────────────────────────────────────────────
const STAGE_COLOR: Record<StageStatus, string> = {
  done: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  overdue: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  upcoming: "bg-ink-100 text-ink-500 dark:bg-white/5 dark:text-ink-400",
};

function StageChip({ stage, status }: { stage: FeedbackStage; status: StageStatus }) {
  return (
    <span className={`inline-flex items-center justify-center rounded-sm px-1.5 py-0.5 text-[10px] font-bold leading-none ${STAGE_COLOR[status]}`} title={status}>
      {stage}
    </span>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function TraineeList() {
  const navigate = useNavigate();
  const { d: rawTrainees, loading, load } = useLoad<ApiTrainee[]>(LD_BASE + "/trainees");
  const { d: scheduleRules } = useLoad<ApiScheduleRule[]>(LD_BASE + "/settings/schedule");
  const { d: allFeedback } = useLoad<ApiFeedbackRec[]>(LD_BASE + "/feedback");

  const scheduleMap = useMemo<Record<string, number>>(() => {
    const m: Record<string, number> = { ...DEFAULT_SCHEDULE };
    (scheduleRules ?? []).forEach((r) => { m[r.milestone] = r.trigger_day; });
    return m;
  }, [scheduleRules]);

  const trainees = useMemo<TraineeRow[]>(() => {
    if (!rawTrainees?.length) return [];
    return rawTrainees.map((t) => {
      const stages = computeStages(t, allFeedback ?? [], scheduleMap);
      const nextPending = stages.find((s) => s.status === "pending" || s.status === "overdue");
      return {
        id: t.id,
        name: t.employee_name,
        department: t.department ?? "—",
        modules: [],
        trainer: t.trainer_name ?? "—",
        reportingManager: t.rm_name ?? "—",
        joiningDate: t.joining_date.slice(0, 10),
        probationDay: Math.min(t.days_since_joining, 90),
        probationTotal: 90,
        overallProgress: 0,
        nextFeedbackDue: nextPending?.dueDate ?? null,
        feedback: stages,
      };
    });
  }, [rawTrainees, allFeedback, scheduleMap, loading]);

  const [search, setSearch] = useState("");
  const [filterTrainer, setFilterTrainer] = useState("");
  const [filterDept, setFilterDept] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [assignOpen, setAssignOpen] = useState(false);

  const trainers = [...new Set(trainees.map((t) => t.trainer))];
  const departments = [...new Set(trainees.map((t) => t.department))];

  const filtered = useMemo(() => trainees.filter((t) => {
    if (search && !t.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (filterTrainer && t.trainer !== filterTrainer) return false;
    if (filterDept && t.department !== filterDept) return false;
    return true;
  }), [trainees, search, filterTrainer, filterDept]);

  const overdue = trainees.filter((t) => t.feedback.some((f) => f.status === "overdue")).length;
  const allDone = trainees.filter((t) => t.feedback.every((f) => f.status === "done")).length;
  const dueToday = trainees.filter((t) => t.feedback.some((f) => f.status === "pending")).length;

  const toggleSelect = (id: number) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleAll = () => setSelected(selected.size === filtered.length ? new Set() : new Set(filtered.map((t) => t.id)));
  const allSelected = filtered.length > 0 && selected.size === filtered.length;

  return (
    <section className="flex flex-col gap-6">
      <Header eyebrow="L&D" title="Trainee List" sub="Every joiner's training assignment, day counter and feedback milestone status.">
        <Button size="sm" color="primary" startContent={<Plus size={15} />} isDisabled={selected.size === 0} onPress={() => setAssignOpen(true)}>
          Assign modules {selected.size > 0 && `(${selected.size})`}
        </Button>
      </Header>

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Total trainees" value={trainees.length} icon={Users} />
        <Stat label="Overdue feedback" value={overdue} icon={AlertTriangle} tone="rose" />
        <Stat label="Feedback due" value={dueToday} icon={Calendar} tone="amber" />
        <Stat label="All stages done" value={allDone} icon={CheckCircle2} tone="emerald" />
      </div>

      <Card className="p-0">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-ink-100 dark:border-white/10">
          <Input
            size="sm" placeholder="Search trainees…" startContent={<Search size={14} className="text-ink-400" />}
            className="w-52" value={search} onValueChange={setSearch}
          />
          <Select size="sm" placeholder="Trainer" className="w-40" selectedKeys={filterTrainer ? [filterTrainer] : []}
            onSelectionChange={(k) => setFilterTrainer(Array.from(k)[0] as string ?? "")}>
            {trainers.map((t) => <SelectItem key={t}>{t}</SelectItem>)}
          </Select>
          <Select size="sm" placeholder="Department" className="w-40" selectedKeys={filterDept ? [filterDept] : []}
            onSelectionChange={(k) => setFilterDept(Array.from(k)[0] as string ?? "")}>
            {departments.map((d) => <SelectItem key={d}>{d}</SelectItem>)}
          </Select>
          {(search || filterTrainer || filterDept) && (
            <button className="text-xs text-brand-600 hover:underline" onClick={() => { setSearch(""); setFilterTrainer(""); setFilterDept(""); }}>
              Clear filters
            </button>
          )}
          {selected.size > 0 && (
            <span className="ml-auto text-xs text-ink-500">{selected.size} selected</span>
          )}
        </div>

        {/* Table */}
        {filtered.length === 0 ? (
          <div className="p-6">
            <Empty icon={Users} title="No trainees found" text="Adjust the search or filters." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-ink-100 dark:border-white/10 text-left text-xs font-semibold text-ink-500 uppercase tracking-wide">
                  <th className="px-4 py-2.5 w-8">
                    <input type="checkbox" checked={allSelected} onChange={toggleAll} className="cursor-pointer" />
                  </th>
                  <th className="px-4 py-2.5">Employee</th>
                  <th className="px-4 py-2.5">Modules</th>
                  <th className="px-4 py-2.5">Trainer</th>
                  <th className="px-4 py-2.5">Rep. Manager</th>
                  <th className="px-4 py-2.5">Day</th>
                  <th className="px-4 py-2.5">Progress</th>
                  <th className="px-4 py-2.5">Feedback stages</th>
                  <th className="px-4 py-2.5">Next due</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => (
                  <tr
                    key={t.id}
                    className={`border-b border-ink-50 dark:border-white/5 transition-colors ${selected.has(t.id) ? "bg-brand-50/60 dark:bg-brand-500/5" : "hover:bg-ink-50 dark:hover:bg-white/5"}`}
                  >
                    <td className="px-4 py-3">
                      <input type="checkbox" checked={selected.has(t.id)} onChange={() => toggleSelect(t.id)} className="cursor-pointer" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Avatar name={t.name} size={30} />
                        <div className="min-w-0">
                          <p className="font-medium text-ink-900 dark:text-white truncate">{t.name}</p>
                          <p className="text-xs text-ink-400">{t.department} · Joined {t.joiningDate}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        {t.modules.map((m) => (
                          <button
                            key={m.id}
                            className="text-left text-xs text-brand-600 hover:underline truncate max-w-[160px]"
                            onClick={() => navigate(`/hub/ld/training/${m.id}`)}
                          >
                            {m.title}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-600 dark:text-ink-300 text-xs">{t.trainer}</td>
                    <td className="px-4 py-3 text-ink-600 dark:text-ink-300 text-xs">{t.reportingManager}</td>
                    <td className="px-4 py-3">
                      <DayCounter day={t.probationDay} total={t.probationTotal} />
                    </td>
                    <td className="px-4 py-3">
                      <ProgressBar pct={t.overallProgress} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        {t.feedback.map((f) => (
                          <StageChip key={f.stage} stage={f.stage} status={f.status} />
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {t.nextFeedbackDue ? (
                        <span className={`text-xs ${isOverdue(t) ? "text-rose-600 font-semibold" : "text-ink-600 dark:text-ink-300"}`}>
                          {t.nextFeedbackDue}
                        </span>
                      ) : (
                        <span className="text-xs text-ink-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-ink-500">
        <span className="font-semibold">Stage colours:</span>
        {(["done", "pending", "overdue", "upcoming"] as StageStatus[]).map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-2.5 rounded-sm ${STAGE_COLOR[s]}`} />
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </span>
        ))}
      </div>

      <BulkAssignModal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        traineeIds={Array.from(selected)}
        onAssigned={() => { setAssignOpen(false); setSelected(new Set()); load(); }}
      />
    </section>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────
function DayCounter({ day, total }: { day: number; total: number }) {
  const pct = Math.min(100, Math.round((day / total) * 100));
  const urgent = day >= total * 0.85;
  return (
    <div className="flex flex-col gap-1 min-w-[80px]">
      <span className={`text-xs font-semibold tabular-nums ${urgent ? "text-rose-600" : "text-ink-700 dark:text-ink-200"}`}>
        Day {day} / {total}
      </span>
      <div className="h-1 w-20 bg-ink-100 dark:bg-white/10 overflow-hidden">
        <div className={`h-full ${urgent ? "bg-rose-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function ProgressBar({ pct }: { pct: number }) {
  return (
    <div className="flex items-center gap-2 min-w-[80px]">
      <div className="w-20 h-1.5 bg-ink-100 dark:bg-white/10 overflow-hidden">
        <div className={`h-full ${pct === 100 ? "bg-emerald-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs tabular-nums text-ink-500">{pct}%</span>
    </div>
  );
}

function isOverdue(t: TraineeRow) {
  return t.feedback.some((f) => f.status === "overdue");
}

// ── Bulk assign modal ─────────────────────────────────────────────────────────
function BulkAssignModal({ open, onClose, traineeIds, onAssigned }: {
  open: boolean; onClose: () => void; traineeIds: number[]; onAssigned: () => void;
}) {
  const { d: modules } = useLoad<{ id: number; title: string }[]>(open ? LD_BASE + "/modules" : null);
  const [chosen, setChosen] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  function toggle(id: number) {
    setChosen((c) => c.includes(id) ? c.filter((x) => x !== id) : [...c, id]);
  }

  async function assign() {
    if (!chosen.length) return;
    setSaving(true);
    try {
      await Promise.all(traineeIds.map((tid) =>
        axios.post(`${LD_BASE}/trainees/${tid}/modules`, { moduleIds: chosen })
      ));
      ok("Modules assigned", `${chosen.length} module${chosen.length !== 1 ? "s" : ""} assigned to ${traineeIds.length} trainee${traineeIds.length !== 1 ? "s" : ""}.`);
      setChosen([]);
      onAssigned();
    } catch (e) {
      fail("Could not assign modules")(e);
    } finally {
      setSaving(false);
    }
  }

  const count = traineeIds.length;
  return (
    <Modal isOpen={open} onClose={onClose} size="lg">
      <ModalContent>
        <ModalHeader>Assign modules — {count} trainee{count !== 1 ? "s" : ""}</ModalHeader>
        <ModalBody className="flex flex-col gap-3">
          <p className="text-sm text-ink-500">Select the modules to assign to the {count} selected trainee{count !== 1 ? "s" : ""}.</p>
          <div className="flex flex-col gap-1 max-h-64 overflow-y-auto">
            {(modules ?? []).map((m) => (
              <label key={m.id} className="flex items-center gap-3 px-3 py-2 hover:bg-ink-50 dark:hover:bg-white/5 cursor-pointer transition-colors">
                <input type="checkbox" checked={chosen.includes(m.id)} onChange={() => toggle(m.id)} className="cursor-pointer" />
                <span className="text-sm text-ink-800 dark:text-ink-200">{m.title}</span>
              </label>
            ))}
            {!modules && <p className="text-sm text-ink-400 px-3">Loading modules…</p>}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onPress={onClose}>Cancel</Button>
          <Button color="primary" isDisabled={chosen.length === 0} isLoading={saving} onPress={assign}>
            Assign {chosen.length > 0 && `${chosen.length} module${chosen.length !== 1 ? "s" : ""}`}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
