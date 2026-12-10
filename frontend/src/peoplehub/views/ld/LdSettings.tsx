import { useState, useEffect } from "react";
import axios from "axios";
import { Tags, FileSliders, CalendarClock, Plus, Trash2, Edit3, Bell, ChevronRight, GripVertical } from "lucide-react";
import {
  Button, Card, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
  Select, SelectItem, Switch, Tab, Tabs, addToast,
} from "@/components/ui";
import { Header, ok, fail, useLoad } from "@/peoplehub/views/hrms/common";
import { LD_BASE } from "./TrainingModules";

// ── Types ─────────────────────────────────────────────────────────────────────
interface SubCat { id: number; name: string }
interface Category { id: number; name: string; subcategories: SubCat[] }

interface FormQuestion { id: number; text: string; type: "rating" | "text" | "select"; options?: string[] }
interface FormTemplate { id: number; name: string; appliesTo: string; questions: FormQuestion[] }

interface ScheduleRule {
  id: number;
  milestone: string;
  triggerDay: number; // day from joining
  label: string;
}

interface EscalationRule {
  id: number;
  event: string;
  overdueDays: number;
  notifyRole: string;
  enabled: boolean;
}

// ── Mock data ─────────────────────────────────────────────────────────────────
const INIT_CATEGORIES: Category[] = [
  { id: 1, name: "Compliance", subcategories: [{ id: 1, name: "POSH" }, { id: 2, name: "Data Privacy" }, { id: 3, name: "Information Security" }, { id: 4, name: "Code of Conduct" }] },
  { id: 2, name: "Technical", subcategories: [{ id: 5, name: "React" }, { id: 6, name: "Node.js" }, { id: 7, name: "Python" }, { id: 8, name: "DevOps" }, { id: 9, name: "QA" }, { id: 10, name: "Database" }] },
  { id: 3, name: "Leadership", subcategories: [{ id: 11, name: "People Management" }, { id: 12, name: "Conflict Resolution" }, { id: 13, name: "Strategic Thinking" }] },
  { id: 4, name: "Soft Skills", subcategories: [{ id: 14, name: "Communication" }, { id: 15, name: "Time Management" }, { id: 16, name: "Presentation" }, { id: 17, name: "Negotiation" }] },
  { id: 5, name: "Onboarding", subcategories: [{ id: 18, name: "Company Overview" }, { id: 19, name: "Tools & Systems" }, { id: 20, name: "Culture & Values" }] },
];

const INIT_TEMPLATES: FormTemplate[] = [
  {
    id: 1, name: "Standard 30/60/90 Feedback", appliesTo: "30 / 60 / 90 days",
    questions: [
      { id: 1, text: "Technical skill", type: "rating" },
      { id: 2, text: "Learning pace", type: "rating" },
      { id: 3, text: "Attitude", type: "rating" },
      { id: 4, text: "Attendance", type: "rating" },
      { id: 5, text: "Communication", type: "rating" },
      { id: 6, text: "Strengths", type: "text" },
      { id: 7, text: "Areas to improve", type: "text" },
      { id: 8, text: "Recommendation", type: "select", options: ["On track", "Needs support", "At risk"] },
    ],
  },
  {
    id: 2, name: "Week 2 Check-in (Candidate)", appliesTo: "Week 2",
    questions: [
      { id: 9, text: "Trainer explained role clearly", type: "rating" },
      { id: 10, text: "Trainer support", type: "rating" },
      { id: 11, text: "Manager accessibility", type: "rating" },
      { id: 12, text: "Manager set clear expectations", type: "rating" },
      { id: 13, text: "Is your role clear?", type: "select", options: ["Yes, fully", "Mostly", "Not really"] },
      { id: 14, text: "What could be better?", type: "text" },
    ],
  },
];

const INIT_SCHEDULE: ScheduleRule[] = [
  { id: 1, milestone: "Week 2 (Candidate)", triggerDay: 14, label: "W2" },
  { id: 2, milestone: "30-Day (Trainer)", triggerDay: 30, label: "30" },
  { id: 3, milestone: "60-Day (Trainer)", triggerDay: 60, label: "60" },
  { id: 4, milestone: "90-Day (Trainer)", triggerDay: 90, label: "90" },
  { id: 5, milestone: "Month 3 (Candidate)", triggerDay: 85, label: "M3" },
];

const INIT_ESCALATIONS: EscalationRule[] = [
  { id: 1, event: "Trainer feedback overdue", overdueDays: 3, notifyRole: "Reporting Manager", enabled: true },
  { id: 2, event: "Trainer feedback overdue", overdueDays: 7, notifyRole: "L&D Admin", enabled: true },
  { id: 3, event: "RM recommendation overdue", overdueDays: 5, notifyRole: "HR", enabled: true },
  { id: 4, event: "HR approval overdue", overdueDays: 3, notifyRole: "L&D Admin", enabled: false },
];

// ── Main page ─────────────────────────────────────────────────────────────────
export function LdSettings() {
  const [tab, setTab] = useState("categories");

  return (
    <section className="flex flex-col gap-6">
      <Header eyebrow="L&D" title="Settings" sub="Manage categories, feedback templates, schedule days and escalation rules." />

      <Card className="p-0">
        <div className="px-4 pt-3 border-b border-ink-100 dark:border-white/10">
          <Tabs selectedKey={tab} onSelectionChange={(k) => setTab(String(k))}>
            <Tab key="categories" title={<span className="flex items-center gap-1.5"><Tags size={14} />Categories</span>} />
            <Tab key="templates" title={<span className="flex items-center gap-1.5"><FileSliders size={14} />Form templates</span>} />
            <Tab key="schedule" title={<span className="flex items-center gap-1.5"><CalendarClock size={14} />Schedule</span>} />
            <Tab key="escalations" title={<span className="flex items-center gap-1.5"><Bell size={14} />Escalations</span>} />
          </Tabs>
        </div>
        <div className="p-5">
          {tab === "categories" && <CategoriesTab />}
          {tab === "templates" && <TemplatesTab />}
          {tab === "schedule" && <ScheduleTab />}
          {tab === "escalations" && <EscalationsTab />}
        </div>
      </Card>
    </section>
  );
}

// ── Categories tab ────────────────────────────────────────────────────────────
function CategoriesTab() {
  const { d: apiCats, load: reloadCats } = useLoad<Category[]>(LD_BASE + "/settings/categories");
  const [cats, setCats] = useState<Category[]>(INIT_CATEGORIES);
  useEffect(() => { if (apiCats?.length) setCats(apiCats); }, [apiCats]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [addCatOpen, setAddCatOpen] = useState(false);
  const [addSubOpen, setAddSubOpen] = useState<number | null>(null); // categoryId
  const [newCat, setNewCat] = useState("");
  const [newSub, setNewSub] = useState("");

  async function addCategory() {
    if (!newCat.trim()) return;
    try {
      await axios.post(`${LD_BASE}/settings/categories`, { name: newCat.trim() });
      ok("Category added"); setNewCat(""); setAddCatOpen(false); reloadCats();
    } catch (e) { fail("Could not add category")(e); }
  }

  async function deleteCategory(id: number) {
    try {
      await axios.delete(`${LD_BASE}/settings/categories/${id}`);
      ok("Category removed"); reloadCats();
    } catch (e) { fail("Could not delete category")(e); }
  }

  async function addSubcategory(catId: number) {
    if (!newSub.trim()) return;
    try {
      await axios.post(`${LD_BASE}/settings/categories/${catId}/subcategories`, { name: newSub.trim() });
      ok("Sub-category added"); setNewSub(""); setAddSubOpen(null); reloadCats();
    } catch (e) { fail("Could not add sub-category")(e); }
  }

  async function deleteSub(_catId: number, subId: number) {
    try {
      await axios.delete(`${LD_BASE}/settings/subcategories/${subId}`);
      reloadCats();
    } catch (e) { fail("Could not delete sub-category")(e); }
  }

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <div className="flex justify-between items-center">
        <p className="text-sm text-ink-500">{cats.length} categories · {cats.reduce((a, c) => a + c.subcategories.length, 0)} sub-categories</p>
        <Button size="sm" color="primary" startContent={<Plus size={14} />} onPress={() => setAddCatOpen(true)}>Add category</Button>
      </div>

      <div className="flex flex-col gap-2">
        {cats.map((cat) => (
          <div key={cat.id} className="border border-ink-100 dark:border-white/10">
            {/* Category header */}
            <div
              className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-ink-50 dark:hover:bg-white/5 transition-colors"
              onClick={() => setExpanded(expanded === cat.id ? null : cat.id)}
            >
              <ChevronRight size={15} className={`text-ink-400 transition-transform ${expanded === cat.id ? "rotate-90" : ""}`} />
              <span className="flex-1 font-medium text-ink-900 dark:text-white">{cat.name}</span>
              <Chip size="sm" variant="flat">{cat.subcategories.length}</Chip>
              <button className="text-ink-400 hover:text-rose-500 transition-colors p-1" onClick={(e) => { e.stopPropagation(); deleteCategory(cat.id); }}>
                <Trash2 size={13} />
              </button>
            </div>

            {/* Sub-categories */}
            {expanded === cat.id && (
              <div className="border-t border-ink-100 dark:border-white/10 px-4 py-3 flex flex-col gap-2 bg-ink-50/50 dark:bg-white/2">
                <div className="flex flex-wrap gap-2">
                  {cat.subcategories.map((s) => (
                    <span key={s.id} className="flex items-center gap-1 bg-white dark:bg-white/5 border border-ink-200 dark:border-white/10 px-2.5 py-1 text-xs text-ink-700 dark:text-ink-200">
                      {s.name}
                      <button className="text-ink-400 hover:text-rose-500 transition-colors ml-1" onClick={() => deleteSub(cat.id, s.id)}>×</button>
                    </span>
                  ))}
                  <button
                    className="flex items-center gap-1 px-2.5 py-1 text-xs text-brand-600 border border-dashed border-brand-300 dark:border-brand-500/50 hover:bg-brand-50 dark:hover:bg-brand-500/10 transition-colors"
                    onClick={() => setAddSubOpen(cat.id)}
                  >
                    <Plus size={11} /> Add
                  </button>
                </div>

                {/* Inline add sub-cat */}
                {addSubOpen === cat.id && (
                  <div className="flex gap-2 mt-1">
                    <Input size="sm" placeholder="Sub-category name" value={newSub} onValueChange={setNewSub} className="flex-1"
                      onKeyDown={(e) => { if (e.key === "Enter") addSubcategory(cat.id); if (e.key === "Escape") { setAddSubOpen(null); setNewSub(""); } }} />
                    <Button size="sm" color="primary" onPress={() => addSubcategory(cat.id)}>Add</Button>
                    <Button size="sm" variant="flat" onPress={() => { setAddSubOpen(null); setNewSub(""); }}>Cancel</Button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Add category modal */}
      <Modal isOpen={addCatOpen} onClose={() => { setAddCatOpen(false); setNewCat(""); }} size="sm">
        <ModalContent>
          <ModalHeader>Add category</ModalHeader>
          <ModalBody>
            <Input label="Category name" placeholder="e.g. Data & Analytics" isRequired value={newCat} onValueChange={setNewCat}
              onKeyDown={(e) => { if (e.key === "Enter") addCategory(); }} />
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={() => { setAddCatOpen(false); setNewCat(""); }}>Cancel</Button>
            <Button color="primary" onPress={addCategory}>Add</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}

// ── Templates tab ─────────────────────────────────────────────────────────────
function TemplatesTab() {
  const { d: apiTemplates, load: reloadTemplates } = useLoad<FormTemplate[]>(LD_BASE + "/settings/templates");
  const [templates, setTemplates] = useState<FormTemplate[]>(INIT_TEMPLATES);
  useEffect(() => { if (apiTemplates?.length) setTemplates(apiTemplates); }, [apiTemplates]);

  const [editing, setEditing] = useState<FormTemplate | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  async function deleteTemplate(id: number) {
    try {
      await axios.delete(`${LD_BASE}/settings/templates/${id}`);
      ok("Template deleted"); reloadTemplates();
    } catch (e) { fail("Could not delete template")(e); }
  }

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <div className="flex justify-between items-center">
        <p className="text-sm text-ink-500">{templates.length} templates</p>
        <Button size="sm" color="primary" startContent={<Plus size={14} />} onPress={() => setCreateOpen(true)}>New template</Button>
      </div>

      <div className="flex flex-col gap-3">
        {templates.map((t) => (
          <div key={t.id} className="border border-ink-100 dark:border-white/10 px-4 py-4">
            <div className="flex items-start justify-between gap-2 mb-3">
              <div>
                <p className="font-semibold text-ink-900 dark:text-white">{t.name}</p>
                <p className="text-xs text-ink-400 mt-0.5">Applies to: {t.appliesTo} · {t.questions.length} questions</p>
              </div>
              <div className="flex gap-1 shrink-0">
                <Button size="sm" variant="flat" isIconOnly aria-label="Edit" onPress={() => setEditing(t)}><Edit3 size={13} /></Button>
                <Button size="sm" variant="flat" isIconOnly aria-label="Delete" onPress={() => deleteTemplate(t.id)} className="text-rose-500"><Trash2 size={13} /></Button>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              {t.questions.map((q, i) => (
                <div key={q.id} className="flex items-center gap-2 text-sm">
                  <span className="text-xs text-ink-400 w-5 shrink-0 text-right">{i + 1}.</span>
                  <span className="text-ink-700 dark:text-ink-200 flex-1">{q.text}</span>
                  <Chip size="sm" variant="flat" color={q.type === "rating" ? "primary" : q.type === "select" ? "warning" : "default"}>
                    {q.type === "rating" ? "1–5 rating" : q.type === "select" ? "dropdown" : "text"}
                  </Chip>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {(createOpen || editing) && (
        <TemplateModal
          initial={editing}
          onClose={() => { setCreateOpen(false); setEditing(null); }}
          onSave={async (tpl) => {
            try {
              await axios.post(`${LD_BASE}/settings/templates`, tpl);
              ok(editing ? "Template updated" : "Template created");
              reloadTemplates();
            } catch (e) { fail("Could not save template")(e); }
            setCreateOpen(false); setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function TemplateModal({ initial, onClose, onSave }: {
  initial: FormTemplate | null;
  onClose: () => void;
  onSave: (t: FormTemplate) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [appliesTo, setAppliesTo] = useState(initial?.appliesTo ?? "");
  const [questions, setQuestions] = useState<FormQuestion[]>(initial?.questions ?? []);
  const [newQ, setNewQ] = useState("");
  const [newQType, setNewQType] = useState<FormQuestion["type"]>("rating");

  function addQuestion() {
    if (!newQ.trim()) return;
    setQuestions((qs) => [...qs, { id: Date.now(), text: newQ.trim(), type: newQType }]);
    setNewQ("");
  }

  function removeQuestion(id: number) { setQuestions((qs) => qs.filter((q) => q.id !== id)); }

  function save() {
    if (!name.trim()) { addToast({ title: "Name required", color: "danger" }); return; }
    onSave({ id: initial?.id ?? 0, name: name.trim(), appliesTo: appliesTo.trim(), questions });
  }

  return (
    <Modal isOpen onClose={onClose} size="xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader>{initial ? "Edit template" : "New template"}</ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <Input label="Template name" isRequired value={name} onValueChange={setName} placeholder="e.g. Standard 30/60/90 Feedback" />
          <Input label="Applies to" value={appliesTo} onValueChange={setAppliesTo} placeholder="e.g. 30 / 60 / 90 days" />

          <div>
            <p className="text-sm font-semibold text-ink-700 dark:text-ink-200 mb-2">Questions</p>
            <div className="flex flex-col gap-1.5 mb-3">
              {questions.map((q, i) => (
                <div key={q.id} className="flex items-center gap-2 text-sm bg-ink-50 dark:bg-white/5 px-3 py-2">
                  <GripVertical size={13} className="text-ink-300 shrink-0" />
                  <span className="text-xs text-ink-400 w-4">{i + 1}.</span>
                  <span className="flex-1 text-ink-700 dark:text-ink-200 truncate">{q.text}</span>
                  <Chip size="sm" variant="flat">{q.type === "rating" ? "1–5" : q.type}</Chip>
                  <button className="text-ink-400 hover:text-rose-500 transition-colors" onClick={() => removeQuestion(q.id)}><Trash2 size={12} /></button>
                </div>
              ))}
              {questions.length === 0 && <p className="text-sm text-ink-400">No questions yet.</p>}
            </div>

            {/* Add question row */}
            <div className="flex gap-2 items-end">
              <Input size="sm" label="Question text" placeholder="e.g. Technical skill" value={newQ} onValueChange={setNewQ} className="flex-1"
                onKeyDown={(e) => { if (e.key === "Enter") addQuestion(); }} />
              <Select size="sm" label="Type" className="w-32" selectedKeys={[newQType]}
                onSelectionChange={(k) => setNewQType(Array.from(k)[0] as FormQuestion["type"] ?? "rating")}>
                <SelectItem key="rating">1–5 rating</SelectItem>
                <SelectItem key="text">Text</SelectItem>
                <SelectItem key="select">Dropdown</SelectItem>
              </Select>
              <Button size="sm" color="primary" onPress={addQuestion} className="mb-0.5">Add</Button>
            </div>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onPress={onClose}>Cancel</Button>
          <Button color="primary" onPress={save}>Save template</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ── Schedule tab ──────────────────────────────────────────────────────────────
function ScheduleTab() {
  const { d: apiRules, load: reloadRules } = useLoad<ScheduleRule[]>(LD_BASE + "/settings/schedule");
  const [rules, setRules] = useState<ScheduleRule[]>(INIT_SCHEDULE);
  useEffect(() => { if (apiRules?.length) setRules(apiRules); }, [apiRules]);
  const [editing, setEditing] = useState<number | null>(null);

  function updateDay(id: number, day: number) {
    setRules((rs) => rs.map((r) => r.id === id ? { ...r, triggerDay: day } : r));
  }

  async function save(id: number, triggerDay: number) {
    try {
      await axios.patch(`${LD_BASE}/settings/schedule/${id}`, { triggerDay });
      ok("Schedule saved"); setEditing(null); reloadRules();
    } catch (e) { fail("Could not save")(e); }
  }

  return (
    <div className="flex flex-col gap-4 max-w-xl">
      <p className="text-sm text-ink-500">
        Set which day from joining each feedback milestone is triggered. Changing a day affects all future joiners; existing records keep their original schedule.
      </p>

      <div className="flex flex-col gap-3">
        {rules.map((r) => (
          <div key={r.id} className="flex items-center gap-4 border border-ink-100 dark:border-white/10 px-4 py-3">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center text-xs font-bold ${
              r.label === "M3" ? "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                : "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
            }`}>{r.label}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-ink-900 dark:text-white">{r.milestone}</p>
              <p className="text-xs text-ink-400">Triggered on day {r.triggerDay} from joining</p>
            </div>
            {editing === r.id ? (
              <div className="flex items-center gap-2">
                <Input
                  size="sm" type="number" className="w-20" label="Day"
                  value={String(r.triggerDay)}
                  onValueChange={(v) => updateDay(r.id, Math.max(1, parseInt(v) || r.triggerDay))}
                />
                <Button size="sm" color="primary" onPress={() => save(r.id, r.triggerDay)}>Save</Button>
                <Button size="sm" variant="flat" onPress={() => setEditing(null)}>Cancel</Button>
              </div>
            ) : (
              <Button size="sm" variant="flat" startContent={<Edit3 size={12} />} onPress={() => setEditing(r.id)}>Edit</Button>
            )}
          </div>
        ))}
      </div>

      <div className="border border-dashed border-ink-200 dark:border-white/10 px-4 py-4 text-sm text-ink-500">
        <p className="font-medium text-ink-700 dark:text-ink-200 mb-1">How the schedule works</p>
        <ul className="list-disc ml-4 space-y-1 text-xs">
          <li>On each milestone day, the responsible person (trainer or employee) receives a notification to submit their feedback.</li>
          <li>If not submitted within the overdue window, escalation rules kick in (see the Escalations tab).</li>
          <li>M3 (Month 3 candidate feedback) is set to day 85 by default so it arrives before the 90-day trainer feedback.</li>
        </ul>
      </div>
    </div>
  );
}

// ── Escalations tab ───────────────────────────────────────────────────────────
function EscalationsTab() {
  const { d: apiEsc, load: reloadEsc } = useLoad<EscalationRule[]>(LD_BASE + "/settings/escalations");
  const [rules, setRules] = useState<EscalationRule[]>(INIT_ESCALATIONS);
  useEffect(() => { if (apiEsc) setRules(apiEsc); }, [apiEsc]);
  const [addOpen, setAddOpen] = useState(false);

  async function toggleRule(id: number, cur: boolean) {
    try {
      await axios.patch(`${LD_BASE}/settings/escalations/${id}/toggle`, { enabled: !cur });
      setRules((rs) => rs.map((r) => r.id === id ? { ...r, enabled: !cur } : r));
    } catch (e) { fail("Could not update rule")(e); }
  }

  async function deleteRule(id: number) {
    try {
      await axios.delete(`${LD_BASE}/settings/escalations/${id}`);
      ok("Escalation rule removed"); reloadEsc();
    } catch (e) { fail("Could not delete rule")(e); }
  }

  async function addRule(rule: Omit<EscalationRule, "id">) {
    try {
      await axios.post(`${LD_BASE}/settings/escalations`, rule);
      ok("Escalation rule added"); reloadEsc(); setAddOpen(false);
    } catch (e) { fail("Could not add rule")(e); }
  }

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <div className="flex justify-between items-center">
        <p className="text-sm text-ink-500">{rules.filter((r) => r.enabled).length} of {rules.length} rules active</p>
        <Button size="sm" color="primary" startContent={<Plus size={14} />} onPress={() => setAddOpen(true)}>Add rule</Button>
      </div>

      <div className="flex flex-col gap-2">
        {rules.map((r) => (
          <div key={r.id} className={`flex items-center gap-4 border px-4 py-3 transition-colors ${r.enabled ? "border-ink-100 dark:border-white/10" : "border-ink-100/50 dark:border-white/5 opacity-60"}`}>
            <Bell size={15} className={r.enabled ? "text-brand-500 shrink-0" : "text-ink-400 shrink-0"} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-ink-900 dark:text-white">{r.event}</p>
              <p className="text-xs text-ink-400 mt-0.5">
                Overdue by {r.overdueDays} day{r.overdueDays !== 1 ? "s" : ""} → notify <span className="font-medium text-ink-600 dark:text-ink-300">{r.notifyRole}</span>
              </p>
            </div>
            <Switch size="sm" isSelected={r.enabled} onValueChange={() => toggleRule(r.id, r.enabled)} />
            <button className="text-ink-400 hover:text-rose-500 transition-colors" onClick={() => deleteRule(r.id)}>
              <Trash2 size={13} />
            </button>
          </div>
        ))}
        {rules.length === 0 && <p className="text-sm text-ink-400">No escalation rules. Add one to get started.</p>}
      </div>

      <div className="border border-dashed border-ink-200 dark:border-white/10 px-4 py-4 text-xs text-ink-500 space-y-1">
        <p className="font-medium text-ink-700 dark:text-ink-200 text-sm">How escalations work</p>
        <p>When a feedback milestone is overdue, rules fire in order of overdue days. Multiple rules can fire for the same event at different thresholds (e.g. notify RM after 3 days, L&D after 7 days).</p>
      </div>

      {addOpen && <AddEscalationModal onClose={() => setAddOpen(false)} onSave={addRule} />}
    </div>
  );
}

function AddEscalationModal({ onClose, onSave }: {
  onClose: () => void;
  onSave: (r: Omit<EscalationRule, "id">) => void;
}) {
  const [event, setEvent] = useState("");
  const [overdueDays, setOverdueDays] = useState("3");
  const [notifyRole, setNotifyRole] = useState("");

  function save() {
    if (!event || !notifyRole || !overdueDays) {
      addToast({ title: "All fields required", color: "danger" }); return;
    }
    onSave({ event, overdueDays: parseInt(overdueDays) || 3, notifyRole, enabled: true });
  }

  return (
    <Modal isOpen onClose={onClose} size="md">
      <ModalContent>
        <ModalHeader>Add escalation rule</ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <Select label="Event" isRequired placeholder="Select event"
            selectedKeys={event ? [event] : []}
            onSelectionChange={(k) => setEvent(Array.from(k)[0] as string ?? "")}>
            <SelectItem key="Trainer feedback overdue">Trainer feedback overdue</SelectItem>
            <SelectItem key="Candidate feedback overdue">Candidate feedback overdue</SelectItem>
            <SelectItem key="RM recommendation overdue">RM recommendation overdue</SelectItem>
            <SelectItem key="HR approval overdue">HR approval overdue</SelectItem>
          </Select>
          <Input label="Overdue by (days)" isRequired type="number" value={overdueDays} onValueChange={setOverdueDays} placeholder="e.g. 3" />
          <Select label="Notify role" isRequired placeholder="Select role"
            selectedKeys={notifyRole ? [notifyRole] : []}
            onSelectionChange={(k) => setNotifyRole(Array.from(k)[0] as string ?? "")}>
            <SelectItem key="Reporting Manager">Reporting Manager</SelectItem>
            <SelectItem key="L&D Admin">L&D Admin</SelectItem>
            <SelectItem key="HR">HR</SelectItem>
            <SelectItem key="Trainer">Trainer</SelectItem>
          </Select>
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onPress={onClose}>Cancel</Button>
          <Button color="primary" onPress={save}>Add rule</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
