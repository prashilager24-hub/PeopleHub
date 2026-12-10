import { useState, useMemo } from "react";
import axios from "axios";
import {
  MessageSquareText, AlertTriangle, CheckCircle2, Users, Search, Star,
} from "lucide-react";
import {
  Button, Card, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
  Select, SelectItem, Tab, Tabs, Textarea, addToast,
} from "@/components/ui";
import { Header, Stat, Avatar, Empty, ok, fail, useLoad } from "@/peoplehub/views/hrms/common";
import { LD_BASE } from "./TrainingModules";

// ── Types ─────────────────────────────────────────────────────────────────────
type Milestone = "W2" | "30" | "60" | "90";
type Recommendation = "On track" | "Needs support" | "At risk";

interface RatingField {
  key: string;
  label: string;
}

const RATING_FIELDS: RatingField[] = [
  { key: "technical", label: "Technical skill" },
  { key: "pace", label: "Learning pace" },
  { key: "attitude", label: "Attitude" },
  { key: "attendance", label: "Attendance" },
  { key: "communication", label: "Communication" },
];

interface FeedbackRecord {
  id: number;
  traineeId: number;
  milestone: Milestone;
  ratings: Record<string, number>; // 1–5 per RATING_FIELDS key
  strengths: string;
  improve: string;
  recommendation: Recommendation;
  submittedBy: string;
  submittedOn: string;
}

interface TraineeEntry {
  id: number;
  name: string;
  department: string;
  trainer: string;
  joiningDate: string;
  feedback: FeedbackRecord[];
}

// ── API types ─────────────────────────────────────────────────────────────────
interface ApiTrainee {
  id: number; employee_name: string; department: string | null;
  trainer_name: string | null; joining_date: string;
}
interface ApiFeedback {
  id: number; trainee_id: number; milestone: string; type: string;
  tech_skill: number | null; learning_pace: number | null; attitude: number | null;
  attendance: number | null; communication: number | null;
  strengths: string | null; areas_to_improve: string | null; recommendation: string | null;
  submitted_by: number | null; submitted_by_name: string | null; submitted_at: string | null;
}


const MILESTONES: Milestone[] = ["W2", "30", "60", "90"];
const MILESTONE_LABEL: Record<Milestone, string> = { W2: "Week 2", "30": "30 Days", "60": "60 Days", "90": "90 Days" };

const REC_COLOR: Record<Recommendation, "success" | "warning" | "danger"> = {
  "On track": "success", "Needs support": "warning", "At risk": "danger",
};

// ── Main page ─────────────────────────────────────────────────────────────────
export function EmployeeFeedback() {
  const { d: rawTrainees } = useLoad<ApiTrainee[]>(LD_BASE + "/trainees");
  const { d: rawFeedback, load: reloadFeedback } = useLoad<ApiFeedback[]>(LD_BASE + "/feedback?type=trainer");

  const trainees = useMemo<TraineeEntry[]>(() => {
    if (!rawTrainees?.length) return [];
    return rawTrainees.map((t) => ({
      id: t.id,
      name: t.employee_name,
      department: t.department ?? "—",
      trainer: t.trainer_name ?? "—",
      joiningDate: t.joining_date.slice(0, 10),
      feedback: (rawFeedback ?? [])
        .filter((f) => f.trainee_id === t.id && f.type === "trainer")
        .map((f) => ({
          id: f.id,
          traineeId: f.trainee_id,
          milestone: f.milestone as Milestone,
          ratings: {
            technical: f.tech_skill ?? 0,
            pace: f.learning_pace ?? 0,
            attitude: f.attitude ?? 0,
            attendance: f.attendance ?? 0,
            communication: f.communication ?? 0,
          },
          strengths: f.strengths ?? "",
          improve: f.areas_to_improve ?? "",
          recommendation: (f.recommendation ?? "On track") as Recommendation,
          submittedBy: f.submitted_by_name ?? "—",
          submittedOn: f.submitted_at?.slice(0, 10) ?? "",
        })),
    }));
  }, [rawTrainees, rawFeedback]);

  const [milestone, setMilestone] = useState<Milestone>("30");
  const [search, setSearch] = useState("");
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [selected, setSelected] = useState<TraineeEntry | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewRecord, setViewRecord] = useState<FeedbackRecord | null>(null);

  const filtered = useMemo(() => trainees.filter((t) =>
    !search || t.name.toLowerCase().includes(search.toLowerCase())
  ), [trainees, search]);

  const totalTrainees = trainees.length;
  const doneThisMilestone = trainees.filter((t) => t.feedback.some((f) => f.milestone === milestone)).length;
  const pendingThisMilestone = totalTrainees - doneThisMilestone;
  const flaggedForHr = trainees.filter((t) => t.feedback.some((f) => f.recommendation === "At risk")).length;

  function openGive(trainee: TraineeEntry) {
    const alreadyDone = trainee.feedback.some((f) => f.milestone === milestone);
    if (alreadyDone) {
      addToast({ title: "Already submitted", description: `${milestone}-day feedback for ${trainee.name} is already recorded.`, color: "warning" });
      return;
    }
    setSelected(trainee);
    setFeedbackOpen(true);
  }

  function openView(record: FeedbackRecord) {
    setViewRecord(record);
    setViewOpen(true);
  }

  return (
    <section className="flex flex-col gap-6">
      <Header eyebrow="L&D" title="Employee Feedback (30/60/90)" sub="Trainer-submitted milestone feedback on each new joiner. HR sees all; trainers see their own trainees.">
        <Button size="sm" color="primary" startContent={<MessageSquareText size={15} />} onPress={() => { setSelected(null); setFeedbackOpen(true); }}>
          Give feedback
        </Button>
      </Header>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Total trainees" value={totalTrainees} icon={Users} />
        <Stat label={`${MILESTONE_LABEL[milestone]} done`} value={doneThisMilestone} icon={CheckCircle2} tone="emerald" />
        <Stat label={`${MILESTONE_LABEL[milestone]} pending`} value={pendingThisMilestone} icon={MessageSquareText} tone="amber" />
        <Stat label="Flagged for HR" value={flaggedForHr} icon={AlertTriangle} tone="rose" />
      </div>

      <Card className="p-0">
        {/* Milestone tabs */}
        <div className="px-4 pt-3 border-b border-ink-100 dark:border-white/10">
          <Tabs selectedKey={milestone} onSelectionChange={(k) => setMilestone(k as Milestone)}>
            {MILESTONES.map((m) => (
              <Tab key={m} title={
                <span className="flex items-center gap-1.5">
                  {MILESTONE_LABEL[m]}
                  <Chip size="sm" variant="flat">
                    {trainees.filter((t) => t.feedback.some((f) => f.milestone === m)).length}/{totalTrainees}
                  </Chip>
                </span>
              } />
            ))}
          </Tabs>
        </div>

        {/* Search */}
        <div className="px-4 py-3 border-b border-ink-100 dark:border-white/10">
          <Input
            size="sm" placeholder="Search trainees…" startContent={<Search size={14} className="text-ink-400" />}
            className="w-56" value={search} onValueChange={setSearch}
          />
        </div>

        {/* Table */}
        {filtered.length === 0 ? (
          <div className="p-6">
            <Empty icon={Users} title="No trainees found" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-ink-100 dark:border-white/10 text-left text-xs font-semibold text-ink-500 uppercase tracking-wide">
                  <th className="px-4 py-2.5">Trainee</th>
                  <th className="px-4 py-2.5">Trainer</th>
                  <th className="px-4 py-2.5">Joining date</th>
                  <th className="px-4 py-2.5">{MILESTONE_LABEL[milestone]} status</th>
                  <th className="px-4 py-2.5">Recommendation</th>
                  <th className="px-4 py-2.5">Avg rating</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => {
                  const record = t.feedback.find((f) => f.milestone === milestone) ?? null;
                  const avgRating = record
                    ? (Object.values(record.ratings).reduce((a, b) => a + b, 0) / RATING_FIELDS.length).toFixed(1)
                    : null;
                  return (
                    <tr key={t.id} className="border-b border-ink-50 dark:border-white/5 hover:bg-ink-50 dark:hover:bg-white/5 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Avatar name={t.name} size={30} />
                          <div>
                            <p className="font-medium text-ink-900 dark:text-white">{t.name}</p>
                            <p className="text-xs text-ink-400">{t.department}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-ink-600 dark:text-ink-300">{t.trainer}</td>
                      <td className="px-4 py-3 text-ink-600 dark:text-ink-300">{t.joiningDate}</td>
                      <td className="px-4 py-3">
                        {record ? (
                          <Chip size="sm" variant="flat" color="success">Submitted · {record.submittedOn}</Chip>
                        ) : (
                          <Chip size="sm" variant="flat" color="warning">Pending</Chip>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {record ? (
                          <Chip size="sm" variant="flat" color={REC_COLOR[record.recommendation]}>{record.recommendation}</Chip>
                        ) : (
                          <span className="text-xs text-ink-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {avgRating ? (
                          <span className="flex items-center gap-1 text-sm font-semibold text-ink-900 dark:text-white">
                            <Star size={12} className="text-amber-400 fill-amber-400" />
                            {avgRating}
                          </span>
                        ) : (
                          <span className="text-xs text-ink-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {record ? (
                          <Button size="sm" variant="flat" onPress={() => openView(record)}>View</Button>
                        ) : (
                          <Button size="sm" color="primary" variant="flat" onPress={() => openGive(t)}>Give feedback</Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <FeedbackFormModal
        open={feedbackOpen}
        onClose={() => { setFeedbackOpen(false); setSelected(null); reloadFeedback(); }}
        trainees={trainees}
        defaultMilestone={milestone}
        defaultTrainee={selected}
      />
      {viewRecord && (
        <ViewFeedbackModal open={viewOpen} onClose={() => { setViewOpen(false); setViewRecord(null); }} record={viewRecord} />
      )}
    </section>
  );
}

// ── Star rating input ─────────────────────────────────────────────────────────
function StarRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onMouseEnter={() => setHover(n)}
          onMouseLeave={() => setHover(0)}
          onClick={() => onChange(n)}
          className="focus:outline-none"
        >
          <Star
            size={18}
            className={`transition-colors ${(hover || value) >= n ? "text-amber-400 fill-amber-400" : "text-ink-300 dark:text-ink-600"}`}
          />
        </button>
      ))}
      {value > 0 && <span className="ml-1 text-xs text-ink-500 self-center">{value}/5</span>}
    </div>
  );
}

// ── Feedback form modal ───────────────────────────────────────────────────────
function FeedbackFormModal({
  open, onClose, trainees, defaultMilestone, defaultTrainee,
}: {
  open: boolean;
  onClose: () => void;
  trainees: TraineeEntry[];
  defaultMilestone: Milestone;
  defaultTrainee: TraineeEntry | null;
}) {
  const [traineeId, setTraineeId] = useState<string>(defaultTrainee ? String(defaultTrainee.id) : "");
  const [milestone, setMilestone] = useState<Milestone>(defaultMilestone);
  const [ratings, setRatings] = useState<Record<string, number>>(() =>
    Object.fromEntries(RATING_FIELDS.map((f) => [f.key, 0]))
  );
  const [strengths, setStrengths] = useState("");
  const [improve, setImprove] = useState("");
  const [recommendation, setRecommendation] = useState<Recommendation | "">("");
  const [saving, setSaving] = useState(false);

  // Reset when modal opens
  const resetForm = () => {
    setTraineeId(defaultTrainee ? String(defaultTrainee.id) : "");
    setMilestone(defaultMilestone);
    setRatings(Object.fromEntries(RATING_FIELDS.map((f) => [f.key, 0])));
    setStrengths(""); setImprove(""); setRecommendation("");
  };

  async function submit() {
    if (!traineeId || !recommendation || Object.values(ratings).some((r) => r === 0)) {
      addToast({ title: "Required fields missing", description: "Select a trainee, rate all skills, and choose a recommendation.", color: "danger" });
      return;
    }
    setSaving(true);
    try {
      await axios.post(LD_BASE + "/feedback", {
        traineeId,
        milestone,
        type: "trainer",
        techSkill: ratings.technical,
        learningPace: ratings.pace,
        attitude: ratings.attitude,
        attendance: ratings.attendance,
        communication: ratings.communication,
        strengths,
        areasToImprove: improve,
        recommendation,
      });
      ok("Feedback submitted", `${MILESTONE_LABEL[milestone]} feedback recorded.`);
      onClose(); resetForm();
    } catch (e) {
      fail("Could not submit feedback")(e);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal isOpen={open} onClose={() => { onClose(); resetForm(); }} size="2xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader>Give feedback — {MILESTONE_LABEL[milestone]}</ModalHeader>
        <ModalBody className="flex flex-col gap-5">
          {/* Trainee + milestone */}
          <div className="grid grid-cols-2 gap-4">
            <Select label="Trainee" isRequired placeholder="Select trainee"
              selectedKeys={traineeId ? [traineeId] : []}
              onSelectionChange={(k) => setTraineeId(Array.from(k)[0] as string ?? "")}>
              {trainees.map((t) => <SelectItem key={String(t.id)}>{t.name} — {t.department}</SelectItem>)}
            </Select>
            <Select label="Milestone" isRequired selectedKeys={[milestone]}
              onSelectionChange={(k) => setMilestone(k as unknown as Milestone)}>
              {MILESTONES.map((m) => <SelectItem key={m}>{MILESTONE_LABEL[m]}</SelectItem>)}
            </Select>
          </div>

          {/* Ratings */}
          <div>
            <p className="text-sm font-semibold text-ink-700 dark:text-ink-200 mb-3">Skill ratings <span className="text-rose-500">*</span></p>
            <div className="flex flex-col gap-3">
              {RATING_FIELDS.map((f) => (
                <div key={f.key} className="flex items-center justify-between gap-4">
                  <span className="text-sm text-ink-700 dark:text-ink-200 w-36">{f.label}</span>
                  <StarRating value={ratings[f.key] ?? 0} onChange={(v) => setRatings((r) => ({ ...r, [f.key]: v }))} />
                </div>
              ))}
            </div>
          </div>

          {/* Qualitative */}
          <Textarea label="Strengths" placeholder="What is the trainee doing well?" minRows={2} value={strengths} onValueChange={setStrengths} />
          <Textarea label="Areas to improve" placeholder="What should the trainee work on?" minRows={2} value={improve} onValueChange={setImprove} />

          {/* Recommendation */}
          <Select label="Recommendation" isRequired placeholder="Select recommendation"
            selectedKeys={recommendation ? [recommendation] : []}
            onSelectionChange={(k) => setRecommendation(Array.from(k)[0] as Recommendation ?? "")}>
            <SelectItem key="On track">On track</SelectItem>
            <SelectItem key="Needs support">Needs support</SelectItem>
            <SelectItem key="At risk">At risk — flag for HR</SelectItem>
          </Select>

          {recommendation === "At risk" && (
            <div className="flex items-start gap-2 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-4 py-3">
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-rose-600" />
              <p className="text-sm text-rose-700 dark:text-rose-300">
                "At risk" will flag this trainee to HR. Make sure your areas-to-improve notes are specific so HR can follow up.
              </p>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onPress={() => { onClose(); resetForm(); }}>Cancel</Button>
          <Button color="primary" isLoading={saving} onPress={submit}>Submit feedback</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ── View feedback modal ───────────────────────────────────────────────────────
function ViewFeedbackModal({ open, onClose, record }: { open: boolean; onClose: () => void; record: FeedbackRecord }) {
  const avg = (Object.values(record.ratings).reduce((a, b) => a + b, 0) / RATING_FIELDS.length).toFixed(1);
  return (
    <Modal isOpen={open} onClose={onClose} size="lg" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="flex items-center gap-2">
          {MILESTONE_LABEL[record.milestone]} Feedback
          <Chip size="sm" variant="flat" color={REC_COLOR[record.recommendation]}>{record.recommendation}</Chip>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-5">
          <div className="text-xs text-ink-400">Submitted by {record.submittedBy} · {record.submittedOn}</div>

          {/* Ratings */}
          <div>
            <p className="text-sm font-semibold text-ink-700 dark:text-ink-200 mb-3">
              Skill ratings — avg <span className="text-amber-500">{avg}/5</span>
            </p>
            <div className="flex flex-col gap-2">
              {RATING_FIELDS.map((f) => {
                const v = record.ratings[f.key] ?? 0;
                return (
                  <div key={f.key} className="flex items-center gap-4">
                    <span className="text-sm text-ink-600 dark:text-ink-300 w-36">{f.label}</span>
                    <div className="flex gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} size={14} className={v >= n ? "text-amber-400 fill-amber-400" : "text-ink-200 dark:text-ink-700"} />
                      ))}
                    </div>
                    <span className="text-xs text-ink-500">{v}/5</span>
                  </div>
                );
              })}
            </div>
          </div>

          {record.strengths && (
            <div>
              <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-1">Strengths</p>
              <p className="text-sm text-ink-700 dark:text-ink-200 whitespace-pre-line">{record.strengths}</p>
            </div>
          )}
          {record.improve && (
            <div>
              <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-1">Areas to improve</p>
              <p className="text-sm text-ink-700 dark:text-ink-200 whitespace-pre-line">{record.improve}</p>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button color="primary" onPress={onClose}>Close</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
