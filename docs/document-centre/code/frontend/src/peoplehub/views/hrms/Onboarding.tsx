/**
 * People Hub → HRMS → Onboarding (HR). Everyone active, newest joiners first, with their progress. Open a person for:
 * Employee Bio (employment type: Intern / Full-time permanent / Full-time temp (contractual) / Full-time consultant /
 * Part-time consultant), Document Collection, Background Verification and the Welcome email (scheduled).
 * Accounts are created and invited in Access Management → Users.
 */
import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { BadgeCheck, CheckCircle2, FileCheck2, FileText, MailCheck, ShieldCheck, UserPlus, Users, XCircle } from "lucide-react";
import {
  Button, Card, Chip, Drawer, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader, Input, Progress, Select, SelectItem, Spinner, Tab, Tabs, Textarea,
} from "@/components/ui";
import { BASE, Empty, FileLink, Header, Stat, StatusChip, data, day, fail, ok, uploadFile, useLoad, when, ACCEPT } from "./common";

interface Row {
  userId: number; name: string; email: string; employeeId: string | null; designation: string | null; role: string | null; department: string; joinedOn: string | null;
  employmentType: string | null; status: string; bioPct: number; docs: { verified: number; submitted: number; rejected: number; required: number }; bgv: string;
  welcome: "SENT" | "SCHEDULED" | "NONE"; welcomeAt: string | null; invitedAt: string | null;
}
interface Doc { id: number; category: string; categoryLabel: string; title: string; file: { id: number; name: string; size: number }; status: string; remarks: string; uploadedBy: string; uploadedAt: string; verifiedBy: string | null }
interface One {
  person: { userId: number; name: string; email: string; employeeId: string | null; designation: string | null; joinedOn: string | null; department: string; role: string | null };
  bio: Record<string, string | null>; bioPct: number; status: string; manager: { name: string } | null; documents: Doc[]; checklist: { key: string; label: string; required: boolean }[];
  bgv: { status: string; agency: string; checks: Record<string, string>; remarks: string }; welcome: { at: string | null; sentAt: string | null; note: string };
  employmentTypes: { key: string; label: string }[]; bgvChecks: { key: string; label: string }[];
}

export default function OnboardingPage() {
  const { d, loading, error, load } = useLoad<{ people: Row[]; employmentTypes: { key: string; label: string }[] }>(`${BASE}/onboarding`);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("OPEN");
  const [open, setOpen] = useState<number | null>(null);
  const rows = useMemo(() => (d?.people ?? []).filter((p) =>
    (filter === "ALL" || (filter === "OPEN" ? p.status !== "COMPLETED" : p.status === filter)) && `${p.name} ${p.employeeId ?? ""} ${p.department}`.toLowerCase().includes(q.toLowerCase())), [d, q, filter]);
  if (loading && !d) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!d) return <Card className="p-10 text-center text-sm text-rose-600">{error}</Card>;
  const typeLabel = new Map(d.employmentTypes.map((t) => [t.key, t.label]));
  const inProgress = d.people.filter((p) => p.status === "IN_PROGRESS").length;
  return (
    <section className="flex flex-col gap-6">
      <Header title="Onboarding" sub="Employee bio, document collection, background verification and the welcome email for each joiner. Create and invite accounts in Access Management → Users." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Onboarding in progress" value={inProgress} icon={UserPlus} />
        <Stat label="Documents to verify" value={d.people.reduce((s, p) => s + p.docs.submitted, 0)} icon={FileCheck2} tone="amber" />
        <Stat label="Background checks open" value={d.people.filter((p) => p.bgv === "IN_PROGRESS").length} icon={ShieldCheck} tone="sky" />
        <Stat label="Welcome emails scheduled" value={d.people.filter((p) => p.welcome === "SCHEDULED").length} icon={MailCheck} tone="emerald" />
      </div>
      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs aria-label="Filter" size="sm" variant="bordered" selectedKey={filter} onSelectionChange={(k) => setFilter(String(k))}>
            <Tab key="OPEN" title="Not completed" /><Tab key="IN_PROGRESS" title="In progress" /><Tab key="COMPLETED" title="Completed" /><Tab key="ALL" title="All" />
          </Tabs>
          <Input size="sm" className="w-72" placeholder="Search name, employee ID, team" value={q} onValueChange={setQ} />
        </div>
        {rows.length === 0 ? <Empty icon={Users} title="Nobody here" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-sm">
              <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr>{["Employee", "Joined", "Employment type", "Bio", "Documents", "Background check", "Welcome email", "Onboarding"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.userId} className="cursor-pointer border-t border-ink-100 hover:bg-ink-50/60 dark:border-white/5 dark:hover:bg-white/[0.03]" onClick={() => setOpen(p.userId)}>
                    <td className="px-3 py-2.5"><p className="font-semibold text-ink-900 dark:text-white">{p.name}</p><p className="text-xs text-ink-500">{[p.employeeId, p.designation ?? p.role, p.department].filter(Boolean).join(" · ")}</p></td>
                    <td className="px-3 py-2.5 tabular-nums">{day(p.joinedOn)}</td>
                    <td className="px-3 py-2.5">{p.employmentType ? typeLabel.get(p.employmentType) : <span className="text-ink-400">—</span>}</td>
                    <td className="w-28 px-3 py-2.5"><Progress size="sm" value={p.bioPct} aria-label="Bio" color={p.bioPct === 100 ? "success" : "primary"} /><span className="text-[11px] text-ink-500">{p.bioPct}%</span></td>
                    <td className="px-3 py-2.5 tabular-nums">{p.docs.verified}/{p.docs.required} verified{p.docs.submitted > 0 && <Chip size="sm" variant="flat" color="warning" className="ml-1">{p.docs.submitted} to check</Chip>}</td>
                    <td className="px-3 py-2.5"><StatusChip s={p.bgv} /></td>
                    <td className="px-3 py-2.5"><StatusChip s={p.welcome} />{p.welcome === "SCHEDULED" && <span className="block text-[11px] text-ink-500">{when(p.welcomeAt)}</span>}</td>
                    <td className="px-3 py-2.5"><StatusChip s={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <PersonDrawer userId={open} onClose={() => setOpen(null)} onChanged={load} />
    </section>
  );
}

function PersonDrawer({ userId, onClose, onChanged }: { userId: number | null; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<One | null>(null);
  const [tab, setTab] = useState("bio");
  useEffect(() => { setD(null); setTab("bio"); if (userId) axios.get(`${BASE}/onboarding/${userId}`).then((r) => setD(data(r))).catch(fail("Could not load")); }, [userId]);
  const refresh = (x: One) => { setD(x); onChanged(); };
  const reload = () => userId && axios.get(`${BASE}/onboarding/${userId}`).then((r) => refresh(data(r)));
  return (
    <Drawer isOpen={!!userId} onOpenChange={(o) => { if (!o) onClose(); }} size="3xl">
      <DrawerContent>
        <DrawerHeader className="flex flex-col gap-1">
          {d ? <><span className="flex items-center gap-3">{d.person.name}<StatusChip s={d.status} /></span><span className="text-sm font-normal text-ink-500">{[d.person.email, d.person.department, d.manager && `Manager: ${d.manager.name}`].filter(Boolean).join(" · ")}</span></> : "Loading…"}
        </DrawerHeader>
        <DrawerBody>
          {!d ? <Spinner /> : (
            <Tabs aria-label="Onboarding" selectedKey={tab} onSelectionChange={(k) => setTab(String(k))}>
              <Tab key="bio" title="Employee Bio"><Bio d={d} onSaved={refresh} /></Tab>
              <Tab key="docs" title={`Documents (${d.documents.filter((x) => x.status === "VERIFIED").length}/${d.checklist.filter((c) => c.required).length})`}><Docs d={d} onChanged={reload} /></Tab>
              <Tab key="bgv" title="Background Verification"><Bgv d={d} onSaved={refresh} /></Tab>
              <Tab key="welcome" title="Welcome Email"><Welcome d={d} onSaved={refresh} /></Tab>
            </Tabs>
          )}
        </DrawerBody>
        {d && (
          <DrawerFooter className="justify-between border-t border-ink-200 dark:border-white/10">
            <span className="text-xs text-ink-500">Bio {d.bioPct}% · {d.documents.filter((x) => x.status === "VERIFIED").length} documents verified · Background check {d.bgv.status.toLowerCase().replace("_", " ")}</span>
            {d.status === "COMPLETED"
              ? <Button variant="bordered" onPress={() => axios.put(`${BASE}/onboarding/${d.person.userId}/status`, { status: "IN_PROGRESS" }).then((r) => refresh(data(r))).catch(fail("Could not save"))}>Reopen onboarding</Button>
              : <Button color="primary" startContent={<CheckCircle2 size={15} />} onPress={() => axios.put(`${BASE}/onboarding/${d.person.userId}/status`, { status: "COMPLETED" }).then((r) => { refresh(data(r)); ok("Onboarding complete"); }).catch(fail("Could not save"))}>Mark onboarding complete</Button>}
          </DrawerFooter>
        )}
      </DrawerContent>
    </Drawer>
  );
}

function Bio({ d, onSaved }: { d: One; onSaved: (x: One) => void }) {
  const [f, setF] = useState<Record<string, string>>({});
  useEffect(() => setF({
    ...Object.fromEntries(Object.entries(d.bio).map(([k, v]) => [k, v ?? ""])), joinedOn: d.person.joinedOn ?? "", designation: d.person.designation ?? "", employeeId: d.person.employeeId ?? "",
  }), [d]);
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (v: string) => setF({ ...f, [k]: v });
  const save = () => { setBusy(true); axios.put(`${BASE}/onboarding/${d.person.userId}/bio`, f).then((r) => { onSaved(data(r)); ok("Bio saved"); }).catch(fail("Could not save")).finally(() => setBusy(false)); };
  return (
    <div className="flex flex-col gap-4 py-2">
      <p className="eyebrow">Job</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select label="Employment type" size="sm" isRequired selectedKeys={f["employmentType"] ? [f["employmentType"]] : []} onChange={(e) => set("employmentType")(e.target.value)}>
          {d.employmentTypes.map((t) => <SelectItem key={t.key}>{t.label}</SelectItem>)}
        </Select>
        <Input label="Date of joining" type="date" size="sm" isRequired value={f["joinedOn"] ?? ""} onValueChange={set("joinedOn")} />
        <Input label="Employee ID" size="sm" value={f["employeeId"] ?? ""} onValueChange={set("employeeId")} />
        <Input label="Designation" size="sm" value={f["designation"] ?? ""} onValueChange={set("designation")} />
        <Input label="Work location" size="sm" value={f["workLocation"] ?? ""} onValueChange={set("workLocation")} />
      </div>
      <p className="eyebrow mt-2">Personal</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input label="Personal email" size="sm" type="email" isRequired value={f["personalEmail"] ?? ""} onValueChange={set("personalEmail")} />
        <Input label="Mobile" size="sm" isRequired value={f["phone"] ?? ""} onValueChange={set("phone")} />
        <Input label="Date of birth" type="date" size="sm" isRequired value={f["dateOfBirth"] ?? ""} onValueChange={set("dateOfBirth")} />
        <Select label="Gender" size="sm" selectedKeys={f["gender"] ? [f["gender"]] : []} onChange={(e) => set("gender")(e.target.value)}>
          {["Female", "Male", "Non-binary", "Prefer not to say"].map((g) => <SelectItem key={g}>{g}</SelectItem>)}
        </Select>
        <Select label="Blood group" size="sm" selectedKeys={f["bloodGroup"] ? [f["bloodGroup"]] : []} onChange={(e) => set("bloodGroup")(e.target.value)}>
          {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((g) => <SelectItem key={g}>{g}</SelectItem>)}
        </Select>
      </div>
      <Textarea label="Address" size="sm" isRequired minRows={2} value={f["address"] ?? ""} onValueChange={set("address")} />
      <p className="eyebrow mt-2">Emergency contact</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input label="Name" size="sm" isRequired value={f["emergencyName"] ?? ""} onValueChange={set("emergencyName")} />
        <Input label="Phone" size="sm" isRequired value={f["emergencyPhone"] ?? ""} onValueChange={set("emergencyPhone")} />
      </div>
      <Button color="primary" className="self-start" isLoading={busy} onPress={save}>Save bio</Button>
    </div>
  );
}

export function DocChecklist({ checklist, documents, userId, hr, onChanged }: { checklist: One["checklist"]; documents: Doc[]; userId: number; hr: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [reject, setReject] = useState<{ id: number; remarks: string } | null>(null);
  const upload = (key: string, label: string, file: File | undefined) => {
    if (!file) return;
    setBusy(key);
    uploadFile(file).then((f) => axios.post(`${BASE}/documents`, { scope: "EMPLOYEE", userId, category: key, title: label, fileId: f.id }))
      .then(() => { ok(`${label} uploaded`); onChanged(); }).catch(fail("Could not upload")).finally(() => setBusy(null));
  };
  const verify = (id: number, okay: boolean, remarks = "") => axios.post(`${BASE}/documents/${id}/verify`, { ok: okay, remarks }).then(() => { ok(okay ? "Verified" : "Sent back"); setReject(null); onChanged(); }).catch(fail("Could not save"));
  return (
    <ul className="divide-y divide-ink-100 border border-ink-200 dark:divide-white/5 dark:border-white/10">
      {checklist.map((c) => {
        const doc = documents.find((x) => x.category === c.key);
        return (
          <li key={c.key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-semibold">{c.label}{c.required ? <span className="text-rose-500">*</span> : <span className="text-[11px] font-normal text-ink-400">optional</span>}</p>
              {doc ? <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs"><FileLink file={doc.file} /><StatusChip s={doc.status} />{doc.remarks && <span className="text-rose-600">“{doc.remarks}”</span>}</div> : <p className="text-xs text-ink-400">Not uploaded</p>}
            </div>
            <div className="flex items-center gap-1.5">
              {hr && doc?.status === "SUBMITTED" && <>
                <Button size="sm" color="primary" startContent={<BadgeCheck size={14} />} onPress={() => verify(doc.id, true)}>Verify</Button>
                <Button size="sm" variant="bordered" startContent={<XCircle size={14} />} onPress={() => setReject({ id: doc.id, remarks: "" })}>Reject</Button>
              </>}
              {(!doc || doc.status !== "VERIFIED" || hr) && (
                <label className="cursor-pointer">
                  <input type="file" accept={ACCEPT} className="hidden" onChange={(e) => { upload(c.key, c.label, e.target.files?.[0]); e.target.value = ""; }} />
                  <span className="inline-flex h-8 items-center border border-ink-300 px-3 text-xs font-semibold hover:border-brand-500 dark:border-white/20">{busy === c.key ? "Uploading…" : doc ? "Replace" : "Upload"}</span>
                </label>
              )}
            </div>
            {reject && doc && reject.id === doc.id && (
              <div className="flex w-full gap-2">
                <Input size="sm" placeholder="What is wrong? (they will see this)" value={reject.remarks} onValueChange={(v) => setReject({ id: doc.id, remarks: v })} />
                <Button size="sm" color="danger" isDisabled={!reject.remarks.trim()} onPress={() => verify(doc.id, false, reject.remarks.trim())}>Send back</Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Docs({ d, onChanged }: { d: One; onChanged: () => void }) {
  return (
    <div className="flex flex-col gap-3 py-2">
      <p className="text-sm text-ink-500">The joiner can upload these from Document Centre; HR can upload them here too. HR uploads are verified straight away.</p>
      <DocChecklist checklist={d.checklist} documents={d.documents} userId={d.person.userId} hr onChanged={onChanged} />
      {d.documents.filter((x) => !d.checklist.some((c) => c.key === x.category)).length > 0 && (
        <div><p className="eyebrow mb-2">Other documents</p>
          <ul className="flex flex-col gap-1.5 text-sm">{d.documents.filter((x) => !d.checklist.some((c) => c.key === x.category)).map((x) => <li key={x.id} className="flex items-center gap-2"><FileText size={14} className="text-ink-400" />{x.title} · <FileLink file={x.file} /></li>)}</ul>
        </div>
      )}
    </div>
  );
}

function Bgv({ d, onSaved }: { d: One; onSaved: (x: One) => void }) {
  const [f, setF] = useState(d.bgv);
  useEffect(() => setF(d.bgv), [d]);
  const [busy, setBusy] = useState(false);
  const save = () => { setBusy(true); axios.put(`${BASE}/onboarding/${d.person.userId}/bgv`, f).then((r) => { onSaved(data(r)); ok("Background verification saved"); }).catch(fail("Could not save")).finally(() => setBusy(false)); };
  return (
    <div className="flex flex-col gap-4 py-2">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select label="Overall status" size="sm" selectedKeys={[f.status]} onChange={(e) => e.target.value && setF({ ...f, status: e.target.value })}>
          <SelectItem key="NOT_STARTED">Not started</SelectItem><SelectItem key="IN_PROGRESS">In progress</SelectItem><SelectItem key="CLEAR">Clear</SelectItem><SelectItem key="DISCREPANCY">Discrepancy found</SelectItem>
        </Select>
        <Input label="Agency" size="sm" value={f.agency} onValueChange={(v) => setF({ ...f, agency: v })} placeholder="e.g. AuthBridge" />
      </div>
      <table className="w-full text-sm">
        <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr><th className="px-3 py-2 font-semibold">Check</th><th className="px-3 py-2 font-semibold">Result</th></tr></thead>
        <tbody>
          {d.bgvChecks.map((c) => (
            <tr key={c.key} className="border-t border-ink-100 dark:border-white/5">
              <td className="px-3 py-2">{c.label}</td>
              <td className="px-3 py-2">
                <div className="flex gap-1">{(["PENDING", "CLEAR", "DISCREPANCY"] as const).map((s) => (
                  <button key={s} type="button" onClick={() => setF({ ...f, checks: { ...f.checks, [c.key]: s } })}
                    className={`border px-2.5 py-1 text-xs font-semibold ${(f.checks[c.key] ?? "PENDING") === s ? (s === "CLEAR" ? "border-emerald-600 bg-emerald-600 text-white" : s === "DISCREPANCY" ? "border-rose-600 bg-rose-600 text-white" : "border-ink-700 bg-ink-700 text-white") : "border-ink-200 text-ink-600 dark:border-white/10"}`}>
                    {s === "PENDING" ? "Pending" : s === "CLEAR" ? "Clear" : "Discrepancy"}</button>
                ))}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Textarea label="Remarks" size="sm" minRows={2} value={f.remarks} onValueChange={(v) => setF({ ...f, remarks: v })} />
      <Button color="primary" className="self-start" isLoading={busy} onPress={save}>Save</Button>
    </div>
  );
}

function Welcome({ d, onSaved }: { d: One; onSaved: (x: One) => void }) {
  const toLocal = (iso: string | null) => { if (!iso) return ""; const x = new Date(iso); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
  const [at, setAt] = useState(toLocal(d.welcome.at) || (d.person.joinedOn ? `${d.person.joinedOn}T09:30` : ""));
  const [note, setNote] = useState(d.welcome.note);
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { const t = setTimeout(() => axios.post(`${BASE}/onboarding/${d.person.userId}/welcome/preview`, { note }).then((r) => setPreview(data(r))).catch(() => undefined), 300); return () => clearTimeout(t); }, [note, d.person.userId]);
  const save = (now: boolean) => {
    setBusy(true);
    axios.post(`${BASE}/onboarding/${d.person.userId}/welcome`, { at: now ? null : new Date(at).toISOString(), note })
      .then((r) => { onSaved(data(r)); ok(now ? "Welcome email sent" : "Welcome email scheduled"); }).catch(fail(now ? "Could not send" : "Could not schedule")).finally(() => setBusy(false));
  };
  return (
    <div className="flex flex-col gap-4 py-2">
      {d.welcome.sentAt ? <p className="flex items-center gap-2 border-l-4 border-emerald-500 bg-emerald-50 p-3 text-sm dark:bg-emerald-500/10"><MailCheck size={16} className="text-emerald-600" />Sent on {when(d.welcome.sentAt)} to their work and personal email.</p>
        : d.welcome.at ? <p className="text-sm">Scheduled for <b>{when(d.welcome.at)}</b>.</p> : <p className="text-sm text-ink-500">Not scheduled yet. It goes to their work email and personal email (from the bio).</p>}
      <Input type="datetime-local" label="Send on" size="sm" className="max-w-xs" value={at} onValueChange={setAt} description="Usually the joining morning" />
      <Textarea label="A note from HR (optional)" size="sm" minRows={3} value={note} onValueChange={setNote} placeholder="e.g. Your first day starts at 10 am at the Bengaluru office; ask for Sindooja at reception." />
      {preview && (
        <div className="border border-ink-200 dark:border-white/10">
          <p className="border-b border-ink-200 bg-ink-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-ink-800"><b>Subject:</b> {preview.subject}</p>
          <div className="bg-white p-4 text-sm text-ink-800" dangerouslySetInnerHTML={{ __html: preview.html }} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button color="primary" isDisabled={!at} isLoading={busy} onPress={() => save(false)}>{d.welcome.at && !d.welcome.sentAt ? "Reschedule" : "Schedule"}</Button>
        <Button variant="bordered" isLoading={busy} onPress={() => save(true)}>Send now</Button>
      </div>
    </div>
  );
}
