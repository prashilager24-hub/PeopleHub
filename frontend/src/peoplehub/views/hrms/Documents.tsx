/**
 * People Hub → HRMS → Document Centre. Three tabs:
 *   Company Documents  HR (and the Super Admin) add one or several at a time (Name, Type, File, Acknowledgement + instructions,
 *                      employee types); everyone reads the ones meant for them. One that needs acknowledgement stops each
 *                      employee at sign-in (DocAckGate) until they acknowledge it.
 *   Employee Documents HR only: a table of every employee's documents (uploaded by them or by HR) with filters, and the upload
 *                      form: choose employees (all, by department, by sub department, or by name), Name, Category (HR keeps
 *                      the list), Description, File, Acknowledgement, and "Publish to Employee Portal". Unpublished ones stay with
 *                      HR and the Super Admin; published ones land in each person's My Documents and they are told (bell + email).
 *   My Documents       my joining documents checklist, then a table of everything mine (HR's and my own uploads).
 */
import { useMemo, useState } from "react";
import axios from "axios";
import { BadgeCheck, ChevronDown, Building2, CheckCircle2, Clock, FileText, FolderOpen, Inbox, MessageSquareReply, Pencil, Plus, Search, Send, ShieldCheck, Trash2, Undo2, Upload, Users, X } from "lucide-react";
import { Button, Card, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Pagination, Select, SelectItem, Spinner, Tab, Tabs, Textarea } from "@/components/ui";
import { BASE, Empty, FileLink, FilePicker, Header, day, fail, ok, sizeText, useLoad } from "./common";

interface Doc {
  id: number; scope: string; userId: number | null; owner: string | null; department: string; category: string; categoryLabel: string; title: string; description: string;
  file: { id: number; name: string; size: number }; status: string; remarks: string; uploadedBy: string; uploadedAt: string; verifiedBy: string | null;
  published: boolean; publishedAt: string | null; ackRequired: boolean; instruction: string; acknowledgedAt: string | null; ackCount: number | null; employeeTypes: string[];
  uploadedById: number; reply: { file: { id: number; name: string; size: number }; note: string; at: string } | null;
}
interface Cat { key: string; label: string; employeeUpload?: boolean }
interface Req {
  id: number; userId: number; employee: string; department: string; category: string; categoryLabel: string; title: string; note: string; dueDate: string | null; overdue: boolean;
  requestedBy: string; requestedAt: string; status: string; documentId: number | null; fulfilledAt: string | null;
}
interface Page {
  hr: boolean; company: Doc[]; person: { userId: number; name: string; department: string }; documents: Doc[];
  companyCategories: string[]; categories: Cat[]; requests: Req[];
  employeeTypes: Cat[];
}
interface Audience {
  departments: { id: number; name: string }[]; subDepartments: { id: number; name: string; departmentId: number | null }[];
  people: { userId: number; name: string; employeeId: string | null; subDepartmentId: number | null }[];
}

const COMPANY_FILES = ".pdf,.doc,.docx";
const COMPANY_HINT = "PDF or Word (pdf, doc, docx) · up to 5 MB";
const ANY_FILES = ".pdf,.xls,.xlsx,.doc,.docx,.txt,.ppt,.pptx,.gif,.jpg,.jpeg,.png";
const ANY_HINT = "Only PDF, XLS, XLSX, DOC, DOCX, TXT, PPT, PPTX, GIF, JPG, PNG files are accepted · up to 5 MB";
const isDocFile = (name: string) => /\.(pdf|docx?)$/i.test(name);
const PAGE = 15;
const ALL = "ALL";

const typeText = (d: Doc, all: Cat[]) => (d.employeeTypes.length ? d.employeeTypes.map((k) => all.find((t) => t.key === k)?.label ?? k).join(", ") : "Everyone");
const HEAD = "font-secondary text-[10.5px] font-medium uppercase tracking-label text-ink-500 dark:text-ink-400";

function AckCell({ x, hr }: { x: Doc; hr?: boolean }) {
  if (!x.ackRequired) return <span className="text-xs text-ink-400">Not required</span>;
  // a company document: HR sees how many people have acknowledged it
  if (hr && x.userId == null) return <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-700 dark:text-ink-200"><BadgeCheck size={14} className="text-emerald-600" />{x.ackCount ?? 0} acknowledged</span>;
  if (!x.published) return <span className="text-xs text-ink-500">Needed once published</span>;
  return x.acknowledgedAt
    ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><BadgeCheck size={14} />Acknowledged {day(x.acknowledgedAt.slice(0, 10))}</span>
    : <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700"><Clock size={14} />Pending</span>;
}

const StatusPill = ({ x }: { x: Doc }) => {
  if (!x.published) return <span className="bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-300">Not published</span>;
  if (x.status === "VERIFIED") return <span className="bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-300">{x.verifiedBy ? "Verified" : "Published"}</span>;
  if (x.status === "REJECTED") return <span className="bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-300" title={x.remarks}>Sent back</span>;
  return <span className="bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 ring-1 ring-sky-300">Submitted</span>;
};

interface TableProps {
  rows: Doc[]; canDelete: (d: Doc) => boolean; onDelete: (d: Doc) => void;
  forWho?: Cat[]; showOwner?: boolean; showStatus?: boolean; ack?: boolean; hrAck?: boolean; showReply?: boolean; onPublish?: (d: Doc) => void; onVerify?: (d: Doc, ok: boolean) => void; onReply?: (d: Doc) => void;
}
function DocTable({ rows, canDelete, onDelete, forWho, showOwner, showStatus, ack, hrAck, showReply, onPublish, onVerify, onReply }: TableProps) {
  const heads = [...(showOwner ? ["Employee", "Department"] : []), "Document", "Category", "File", ...(forWho ? ["For"] : []), ...(showStatus ? ["Status"] : []), ...(ack ? ["Acknowledgement"] : []), ...(showReply ? ["Employee reply"] : []), "Added", ""];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] text-sm">
        <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr>{heads.map((h, i) => <th key={i} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id} className="border-t border-ink-100 align-top dark:border-white/5">
              {showOwner && <td className="px-3 py-2.5 font-semibold">{x.owner}</td>}
              {showOwner && <td className="px-3 py-2.5 text-xs text-ink-600 dark:text-ink-300">{x.department || "—"}</td>}
              <td className="px-3 py-2.5">
                <span className="flex items-center gap-2 font-semibold"><FileText size={15} className="shrink-0 text-ink-400" />{x.title}</span>
                {x.description && <span className="mt-0.5 block max-w-[260px] text-xs text-ink-500">{x.description}</span>}
              </td>
              <td className="px-3 py-2.5 text-ink-600 dark:text-ink-300">{x.categoryLabel}</td>
              <td className="px-3 py-2.5"><FileLink file={x.file} /><span className="text-[11px] text-ink-400">{sizeText(x.file.size)}</span></td>
              {forWho && <td className="px-3 py-2.5 text-xs text-ink-600 dark:text-ink-300">{typeText(x, forWho)}</td>}
              {showStatus && <td className="px-3 py-2.5"><StatusPill x={x} /></td>}
              {ack && <td className="px-3 py-2.5"><AckCell x={x} hr={hrAck} /></td>}
              {showReply && (
                <td className="px-3 py-2.5 text-xs">
                  {x.reply ? <><FileLink file={x.reply.file} />{x.reply.note && <span className="block max-w-[200px] text-ink-500">{x.reply.note}</span>}<span className="text-[11px] text-ink-400">{day(x.reply.at.slice(0, 10))}</span></>
                    : x.uploadedById !== x.userId ? <span className="text-ink-400">No reply yet</span> : <span className="text-ink-300">—</span>}
                </td>
              )}
              <td className="px-3 py-2.5 text-xs text-ink-500">{x.uploadedBy} · {day(x.uploadedAt.slice(0, 10))}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right">
                {onReply && <Button size="sm" variant="bordered" startContent={<MessageSquareReply size={13} />} className="mr-1" onPress={() => onReply(x)}>{x.reply ? "Replace reply" : "Reply with file"}</Button>}
                {onPublish && !x.published && <Button size="sm" color="primary" startContent={<Send size={13} />} className="mr-1" onPress={() => onPublish(x)}>Publish to employee</Button>}
                {onVerify && x.published && x.status === "SUBMITTED" && (
                  <>
                    <Button size="sm" variant="bordered" startContent={<CheckCircle2 size={13} />} className="mr-1" onPress={() => onVerify(x, true)}>Verify</Button>
                    <Button size="sm" variant="light" startContent={<Undo2 size={13} />} className="mr-1" onPress={() => onVerify(x, false)}>Send back</Button>
                  </>
                )}
                {canDelete(x) && <Button isIconOnly size="sm" variant="light" aria-label={`Remove ${x.title}`} onPress={() => onDelete(x)}><Trash2 size={14} /></Button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const remove = (x: Doc, done: () => void) => { if (window.confirm(`Remove ${x.title}?`)) axios.delete(`${BASE}/documents/${x.id}`).then(() => { ok("Removed"); done(); }).catch(fail("Could not remove")); };
const publish = (x: Doc, done: () => void) => axios.post(`${BASE}/documents/${x.id}/publish`).then(() => { ok(`${x.title} is now in ${x.owner ? `${x.owner}'s` : "their"} My Documents`, "They were told in the application and by email."); done(); }).catch(fail("Could not publish"));
const verify = (x: Doc, good: boolean, done: () => void) => {
  let remarks = "";
  if (!good) { remarks = (window.prompt(`Why is ${x.title} being sent back? The employee will see this.`) ?? "").trim(); if (remarks.length < 2) return; }
  axios.post(`${BASE}/documents/${x.id}/verify`, { ok: good, remarks }).then(() => { ok(good ? "Verified" : "Sent back"); done(); }).catch(fail("Could not save"));
};

export default function DocumentsPage() {
  const mine = useLoad<Page>(`${BASE}/documents`);
  const [tab, setTab] = useState("company");
  const d = mine.d;
  if (mine.loading && !d) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!d) return <Card className="p-10 text-center text-sm text-rose-600">{mine.error}</Card>;
  const setCats = (categories: Cat[]) => mine.setD({ ...d, categories });
  return (
    <section className="flex flex-col gap-6">
      <Header title="Document Centre" sub="Company policies and forms, the documents HR shares with each employee, and your own documents." />
      <Card className="p-0">
        <div className="px-5 pt-3">
          <Tabs aria-label="Documents" selectedKey={tab} onSelectionChange={(k) => setTab(String(k))}>
            <Tab key="company" title={<span className="flex items-center gap-2"><Building2 size={15} />Company Documents</span>}>
              <div className="pb-6 pt-3"><Company d={d} onChanged={mine.load} /></div>
            </Tab>
            {d.hr ? (
              <Tab key="employee" title={<span className="flex items-center gap-2"><Users size={15} />Employee Documents</span>}>
                <div className="pb-6 pt-3"><EmployeeDocs d={d} onCats={setCats} /></div>
              </Tab>
            ) : null}
            <Tab key="mine" title={<span className="flex items-center gap-2"><FolderOpen size={15} />My Documents</span>}>
              <div className="flex flex-col gap-5 pb-6 pt-3"><Mine d={d} onChanged={mine.load} onCats={setCats} /></div>
            </Tab>
          </Tabs>
        </div>
      </Card>
    </section>
  );
}

// ── Company Documents ───────────────────────────────────────────────────────────────────────────

function Company({ d, onChanged }: { d: Page; onChanged: () => void }) {
  const [cat, setCat] = useState("ALL");
  const [add, setAdd] = useState(false);
  const rows = useMemo(() => d.company.filter((x) => cat === "ALL" || x.category === cat), [d, cat]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {["ALL", ...d.companyCategories].map((c) => (
            <button key={c} type="button" onClick={() => setCat(c)} className={`border px-3 py-1 text-xs font-semibold ${cat === c ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 text-ink-600 hover:border-ink-400 dark:border-white/10 dark:text-ink-300"}`}>
              {c === "ALL" ? "All" : c} <span className="opacity-70">{c === "ALL" ? d.company.length : d.company.filter((x) => x.category === c).length}</span>
            </button>
          ))}
        </div>
        {d.hr && <Button color="primary" startContent={<Plus size={15} />} onPress={() => setAdd(true)}>Add company documents</Button>}
      </div>
      {rows.length ? <DocTable ack hrAck={d.hr} rows={rows} canDelete={() => d.hr} onDelete={(x) => remove(x, onChanged)} forWho={d.hr ? d.employeeTypes : undefined} />
        : <Empty icon={Building2} title="No company documents yet" text={d.hr ? "Add the policies, handbook and holiday calendar." : "HR adds policies and the handbook here."} />}
      {add && <AddCompanyDocs onClose={() => setAdd(false)} types={d.companyCategories} employeeTypes={d.employeeTypes} onDone={() => { setAdd(false); onChanged(); }} />}
    </div>
  );
}

interface CompanyRow { key: number; title: string; category: string; file: { id: number; name: string } | null; ack: boolean; instruction: string; types: string[] }
let rowKey = 1;
const blankRow = (category: string): CompanyRow => ({ key: rowKey++, title: "", category, file: null, ack: false, instruction: "", types: [] });

/** One or several company documents in one go: Name, Type, File, Acknowledgement + instructions, who sees it */
function AddCompanyDocs({ onClose, types, employeeTypes, onDone }: { onClose: () => void; types: string[]; employeeTypes: Cat[]; onDone: () => void }) {
  const [rows, setRows] = useState<CompanyRow[]>([blankRow(types[0] ?? "")]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key: number, patch: Partial<CompanyRow>) => { setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x))); setErr(""); };
  const save = async () => {
    for (const [i, x] of rows.entries()) {
      const at = `Document ${i + 1}: `;
      if (x.title.trim().length < 2) return setErr(`${at}name the document.`);
      if (!x.file) return setErr(`${at}choose the file.`);
      if (!isDocFile(x.file.name)) return setErr(`${at}the file must be a PDF or Word file.`);
      if (x.ack && x.instruction.trim().length < 5) return setErr(`${at}write the instructions for employees.`);
    }
    setBusy(true); setErr("");
    let done = 0;
    try {
      for (const x of rows) {
        await axios.post(`${BASE}/documents`, {
          scope: "COMPANY", userId: null, category: x.category, title: x.title.trim(), fileId: x.file!.id,
          ackRequired: x.ack, instruction: x.ack ? x.instruction.trim() : "", employeeTypes: x.types,
        });
        done++;
      }
      ok(done === 1 ? "Document added" : `${done} documents added`);
      onDone();
    } catch (e) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Could not add the documents.";
      setErr(done ? `${done} added. Document ${done + 1}: ${msg}` : `Document 1: ${msg}`);
      setRows((r) => r.slice(done)); // the ones already saved are not sent twice
      if (done) onDone();
    } finally { setBusy(false); }
  };
  return (
    <Modal isOpen isDismissable={false} onOpenChange={(o) => { if (!o) onClose(); }} size="3xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader>Add company documents</ModalHeader>
        <ModalBody>
          {rows.map((x, i) => (
            <div key={x.key} className="flex flex-col gap-3 border border-ink-200 p-4 dark:border-white/10">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-ink-900 dark:text-white">Company document {i + 1}</p>
                {rows.length > 1 && <button type="button" aria-label={`Remove document ${i + 1}`} className="text-ink-400 hover:text-rose-600" onClick={() => setRows((r) => r.filter((y) => y.key !== x.key))}><X size={16} /></button>}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Name of document *" size="sm" value={x.title} onValueChange={(v) => set(x.key, { title: v })} placeholder="e.g. Asset Policy" />
                <Select label="Type of document *" size="sm" selectedKeys={x.category ? [x.category] : []} onChange={(e) => e.target.value && set(x.key, { category: e.target.value })}>
                  {types.map((c) => <SelectItem key={c}>{c}</SelectItem>)}
                </Select>
              </div>
              <FilePicker value={x.file} onChange={(v) => set(x.key, { file: v })} label="Choose file *" accept={COMPANY_FILES} hint={COMPANY_HINT} />
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink-900 dark:text-white">
                <input type="checkbox" className="h-4 w-4 accent-[#ff6a1f]" checked={x.ack} onChange={(e) => set(x.key, { ack: e.target.checked })} />Acknowledgement required
              </label>
              {x.ack && <Textarea label="Instructions for Employees *" size="sm" minRows={3} maxLength={1000} value={x.instruction} onValueChange={(v) => set(x.key, { instruction: v })}
                placeholder="Write instructions: what they must read and agree to. Employees see this and cannot use the application until they acknowledge." />}
              <Select label="Employee type" size="sm" selectionMode="multiple" selectedKeys={new Set(x.types)} onSelectionChange={(k) => set(x.key, { types: [...k].map(String) })}
                description={x.types.length ? "Only these employee types see it." : "Empty means everyone sees it."} placeholder="Everyone">
                {employeeTypes.map((t) => <SelectItem key={t.key}>{t.label}</SelectItem>)}
              </Select>
            </div>
          ))}
          <button type="button" onClick={() => setRows((r) => [...r, blankRow(types[0] ?? "")])} className="self-end text-sm font-semibold text-brand-600 hover:underline">+ Add another company document</button>
          {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
        </ModalBody>
        <ModalFooter><Button variant="bordered" onPress={onClose}>Cancel</Button><Button color="primary" isLoading={busy} onPress={() => void save()}>Save</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ── Choosing employees: all, by department, by sub department, or by name ──────────────────────

interface Pick { everyone: boolean; deps: string[]; subs: string[]; users: string[] }
const NO_PICK: Pick = { everyone: false, deps: [], subs: [], users: [] };

function chosenOf(a: Audience | null, p: Pick): number[] {
  if (!a) return [];
  if (p.everyone) return a.people.map((x) => x.userId);
  const subsOfDeps = new Set(a.subDepartments.filter((s) => s.departmentId != null && p.deps.includes(String(s.departmentId))).map((s) => s.id));
  const ids = new Set(p.users.map(Number));
  for (const x of a.people) if (x.subDepartmentId != null && (subsOfDeps.has(x.subDepartmentId) || p.subs.includes(String(x.subDepartmentId)))) ids.add(x.userId);
  return [...ids];
}

/** Employees by name: a field like the two selects beside it; it opens a searchable check list underneath */
function PeopleList({ people, value, onChange }: { people: Audience["people"]; value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const shown = people.filter((p) => `${p.name} ${p.employeeId ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  const set = new Set(value);
  const names = people.filter((p) => set.has(String(p.userId))).map((p) => p.name);
  return (
    <div className="flex flex-col gap-2" data-testid="people-list">
      <button type="button" aria-expanded={open} aria-label="Employees by name" onClick={() => setOpen((o) => !o)}
        className="flex h-12 w-full items-center justify-between border border-ink-200 bg-white px-3 text-left transition-colors hover:border-ink-400 dark:border-white/10 dark:bg-transparent dark:hover:border-white/30">
        <span className="flex min-w-0 flex-col">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-ink-600 dark:text-ink-300">Employees</span>
          <span className="truncate text-sm">{names.length ? names.join(", ") : "Any"}</span>
        </span>
        <ChevronDown size={16} className={`shrink-0 text-ink-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="flex flex-col gap-1.5 border border-ink-200 p-2 dark:border-white/10">
          <Input aria-label="Search employees" size="sm" placeholder={`Search ${people.length} people`} value={q} onValueChange={setQ} startContent={<Search size={14} className="text-ink-400" />} isClearable onClear={() => setQ("")} />
          <ul className="max-h-48 overflow-y-auto">
            {shown.length === 0 && <li className="px-3 py-2 text-xs text-ink-500">No one matches.</li>}
            {shown.map((p) => (
              <li key={p.userId}>
                <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-ink-50 dark:hover:bg-white/5">
                  <input type="checkbox" className="h-4 w-4 accent-[#ff6a1f]" checked={set.has(String(p.userId))}
                    onChange={(e) => onChange(e.target.checked ? [...value, String(p.userId)] : value.filter((x) => x !== String(p.userId)))} />
                  <span className="truncate">{p.name}{p.employeeId ? <span className="text-ink-400"> [{p.employeeId}]</span> : null}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function AudiencePicker({ aud, loading, pick, onChange, count }: { aud: Audience | null; loading: boolean; pick: Pick; onChange: (p: Pick) => void; count: number }) {
  const subOptions = aud ? aud.subDepartments.filter((s) => !pick.deps.length || (s.departmentId != null && pick.deps.includes(String(s.departmentId)))) : [];
  return (
    <div className="flex flex-col gap-3 border border-ink-200 p-3 dark:border-white/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={HEAD}>Employees *</p>
        <span data-testid="chosen-count" className="bg-ink-100 px-2 py-0.5 text-xs font-bold text-ink-700 dark:bg-white/10 dark:text-white">{count} selected</span>
      </div>
      {loading && !aud ? <Spinner size="sm" /> : (
        <>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink-900 dark:text-white">
            <input type="checkbox" className="h-4 w-4 accent-[#ff6a1f]" checked={pick.everyone} onChange={(e) => onChange({ ...pick, everyone: e.target.checked })} />All employees
          </label>
          <div className={`grid items-start gap-3 sm:grid-cols-2 ${pick.everyone ? "pointer-events-none opacity-40" : ""}`}>
            <Select label="Department" size="sm" selectionMode="multiple" placeholder="Any" selectedKeys={new Set(pick.deps)} onSelectionChange={(k) => onChange({ ...pick, deps: [...k].map(String), subs: [] })}>
              {(aud?.departments ?? []).map((x) => <SelectItem key={String(x.id)}>{x.name}</SelectItem>)}
            </Select>
            <Select label="Sub department" size="sm" selectionMode="multiple" placeholder="Any" selectedKeys={new Set(pick.subs)} onSelectionChange={(k) => onChange({ ...pick, subs: [...k].map(String) })}>
              {subOptions.map((x) => <SelectItem key={String(x.id)}>{x.name}</SelectItem>)}
            </Select>
            <div className="sm:col-span-2"><PeopleList people={aud?.people ?? []} value={pick.users} onChange={(users) => onChange({ ...pick, users })} /></div>
          </div>
        </>
      )}
    </div>
  );
}

// ── Employee Documents (HR): every employee's documents, and the requests HR made ──────────────

function EmployeeDocs({ d, onCats }: { d: Page; onCats: (c: Cat[]) => void }) {
  const all = useLoad<Doc[]>(`${BASE}/documents/employees`);
  const reqs = useLoad<Req[]>(`${BASE}/documents/requests`);
  const [view, setView] = useState<"docs" | "requests">("docs");
  const [form, setForm] = useState(false);
  const [ask, setAsk] = useState(false);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(ALL);
  const [dept, setDept] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const aud = useLoad<Audience>(`${BASE}/documents/audience`);
  const [page, setPage] = useState(1);
  const rows = all.d ?? [];
  const open = (reqs.d ?? []).filter((x) => x.status === "OPEN").length;
  // every department (not only those with documents); a document belongs to its employee's department
  const depts = useMemo(() => [...(aud.d?.departments ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [aud.d]);
  const deptOf = useMemo(() => {
    const subToDep = new Map((aud.d?.subDepartments ?? []).map((s) => [s.id, s.departmentId]));
    return new Map((aud.d?.people ?? []).map((p) => [p.userId, p.subDepartmentId == null ? null : subToDep.get(p.subDepartmentId) ?? null]));
  }, [aud.d]);
  const shown = useMemo(() => rows.filter((x) => {
    if (q.trim() && !`${x.owner} ${x.title} ${x.file.name}`.toLowerCase().includes(q.trim().toLowerCase())) return false;
    if (cat !== ALL && x.category !== cat) return false;
    if (dept !== ALL && (x.userId == null || String(deptOf.get(x.userId) ?? "") !== dept)) return false;
    if (status === "DRAFT" && x.published) return false;
    if (status === "PUBLISHED" && !x.published) return false;
    if (status === "SUBMITTED" && !(x.published && x.status === "SUBMITTED")) return false;
    if (status === "ACK" && !(x.ackRequired && x.published && !x.acknowledgedAt)) return false;
    return true;
  }), [rows, q, cat, dept, status, deptOf]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const cur = Math.min(page, pages);
  const cats = useMemo(() => [...new Map([...d.categories, ...rows.map((x) => ({ key: x.category, label: x.categoryLabel }))].map((c) => [c.key, c])).values()], [d.categories, rows]);
  const reload = () => { all.load(); reqs.load(); };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          {([["docs", `Documents${all.d ? ` (${rows.length})` : ""}`], ["requests", `Requests${reqs.d ? ` (${open} open)` : ""}`]] as const).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setView(k)} className={`border px-3 py-1.5 text-xs font-semibold ${view === k ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 text-ink-600 hover:border-ink-400 dark:border-white/10 dark:text-ink-300"}`}>{label}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="bordered" startContent={<Inbox size={15} />} onPress={() => setAsk(true)}>Request a document</Button>
          <Button color="primary" startContent={<Upload size={15} />} onPress={() => setForm(true)}>Upload documents</Button>
        </div>
      </div>
      {view === "docs" ? (
        <>
          <p className="text-sm text-ink-500">Every employee's documents, whether they uploaded them or HR did. {all.d ? `${shown.length} of ${rows.length} shown.` : ""}</p>
          <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input label="Search" labelPlacement="outside" placeholder="Employee, document or file" size="sm" value={q} onValueChange={(v) => { setQ(v); setPage(1); }} startContent={<Search size={14} className="text-ink-400" />} isClearable onClear={() => setQ("")} />
            <Select aria-label="Category" label="Category" labelPlacement="outside" size="sm" selectedKeys={[cat]} onSelectionChange={(k) => { setCat(String([...k][0] ?? ALL)); setPage(1); }}>
              {[<SelectItem key={ALL}>All categories</SelectItem>, ...cats.map((c) => <SelectItem key={c.key}>{c.label}</SelectItem>)]}
            </Select>
            <Select aria-label="Department" label="Department" labelPlacement="outside" size="sm" selectedKeys={[dept]} onSelectionChange={(k) => { setDept(String([...k][0] ?? ALL)); setPage(1); }}>
              {[<SelectItem key={ALL}>All departments</SelectItem>, ...depts.map((x) => <SelectItem key={String(x.id)}>{x.name}</SelectItem>)]}
            </Select>
            <Select aria-label="Status" label="Status" labelPlacement="outside" size="sm" selectedKeys={[status]} onSelectionChange={(k) => { setStatus(String([...k][0] ?? ALL)); setPage(1); }}>
              <SelectItem key={ALL}>All statuses</SelectItem><SelectItem key="PUBLISHED">Published</SelectItem><SelectItem key="DRAFT">Not published</SelectItem>
              <SelectItem key="SUBMITTED">Waiting for verification</SelectItem><SelectItem key="ACK">Waiting for acknowledgement</SelectItem>
            </Select>
          </div>
          {all.loading && !all.d ? <div className="flex justify-center py-10"><Spinner /></div>
            : all.error ? <p className="text-sm text-rose-600">{all.error}</p>
            : shown.length ? (
              <>
                <DocTable showOwner showStatus ack showReply rows={shown.slice((cur - 1) * PAGE, cur * PAGE)} canDelete={() => true} onDelete={(x) => remove(x, reload)} onPublish={(x) => void publish(x, reload)} onVerify={(x, good) => verify(x, good, reload)} />
                {pages > 1 && <div className="flex justify-center"><Pagination showControls page={cur} total={pages} onChange={setPage} variant="light" /></div>}
              </>
            ) : <Empty icon={Users} title={rows.length ? "No documents match" : "No employee documents yet"} text={rows.length ? "Change the filters." : "Upload pay slips, letters and other documents for your employees."} />}
        </>
      ) : (
        reqs.loading && !reqs.d ? <div className="flex justify-center py-10"><Spinner /></div>
          : reqs.error ? <p className="text-sm text-rose-600">{reqs.error}</p>
          : (reqs.d ?? []).length ? <RequestTable rows={reqs.d ?? []} onCancel={(x) => { if (window.confirm(`Cancel the request for ${x.title} from ${x.employee}?`)) axios.delete(`${BASE}/documents/requests/${x.id}`).then(() => { ok("Request cancelled"); reload(); }).catch(fail("Could not cancel")); }} />
          : <Empty icon={Inbox} title="No requests yet" text="Ask an employee for a document: they are told, upload it, and you see it here." />
      )}
      {form && <EmployeeDocForm hr categories={d.categories} onCats={onCats} onClose={() => setForm(false)} onSaved={reload} />}
      {ask && <RequestForm categories={d.categories} onClose={() => setAsk(false)} onSaved={() => { reload(); setView("requests"); }} />}
    </div>
  );
}

const ReqPill = ({ x }: { x: Req }) =>
  x.status === "FULFILLED" ? <span className="bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-300">Uploaded {day((x.fulfilledAt ?? "").slice(0, 10))}</span>
    : x.status === "CANCELLED" ? <span className="bg-ink-100 px-2 py-0.5 text-[11px] font-bold text-ink-600 ring-1 ring-ink-300">Cancelled</span>
    : x.overdue ? <span className="bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-300">Overdue</span>
    : <span className="bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-300">Waiting for upload</span>;

function RequestTable({ rows, onCancel, onUpload }: { rows: Req[]; onCancel?: (x: Req) => void; onUpload?: (x: Req) => void }) {
  const hrView = !!onCancel;
  const heads = [...(hrView ? ["Employee", "Department"] : []), "Document asked for", "Category", "Note", "Requested", "Due", "Status", ""];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-sm">
        <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr>{heads.map((h, i) => <th key={i} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id} className="border-t border-ink-100 align-top dark:border-white/5">
              {hrView && <td className="px-3 py-2.5 font-semibold">{x.employee}</td>}
              {hrView && <td className="px-3 py-2.5 text-xs text-ink-600 dark:text-ink-300">{x.department || "—"}</td>}
              <td className="px-3 py-2.5 font-semibold">{x.title}</td>
              <td className="px-3 py-2.5 text-ink-600 dark:text-ink-300">{x.categoryLabel}</td>
              <td className="max-w-[240px] px-3 py-2.5 text-xs text-ink-500">{x.note || "—"}</td>
              <td className="px-3 py-2.5 text-xs text-ink-500">{x.requestedBy} · {day(x.requestedAt.slice(0, 10))}</td>
              <td className="px-3 py-2.5 text-xs">{x.dueDate ? day(x.dueDate) : "—"}</td>
              <td className="px-3 py-2.5"><ReqPill x={x} /></td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right">
                {onUpload && x.status === "OPEN" && <Button size="sm" color="primary" startContent={<Upload size={13} />} onPress={() => onUpload(x)}>Upload</Button>}
                {onCancel && x.status === "OPEN" && <Button size="sm" variant="light" onPress={() => onCancel(x)}>Cancel request</Button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** HR asks employees for a document */
function RequestForm({ categories, onClose, onSaved }: { categories: Cat[]; onClose: () => void; onSaved: () => void }) {
  const aud = useLoad<Audience>(`${BASE}/documents/audience`);
  const [pick, setPick] = useState<Pick>(NO_PICK);
  const [f, setF] = useState({ category: categories[0]?.key ?? "", title: "", note: "", dueDate: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const chosen = useMemo(() => chosenOf(aud.d, pick), [aud.d, pick]);
  const save = () => {
    if (!chosen.length) return setErr("Choose the employees.");
    if (!f.category) return setErr("Pick the category of document you need.");
    if (chosen.length > 1 && !window.confirm(`Ask ${chosen.length} employees for this document and tell them all?`)) return;
    setBusy(true); setErr("");
    axios.post(`${BASE}/documents/requests`, { userIds: chosen, category: f.category, title: f.title.trim(), note: f.note.trim(), dueDate: f.dueDate || null })
      .then(() => { ok(`Requested from ${chosen.length} ${chosen.length === 1 ? "employee" : "employees"}`, "They were told in the application and by email."); onSaved(); onClose(); })
      .catch((e) => setErr(e?.response?.data?.message ?? "Could not send the request.")).finally(() => setBusy(false));
  };
  return (
    <Modal isOpen isDismissable={false} onOpenChange={(o) => { if (!o) onClose(); }} size="3xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader>Request a document from employees</ModalHeader>
        <ModalBody>
          <AudiencePicker aud={aud.d} loading={aud.loading} pick={pick} onChange={(p) => { setPick(p); setErr(""); }} count={chosen.length} />
          <Select label="Category *" size="sm" placeholder="Select a category" selectedKeys={f.category ? [f.category] : []} onChange={(e) => e.target.value && setF({ ...f, category: e.target.value })}>
            {categories.map((c) => <SelectItem key={c.key}>{c.label}</SelectItem>)}
          </Select>
          <Input label="What you need (optional)" size="sm" value={f.title} onValueChange={(v) => setF({ ...f, title: v })} placeholder="e.g. Latest salary slip" />
          <Textarea label="Note for the employee" size="sm" minRows={3} maxLength={1000} value={f.note} onValueChange={(v) => setF({ ...f, note: v })} placeholder="Anything they should know, e.g. a clear scan, both sides" />
          <Input type="date" label="Needed by" size="sm" value={f.dueDate} onValueChange={(v) => setF({ ...f, dueDate: v })} />
          {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
        </ModalBody>
        <ModalFooter><Button variant="bordered" onPress={onClose}>Cancel</Button><Button color="primary" isLoading={busy} onPress={save}>Send request</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ── The upload form (HR for many employees; an employee for themselves) ────────────────────────

function EmployeeDocForm({ hr, categories, onCats, onClose, onSaved, selfId, request }: {
  hr?: boolean; categories: Cat[]; onCats: (c: Cat[]) => void; onClose: () => void; onSaved: () => void; selfId?: number; request?: Req;
}) {
  const aud = useLoad<Audience>(hr ? `${BASE}/documents/audience` : null);
  const [pick, setPick] = useState<Pick>(NO_PICK);
  const [f, setF] = useState({ title: request?.title ?? "", category: request?.category ?? categories[0]?.key ?? "", description: "", ack: false, instruction: "", publish: false });
  const [file, setFile] = useState<{ id: number; name: string } | null>(null);
  const [manage, setManage] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const chosen = useMemo(() => chosenOf(aud.d, pick), [aud.d, pick]);
  const upd = (patch: Partial<typeof f>) => { setF((x) => ({ ...x, ...patch })); setErr(""); };

  const save = (more: boolean) => {
    if (hr && !chosen.length) return setErr("Choose the employees: all, by department or sub department, or by name.");
    if (f.title.trim().length < 2) return setErr("Name the document.");
    if (!f.category) return setErr("Pick a category.");
    if (!file) return setErr("Upload the file.");
    if (f.ack && f.instruction.trim().length < 5) return setErr("Write the instructions for the employees.");
    if (hr && chosen.length > 1 && !window.confirm(`${f.publish ? "Send" : "Save"} "${f.title.trim()}" for ${chosen.length} employees${f.publish ? " and tell them all" : ""}?`)) return;
    setBusy(true); setErr("");
    const common = { category: f.category, title: f.title.trim(), description: f.description.trim(), fileId: file.id };
    const req = hr
      ? axios.post(`${BASE}/documents/many`, { ...common, userIds: chosen, publish: f.publish, ackRequired: f.ack, instruction: f.ack ? f.instruction.trim() : "" })
      : axios.post(`${BASE}/documents`, { ...common, scope: "EMPLOYEE", userId: selfId ?? null, ...(request ? { requestId: request.id } : {}) });
    req.then(() => {
      ok(hr ? (f.publish ? `Sent to ${chosen.length} ${chosen.length === 1 ? "employee" : "employees"}` : "Saved for HR") : request ? "Uploaded. HR was told." : "Document uploaded",
        hr ? (f.publish ? "They were told in the application and by email." : "Not published: only HR and the Super Admin can see it.") : undefined);
      onSaved();
      if (more) { setFile(null); setPick(NO_PICK); setF((x) => ({ ...x, title: "", description: "", ack: false, instruction: "" })); }
      else onClose();
    }).catch((e) => setErr(e?.response?.data?.message ?? "Could not save the document.")).finally(() => setBusy(false));
  };

  return (
    <>
      <Modal isOpen isDismissable={false} onOpenChange={(o) => { if (!o) onClose(); }} size="3xl" scrollBehavior="inside">
        <ModalContent>
          <ModalHeader>{hr ? "Upload documents for employees" : request ? `Upload: ${request.title}` : "Upload my document"}</ModalHeader>
          <ModalBody>
            {request && (
              <p className="border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <b>{request.requestedBy}</b> asked for this{request.dueDate ? ` by ${day(request.dueDate)}` : ""}.{request.note ? ` ${request.note}` : ""}
              </p>
            )}
            {hr && <AudiencePicker aud={aud.d} loading={aud.loading} pick={pick} onChange={(p) => { setPick(p); setErr(""); }} count={chosen.length} />}
            <Input label="Document Name *" size="sm" value={f.title} onValueChange={(v) => upd({ title: v })} placeholder="e.g. Pay Slip – November 2026" />
            <div className="flex items-end gap-2">
              <Select label="Category *" size="sm" className="flex-1" placeholder="Select a category" isDisabled={!!request} selectedKeys={f.category ? [f.category] : []} onChange={(e) => e.target.value && upd({ category: e.target.value })}>
                {categories.map((c) => <SelectItem key={c.key}>{c.label}</SelectItem>)}
              </Select>
              {hr && <Button isIconOnly size="sm" variant="bordered" aria-label="Edit categories" className="mb-0.5 h-10 w-10 min-w-10" onPress={() => setManage(true)}><Pencil size={15} /></Button>}
            </div>
            <Textarea label="Description" size="sm" minRows={3} maxLength={500} value={f.description} onValueChange={(v) => upd({ description: v })} />
            <FilePicker value={file} onChange={(v) => { setFile(v); setErr(""); }} label="Upload File *" accept={ANY_FILES} hint={ANY_HINT} />
            {hr && (
              <div className="flex flex-col gap-2 border border-ink-200 p-3 dark:border-white/10">
                <label className="flex cursor-pointer items-start gap-2 text-sm font-semibold text-ink-900 dark:text-white">
                  <input type="checkbox" className="mt-1 h-4 w-4 accent-[#ff6a1f]" checked={f.ack} onChange={(e) => upd({ ack: e.target.checked })} />
                  <span>Acknowledgement required<span className="block text-xs font-normal text-ink-500">Each employee must read it and acknowledge it when they sign in, before they can use the application.</span></span>
                </label>
                {f.ack && <Textarea label="Instructions for Employees *" size="sm" minRows={3} maxLength={1000} value={f.instruction} onValueChange={(v) => upd({ instruction: v })} placeholder="Write instructions: what they must read or do." />}
                <label className="flex cursor-pointer items-start gap-2 text-sm font-semibold text-ink-900 dark:text-white">
                  <input type="checkbox" className="mt-1 h-4 w-4 accent-[#ff6a1f]" checked={f.publish} onChange={(e) => upd({ publish: e.target.checked })} />
                  <span>Publish to Employee Portal<span className="block text-xs font-normal text-ink-500">{f.publish ? "Each employee gets it in My Documents and is told in the application and by email." : "Not ticked: it is stored for HR and the Super Admin only. You can publish it later."}</span></span>
                </label>
              </div>
            )}
            {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
          </ModalBody>
          <ModalFooter>
            <Button variant="bordered" onPress={onClose}>Cancel</Button>
            {hr && <Button variant="bordered" isDisabled={busy} onPress={() => save(true)}>Save and Add More</Button>}
            <Button color="primary" isLoading={busy} onPress={() => save(false)}>{request ? "Upload" : "Save"}</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      {manage && <CategoryManager categories={categories} onChange={(c) => { onCats(c); if (!c.some((x) => x.key === f.category)) upd({ category: c[0]?.key ?? "" }); }} onClose={() => setManage(false)} />}
    </>
  );
}

/** HR's list of document categories: add one, remove one, and choose which ones employees may upload themselves */
function CategoryManager({ categories, onChange, onClose }: { categories: Cat[]; onChange: (c: Cat[]) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [self, setSelf] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = (req: Promise<{ data: unknown }>) => {
    setBusy(true);
    req.then((r) => { const body = r.data as { response?: Cat[] }; if (body.response) onChange(body.response); }).catch(fail("Could not save")).finally(() => setBusy(false));
  };
  return (
    <Modal isOpen isDismissable={false} onOpenChange={(o) => { if (!o) onClose(); }} size="2xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader>Document categories</ModalHeader>
        <ModalBody>
          <p className="text-sm text-ink-500">These are the types of document. Tick "Employees can upload" for the ones an employee may upload themselves (the joining documents are here too).</p>
          <div className="max-h-80 overflow-y-auto border border-ink-200 dark:border-white/10">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr><th className="px-3 py-2 font-semibold">Description</th><th className="px-3 py-2 font-semibold">Code</th><th className="px-3 py-2 font-semibold">Employees can upload</th><th /></tr></thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.key} className="border-t border-ink-100 dark:border-white/5">
                    <td className="px-3 py-2">{c.label}</td><td className="px-3 py-2 text-xs text-ink-500">{c.key}</td>
                    <td className="px-3 py-2"><input type="checkbox" aria-label={`Employees can upload ${c.label}`} className="h-4 w-4 accent-[#ff6a1f]" checked={!!c.employeeUpload} disabled={busy} onChange={(e) => run(axios.patch(`${BASE}/documents/categories/${encodeURIComponent(c.key)}`, { employeeUpload: e.target.checked }))} /></td>
                    <td className="px-2 text-right">{c.key !== "OTHER" && <Button isIconOnly size="sm" variant="light" aria-label={`Remove ${c.label}`} isDisabled={busy} onPress={() => run(axios.delete(`${BASE}/documents/categories/${encodeURIComponent(c.key)}`))}><Trash2 size={14} /></Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 2) { run(axios.post(`${BASE}/documents/categories`, { description: name.trim(), employeeUpload: self })); setName(""); } }}>
            <Input label="New category" size="sm" className="min-w-[200px] flex-1" value={name} onValueChange={setName} placeholder="e.g. Tax Declaration" />
            <label className="mb-2 flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#ff6a1f]" checked={self} onChange={(e) => setSelf(e.target.checked)} />Employees can upload</label>
            <Button type="submit" color="primary" isDisabled={busy || name.trim().length < 2} startContent={<Plus size={14} />}>Add</Button>
          </form>
        </ModalBody>
        <ModalFooter><Button variant="bordered" onPress={onClose}>Done</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** An employee replies to a document HR sent: attach a file (for example the signed copy) and a note */
function ReplyForm({ doc, onClose, onSaved }: { doc: Doc; onClose: () => void; onSaved: () => void }) {
  const [file, setFile] = useState<{ id: number; name: string } | null>(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = () => {
    if (!file) return setErr("Attach your file.");
    setBusy(true); setErr("");
    axios.post(`${BASE}/documents/${doc.id}/reply`, { fileId: file.id, note: note.trim() })
      .then(() => { ok("Reply sent", "HR was told."); onSaved(); onClose(); })
      .catch((e) => setErr(e?.response?.data?.message ?? "Could not send the reply.")).finally(() => setBusy(false));
  };
  return (
    <Modal isOpen isDismissable={false} onOpenChange={(o) => { if (!o) onClose(); }}>
      <ModalContent>
        <ModalHeader>Reply to HR: {doc.title}</ModalHeader>
        <ModalBody>
          <p className="text-sm text-ink-500">Attach your file, for example the signed copy, and add a note if you like.</p>
          <FilePicker value={file} onChange={(v) => { setFile(v); setErr(""); }} label="Attach file *" accept={ANY_FILES} hint={ANY_HINT} />
          <Textarea label="Note" size="sm" minRows={3} maxLength={500} value={note} onValueChange={setNote} />
          {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
        </ModalBody>
        <ModalFooter><Button variant="bordered" onPress={onClose}>Cancel</Button><Button color="primary" isLoading={busy} onPress={save}>Send reply</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ── My Documents ────────────────────────────────────────────────────────────────────────────────

function Mine({ d, onChanged, onCats }: { d: Page; onChanged: () => void; onCats: (c: Cat[]) => void }) {
  const [add, setAdd] = useState(false);
  const [answer, setAnswer] = useState<Req | null>(null);
  const [reply, setReply] = useState<Doc | null>(null);
  const me = d.person.userId;
  const fromHr = d.documents.filter((x) => x.uploadedById !== me);
  const mine = d.documents.filter((x) => x.uploadedById === me);
  const open = d.requests.filter((x) => x.status === "OPEN").length;
  const pending = fromHr.filter((x) => x.ackRequired && x.published && !x.acknowledgedAt).length;
  const mineCats = d.categories.filter((c) => c.employeeUpload);
  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="mb-1 text-base font-bold">Requested from you {open > 0 && <span className="ml-1 bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">{open} waiting</span>}</p>
        <p className="mb-3 text-sm text-ink-500">When HR asks you for a document, it shows here. Upload it and HR is told.</p>
        {d.requests.length ? <RequestTable rows={d.requests} onUpload={setAnswer} /> : <Empty icon={Inbox} title="Nothing requested" text="HR has not asked you for any document." />}
      </div>
      <div>
        <p className="mb-1 text-base font-bold">Documents from HR <span className="font-normal text-ink-500">({fromHr.length})</span></p>
        <p className="mb-3 text-sm text-ink-500">Pay slips, letters and other documents HR sent you. If one needs a reply, attach your file with Reply.</p>
        {pending > 0 && (
          <p className="mb-3 flex items-center gap-2 border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800" role="status"><ShieldCheck size={16} />{pending} {pending === 1 ? "document needs" : "documents need"} your acknowledgement. You are asked when you sign in.</p>
        )}
        {fromHr.length ? <DocTable ack showReply rows={fromHr} canDelete={() => false} onDelete={() => undefined} onReply={setReply} />
          : <Empty icon={Users} title="Nothing from HR yet" text="Documents HR sends you appear here." />}
      </div>
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-base font-bold">My uploads <span className="font-normal text-ink-500">({mine.length})</span></p>
          <Button variant="bordered" startContent={<Upload size={15} />} onPress={() => setAdd(true)}>Upload my document</Button>
        </div>
        {mine.length ? <DocTable showStatus rows={mine} canDelete={(x) => x.status !== "VERIFIED"} onDelete={(x) => remove(x, onChanged)} />
          : <Empty icon={FolderOpen} title="You have not uploaded anything" text="Upload your joining documents and others HR has opened for you." />}
      </div>
      {add && <EmployeeDocForm categories={mineCats} onCats={onCats} selfId={me} onClose={() => setAdd(false)} onSaved={onChanged} />}
      {answer && <EmployeeDocForm categories={d.categories} onCats={onCats} selfId={me} request={answer} onClose={() => setAnswer(null)} onSaved={onChanged} />}
      {reply && <ReplyForm doc={reply} onClose={() => setReply(null)} onSaved={onChanged} />}
    </div>
  );
}
