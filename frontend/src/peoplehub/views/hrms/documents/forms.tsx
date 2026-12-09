/**
 * Document Centre: every form window. Company documents (with acknowledgement deadline), upload / request for ONE
 * employee (already chosen on the page), approve (publish to the employee portal or keep with the HR Team), send back,
 * an employee's upload for a request (several files), the signed copy, categories, and who acknowledged.
 */
import { useRef, useState } from "react";
import axios from "axios";
import { BadgeCheck, CheckCircle2, Clock, FileDown, Globe, Lock, Paperclip, Pencil, Plus, Search, Send, Trash2, Undo2, Upload, X } from "lucide-react";
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem, Spinner, Textarea } from "@/components/ui";
import { BASE, FilePicker, day, fail, ok, todayIso, uploadFile, useLoad, when } from "../common";
import { SIGNED_COPY, ANY_FILES, ANY_HINT, COMPANY_FILES, COMPANY_HINT, HEAD, isDocFile, type AckList, type AckPerson, type Cat, type Doc, type Person, type Req } from "./types";
import { FileBadge, seenByEmployee } from "./parts";

const msg = (e: unknown, f: string) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? f;

/** A tick box with a title and a line under it */
function Tick({ on, onChange, title, sub, testId }: { on: boolean; onChange: (v: boolean) => void; title: string; sub: string; testId?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-sm font-semibold text-ink-900 dark:text-white">
      <input type="checkbox" data-testid={testId} className="mt-1 h-4 w-4 accent-[#ff6a1f]" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span>{title}<span className="block text-xs font-normal text-ink-500">{sub}</span></span>
    </label>
  );
}

/** Acknowledgement: instructions and the deadline */
function AckFields({ on, onChange, instruction, onInstruction, deadline, onDeadline }: {
  on: boolean; onChange: (v: boolean) => void; instruction: string; onInstruction: (v: string) => void; deadline: string; onDeadline: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3 border border-ink-200 p-3 dark:border-white/10">
      <Tick testId="ack-required" on={on} onChange={onChange} title="Acknowledgement required" sub="They read it and acknowledge it when they sign in. Told by email and notification, then reminded every day until done." />
      {on && (
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <Textarea label="Instructions for Employees *" size="sm" minRows={2} maxLength={1000} value={instruction} onValueChange={onInstruction} placeholder="What they must read and agree to" />
          <Input type="date" label="Acknowledge by *" size="sm" data-testid="ack-deadline" min={todayIso()} value={deadline} onValueChange={onDeadline} />
        </div>
      )}
    </div>
  );
}

// ── Company documents ───────────────────────────────────────────────────────────────────────────

interface CompanyRow { key: number; title: string; category: string; file: { id: number; name: string } | null; ack: boolean; instruction: string; deadline: string }
let rowKey = 1;
const blankRow = (category: string): CompanyRow => ({ key: rowKey++, title: "", category, file: null, ack: false, instruction: "", deadline: "" });

export function AddCompanyDocs({ onClose, types, onDone }: { onClose: () => void; types: string[]; onDone: () => void }) {
  const [rows, setRows] = useState<CompanyRow[]>([blankRow(types[0] ?? "")]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key: number, patch: Partial<CompanyRow>) => { setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x))); setErr(""); };
  const save = async () => {
    const names = new Set<string>();
    for (const [i, x] of rows.entries()) {
      const at = `Document ${i + 1}: `;
      if (x.title.trim().length < 2) return setErr(`${at}name the document.`);
      if (names.has(x.title.trim().toLowerCase())) return setErr(`${at}two documents have the same name.`);
      names.add(x.title.trim().toLowerCase());
      if (!x.file) return setErr(`${at}choose the file.`);
      if (!isDocFile(x.file.name)) return setErr(`${at}the file must be a PDF or Word file.`);
      if (x.ack && x.instruction.trim().length < 5) return setErr(`${at}write the instructions for employees.`);
      if (x.ack && !x.deadline) return setErr(`${at}pick the date to acknowledge by.`);
    }
    setBusy(true); setErr("");
    let done = 0;
    try {
      for (const x of rows) {
        await axios.post(`${BASE}/documents`, { scope: "COMPANY", userId: null, category: x.category, title: x.title.trim(), fileId: x.file!.id, ackRequired: x.ack, instruction: x.ack ? x.instruction.trim() : "", ackDeadline: x.ack ? x.deadline : null });
        done++;
      }
      ok(done === 1 ? "Document added" : `${done} documents added`, rows.some((x) => x.ack) ? "Everyone was told by email and notification." : undefined);
      onDone();
    } catch (e) {
      setErr(`${done ? `${done} added. ` : ""}Document ${done + 1}: ${msg(e, "Could not add the document.")}`);
      setRows((r) => r.slice(done));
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
              <AckFields on={x.ack} onChange={(v) => set(x.key, { ack: v })} instruction={x.instruction} onInstruction={(v) => set(x.key, { instruction: v })} deadline={x.deadline} onDeadline={(v) => set(x.key, { deadline: v })} />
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

/** Excel file with two sheets: who has not acknowledged and who has (with when) */
async function exportAcks(doc: Doc, list: AckList) {
  const XLSX = await import("xlsx");
  const sheet = (rows: AckPerson[], done: boolean) => XLSX.utils.json_to_sheet(rows.map((p) => ({
    Employee: p.name, "Employee ID": p.employeeId ?? "", Department: p.department || "",
    ...(done ? { "Acknowledged on": p.at ? when(p.at) : "" } : { Status: doc.ackDeadline && doc.ackDeadline < todayIso() ? "Overdue" : "Pending" }),
  })), { header: ["Employee", "Employee ID", "Department", done ? "Acknowledged on" : "Status"] });
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet(list.pending, false), "Not acknowledged");
  XLSX.utils.book_append_sheet(book, sheet(list.acknowledged, true), "Acknowledged");
  XLSX.writeFile(book, `${doc.title.replace(/[\\/:*?"<>|]+/g, " ").trim()} - acknowledgements.xlsx`);
}

/** Who acknowledged a company document and who has not, with search */
export function AckListModal({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const l = useLoad<AckList>(`${BASE}/documents/company/${doc.id}/acks`);
  const [tab, setTab] = useState<"pending" | "done">("pending");
  const [q, setQ] = useState("");
  const rows = (tab === "done" ? l.d?.acknowledged : l.d?.pending) ?? [];
  const shown = rows.filter((p) => `${p.name} ${p.employeeId ?? ""} ${p.department}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Modal isOpen onOpenChange={(o) => { if (!o) onClose(); }} size="3xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Acknowledgement · {doc.title}</span>
          <span className="text-xs font-normal text-ink-500">{doc.ackDeadline ? `Acknowledge by ${day(doc.ackDeadline)}` : "No deadline"} · published {when(doc.uploadedAt)}</span>
        </ModalHeader>
        <ModalBody>
          {l.loading && !l.d ? <div className="flex justify-center py-8"><Spinner /></div> : l.error ? <p className="text-sm text-rose-600">{l.error}</p> : (
            <>
              <div className="grid grid-cols-2 gap-2" role="tablist">
                {([["pending", "Not acknowledged", l.d?.pending.length ?? 0, Clock, "amber"], ["done", "Acknowledged", l.d?.acknowledged.length ?? 0, BadgeCheck, "emerald"]] as const).map(([k, label, n, Icon, tone]) => (
                  <button key={k} type="button" role="tab" aria-selected={tab === k} data-testid={`ack-tab-${k}`} onClick={() => setTab(k)}
                    className={`flex items-center gap-3 border p-3 text-left ${tab === k ? (tone === "amber" ? "border-amber-400 bg-amber-50 dark:bg-amber-500/10" : "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10") : "border-ink-200 dark:border-white/10"}`}>
                    <Icon size={18} className={tone === "amber" ? "text-amber-600" : "text-emerald-600"} />
                    <span><span className="block text-xl font-bold text-ink-900 dark:text-white">{n}</span><span className="text-xs text-ink-500">{label}</span></span>
                  </button>
                ))}
              </div>
              <Input aria-label="Search people" size="sm" placeholder="Search by name, employee ID or department" value={q} onValueChange={setQ} isClearable onClear={() => setQ("")} startContent={<Search size={14} className="text-ink-400" />} />
              <div className="max-h-[50vh] overflow-y-auto border border-ink-200 dark:border-white/10">
                <table className="border-collapse [&_th]:border [&_th]:border-white/20 [&_td]:border [&_td]:border-ink-300 dark:[&_td]:border-white/15 w-full table-fixed text-sm" data-testid="ack-people">
                  <colgroup><col className="w-[42%]" /><col className="w-[33%]" /><col className="w-[25%]" /></colgroup>
                  <thead className="sticky top-0 bg-ink-900 text-left"><tr><th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-white">Employee</th><th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-white">Department</th><th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-white">{tab === "done" ? "Acknowledged on" : "Status"}</th></tr></thead>
                  <tbody className="divide-y divide-ink-100 dark:divide-white/5">
                    {shown.map((p) => (
                      <tr key={p.userId}>
                        <td className="px-3 py-2"><span className="font-semibold text-ink-900 dark:text-white">{p.name}</span>{p.employeeId && <span className="ml-1 text-xs text-ink-400">[{p.employeeId}]</span>}</td>
                        <td className="truncate px-3 py-2 text-xs text-ink-600 dark:text-ink-300" title={p.department}>{p.department || "—"}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-xs">{p.at ? when(p.at) : <span className="font-semibold text-amber-700">{doc.ackDeadline && doc.ackDeadline < todayIso() ? "Overdue" : "Pending"}</span>}</td>
                      </tr>
                    ))}
                    {!shown.length && <tr><td colSpan={3} className="px-3 py-6 text-center text-sm text-ink-500">{rows.length ? "No one matches." : tab === "done" ? "No one has acknowledged yet." : "Everyone has acknowledged."}</td></tr>}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="bordered" startContent={<FileDown size={15} />} isDisabled={!l.d} data-testid="ack-export" onPress={() => { if (l.d) void exportAcks(doc, l.d).catch(fail("Could not export")); }}>Export to Excel</Button>
          <Button variant="bordered" onPress={onClose}>Close</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ── For one employee (Employee Documents) ───────────────────────────────────────────────────────

const ForWhom = ({ p }: { p: Person }) => (
  <div className="flex items-center gap-3 border border-ink-200 bg-ink-50 px-3 py-2 dark:border-white/10 dark:bg-white/[.03]" data-testid="for-employee">
    <span className={HEAD}>Employee</span>
    <span className="font-semibold text-ink-900 dark:text-white">{p.name}</span>
    {p.employeeId && <span className="text-xs text-ink-500">[{p.employeeId}]</span>}
    {p.department && <span className="truncate text-xs text-ink-500">· {p.department}</span>}
  </div>
);

/** HR uploads a document for the employee chosen on the page */
export function UploadForEmployee({ person, categories, onCats, onClose, onSaved }: { person: Person; categories: Cat[]; onCats: (c: Cat[]) => void; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ title: "", category: categories[0]?.key ?? "", description: "", ack: false, instruction: "", deadline: "", publish: true, sign: false });
  const [files, setFiles] = useState<{ id: number; name: string }[]>([]);
  const [manage, setManage] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const upd = (patch: Partial<typeof f>) => { setF((x) => ({ ...x, ...patch })); setErr(""); };
  const save = () => {
    if (f.title.trim().length < 2) return setErr("Name the document.");
    if (!f.category) return setErr("Pick a category.");
    if (!files.length) return setErr("Attach the file.");
    if (f.ack && f.instruction.trim().length < 5) return setErr("Write the instructions for the employee.");
    if (f.ack && !f.deadline) return setErr("Pick the date to acknowledge by.");
    setBusy(true); setErr("");
    axios.post(`${BASE}/documents`, { scope: "EMPLOYEE", userId: person.userId, category: f.category, title: f.title.trim(), description: f.description.trim(), fileIds: files.map((x) => x.id), publish: f.publish, ackRequired: f.ack, instruction: f.ack ? f.instruction.trim() : "", ackDeadline: f.ack ? f.deadline : null, signedCopy: SIGNED_COPY && f.sign })
      .then(() => { ok(f.publish ? `Sent to ${person.name}` : "Saved for the HR Team", f.publish ? "They were told in the application and by email." : "Not on the employee portal. You can publish it later."); onSaved(); onClose(); })
      .catch((e) => setErr(msg(e, "Could not save the document."))).finally(() => setBusy(false));
  };
  return (
    <>
      <Modal isOpen isDismissable={false} onOpenChange={(o) => { if (!o) onClose(); }} size="3xl" scrollBehavior="inside">
        <ModalContent>
          <ModalHeader>Upload a document</ModalHeader>
          <ModalBody>
            <ForWhom p={person} />
            <Input label="Document name *" size="sm" value={f.title} onValueChange={(v) => upd({ title: v })} placeholder="e.g. Pay Slip – November 2026" />
            <div className="flex items-end gap-2">
              <Select label="Category *" size="sm" className="flex-1" selectedKeys={f.category ? [f.category] : []} onChange={(e) => e.target.value && upd({ category: e.target.value })}>
                {categories.map((c) => <SelectItem key={c.key}>{c.label}</SelectItem>)}
              </Select>
              <Button isIconOnly size="sm" variant="bordered" aria-label="Edit categories" className="mb-0.5 h-10 w-10 min-w-10" onPress={() => setManage(true)}><Pencil size={15} /></Button>
            </div>
            <Textarea label="Description" size="sm" minRows={2} maxLength={500} value={f.description} onValueChange={(v) => upd({ description: v })} />
            <MultiFilePicker files={files} onChange={(v) => { setFiles(v); setErr(""); }} />
            <AckFields on={f.ack} onChange={(v) => upd({ ack: v })} instruction={f.instruction} onInstruction={(v) => upd({ instruction: v })} deadline={f.deadline} onDeadline={(v) => upd({ deadline: v })} />
            {SIGNED_COPY && <div className="border border-ink-200 p-3 dark:border-white/10">
              <Tick testId="signed-copy" on={f.sign} onChange={(v) => upd({ sign: v })} title="Signed copy required" sub={f.sign ? "They sign it and send the signed copy back; you approve or send it back." : "Just shared with them: no signed copy is asked for."} />
            </div>}
            <div className="border border-ink-200 p-3 dark:border-white/10">
              <Tick testId="publish" on={f.publish} onChange={(v) => upd({ publish: v })} title="Publish to employee portal" sub={f.publish ? "It shows in their My Documents and they are told by email and notification." : "Kept with the HR Team only. You can publish it later."} />
            </div>
            {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
          </ModalBody>
          <ModalFooter>
            <Button variant="bordered" onPress={onClose}>Cancel</Button>
            <Button color="primary" isLoading={busy} startContent={f.publish ? <Send size={15} /> : <Upload size={15} />} onPress={save}>{f.publish ? "Upload and publish" : "Upload"}</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      {manage && <CategoryManager categories={categories} onChange={(c) => { onCats(c); if (!c.some((x) => x.key === f.category)) upd({ category: c[0]?.key ?? "" }); }} onClose={() => setManage(false)} />}
    </>
  );
}

/** HR asks the employee chosen on the page for a document */
export function RequestForm({ person, categories, onClose, onSaved }: { person: Person; categories: Cat[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ category: categories[0]?.key ?? "", title: "", note: "", dueDate: "", publish: true });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const upd = (patch: Partial<typeof f>) => { setF((x) => ({ ...x, ...patch })); setErr(""); };
  const save = () => {
    if (!f.category) return setErr("Pick the category of document you need.");
    setBusy(true); setErr("");
    axios.post(`${BASE}/documents/requests`, { userId: person.userId, category: f.category, title: f.title.trim(), note: f.note.trim(), dueDate: f.dueDate || null, publish: f.publish })
      .then(() => { ok(`Requested from ${person.name}`, "They were told in the application and by email."); onSaved(); onClose(); })
      .catch((e) => setErr(msg(e, "Could not send the request."))).finally(() => setBusy(false));
  };
  return (
    <Modal isOpen isDismissable={false} onOpenChange={(o) => { if (!o) onClose(); }} size="2xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader>Request a document</ModalHeader>
        <ModalBody>
          <ForWhom p={person} />
          <Select label="Category *" size="sm" selectedKeys={f.category ? [f.category] : []} onChange={(e) => e.target.value && upd({ category: e.target.value })}>
            {categories.map((c) => <SelectItem key={c.key}>{c.label}</SelectItem>)}
          </Select>
          <Input label="Document name" size="sm" value={f.title} onValueChange={(v) => upd({ title: v })} placeholder="Leave empty to use the category name" />
          <Textarea label="Note for the employee" size="sm" minRows={2} maxLength={1000} value={f.note} onValueChange={(v) => upd({ note: v })} placeholder="e.g. A clear scan of both sides" />
          <Input type="date" label="Needed by" size="sm" min={todayIso()} value={f.dueDate} onValueChange={(v) => upd({ dueDate: v })} />
          <div className="border border-ink-200 p-3 dark:border-white/10">
            <Tick testId="request-publish" on={f.publish} onChange={(v) => upd({ publish: v })} title="Publish to employee portal" sub={f.publish ? "What they upload stays in their My Documents." : "What they upload is kept with the HR Team only; it leaves their portal once sent."} />
          </div>
          {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
        </ModalBody>
        <ModalFooter><Button variant="bordered" onPress={onClose}>Cancel</Button><Button color="primary" isLoading={busy} startContent={<Send size={15} />} onPress={save}>Send request</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** Approving an employee's upload: put it on their portal or keep it with the HR Team */
export function ApproveForm({ doc, signed, onClose, onApprove }: { doc: Doc; signed?: boolean; onClose: () => void; onApprove: (publish: boolean) => Promise<unknown> }) {
  const [pub, setPub] = useState(signed ? false : doc.published);
  const [busy, setBusy] = useState(false);
  return (
    <Modal isOpen isDismissable={false} onOpenChange={(o) => { if (!o) onClose(); }}>
      <ModalContent>
        <ModalHeader>{signed ? "Approve signed copy" : "Approve"}: {doc.title}</ModalHeader>
        <ModalBody>
          <p className="text-sm text-ink-500">{signed ? `Signed copy from ${doc.owner}, sent ${when(doc.reply?.at ?? doc.uploadedAt)}.` : `Uploaded by ${doc.owner} on ${when(doc.uploadedAt)}.`} Where should it be kept?</p>
          <div className="grid gap-2" role="radiogroup">
            {([[true, Globe, "Publish to employee portal", signed ? "The document and the signed copy stay in their My Documents." : "It shows in their My Documents."], [false, Lock, "Keep with the HR Team only", signed ? "The whole document leaves their My Documents." : "It does not show on their portal."]] as const).map(([v, Icon, t, s]) => (
              <button key={String(v)} type="button" role="radio" aria-checked={pub === v} data-testid={v ? "approve-publish" : "approve-keep"} onClick={() => setPub(v)}
                className={`flex items-start gap-3 border p-3 text-left ${pub === v ? "border-brand-500 bg-brand-50 dark:bg-brand-500/10" : "border-ink-200 hover:border-ink-400 dark:border-white/10"}`}>
                <Icon size={18} className={pub === v ? "text-brand-600" : "text-ink-400"} />
                <span><span className="block text-sm font-semibold text-ink-900 dark:text-white">{t}</span><span className="text-xs text-ink-500">{s}</span></span>
              </button>
            ))}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="bordered" onPress={onClose}>Cancel</Button>
          <Button className="bg-emerald-600 text-white" isLoading={busy} startContent={<CheckCircle2 size={15} />} onPress={() => { setBusy(true); void onApprove(pub).finally(() => { setBusy(false); onClose(); }); }}>Approve</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** HR sends an upload back, with the reason they will see; the old upload is removed */
export function SendBackForm({ doc, reply, onClose, onSend }: { doc: Doc; reply?: boolean; onClose: () => void; onSend: (remarks: string) => Promise<unknown> }) {
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal isOpen isDismissable={false} onOpenChange={(o) => { if (!o) onClose(); }}>
      <ModalContent>
        <ModalHeader>Send back{reply ? " the signed copy" : ""}: {doc.title}</ModalHeader>
        <ModalBody>
          <p className="flex items-start gap-2 border-l-4 border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"><Undo2 size={14} className="mt-0.5 shrink-0" />The file they sent is removed for good. {doc.owner} sees your reason and {reply ? "sends the signed copy again." : "uploads it again on the same request."}</p>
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

/** Delete a document: the reason is required. The employee is told it when the document was theirs to see. */
export function DeleteForm({ doc, onClose, onDelete }: { doc: Doc; onClose: () => void; onDelete: (reason: string) => Promise<unknown> }) {
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const company = doc.userId == null;
  const told = !company && (seenByEmployee(doc) || doc.byEmployee);
  return (
    <Modal isOpen isDismissable={false} onOpenChange={(o) => { if (!o) onClose(); }}>
      <ModalContent>
        <ModalHeader>Delete: {doc.title}</ModalHeader>
        <ModalBody>
          <p className="flex items-start gap-2 border-l-4 border-rose-400 bg-rose-50 px-3 py-2 text-xs text-rose-900 dark:bg-rose-500/10 dark:text-rose-200" data-testid="delete-note">
            <Trash2 size={14} className="mt-0.5 shrink-0" />
            {company ? "The document leaves Company Documents for everyone." : told ? `${doc.owner} no longer sees it and is told your reason.` : `It is removed from ${doc.owner}'s documents. They never saw it, so they are not told.`} The reason is kept in the Master Log.
          </p>
          <Textarea label="Reason for deleting *" size="sm" minRows={3} maxLength={500} value={why} onValueChange={setWhy} data-testid="delete-reason" placeholder="e.g. Uploaded to the wrong employee" />
        </ModalBody>
        <ModalFooter>
          <Button variant="bordered" onPress={onClose}>Cancel</Button>
          <Button color="danger" data-testid="delete-confirm" startContent={<Trash2 size={15} />} isLoading={busy} isDisabled={why.trim().length < 3} onPress={() => { setBusy(true); void onDelete(why.trim()).finally(() => { setBusy(false); onClose(); }); }}>Delete</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

// ── The employee (My Documents) ─────────────────────────────────────────────────────────────────

/** Pick several files at once (or one after another); each is uploaded as it is picked */
export function MultiFilePicker({ files, onChange }: { files: { id: number; name: string }[]; onChange: (f: { id: number; name: string }[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const pick = async (list: FileList | null) => {
    const picked = [...(list ?? [])];
    if (!picked.length) return;
    setBusy(picked.length);
    const added: { id: number; name: string }[] = [];
    for (const f of picked) {
      try { const r = await uploadFile(f); added.push({ id: r.id, name: r.name }); }
      catch (e) { fail(`Could not upload ${f.name}`)(e); }
      setBusy((n) => n - 1);
    }
    onChange([...files, ...added]);
    if (ref.current) ref.current.value = "";
  };
  return (
    <div className="flex flex-col gap-2 border border-dashed border-ink-300 p-3 dark:border-white/20" data-testid="multi-files">
      <input ref={ref} type="file" multiple accept={ANY_FILES} className="hidden" onChange={(e) => void pick(e.target.files)} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={HEAD}>Files * {files.length > 0 && `· ${files.length} attached`}</p>
        <Button size="sm" variant="bordered" startContent={<Paperclip size={14} />} isLoading={busy > 0} onPress={() => ref.current?.click()}>{files.length ? "Add more files" : "Attach files"}</Button>
      </div>
      {files.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-2 bg-ink-50 px-2 py-1.5 dark:bg-white/5">
              <FileBadge name={f.name} /><span className="min-w-0 flex-1 truncate text-sm font-medium">{f.name}</span>
              <button type="button" aria-label={`Remove ${f.name}`} className="p-1 text-ink-400 hover:text-rose-600" onClick={() => onChange(files.filter((x) => x.id !== f.id))}><X size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[11px] text-ink-500">{ANY_HINT}. Attach as many files as you need.</p>
    </div>
  );
}

/** The employee uploads what the HR Team asked for: one or several files */
export function UploadForRequest({ request, onClose, onSaved }: { request: Req; onClose: () => void; onSaved: () => void }) {
  const [files, setFiles] = useState<{ id: number; name: string }[]>([]);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = () => {
    if (!files.length) return setErr("Attach at least one file.");
    setBusy(true); setErr("");
    axios.post(`${BASE}/documents`, { scope: "EMPLOYEE", userId: null, category: request.category, title: request.title, description: note.trim(), fileIds: files.map((x) => x.id), requestId: request.id })
      .then(() => { ok("Uploaded", "The HR Team was told."); onSaved(); onClose(); })
      .catch((e) => setErr(msg(e, "Could not upload."))).finally(() => setBusy(false));
  };
  return (
    <Modal isOpen isDismissable={false} onOpenChange={(o) => { if (!o) onClose(); }} size="2xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader>Upload: {request.title}</ModalHeader>
        <ModalBody>
          <p className="border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
            The HR Team asked for this{request.dueDate ? ` by ${day(request.dueDate)}` : ""}.{request.note ? ` ${request.note}` : ""}
            <span className="mt-1 block text-xs font-semibold">Check the files before you upload. Once uploaded, they cannot be replaced unless the HR Team sends them back.</span>
          </p>
          <MultiFilePicker files={files} onChange={(v) => { setFiles(v); setErr(""); }} />
          <Textarea label="Note (optional)" size="sm" minRows={2} maxLength={500} value={note} onValueChange={setNote} />
          {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
        </ModalBody>
        <ModalFooter><Button variant="bordered" onPress={onClose}>Cancel</Button><Button color="primary" isLoading={busy} startContent={<Upload size={15} />} onPress={save}>Upload{files.length > 1 ? ` ${files.length} files` : ""}</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** An employee sends the signed copy of a document the HR Team sent */
export function ReplyForm({ doc, onClose, onSaved }: { doc: Doc; onClose: () => void; onSaved: () => void }) {
  const [file, setFile] = useState<{ id: number; name: string } | null>(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = () => {
    if (!file) return setErr("Attach your file.");
    setBusy(true); setErr("");
    axios.post(`${BASE}/documents/${doc.id}/reply`, { fileId: file.id, note: note.trim() })
      .then(() => { ok("Signed copy sent", "The HR Team was told."); onSaved(); onClose(); })
      .catch((e) => setErr(msg(e, "Could not send."))).finally(() => setBusy(false));
  };
  return (
    <Modal isOpen isDismissable={false} onOpenChange={(o) => { if (!o) onClose(); }}>
      <ModalContent>
        <ModalHeader>Send the signed copy: {doc.title}</ModalHeader>
        <ModalBody>
          <p className="text-sm text-ink-500">The HR Team checks it; once approved, it is final and shows in your profile.</p>
          <FilePicker value={file} onChange={(v) => { setFile(v); setErr(""); }} label="Attach file *" accept={ANY_FILES} hint={ANY_HINT} />
          <Textarea label="Note" size="sm" minRows={2} maxLength={500} value={note} onValueChange={setNote} />
          {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
        </ModalBody>
        <ModalFooter><Button variant="bordered" onPress={onClose}>Cancel</Button><Button color="primary" isLoading={busy} startContent={<Send size={15} />} onPress={save}>Send</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** The HR Team's list of document categories */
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
          <div className="max-h-80 overflow-y-auto border border-ink-200 dark:border-white/10">
            <table className="border-collapse [&_th]:border [&_th]:border-ink-300 [&_td]:border [&_td]:border-ink-300 dark:[&_td]:border-white/15 w-full text-sm">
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
