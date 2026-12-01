/**
 * People Hub → HRMS → Document Centre. Company documents (HR uploads policies, handbook, forms, holiday list; everyone
 * reads) and Employee documents (my joining documents checklist and letters; HR can open anyone's, upload letters and
 * verify documents).
 */
import { useMemo, useState } from "react";
import axios from "axios";
import { Building2, FileText, FolderOpen, Plus, Trash2, Upload, Users } from "lucide-react";
import { BackButton, Button, Card, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem, Spinner, Tab, Tabs } from "@/components/ui";
import { BASE, Empty, FileLink, FilePicker, Header, PersonPicker, day, fail, ok, sizeText, useLoad, usePeople } from "./common";
import { DocChecklist } from "./Onboarding";

interface Doc { id: number; scope: string; userId: number | null; owner: string | null; category: string; categoryLabel: string; title: string; file: { id: number; name: string; size: number }; status: string; remarks: string; uploadedBy: string; uploadedAt: string; verifiedBy: string | null }
interface Page { hr: boolean; company: Doc[]; person: { userId: number; name: string; department: string }; documents: Doc[]; checklist: { key: string; label: string; required: boolean }[]; companyCategories: string[]; letterCategories: { key: string; label: string }[] }

export default function DocumentsPage() {
  const [userId, setUserId] = useState<number | null>(null);
  const { d, loading, error, load } = useLoad<Page>(`${BASE}/documents`, userId ? { userId } : undefined);
  const [tab, setTab] = useState("company");
  const people = usePeople(!!d?.hr);
  if (loading && !d) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!d) return <Card className="p-10 text-center text-sm text-rose-600">{error}</Card>;
  return (
    <section className="flex flex-col gap-6">
      <Header title="Document Centre" sub="Company policies and forms, and your own documents: joining documents and letters." />
      <Card className="p-0">
        <div className="px-5 pt-3">
          <Tabs aria-label="Documents" selectedKey={tab} onSelectionChange={(k) => setTab(String(k))}>
            <Tab key="company" title={<span className="flex items-center gap-2"><Building2 size={15} />Company documents</span>}>
              <div className="pb-6 pt-3"><Company d={d} onChanged={load} /></div>
            </Tab>
            <Tab key="mine" title={<span className="flex items-center gap-2"><FolderOpen size={15} />{d.hr && userId ? `${d.person.name}'s documents` : "My documents"}</span>}>
              <div className="flex flex-col gap-5 pb-6 pt-3">
                {d.hr && (
                  <div className="flex flex-wrap items-end gap-3 border-b border-ink-200 pb-4 dark:border-white/10">
                    <PersonPicker people={people} value={userId} onChange={setUserId} className="max-w-md" label="HR: open someone's documents" />
                    {userId && <BackButton onPress={() => setUserId(null)}>Back to mine</BackButton>}
                  </div>
                )}
                <Employee d={d} onChanged={load} />
              </div>
            </Tab>
          </Tabs>
        </div>
      </Card>
    </section>
  );
}

function DocTable({ rows, canDelete, onDelete }: { rows: Doc[]; canDelete: (d: Doc) => boolean; onDelete: (d: Doc) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr>{["Document", "Type", "File", "Added", ""].map((h, i) => <th key={i} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id} className="border-t border-ink-100 dark:border-white/5">
              <td className="px-3 py-2.5 font-semibold"><span className="flex items-center gap-2"><FileText size={15} className="text-ink-400" />{x.title}</span></td>
              <td className="px-3 py-2.5 text-ink-600 dark:text-ink-300">{x.categoryLabel}</td>
              <td className="px-3 py-2.5"><FileLink file={x.file} /><span className="text-[11px] text-ink-400">{sizeText(x.file.size)}</span></td>
              <td className="px-3 py-2.5 text-xs text-ink-500">{x.uploadedBy} · {day(x.uploadedAt.slice(0, 10))}</td>
              <td className="px-3 py-2.5 text-right">{canDelete(x) && <Button isIconOnly size="sm" variant="light" aria-label={`Remove ${x.title}`} onPress={() => onDelete(x)}><Trash2 size={14} /></Button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const remove = (x: Doc, done: () => void) => { if (window.confirm(`Remove ${x.title}?`)) axios.delete(`${BASE}/documents/${x.id}`).then(() => { ok("Removed"); done(); }).catch(fail("Could not remove")); };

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
        {d.hr && <Button color="primary" startContent={<Plus size={15} />} onPress={() => setAdd(true)}>Add company document</Button>}
      </div>
      {rows.length ? <DocTable rows={rows} canDelete={() => d.hr} onDelete={(x) => remove(x, onChanged)} /> : <Empty icon={Building2} title="No company documents yet" text={d.hr ? "Add the leave policy, handbook, forms and the holiday list." : "HR adds policies and forms here."} />}
      <AddDoc open={add} onClose={() => setAdd(false)} scope="COMPANY" userId={null} categories={d.companyCategories.map((c) => ({ key: c, label: c }))} onDone={() => { setAdd(false); onChanged(); }} />
    </div>
  );
}

function Employee({ d, onChanged }: { d: Page; onChanged: () => void }) {
  const [add, setAdd] = useState(false);
  const others = d.documents.filter((x) => !d.checklist.some((c) => c.key === x.category));
  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mb-1 text-base font-bold">Joining documents</p>
        <p className="mb-3 text-sm text-ink-500">Upload each one; HR verifies it. If HR sends one back, the reason shows here — upload it again.</p>
        <DocChecklist checklist={d.checklist} documents={d.documents} userId={d.person.userId} hr={d.hr} onChanged={onChanged} />
      </div>
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-base font-bold">Letters and other documents</p>
          <Button variant="bordered" startContent={<Upload size={15} />} onPress={() => setAdd(true)}>{d.hr ? "Upload a letter / document" : "Upload a document"}</Button>
        </div>
        {others.length ? <DocTable rows={others} canDelete={(x) => d.hr || (x.status !== "VERIFIED" && x.userId === d.person.userId)} onDelete={(x) => remove(x, onChanged)} />
          : <Empty icon={Users} title="Nothing here yet" text="Offer, appointment and confirmation letters HR issues appear here." />}
      </div>
      <AddDoc open={add} onClose={() => setAdd(false)} scope="EMPLOYEE" userId={d.person.userId} categories={d.letterCategories} onDone={() => { setAdd(false); onChanged(); }} />
    </div>
  );
}

function AddDoc({ open, onClose, scope, userId, categories, onDone }: { open: boolean; onClose: () => void; scope: "COMPANY" | "EMPLOYEE"; userId: number | null; categories: { key: string; label: string }[]; onDone: () => void }) {
  const [f, setF] = useState({ category: categories[0]?.key ?? "", title: "" });
  const [file, setFile] = useState<{ id: number; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const save = () => {
    if (!file) return;
    setBusy(true);
    axios.post(`${BASE}/documents`, { scope, userId, category: f.category, title: f.title.trim() || file.name.replace(/\.[^.]+$/, ""), fileId: file.id })
      .then(() => { ok("Document added"); setFile(null); setF({ category: categories[0]?.key ?? "", title: "" }); onDone(); }).catch(fail("Could not add")).finally(() => setBusy(false));
  };
  return (
    <Modal isOpen={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <ModalContent>
        <ModalHeader>{scope === "COMPANY" ? "Add company document" : "Upload document"}</ModalHeader>
        <ModalBody>
          <Select label="Type" size="sm" selectedKeys={f.category ? [f.category] : []} onChange={(e) => e.target.value && setF({ ...f, category: e.target.value })}>
            {categories.map((c) => <SelectItem key={c.key}>{c.label}</SelectItem>)}
          </Select>
          <Input label="Title" size="sm" value={f.title} onValueChange={(v) => setF({ ...f, title: v })} placeholder="e.g. Leave Policy 2026" />
          <FilePicker value={file} onChange={setFile} label="Choose file" />
        </ModalBody>
        <ModalFooter><Button variant="bordered" onPress={onClose}>Cancel</Button><Button color="primary" isDisabled={!file || !f.category} isLoading={busy} onPress={save}>Add</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}
