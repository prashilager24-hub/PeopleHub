import { useState, useMemo } from "react";
import {
  MessageSquareDot, Star, Users, TrendingUp, Eye, EyeOff, Search,
} from "lucide-react";
import {
  Button, Card, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
  Select, SelectItem, Tab, Tabs, Textarea, addToast,
} from "@/components/ui";
import { Header, Stat, Avatar, Empty, ok, fail, useLoad } from "@/peoplehub/views/hrms/common";
import { LD_BASE } from "./TrainingModules";

// ── Types ─────────────────────────────────────────────────────────────────────
type CandidateTab = "week2" | "month3";

interface Week2Record {
  id: number;
  employeeId: number;
  employeeName: string; // shown only to L&D / HR
  department: string;
  joiningDate: string;
  submittedOn: string;
  trainerName: string;
  managerName: string;
  // Week 2 ratings
  trainerClarity: number;       // 1–5: "Did your trainer explain your role clearly?"
  trainerSupport: number;       // 1–5: "How supported did you feel in week 1?"
  managerAccessibility: number; // 1–5: "How accessible was your manager?"
  managerClarity: number;       // 1–5: "Did your manager set clear expectations?"
  roleClarity: string;          // "Yes, fully" | "Mostly" | "Not really"
  whatCouldBeBetter: string;
  overallWeek: number;          // 1–5
}

interface Month3Record {
  id: number;
  employeeId: number;
  employeeName: string;
  department: string;
  joiningDate: string;
  submittedOn: string;
  reportingManagerName: string;
  // Month 3 ratings
  rmSupport: number;        // 1–5: "Reporting manager support"
  rmFeedback: number;       // 1–5: "Quality of feedback received"
  ldTrainingQuality: number; // 1–5: "Overall training quality"
  ldRelevance: number;      // 1–5: "Relevance of training to your role"
  ldMaterials: number;      // 1–5: "Quality of training materials"
  trainingGaps: string;     // "What was missing from your training?"
  overallMonth3: number;    // 1–5
}

// ── API types ─────────────────────────────────────────────────────────────────
interface ApiFeedback {
  id: number; trainee_id: number; milestone: string; type: string;
  trainer_support: number | null; manager_accessibility: number | null;
  manager_expectations: number | null; role_clear: string | null;
  areas_to_improve: string | null; recommendation: string | null;
  submitted_at: string | null; submitted_by_name: string | null;
  employee_name: string; user_id: number;
}

// ── Aggregated trainer scores (for L&D performance view) ──────────────────────
function trainerScores(records: Week2Record[]) {
  const map: Record<string, { count: number; claritySum: number; supportSum: number }> = {};
  records.forEach((r) => {
    if (!map[r.trainerName]) map[r.trainerName] = { count: 0, claritySum: 0, supportSum: 0 };
    map[r.trainerName]!.count++;
    map[r.trainerName]!.claritySum += r.trainerClarity;
    map[r.trainerName]!.supportSum += r.trainerSupport;
  });
  return Object.entries(map).map(([name, v]) => ({
    name,
    avgClarity: (v.claritySum / v.count).toFixed(1),
    avgSupport: (v.supportSum / v.count).toFixed(1),
    responses: v.count,
  }));
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function CandidateFeedback() {
  const [tab, setTab] = useState<CandidateTab>("week2");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [viewRecord, setViewRecord] = useState<Week2Record | Month3Record | null>(null);
  const [showNames, setShowNames] = useState(true);

  const { d: rawFeedback, load: reloadFeedback } = useLoad<ApiFeedback[]>(LD_BASE + "/feedback?type=candidate");

  const week2Data = useMemo<Week2Record[]>(() =>
    (rawFeedback ?? []).filter(f => f.milestone === "W2").map(f => ({
      id: f.id, employeeId: f.user_id, employeeName: f.employee_name,
      department: "—", joiningDate: "—",
      submittedOn: f.submitted_at ? f.submitted_at.slice(0, 10) : "—",
      trainerName: f.submitted_by_name ?? "—", managerName: "—",
      trainerClarity: f.trainer_support ?? 0,
      trainerSupport: f.trainer_support ?? 0,
      managerAccessibility: f.manager_accessibility ?? 0,
      managerClarity: f.manager_expectations ?? 0,
      roleClarity: f.role_clear ?? "—",
      whatCouldBeBetter: f.areas_to_improve ?? "—",
      overallWeek: f.trainer_support ?? 0,
    })), [rawFeedback]);

  const month3Data = useMemo<Month3Record[]>(() =>
    (rawFeedback ?? []).filter(f => f.milestone === "M3").map(f => ({
      id: f.id, employeeId: f.user_id, employeeName: f.employee_name,
      department: "—", joiningDate: "—",
      submittedOn: f.submitted_at ? f.submitted_at.slice(0, 10) : "—",
      reportingManagerName: "—",
      rmSupport: f.manager_accessibility ?? 0,
      rmFeedback: f.manager_expectations ?? 0,
      ldTrainingQuality: f.trainer_support ?? 0,
      ldRelevance: f.trainer_support ?? 0,
      ldMaterials: f.trainer_support ?? 0,
      trainingGaps: f.areas_to_improve ?? "—",
      overallMonth3: f.trainer_support ?? 0,
    })), [rawFeedback]);

  const filteredW2 = useMemo(() =>
    week2Data.filter((r) => !search || r.employeeName.toLowerCase().includes(search.toLowerCase())),
    [week2Data, search]
  );
  const filteredM3 = useMemo(() =>
    month3Data.filter((r) => !search || r.employeeName.toLowerCase().includes(search.toLowerCase())),
    [month3Data, search]
  );

  const avgWeek = week2Data.length
    ? (week2Data.reduce((a, r) => a + r.overallWeek, 0) / week2Data.length).toFixed(1) : "—";
  const avgMonth = month3Data.length
    ? (month3Data.reduce((a, r) => a + r.overallMonth3, 0) / month3Data.length).toFixed(1) : "—";
  const scores = trainerScores(week2Data);

  return (
    <section className="flex flex-col gap-6">
      <Header eyebrow="L&D" title="Candidate Feedback" sub="Employees rate their trainer, manager and L&D training. Results are anonymised for the rated person; L&D and HR see the full detail.">
        <Button size="sm" color="primary" startContent={<MessageSquareDot size={15} />} onPress={() => setFormOpen(true)}>
          Submit feedback
        </Button>
      </Header>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Week 2 responses" value={week2Data.length} icon={Users} />
        <Stat label="Avg week-2 rating" value={`${avgWeek}/5`} icon={Star} tone="amber" />
        <Stat label="Month 3 responses" value={month3Data.length} icon={Users} tone="sky" />
        <Stat label="Avg month-3 rating" value={`${avgMonth}/5`} icon={TrendingUp} tone="emerald" />
      </div>

      <Card className="p-0">
        {/* Tabs + controls */}
        <div className="flex items-center justify-between px-4 pt-3 border-b border-ink-100 dark:border-white/10 flex-wrap gap-2">
          <Tabs selectedKey={tab} onSelectionChange={(k) => setTab(k as CandidateTab)}>
            <Tab key="week2" title={<span className="flex items-center gap-1.5">Week 2 <Chip size="sm" variant="flat">{week2Data.length}</Chip></span>} />
            <Tab key="month3" title={<span className="flex items-center gap-1.5">Month 3 <Chip size="sm" variant="flat">{month3Data.length}</Chip></span>} />
          </Tabs>
          <button
            className="flex items-center gap-1.5 text-xs text-ink-500 hover:text-ink-800 dark:hover:text-ink-200 pb-3"
            onClick={() => setShowNames((v) => !v)}
            title={showNames ? "Switch to anonymised view" : "Show names (L&D / HR only)"}
          >
            {showNames ? <Eye size={13} /> : <EyeOff size={13} />}
            {showNames ? "Showing names" : "Anonymised"}
          </button>
        </div>

        {/* Search */}
        <div className="px-4 py-3 border-b border-ink-100 dark:border-white/10">
          <Input size="sm" placeholder="Search employees…" startContent={<Search size={14} className="text-ink-400" />}
            className="w-56" value={search} onValueChange={setSearch} />
        </div>

        {/* Table */}
        {tab === "week2" ? (
          <Week2Table records={filteredW2} showNames={showNames} onView={(r) => setViewRecord(r)} />
        ) : (
          <Month3Table records={filteredM3} showNames={showNames} onView={(r) => setViewRecord(r)} />
        )}
      </Card>

      {/* Trainer performance summary */}
      {tab === "week2" && scores.length > 0 && (
        <Card className="p-4">
          <p className="text-sm font-semibold text-ink-700 dark:text-ink-200 mb-3 flex items-center gap-2">
            <TrendingUp size={15} className="text-brand-500" /> Trainer performance (from candidate feedback)
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold text-ink-500 uppercase tracking-wide border-b border-ink-100 dark:border-white/10">
                  <th className="pb-2.5">Trainer</th>
                  <th className="pb-2.5 text-right">Responses</th>
                  <th className="pb-2.5 text-right">Avg clarity</th>
                  <th className="pb-2.5 text-right">Avg support</th>
                </tr>
              </thead>
              <tbody>
                {scores.map((s) => (
                  <tr key={s.name} className="border-b border-ink-50 dark:border-white/5">
                    <td className="py-2.5 font-medium text-ink-900 dark:text-white">{s.name}</td>
                    <td className="py-2.5 text-right tabular-nums text-ink-600 dark:text-ink-300">{s.responses}</td>
                    <td className="py-2.5 text-right">
                      <StarDisplay value={Number(s.avgClarity)} label={s.avgClarity} />
                    </td>
                    <td className="py-2.5 text-right">
                      <StarDisplay value={Number(s.avgSupport)} label={s.avgSupport} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <FeedbackFormModal open={formOpen} onClose={() => { setFormOpen(false); reloadFeedback(); }} defaultTab={tab} />
      {viewRecord && (
        <ViewModal record={viewRecord} onClose={() => setViewRecord(null)} showNames={showNames} />
      )}
    </section>
  );
}

// ── Week 2 table ──────────────────────────────────────────────────────────────
function Week2Table({ records, showNames, onView }: { records: Week2Record[]; showNames: boolean; onView: (r: Week2Record) => void }) {
  if (records.length === 0) return <div className="p-6"><Empty icon={MessageSquareDot} title="No Week 2 responses yet" /></div>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-ink-100 dark:border-white/10 text-left text-xs font-semibold text-ink-500 uppercase tracking-wide">
            <th className="px-4 py-2.5">Employee</th>
            <th className="px-4 py-2.5">Trainer</th>
            <th className="px-4 py-2.5">Manager</th>
            <th className="px-4 py-2.5">Role clarity</th>
            <th className="px-4 py-2.5">Overall</th>
            <th className="px-4 py-2.5">Submitted</th>
            <th className="px-4 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {records.map((r) => (
            <tr key={r.id} className="border-b border-ink-50 dark:border-white/5 hover:bg-ink-50 dark:hover:bg-white/5 transition-colors">
              <td className="px-4 py-3">
                <div className="flex items-center gap-2">
                  {showNames && <Avatar name={r.employeeName} size={28} />}
                  <div>
                    <p className="font-medium text-ink-900 dark:text-white">{showNames ? r.employeeName : "Anonymous"}</p>
                    <p className="text-xs text-ink-400">{r.department}</p>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3 text-ink-600 dark:text-ink-300">{r.trainerName}</td>
              <td className="px-4 py-3 text-ink-600 dark:text-ink-300">{r.managerName}</td>
              <td className="px-4 py-3">
                <Chip size="sm" variant="flat"
                  color={r.roleClarity === "Yes, fully" ? "success" : r.roleClarity === "Mostly" ? "warning" : "danger"}>
                  {r.roleClarity}
                </Chip>
              </td>
              <td className="px-4 py-3"><StarDisplay value={r.overallWeek} label={String(r.overallWeek)} /></td>
              <td className="px-4 py-3 text-xs text-ink-500">{r.submittedOn}</td>
              <td className="px-4 py-3 text-right">
                <Button size="sm" variant="flat" onPress={() => onView(r)}>View</Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Month 3 table ─────────────────────────────────────────────────────────────
function Month3Table({ records, showNames, onView }: { records: Month3Record[]; showNames: boolean; onView: (r: Month3Record) => void }) {
  if (records.length === 0) return <div className="p-6"><Empty icon={MessageSquareDot} title="No Month 3 responses yet" /></div>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-ink-100 dark:border-white/10 text-left text-xs font-semibold text-ink-500 uppercase tracking-wide">
            <th className="px-4 py-2.5">Employee</th>
            <th className="px-4 py-2.5">Rep. Manager</th>
            <th className="px-4 py-2.5">RM support</th>
            <th className="px-4 py-2.5">Training quality</th>
            <th className="px-4 py-2.5">Overall</th>
            <th className="px-4 py-2.5">Submitted</th>
            <th className="px-4 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {records.map((r) => (
            <tr key={r.id} className="border-b border-ink-50 dark:border-white/5 hover:bg-ink-50 dark:hover:bg-white/5 transition-colors">
              <td className="px-4 py-3">
                <div className="flex items-center gap-2">
                  {showNames && <Avatar name={r.employeeName} size={28} />}
                  <div>
                    <p className="font-medium text-ink-900 dark:text-white">{showNames ? r.employeeName : "Anonymous"}</p>
                    <p className="text-xs text-ink-400">{r.department}</p>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3 text-ink-600 dark:text-ink-300">{r.reportingManagerName}</td>
              <td className="px-4 py-3"><StarDisplay value={r.rmSupport} label={String(r.rmSupport)} /></td>
              <td className="px-4 py-3"><StarDisplay value={r.ldTrainingQuality} label={String(r.ldTrainingQuality)} /></td>
              <td className="px-4 py-3"><StarDisplay value={r.overallMonth3} label={String(r.overallMonth3)} /></td>
              <td className="px-4 py-3 text-xs text-ink-500">{r.submittedOn}</td>
              <td className="px-4 py-3 text-right">
                <Button size="sm" variant="flat" onPress={() => onView(r)}>View</Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Star display ──────────────────────────────────────────────────────────────
function StarDisplay({ label }: { value: number; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <Star size={12} className="text-amber-400 fill-amber-400 shrink-0" />
      <span className="text-xs font-semibold tabular-nums text-ink-700 dark:text-ink-200">{label}/5</span>
    </span>
  );
}

// ── Star rating input ─────────────────────────────────────────────────────────
function StarRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="flex gap-1 items-center">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} onClick={() => onChange(n)}>
          <Star size={18} className={`transition-colors ${(hover || value) >= n ? "text-amber-400 fill-amber-400" : "text-ink-300 dark:text-ink-600"}`} />
        </button>
      ))}
      {value > 0 && <span className="ml-1 text-xs text-ink-400">{value}/5</span>}
    </div>
  );
}

// ── View modal ────────────────────────────────────────────────────────────────
function ViewModal({ record, onClose, showNames }: { record: Week2Record | Month3Record; onClose: () => void; showNames: boolean }) {
  const isW2 = "trainerClarity" in record;
  return (
    <Modal isOpen onClose={onClose} size="lg" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="flex items-center gap-2">
          {isW2 ? "Week 2 Feedback" : "Month 3 Feedback"}
          {showNames && <span className="text-sm font-normal text-ink-500">— {record.employeeName}</span>}
        </ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <p className="text-xs text-ink-400">Submitted on {record.submittedOn}</p>
          {isW2 ? <Week2Detail r={record as Week2Record} /> : <Month3Detail r={record as Month3Record} />}
        </ModalBody>
        <ModalFooter>
          <Button color="primary" onPress={onClose}>Close</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function RatingRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-sm text-ink-600 dark:text-ink-300">{label}</span>
      <span className="flex items-center gap-1">
        {[1,2,3,4,5].map((n) => (
          <Star key={n} size={13} className={value >= n ? "text-amber-400 fill-amber-400" : "text-ink-200 dark:text-ink-700"} />
        ))}
        <span className="text-xs text-ink-400 ml-1">{value}/5</span>
      </span>
    </div>
  );
}

function Week2Detail({ r }: { r: Week2Record }) {
  return (
    <>
      <div>
        <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-2">Trainer — {r.trainerName}</p>
        <div className="flex flex-col gap-2">
          <RatingRow label="Explained role clearly" value={r.trainerClarity} />
          <RatingRow label="Made me feel supported" value={r.trainerSupport} />
        </div>
      </div>
      <div>
        <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-2">Manager — {r.managerName}</p>
        <div className="flex flex-col gap-2">
          <RatingRow label="Accessible and approachable" value={r.managerAccessibility} />
          <RatingRow label="Set clear expectations" value={r.managerClarity} />
        </div>
      </div>
      <div>
        <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-1">Is your role clear?</p>
        <Chip size="sm" variant="flat"
          color={r.roleClarity === "Yes, fully" ? "success" : r.roleClarity === "Mostly" ? "warning" : "danger"}>
          {r.roleClarity}
        </Chip>
      </div>
      {r.whatCouldBeBetter && (
        <div>
          <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-1">What could be better?</p>
          <p className="text-sm text-ink-700 dark:text-ink-200 whitespace-pre-line">{r.whatCouldBeBetter}</p>
        </div>
      )}
      <RatingRow label="Overall week 2 experience" value={r.overallWeek} />
    </>
  );
}

function Month3Detail({ r }: { r: Month3Record }) {
  return (
    <>
      <div>
        <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-2">Reporting Manager — {r.reportingManagerName}</p>
        <div className="flex flex-col gap-2">
          <RatingRow label="Support during first 3 months" value={r.rmSupport} />
          <RatingRow label="Quality of feedback received" value={r.rmFeedback} />
        </div>
      </div>
      <div>
        <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-2">L&D Training</p>
        <div className="flex flex-col gap-2">
          <RatingRow label="Overall training quality" value={r.ldTrainingQuality} />
          <RatingRow label="Relevance to my role" value={r.ldRelevance} />
          <RatingRow label="Quality of training materials" value={r.ldMaterials} />
        </div>
      </div>
      {r.trainingGaps && (
        <div>
          <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-1">What was missing from your training?</p>
          <p className="text-sm text-ink-700 dark:text-ink-200 whitespace-pre-line">{r.trainingGaps}</p>
        </div>
      )}
      <RatingRow label="Overall month 3 experience" value={r.overallMonth3} />
    </>
  );
}

// ── Feedback form modal ───────────────────────────────────────────────────────
function FeedbackFormModal({ open, onClose, defaultTab }: { open: boolean; onClose: () => void; defaultTab: CandidateTab }) {
  const [formTab, setFormTab] = useState<CandidateTab>(defaultTab);

  // Week 2 state
  const [w2, setW2] = useState({
    trainerClarity: 0, trainerSupport: 0,
    managerAccessibility: 0, managerClarity: 0,
    roleClarity: "", whatCouldBeBetter: "", overallWeek: 0,
  });
  // Month 3 state
  const [m3, setM3] = useState({
    rmSupport: 0, rmFeedback: 0,
    ldTrainingQuality: 0, ldRelevance: 0, ldMaterials: 0,
    trainingGaps: "", overallMonth3: 0,
  });
  const [saving, setSaving] = useState(false);

  const setW = (k: keyof typeof w2) => (v: number | string) => setW2((f) => ({ ...f, [k]: v }));
  const setM = (k: keyof typeof m3) => (v: number | string) => setM3((f) => ({ ...f, [k]: v }));

  async function submit() {
    if (formTab === "week2") {
      const missing = !w2.trainerClarity || !w2.trainerSupport || !w2.managerAccessibility || !w2.managerClarity || !w2.roleClarity || !w2.overallWeek;
      if (missing) { addToast({ title: "Required fields missing", description: "Complete all ratings and select role clarity.", color: "danger" }); return; }
    } else {
      const missing = !m3.rmSupport || !m3.rmFeedback || !m3.ldTrainingQuality || !m3.ldRelevance || !m3.ldMaterials || !m3.overallMonth3;
      if (missing) { addToast({ title: "Required fields missing", description: "Complete all ratings.", color: "danger" }); return; }
    }
    setSaving(true);
    try {
      ok("Feedback submitted", "Thank you — your feedback has been recorded anonymously.");
      onClose();
    } catch (e) {
      fail("Could not submit")(e);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal isOpen={open} onClose={onClose} size="xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader>Submit candidate feedback</ModalHeader>
        <ModalBody className="flex flex-col gap-5">
          <div className="flex gap-2">
            {(["week2", "month3"] as CandidateTab[]).map((t) => (
              <button key={t} onClick={() => setFormTab(t)}
                className={`px-4 py-1.5 text-sm font-medium border transition-colors ${formTab === t ? "border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 dark:border-brand-500" : "border-ink-200 text-ink-500 hover:bg-ink-50 dark:border-white/10"}`}>
                {t === "week2" ? "Week 2" : "Month 3"}
              </button>
            ))}
          </div>

          {formTab === "week2" ? (
            <>
              <Section title="Your Trainer">
                <RatingInput label="Explained your role clearly" value={w2.trainerClarity} onChange={(v) => setW("trainerClarity")(v)} />
                <RatingInput label="Made you feel supported" value={w2.trainerSupport} onChange={(v) => setW("trainerSupport")(v)} />
              </Section>
              <Section title="Your Manager">
                <RatingInput label="Was accessible and approachable" value={w2.managerAccessibility} onChange={(v) => setW("managerAccessibility")(v)} />
                <RatingInput label="Set clear expectations" value={w2.managerClarity} onChange={(v) => setW("managerClarity")(v)} />
              </Section>
              <Select label="Is your role clear?" isRequired placeholder="Select" selectedKeys={w2.roleClarity ? [w2.roleClarity] : []}
                onSelectionChange={(k) => setW("roleClarity")(Array.from(k)[0] as string ?? "")}>
                <SelectItem key="Yes, fully">Yes, fully</SelectItem>
                <SelectItem key="Mostly">Mostly</SelectItem>
                <SelectItem key="Not really">Not really</SelectItem>
              </Select>
              <Textarea label="What could be better?" placeholder="Your suggestions or concerns…" minRows={2}
                value={w2.whatCouldBeBetter} onValueChange={(v) => setW("whatCouldBeBetter")(v)} />
              <RatingInput label="Overall week 2 experience" value={w2.overallWeek} onChange={(v) => setW("overallWeek")(v)} />
            </>
          ) : (
            <>
              <Section title="Reporting Manager">
                <RatingInput label="Support during first 3 months" value={m3.rmSupport} onChange={(v) => setM("rmSupport")(v)} />
                <RatingInput label="Quality of feedback you received" value={m3.rmFeedback} onChange={(v) => setM("rmFeedback")(v)} />
              </Section>
              <Section title="L&D Training">
                <RatingInput label="Overall training quality" value={m3.ldTrainingQuality} onChange={(v) => setM("ldTrainingQuality")(v)} />
                <RatingInput label="Relevance to your role" value={m3.ldRelevance} onChange={(v) => setM("ldRelevance")(v)} />
                <RatingInput label="Quality of materials" value={m3.ldMaterials} onChange={(v) => setM("ldMaterials")(v)} />
              </Section>
              <Textarea label="What was missing from your training?" placeholder="Topics, formats or support you wished you had…" minRows={2}
                value={m3.trainingGaps} onValueChange={(v) => setM("trainingGaps")(v)} />
              <RatingInput label="Overall month 3 experience" value={m3.overallMonth3} onChange={(v) => setM("overallMonth3")(v)} />
            </>
          )}

          <p className="text-xs text-ink-400 flex items-center gap-1.5">
            <EyeOff size={12} /> Your ratings are anonymised for the person being rated. L&D and HR see the full detail.
          </p>
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onPress={onClose}>Cancel</Button>
          <Button color="primary" isLoading={saving} onPress={submit}>Submit feedback</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-3">{title}</p>
      <div className="flex flex-col gap-3">{children}</div>
    </div>
  );
}

function RatingInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 flex-wrap">
      <span className="text-sm text-ink-700 dark:text-ink-200">{label} <span className="text-rose-500">*</span></span>
      <StarRating value={value} onChange={onChange} />
    </div>
  );
}
