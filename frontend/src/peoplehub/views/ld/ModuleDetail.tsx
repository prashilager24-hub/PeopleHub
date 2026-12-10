import { useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft, BookOpen, Users, CheckCircle2, Clock, Upload, Download, Eye, Plus,
  FileVideo, FileText, Presentation, FileType, Play, Shield,
} from "lucide-react";
import {
  Button, Card, Chip, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
  Select, SelectItem, Tab, Tabs, addToast,
} from "@/components/ui";
import { Stat, Avatar, Timeline, fail, ok, when, Empty, useLoad } from "@/peoplehub/views/hrms/common";
import { LD_BASE } from "./TrainingModules";

// ── Types ─────────────────────────────────────────────────────────────────────
interface ModuleFile {
  id: number;
  title: string;
  type: "Video" | "PDF" | "DOC" | "PPT";
  filename: string;
  size: string;
  version: number;
  uploadedBy: string;
  uploadedOn: string;
  path: string; // <Category>/<Sub-category>/<Module>/<type>/<file>
}

interface Trainee {
  id: number;
  name: string;
  department: string;
  joiningDate: string;
  progress: number; // 0–100
  lastActivity: string | null;
  completed: boolean;
}

interface Permission {
  id: number;
  subject: string; // name of user or role
  kind: "User" | "Role";
  level: "View" | "Edit" | "Manage";
  grantedBy: string;
  grantedOn: string;
}

interface ActivityEntry {
  id: number;
  who: string;
  what: string;
  at: string;
  tone?: "brand" | "ink";
}

interface ModuleData {
  id: number;
  title: string;
  category: string;
  subcategory: string;
  trainer: string;
  description: string;
  mode: string;
  duration: string;
  audience: string;
  status: "Draft" | "Scheduled" | "Live";
  enrolments: number;
  completions: number;
  files: ModuleFile[];
  trainees: Trainee[];
  permissions: Permission[];
  activity: ActivityEntry[];
}

// ── API types ─────────────────────────────────────────────────────────────────
interface ApiModuleDetail {
  id: number; title: string; description: string | null; duration_hours: number | null;
  status: string; category: string | null; subcategory: string | null;
  created_by_name: string | null; created_at: string;
  materials: { id: number; type: string; file_name: string; file_url: string | null; storage_path: string | null; uploaded_by: number | null; created_at: string }[];
  trainees: { id: number; trainee_id: number; user_id: number; employee_name: string; Designation: string | null; module_status: string }[];
}

function mapApiToModule(a: ApiModuleDetail): ModuleData {
  const completions = a.trainees.filter(t => t.module_status === "Completed").length;
  return {
    id: a.id, title: a.title,
    category: a.category ?? "—", subcategory: a.subcategory ?? "—",
    trainer: a.created_by_name ?? "—",
    description: a.description ?? "",
    mode: "—", duration: a.duration_hours ? `${a.duration_hours} hrs` : "—",
    audience: "—", status: (a.status as ModuleData["status"]) ?? "Draft",
    enrolments: a.trainees.length, completions,
    files: a.materials.map(m => ({
      id: m.id, title: m.file_name, type: (m.type as ModuleFile["type"]) ?? "PDF",
      filename: m.file_name, size: "—", version: 1,
      uploadedBy: "—", uploadedOn: m.created_at,
      path: `${a.category ?? ""}/${a.subcategory ?? ""}/${a.title}/${m.type}/${m.file_name}`,
    })),
    trainees: a.trainees.map(t => ({
      id: t.id, name: t.employee_name, department: t.Designation ?? "—",
      joiningDate: "—", progress: t.module_status === "Completed" ? 100 : 0,
      lastActivity: null, completed: t.module_status === "Completed",
    })),
    permissions: [], activity: [],
  };
}

// ── Icon helpers ──────────────────────────────────────────────────────────────
const FILE_ICON: Record<string, React.ElementType> = {
  Video: FileVideo, PDF: FileText, DOC: FileType, PPT: Presentation,
};

const STATUS_COLOR: Record<string, "default" | "primary" | "success" | "warning"> = {
  Draft: "default", Scheduled: "primary", Live: "success",
};

const PERM_COLOR: Record<string, "default" | "primary" | "success"> = {
  View: "default", Edit: "primary", Manage: "success",
};

// ── Main page ─────────────────────────────────────────────────────────────────
export function ModuleDetail() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { d: raw, loading } = useLoad<ApiModuleDetail>(id ? `${LD_BASE}/modules/${id}` : null as any);
  const m = raw ? mapApiToModule(raw) : null;
  const [tab, setTab] = useState("overview");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [permOpen, setPermOpen] = useState(false);

  if (loading) return (
    <section className="flex flex-col gap-6">
      <button className="flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900 dark:hover:text-white w-fit" onClick={() => navigate("/hub/ld/training")}>
        <ArrowLeft size={14} /> Training Modules
      </button>
      <p className="text-sm text-ink-400 animate-pulse">Loading module…</p>
    </section>
  );

  if (!m) return (
    <section className="flex flex-col gap-6">
      <button className="flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900 dark:hover:text-white w-fit" onClick={() => navigate("/hub/ld/training")}>
        <ArrowLeft size={14} /> Training Modules
      </button>
      <Empty icon={BookOpen} title="Module not found" text="It may have been deleted or the link is incorrect." />
    </section>
  );

  const completionPct = m.enrolments ? Math.round((m.completions / m.enrolments) * 100) : 0;

  return (
    <section className="flex flex-col gap-6">
      {/* Back + header */}
      <div className="flex flex-col gap-1">
        <button className="flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900 dark:hover:text-white w-fit" onClick={() => navigate("/hub/ld/training")}>
          <ArrowLeft size={14} /> Training Modules
        </button>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">L&D · {m.category}</p>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink-900 dark:text-white">{m.title}</h1>
            <p className="mt-1 text-sm text-ink-500">{m.subcategory} · {m.mode} · {m.duration} · {m.audience}</p>
          </div>
          <Chip variant="flat" color={STATUS_COLOR[m.status]}>{m.status}</Chip>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Enrolments" value={m.enrolments} icon={Users} tone="sky" />
        <Stat label="Completions" value={m.completions} icon={CheckCircle2} tone="emerald" />
        <Stat label="Completion rate" value={`${completionPct}%`} icon={BookOpen} />
        <Stat label="Duration" value={m.duration} icon={Clock} tone="amber" />
      </div>

      {/* Tabs */}
      <Card className="p-0">
        <div className="px-4 pt-3">
          <Tabs selectedKey={tab} onSelectionChange={(k) => setTab(String(k))}>
            <Tab key="overview" title="Overview" />
            <Tab key="documents" title={<span className="flex items-center gap-1.5">Documents <Chip size="sm" variant="flat">{m.files.length}</Chip></span>} />
            <Tab key="trainees" title={<span className="flex items-center gap-1.5">Trainees <Chip size="sm" variant="flat">{m.trainees.length}</Chip></span>} />
            <Tab key="permissions" title="Permissions" />
            <Tab key="activity" title="Activity" />
          </Tabs>
        </div>

        <div className="p-5">
          {tab === "overview" && <OverviewTab m={m} />}
          {tab === "documents" && <DocumentsTab m={m} onUpload={() => setUploadOpen(true)} />}
          {tab === "trainees" && <TraineesTab m={m} onAssign={() => setAssignOpen(true)} />}
          {tab === "permissions" && <PermissionsTab m={m} onAdd={() => setPermOpen(true)} />}
          {tab === "activity" && <ActivityTab m={m} />}
        </div>
      </Card>

      <UploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} module={m} />
      <AssignTraineesModal open={assignOpen} onClose={() => setAssignOpen(false)} />
      <AddPermissionModal open={permOpen} onClose={() => setPermOpen(false)} />
    </section>
  );
}

// ── Overview tab ─────────────────────────────────────────────────────────────
function OverviewTab({ m }: { m: ModuleData }) {
  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <div>
        <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-1">Description</p>
        <p className="text-sm text-ink-700 dark:text-ink-200 leading-relaxed">{m.description}</p>
      </div>
      <div className="grid grid-cols-2 gap-x-10 gap-y-4 text-sm">
        {[
          ["Trainer", m.trainer], ["Mode", m.mode],
          ["Duration", m.duration], ["Audience", m.audience],
          ["Category", m.category], ["Sub-category", m.subcategory],
        ].map(([k, v]) => (
          <div key={k}>
            <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide">{k}</p>
            <p className="mt-0.5 text-ink-900 dark:text-white">{v}</p>
          </div>
        ))}
      </div>
      <div>
        <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide mb-2">Completion progress</p>
        <div className="flex items-center gap-3">
          <div className="flex-1 h-2 bg-ink-100 dark:bg-white/10 overflow-hidden">
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${m.enrolments ? Math.round((m.completions / m.enrolments) * 100) : 0}%` }} />
          </div>
          <span className="text-sm font-semibold tabular-nums text-ink-900 dark:text-white">
            {m.completions}/{m.enrolments}
          </span>
        </div>
      </div>
    </div>
  );
}

// ── Documents tab ─────────────────────────────────────────────────────────────
function DocumentsTab({ m, onUpload }: { m: ModuleData; onUpload: () => void }) {
  const [previewFile, setPreviewFile] = useState<ModuleFile | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-ink-500">{m.files.length} file{m.files.length !== 1 ? "s" : ""} · stored under <code className="text-xs bg-ink-100 dark:bg-white/10 px-1 py-0.5">{m.category}/{m.subcategory}/{m.title}/</code></p>
        <Button size="sm" color="primary" startContent={<Upload size={14} />} onPress={onUpload}>Upload</Button>
      </div>

      {m.files.length === 0 ? (
        <div className="flex flex-col items-center gap-3 border border-dashed border-ink-300 dark:border-white/20 py-10 text-center">
          <Upload size={22} className="text-ink-400" />
          <p className="text-sm font-semibold text-ink-600 dark:text-ink-300">No files yet</p>
          <p className="text-xs text-ink-400">Upload training materials — Video, PDF, DOC or PPT.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {m.files.map((f) => {
            const Icon = FILE_ICON[f.type] ?? FileText;
            return (
              <div key={f.id} className="flex items-center gap-3 border border-ink-100 dark:border-white/10 px-4 py-3 hover:bg-ink-50 dark:hover:bg-white/5 transition-colors">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-ink-100 dark:bg-white/10 text-ink-500">
                  <Icon size={18} />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-ink-900 dark:text-white truncate">{f.title}</p>
                  <p className="text-xs text-ink-400">{f.filename} · {f.size} · v{f.version} · {f.uploadedBy} · {when(f.uploadedOn)}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Chip size="sm" variant="flat" color="default">{f.type}</Chip>
                  {f.type === "Video" ? (
                    <Button size="sm" variant="flat" isIconOnly aria-label="Preview" onPress={() => setPreviewFile(f)}>
                      <Play size={14} />
                    </Button>
                  ) : (
                    <Button size="sm" variant="flat" isIconOnly aria-label="Preview" onPress={() => setPreviewFile(f)}>
                      <Eye size={14} />
                    </Button>
                  )}
                  <Button size="sm" variant="flat" isIconOnly aria-label="Download">
                    <Download size={14} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewFile && (
        <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
      )}
    </div>
  );
}

// ── Trainees tab ──────────────────────────────────────────────────────────────
function TraineesTab({ m, onAssign }: { m: ModuleData; onAssign: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-ink-500">{m.trainees.length} trainee{m.trainees.length !== 1 ? "s" : ""} enrolled</p>
        <Button size="sm" color="primary" startContent={<Plus size={14} />} onPress={onAssign}>Assign trainees</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-ink-100 dark:border-white/10 text-left text-xs font-semibold text-ink-500 uppercase tracking-wide">
              <th className="pb-2.5">Employee</th>
              <th className="pb-2.5">Department</th>
              <th className="pb-2.5">Joined</th>
              <th className="pb-2.5">Progress</th>
              <th className="pb-2.5">Last activity</th>
              <th className="pb-2.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {m.trainees.map((t) => (
              <tr key={t.id} className="border-b border-ink-50 dark:border-white/5">
                <td className="py-3 pr-4">
                  <div className="flex items-center gap-2">
                    <Avatar name={t.name} size={30} />
                    <span className="font-medium text-ink-900 dark:text-white">{t.name}</span>
                  </div>
                </td>
                <td className="py-3 pr-4 text-ink-600 dark:text-ink-300">{t.department}</td>
                <td className="py-3 pr-4 text-ink-600 dark:text-ink-300">{t.joiningDate}</td>
                <td className="py-3 pr-4">
                  <div className="flex items-center gap-2">
                    <div className="w-24 h-1.5 bg-ink-100 dark:bg-white/10 overflow-hidden">
                      <div className={`h-full ${t.completed ? "bg-emerald-500" : "bg-brand-500"}`} style={{ width: `${t.progress}%` }} />
                    </div>
                    <span className="text-xs tabular-nums text-ink-500">{t.progress}%</span>
                  </div>
                </td>
                <td className="py-3 pr-4 text-ink-500 text-xs">{t.lastActivity ? when(t.lastActivity) : "—"}</td>
                <td className="py-3">
                  <Chip size="sm" variant="flat" color={t.completed ? "success" : t.progress > 0 ? "primary" : "default"}>
                    {t.completed ? "Completed" : t.progress > 0 ? "In progress" : "Not started"}
                  </Chip>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Permissions tab ───────────────────────────────────────────────────────────
function PermissionsTab({ m, onAdd }: { m: ModuleData; onAdd: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-sm text-ink-700 dark:text-ink-200 font-medium">Module permissions</p>
          <p className="text-xs text-ink-400 mt-0.5">View — read only. Edit — upload new versions. Manage — also change permissions.</p>
        </div>
        <Button size="sm" color="primary" startContent={<Plus size={14} />} onPress={onAdd}>Add permission</Button>
      </div>
      <div className="flex flex-col gap-2">
        {m.permissions.map((p) => (
          <div key={p.id} className="flex items-center gap-3 border border-ink-100 dark:border-white/10 px-4 py-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center bg-ink-100 dark:bg-white/10 text-ink-500">
              {p.kind === "Role" ? <Shield size={15} /> : <Users size={15} />}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-ink-900 dark:text-white">{p.subject}</p>
              <p className="text-xs text-ink-400">{p.kind} · Granted by {p.grantedBy} · {when(p.grantedOn)}</p>
            </div>
            <Chip size="sm" variant="flat" color={PERM_COLOR[p.level]}>{p.level}</Chip>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Activity tab ──────────────────────────────────────────────────────────────
function ActivityTab({ m }: { m: ModuleData }) {
  return (
    <div className="max-w-xl">
      <Timeline items={m.activity.map((a) => ({ who: a.who, what: a.what, at: a.at, tone: a.tone }))} />
    </div>
  );
}

// ── Modals ────────────────────────────────────────────────────────────────────

function FilePreviewModal({ file, onClose }: { file: ModuleFile; onClose: () => void }) {
  return (
    <Modal isOpen onClose={onClose} size="2xl">
      <ModalContent>
        <ModalHeader className="flex items-center gap-2">
          {file.title}
          <Chip size="sm" variant="flat" color="default">{file.type}</Chip>
        </ModalHeader>
        <ModalBody>
          {file.type === "Video" ? (
            <div className="bg-black flex items-center justify-center h-64">
              <div className="flex flex-col items-center gap-3 text-white/60">
                <Play size={36} />
                <p className="text-sm">Video player — available once backend serves the file.</p>
                <p className="text-xs">{file.path}</p>
              </div>
            </div>
          ) : (
            <div className="bg-ink-50 dark:bg-white/5 flex items-center justify-center h-64 border border-dashed border-ink-200 dark:border-white/10">
              <div className="flex flex-col items-center gap-3 text-ink-400">
                <FileText size={36} />
                <p className="text-sm">{file.type} preview — available once backend serves the file.</p>
                <p className="text-xs">{file.path}</p>
              </div>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" startContent={<Download size={14} />}>Download</Button>
          <Button color="primary" onPress={onClose}>Close</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function UploadModal({ open, onClose, module: m }: { open: boolean; onClose: () => void; module: ModuleData }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ title: "", type: "PDF" as ModuleFile["type"] });
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const storagePath = `${m.category}/${m.subcategory}/${m.title}/${form.type}/`;

  async function upload() {
    if (!form.title || !file) {
      addToast({ title: "Required", description: "Provide a title and select a file.", color: "danger" }); return;
    }
    setUploading(true);
    try {
      // await upload file to backend
      ok("File uploaded", `"${form.title}" saved to ${storagePath}`);
      onClose();
      setForm({ title: "", type: "PDF" });
      setFile(null);
    } catch (e) {
      fail("Upload failed")(e);
    } finally {
      setUploading(false);
    }
  }

  return (
    <Modal isOpen={open} onClose={onClose} size="lg">
      <ModalContent>
        <ModalHeader>Upload training material</ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <div>
            <p className="text-xs text-ink-500 mb-1">Will be stored at:</p>
            <code className="text-xs bg-ink-100 dark:bg-white/10 px-2 py-1 block">{storagePath}</code>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <input className="col-span-2 text-sm text-ink-700 dark:text-ink-200 border border-ink-200 dark:border-white/10 px-3 py-2 bg-transparent cursor-pointer file:mr-3 file:py-1 file:px-3 file:border-0 file:text-xs file:font-medium file:bg-brand-50 file:text-brand-700 dark:file:bg-brand-500/15 dark:file:text-brand-300"
              type="file" accept=".mp4,.webm,.pdf,.doc,.docx,.ppt,.pptx" ref={fileRef}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                if (f && !form.title) set("title")(f.name.replace(/\.[^.]+$/, ""));
              }}
            />
            <input className="col-span-2 text-sm border border-ink-200 dark:border-white/10 px-3 py-2 bg-transparent text-ink-900 dark:text-white placeholder:text-ink-400 focus:outline-none focus:border-brand-500"
              placeholder="File title *" value={form.title} onChange={(e) => set("title")(e.target.value)}
            />
            <Select label="Type" selectedKeys={[form.type]}
              onSelectionChange={(k) => set("type")(Array.from(k)[0] as string ?? "PDF")}>
              {["Video", "PDF", "DOC", "PPT"].map((t) => <SelectItem key={t}>{t}</SelectItem>)}
            </Select>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onPress={onClose}>Cancel</Button>
          <Button color="primary" startContent={<Upload size={14} />} isLoading={uploading} onPress={upload}>Upload</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function AssignTraineesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal isOpen={open} onClose={onClose} size="md">
      <ModalContent>
        <ModalHeader>Assign trainees</ModalHeader>
        <ModalBody>
          <p className="text-sm text-ink-500">Select employees to enrol in this module. They will be notified and the module will appear in their learning plan.</p>
          <div className="border border-dashed border-ink-200 dark:border-white/10 p-6 text-center text-sm text-ink-400">
            Employee picker — wired once backend endpoint is ready.
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onPress={onClose}>Cancel</Button>
          <Button color="primary" onPress={onClose}>Assign</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function AddPermissionModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [form, setForm] = useState({ subject: "", kind: "User", level: "View" });
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Modal isOpen={open} onClose={onClose} size="md">
      <ModalContent>
        <ModalHeader>Add permission</ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <Select label="Kind" selectedKeys={[form.kind]} onSelectionChange={(k) => set("kind")(Array.from(k)[0] as string ?? "User")}>
            <SelectItem key="User">User</SelectItem>
            <SelectItem key="Role">Role</SelectItem>
          </Select>
          <input className="text-sm border border-ink-200 dark:border-white/10 px-3 py-2 bg-transparent text-ink-900 dark:text-white placeholder:text-ink-400 focus:outline-none focus:border-brand-500"
            placeholder={form.kind === "Role" ? "Role name, e.g. Engineering" : "Employee name"}
            value={form.subject} onChange={(e) => set("subject")(e.target.value)}
          />
          <Select label="Access level" selectedKeys={[form.level]} onSelectionChange={(k) => set("level")(Array.from(k)[0] as string ?? "View")}>
            <SelectItem key="View">View — read only</SelectItem>
            <SelectItem key="Edit">Edit — upload new versions</SelectItem>
            <SelectItem key="Manage">Manage — full control incl. permissions</SelectItem>
          </Select>
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onPress={onClose}>Cancel</Button>
          <Button color="primary" onPress={() => { ok("Permission added"); onClose(); }}>Add</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
