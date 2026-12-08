/** Document Centre: every form window (add company documents, upload for employees, request, categories, reply, send back). */
import { useMemo, useState } from "react";
import axios from "axios";
import { ChevronDown, Pencil, Plus, Search, Send, Trash2, Upload, X } from "lucide-react";
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem, Spinner, Textarea } from "@/components/ui";
import { BASE, FilePicker, day, fail, ok, useLoad } from "../common";
import { ANY_FILES, ANY_HINT, COMPANY_FILES, COMPANY_HINT, HEAD, isDocFile, type Audience, type Cat, type Doc, type Req } from "./types";

interface CompanyRow { key: number; title: string; category: string; file: { id: number; name: string } | null; ack: boolean; instruction: string; types: string[] }
let rowKey = 1;
const blankRow = (category: string): CompanyRow => ({ key: rowKey++, title: "", category, file: null, ack: false, instruction: "", types: [] });

/** One or several company documents in one go: Name, Type, File, Acknowledgement + instructions, who sees it */
export function AddCompanyDocs({ onClose, types, onDone }: { onClose: () => void; types: string[]; onDone: () => void }) {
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
          ackRequired: x.ack, instruction: x.ack ? x.instruction.trim() : "",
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
            </div>
          ))}
          <button type="button" onClick={() => setRows((r) => [...r, blankRow(types[0] ?? "")])} className="self-end text-sm font-semibold text-brand-600 hover:underline">+ Add another company document</button>
          {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
        </ModalBody>
        <ModalFooter><Button variant="bordered" onPress={onClose}>Cancel</Button><Button color="primary" isLoading={busy} startContent={<Upload size={15} />} onPress={() => void save()}>Upload</Button></ModalFooter>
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

export function AudiencePicker({ aud, loading, pick, onChange, count }: { aud: Audience | null; loading: boolean; pick: Pick; onChange: (p: Pick) => void; count: number }) {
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

/** HR asks employees for a document */
export function RequestForm({ categories, onClose, onSaved }: { categories: Cat[]; onClose: () => void; onSaved: () => void }) {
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

export function EmployeeDocForm({ hr, categories, onCats, onClose, onSaved, selfId, request }: {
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
    if (hr && chosen.length > 1 && !window.confirm(`${f.publish ? "Send" : "Upload"} "${f.title.trim()}" for ${chosen.length} employees${f.publish ? " and tell them all" : ""}?`)) return;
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
                <span className="mt-1 block text-xs font-semibold">Check the file before you upload it. Once uploaded, it cannot be replaced (unless HR sends it back).</span>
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
            {hr && <Button variant="bordered" isDisabled={busy} onPress={() => save(true)}>{f.publish ? "Send" : "Upload"} and add more</Button>}
            <Button color="primary" isLoading={busy} startContent={hr && f.publish ? <Send size={15} /> : <Upload size={15} />} onPress={() => save(false)}>{hr && f.publish ? "Send" : "Upload"}</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      {manage && <CategoryManager categories={categories} onChange={(c) => { onCats(c); if (!c.some((x) => x.key === f.category)) upd({ category: c[0]?.key ?? "" }); }} onClose={() => setManage(false)} />}
    </>
  );
}

/** HR's list of document categories: add one, remove one, and choose which ones employees may upload themselves */
export function CategoryManager({ categories, onChange, onClose }: { categories: Cat[]; onChange: (c: Cat[]) => void; onClose: () => void }) {
  const [name, setName] = useState("");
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
          <p className="text-sm text-ink-500">These are the types of document you send employees and ask them for (the joining documents are here too).</p>
          <div className="max-h-80 overflow-y-auto border border-ink-200 dark:border-white/10">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr><th className="px-3 py-2 font-semibold">Description</th><th className="px-3 py-2 font-semibold">Code</th><th /></tr></thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.key} className="border-t border-ink-100 dark:border-white/5">
                    <td className="px-3 py-2">{c.label}</td><td className="px-3 py-2 text-xs text-ink-500">{c.key}</td>
                    <td className="px-2 text-right">{c.key !== "OTHER" && <Button isIconOnly size="sm" variant="light" aria-label={`Remove ${c.label}`} isDisabled={busy} onPress={() => run(axios.delete(`${BASE}/documents/categories/${encodeURIComponent(c.key)}`))}><Trash2 size={14} /></Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 2) { run(axios.post(`${BASE}/documents/categories`, { description: name.trim() })); setName(""); } }}>
            <Input label="New category" size="sm" className="min-w-[200px] flex-1" value={name} onValueChange={setName} placeholder="e.g. Tax Declaration" />
            <Button type="submit" color="primary" isDisabled={busy || name.trim().length < 2} startContent={<Plus size={14} />}>Add</Button>
          </form>
        </ModalBody>
        <ModalFooter><Button variant="bordered" onPress={onClose}>Done</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** An employee replies to a document HR sent: attach a file (for example the signed copy) and a note */
export function ReplyForm({ doc, onClose, onSaved }: { doc: Doc; onClose: () => void; onSaved: () => void }) {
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
        <ModalHeader>Send the signed copy: {doc.title}</ModalHeader>
        <ModalBody>
          <p className="text-sm text-ink-500">Attach the signed copy and add a note if you like. HR checks it; once HR approves it, it is final and shows in your profile.</p>
          <p className="border-l-4 border-amber-400 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">Check the file before you send it. Once sent, it cannot be replaced (unless HR sends it back).</p>
          <FilePicker value={file} onChange={(v) => { setFile(v); setErr(""); }} label="Attach file *" accept={ANY_FILES} hint={ANY_HINT} />
          <Textarea label="Note" size="sm" minRows={3} maxLength={500} value={note} onValueChange={setNote} />
          {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
        </ModalBody>
        <ModalFooter><Button variant="bordered" onPress={onClose}>Cancel</Button><Button color="primary" isLoading={busy} startContent={<Send size={15} />} onPress={save}>Send</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** HR sends an employee's upload back, with the reason they will see */
export function SendBackForm({ doc, reply, onClose, onSend }: { doc: Doc; reply?: boolean; onClose: () => void; onSend: (remarks: string) => Promise<unknown> }) {
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal isOpen isDismissable={false} onOpenChange={(o) => { if (!o) onClose(); }}>
      <ModalContent>
        <ModalHeader>Send back{reply ? " the signed copy" : ""}: {doc.title}</ModalHeader>
        <ModalBody>
          <p className="text-sm text-ink-500">{doc.owner} will see this reason{reply ? " and can send the signed copy again." : ", and the request opens again so they can upload a new file."}</p>
          <Textarea label="Reason *" size="sm" minRows={3} maxLength={500} value={why} onValueChange={setWhy} placeholder="e.g. The scan is not clear, please upload both sides" />
        </ModalBody>
        <ModalFooter>
          <Button variant="bordered" onPress={onClose}>Cancel</Button>
          <Button color="danger" isLoading={busy} isDisabled={why.trim().length < 2} onPress={() => { setBusy(true); void onSend(why.trim()).finally(() => { setBusy(false); onClose(); }); }}>Send back</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
