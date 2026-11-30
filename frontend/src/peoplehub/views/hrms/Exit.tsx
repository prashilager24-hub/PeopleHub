/**
 * People Hub → HRMS → Exit (F&F).
 * Employee: Apply (resignation form: required last working day, reason, alternate email / mobile, remarks, attachment;
 * notice period, LWD as per policy and shortfall shown beside it) / Pending / History.
 * Manager (accessor 1) and HR: Exit requests → the request with its timeline; Add details (approved LWD, revised
 * shortfall, remarks for the employee and the manager) → Accept / Revoke. HR: involuntary exit, F&F checklist, complete.
 */
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, CheckCircle2, ClipboardCheck, DoorOpen, FileSignature, Hourglass, Info, LogOut, MessageSquare, UserMinus } from "lucide-react";
import {
  Button, Card, Checkbox, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem, Spinner, Tab, Tabs, Textarea,
} from "@/components/ui";
import {
  Avatar, BASE, Empty, FileLink, FilePicker, Header, PersonPicker, StatusChip, Timeline, addDaysIso, data, day, diffDays, fail, ok, todayIso, useLoad, usePeople,
} from "./common";

interface Person { userId: number; name: string; email: string; employeeId: string | null; designation: string | null; joinedOn: string | null; department: string }
interface ExitV {
  id: number; userId: number; person: Person; type: "VOLUNTARY" | "INVOLUNTARY"; reason: string; submittedOn: string; requestedLwd: string; policyLwd: string; approvedLwd: string | null;
  noticeDays: number; shortfallDays: number; revisedShortfallDays: number | null; altEmail: string; altPhone: string; remarks: string; discussedWith: string | null;
  attachment: { id: number; name: string } | null; approver: { userId: number; name: string } | null; status: string; remarksForEmployee: string; remarksForManager: string;
  checklist: Record<string, boolean>; createdBy: string; createdAt: string; timeline: { action: string; by: string; comment: string; at: string; file: { id: number; name: string } | null }[];
}
interface Mine { noticeDays: number; policyLwd: string; approver: { userId: number; name: string } | null; person: Person; reasons: string[]; pending: ExitV | null; history: ExitV[] }
interface List { hr: boolean; exits: ExitV[]; checklist: { key: string; label: string }[]; involuntaryReasons: string[]; noticeDays: number }

const ACTION: Record<string, string> = {
  SUBMITTED: "Submitted the application", COMMENT: "Commented", ACCEPTED: "Accepted", REVOKED: "Revoked (employee retained)", WITHDRAWN: "Withdrew the application",
  COMPLETED: "Completed the exit", INITIATED: "Started an involuntary exit", CHECKLIST: "Updated the F&F checklist",
};

export default function ExitPage() {
  const [params, setParams] = useSearchParams();
  const { d: mine, load: loadMine } = useLoad<Mine>(`${BASE}/exit/me`);
  const { d: list, load: loadList } = useLoad<List>(`${BASE}/exit`);
  const openId = params.get("id") ? Number(params.get("id")) : null;
  const handles = !!list && (list.hr || list.exits.length > 0);
  const tab = params.get("tab") ?? (openId && handles ? "requests" : "apply");
  const setTab = (t: string) => setParams((p) => { p.set("tab", t); p.delete("id"); return p; }, { replace: true });
  const reload = () => { loadMine(); loadList(); };

  if (!mine) return <div className="flex justify-center py-20"><Spinner /></div>;
  return (
    <section className="flex flex-col gap-6">
      <Header title="Exit (F&F)" sub="Resign, follow your resignation, and (for managers and HR) handle exits through to full & final settlement." />
      <Card className="p-0">
        <div className="px-5 pt-3">
          <Tabs aria-label="Exit" selectedKey={tab} onSelectionChange={(k) => setTab(String(k))}>
            <Tab key="apply" title="Apply"><div className="pb-6 pt-3"><Apply mine={mine} onDone={() => { reload(); setTab("pending"); }} onPending={() => setTab("pending")} /></div></Tab>
            <Tab key="pending" title="Pending">
              <div className="pb-6 pt-3">{mine.pending ? <ExitDetail x={mine.pending} self onChanged={reload} /> : <Empty icon={Hourglass} title="No resignation in progress" />}</div>
            </Tab>
            <Tab key="history" title="History">
              <div className="pb-6 pt-3">{mine.history.length ? <ExitTable rows={mine.history} onOpen={(id) => setParams((p) => { p.set("tab", "history"); p.set("id", String(id)); return p; })} /> : <Empty icon={FileSignature} title="No past resignations" />}
                {openId && tab === "history" && mine.history.some((h) => h.id === openId) && <div className="mt-6"><ExitDetail x={mine.history.find((h) => h.id === openId)!} self onChanged={reload} /></div>}
              </div>
            </Tab>
            {handles && (
              <Tab key="requests" title={<span className="flex items-center gap-2">Exit requests{list!.exits.filter((e) => e.status === "PENDING").length > 0 && <Chip size="sm" variant="flat" color="warning">{list!.exits.filter((e) => e.status === "PENDING").length}</Chip>}</span>}>
                <div className="pb-6 pt-3"><Requests list={list!} openId={openId} onOpen={(id) => setParams((p) => { p.set("tab", "requests"); if (id) p.set("id", String(id)); else p.delete("id"); return p; })} onChanged={reload} /></div>
              </Tab>
            )}
          </Tabs>
        </div>
      </Card>
    </section>
  );
}

// ── Apply ──
function Apply({ mine, onDone, onPending }: { mine: Mine; onDone: () => void; onPending: () => void }) {
  const [form, setForm] = useState(false);
  if (mine.pending) return (
    <Empty icon={Hourglass} title="Your resignation is in progress" text={`Submitted on ${day(mine.pending.submittedOn)}. It is ${mine.pending.status === "PENDING" ? `with ${mine.pending.approver?.name ?? "HR"}` : "accepted"}.`}>
      <Button variant="bordered" onPress={onPending}>View it</Button>
    </Empty>
  );
  if (!form) return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      <span className="relative flex h-28 w-28 items-center justify-center bg-brand-50 text-brand-600 dark:bg-brand-500/10"><DoorOpen size={48} strokeWidth={1.5} /><LogOut size={20} className="absolute bottom-5 right-5 text-brand-400" /></span>
      <h2 className="text-xl font-bold text-ink-900 dark:text-white">It's sad to see you go.</h2>
      <p className="max-w-[46ch] text-sm text-ink-500">Before you decide, talk to your manager or HR — many things can be worked out. If you have made up your mind, you can continue with your resignation.</p>
      <Button size="lg" color="primary" onPress={() => setForm(true)}>Apply for Resignation</Button>
    </div>
  );
  return <ResignForm mine={mine} onCancel={() => setForm(false)} onDone={onDone} />;
}

function ResignForm({ mine, onCancel, onDone }: { mine: Mine; onCancel: () => void; onDone: () => void }) {
  const t = todayIso();
  const [f, setF] = useState({ requestedLwd: mine.policyLwd, reason: "", altEmail: "", altPhone: "", remarks: "", discussedWith: "" });
  const [file, setFile] = useState<{ id: number; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const shortfall = f.requestedLwd ? Math.max(0, diffDays(f.requestedLwd, mine.policyLwd)) : 0;
  const valid = f.requestedLwd >= t && f.reason && /\S+@\S+\.\S+/.test(f.altEmail) && /^[+\d][\d\s-]{6,18}$/.test(f.altPhone.trim());
  const submit = () => {
    setBusy(true);
    axios.post(`${BASE}/exit/resign`, { ...f, discussedWith: f.discussedWith || null, attachmentFileId: file?.id ?? null })
      .then(() => { ok("Resignation submitted", `It is with ${mine.approver?.name ?? "HR"}. A copy went to ${f.altEmail}.`); onDone(); })
      .catch(fail("Could not submit")).finally(() => setBusy(false));
  };
  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-ink-900 dark:text-white">Apply for Resignation</h2>
        <p className="text-sm text-ink-500">Last Working Day (LWD) is worked out as per the company's {mine.noticeDays}-day notice period.</p>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_260px]">
        <div className="flex flex-col gap-4">
          <Input label="Submission date" size="sm" value={day(t)} isReadOnly />
          <Input label="Required LWD" size="sm" type="date" isRequired min={t} value={f.requestedLwd} onValueChange={(v) => setF({ ...f, requestedLwd: v })} />
          <Select label="Reason" size="sm" isRequired selectedKeys={f.reason ? [f.reason] : []} onChange={(e) => setF({ ...f, reason: e.target.value })}>
            {mine.reasons.map((r) => <SelectItem key={r}>{r}</SelectItem>)}
          </Select>
        </div>
        <dl className="flex flex-col gap-3 self-start bg-brand-50/70 p-4 text-sm dark:bg-brand-500/10">
          <div><dt className="text-ink-500">Notice period</dt><dd className="font-bold">{mine.noticeDays} days</dd></div>
          <div><dt className="text-ink-500">LWD as per policy</dt><dd className="font-bold">{day(mine.policyLwd)}</dd></div>
          <div><dt className="text-ink-500">Shortfall days</dt><dd className={`font-bold ${shortfall ? "text-amber-700" : ""}`}>{shortfall}</dd></div>
          {shortfall > 0 && <p className="text-[11px] text-ink-500">Leaving before the policy date can be adjusted against leave or pay; your manager decides the approved LWD.</p>}
        </dl>
      </div>
      <div className="flex items-center gap-3 border-y border-ink-100 py-3 dark:border-white/5">
        <Avatar name={mine.approver?.name ?? "HR"} />
        <div><p className="text-xs text-ink-500">Applying to</p><p className="text-sm font-bold">{mine.approver?.name ?? "HR"}</p></div>
      </div>
      <Select label="Have you talked to your manager or HR about this?" size="sm" selectedKeys={f.discussedWith ? [f.discussedWith] : []} onChange={(e) => setF({ ...f, discussedWith: e.target.value })} className="max-w-md">
        <SelectItem key="MANAGER">Yes, with my manager</SelectItem>
        <SelectItem key="HR">Yes, with HR</SelectItem>
        <SelectItem key="BOTH">Yes, with both</SelectItem>
        <SelectItem key="NONE">Not yet</SelectItem>
      </Select>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Input label="Alternate (personal) email" size="sm" type="email" isRequired value={f.altEmail} onValueChange={(v) => setF({ ...f, altEmail: v })} description="A copy of your resignation is sent here" />
        <Input label="Alternate mobile number" size="sm" isRequired value={f.altPhone} onValueChange={(v) => setF({ ...f, altPhone: v })} />
      </div>
      <Textarea label="Remarks" size="sm" minRows={3} value={f.remarks} onValueChange={(v) => setF({ ...f, remarks: v })} />
      <FilePicker value={file} onChange={setFile} />
      <div className="flex gap-2 border-t border-ink-200 pt-4 dark:border-white/10">
        <Button color="primary" isDisabled={!valid} isLoading={busy} onPress={submit}>Submit resignation</Button>
        <Button variant="bordered" onPress={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

function ExitTable({ rows, onOpen, showPerson }: { rows: ExitV[]; onOpen: (id: number) => void; showPerson?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr>{[...(showPerson ? ["Employee"] : []), "Type", "Reason", "Submitted", "Last working day", "Status", ""].map((h, i) => <th key={i} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id} className="border-t border-ink-100 dark:border-white/5">
              {showPerson && <td className="px-3 py-2.5"><p className="font-semibold">{x.person.name}</p><p className="text-xs text-ink-500">{x.person.department}</p></td>}
              <td className="px-3 py-2.5">{x.type === "VOLUNTARY" ? "Resignation" : "Involuntary"}</td>
              <td className="px-3 py-2.5">{x.reason}</td>
              <td className="px-3 py-2.5 tabular-nums">{day(x.submittedOn)}</td>
              <td className="px-3 py-2.5 tabular-nums">{day(x.approvedLwd ?? x.requestedLwd)}</td>
              <td className="px-3 py-2.5"><StatusChip s={x.status} /></td>
              <td className="px-3 py-2.5 text-right"><Button size="sm" variant="light" onPress={() => onOpen(x.id)}>Open</Button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── The request (both sides) ──
const Box = ({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) => (
  <div className={`border-l-2 border-brand-400 bg-ink-50 px-3 py-2 dark:bg-white/[0.03] ${tone ?? ""}`}><p className="text-xs font-semibold text-ink-500">{label}</p><p className="mt-0.5 text-sm font-bold text-ink-900 dark:text-white">{value}</p></div>
);
const Field = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="min-w-0 border-l-2 border-ink-200 pl-3 dark:border-white/10"><p className="text-xs font-semibold text-ink-500">{label}</p><div className="mt-0.5 truncate text-sm text-ink-900 dark:text-ink-100">{value || "—"}</div></div>
);

function ExitDetail({ x: initial, self, hr, checklist, onChanged, onBack }: { x: ExitV; self?: boolean; hr?: boolean; checklist?: { key: string; label: string }[]; onChanged: () => void; onBack?: () => void }) {
  const [x, setX] = useState(initial);
  useEffect(() => setX(initial), [initial]);
  const [comment, setComment] = useState("");
  const [add, setAdd] = useState({ approvedLwd: initial.approvedLwd ?? initial.requestedLwd, remarksForEmployee: "", remarksForManager: "" });
  const [confirm, setConfirm] = useState<"accept" | "revoke" | "withdraw" | "complete" | null>(null);
  const [revoke, setRevoke] = useState({ comment: "", file: null as { id: number; name: string } | null });
  const [busy, setBusy] = useState(false);
  const canAct = !self && x.status === "PENDING";
  const revised = add.approvedLwd ? Math.max(0, diffDays(add.approvedLwd, x.policyLwd)) : x.shortfallDays;
  const post = (url: string, body: unknown, msg: string) => {
    setBusy(true);
    return axios.post(`${BASE}/exit/${x.id}/${url}`, body).then((r) => { const v = data<ExitV | Mine>(r); if ("timeline" in (v as ExitV)) setX(v as ExitV); ok(msg); setConfirm(null); onChanged(); })
      .catch(fail("Could not save")).finally(() => setBusy(false));
  };
  const saveChecklist = (k: string, v: boolean) => axios.put(`${BASE}/exit/${x.id}/checklist`, { checklist: { ...x.checklist, [k]: v } }).then((r) => setX(data(r))).catch(fail("Could not save"));
  const allDone = (checklist ?? []).every((c) => x.checklist[c.key]);

  return (
    <div className="flex flex-col gap-5">
      {onBack && <Button variant="light" className="self-start px-0" startContent={<ArrowLeft size={15} />} onPress={onBack}>All exit requests</Button>}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-4 border border-ink-200 p-5 dark:border-white/10">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex gap-10">
                <div><p className="text-xs text-ink-500">{x.type === "VOLUNTARY" ? "Applied by" : "Employee"}</p><p className="font-bold">{x.person.name}</p><p className="text-xs text-ink-500">{x.person.department}</p></div>
                <div><p className="text-xs text-ink-500">Submission date</p><p className="font-bold">{day(x.submittedOn)}</p></div>
              </div>
              <StatusChip s={x.status} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Box label="Required LWD" value={day(x.requestedLwd)} />
              <Box label="Shortfall days" value={x.revisedShortfallDays ?? x.shortfallDays} />
              <Box label={x.approvedLwd ? "Approved LWD" : "LWD as per policy"} value={day(x.approvedLwd ?? x.policyLwd)} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 border border-ink-200 p-5 sm:grid-cols-3 dark:border-white/10">
            <Field label="Reason" value={x.reason} />
            <Field label="Applying to" value={x.approver?.name ?? "HR"} />
            <Field label="Alternate email" value={x.altEmail} />
            <Field label="Alternate mobile" value={x.altPhone} />
            <Field label="Remarks" value={<span className="whitespace-pre-line">{x.remarks}</span>} />
            <Field label="Type of exit" value={x.type === "VOLUNTARY" ? "Voluntary" : "Involuntary"} />
            {x.discussedWith && <Field label="Talked to before applying" value={{ MANAGER: "Manager", HR: "HR", BOTH: "Manager and HR", NONE: "Not yet" }[x.discussedWith]} />}
            {x.attachment && <Field label="Attachment" value={<FileLink file={x.attachment} />} />}
            {x.remarksForEmployee && <Field label="Remarks for employee" value={x.remarksForEmployee} />}
            {x.remarksForManager && !self && <Field label="Remarks for manager" value={x.remarksForManager} />}
          </div>

          {canAct && (
            <div className="flex flex-col gap-4 border border-ink-200 p-5 dark:border-white/10">
              <p className="text-base font-bold">Add details</p>
              <div className="flex flex-wrap items-end gap-6">
                <Input label="Approved LWD" size="sm" type="date" isRequired className="w-48" min={x.submittedOn} value={add.approvedLwd} onValueChange={(v) => setAdd({ ...add, approvedLwd: v })} />
                <div><p className="text-xs text-ink-500">Revised shortfall days</p><p className="text-lg font-bold tabular-nums">{revised}</p></div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="light" onPress={() => setAdd({ ...add, approvedLwd: x.policyLwd })}>Use policy date</Button>
                  <Button size="sm" variant="light" onPress={() => setAdd({ ...add, approvedLwd: x.requestedLwd })}>Use requested date</Button>
                </div>
              </div>
              <Textarea label="Remarks for employee" size="sm" minRows={2} value={add.remarksForEmployee} onValueChange={(v) => setAdd({ ...add, remarksForEmployee: v })} />
              <Textarea label="Remarks for manager / HR" size="sm" minRows={2} value={add.remarksForManager} onValueChange={(v) => setAdd({ ...add, remarksForManager: v })} />
              <div className="flex flex-wrap justify-end gap-2 border-t border-ink-200 pt-4 dark:border-white/10">
                {onBack && <Button variant="light" onPress={onBack}>Go back</Button>}
                <Button color="primary" isDisabled={!add.approvedLwd} onPress={() => setConfirm("accept")}>Accept</Button>
                <Button variant="bordered" onPress={() => setConfirm("revoke")}>Revoke</Button>
              </div>
            </div>
          )}

          {hr && x.status === "ACCEPTED" && checklist && (
            <div className="flex flex-col gap-3 border border-ink-200 p-5 dark:border-white/10">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-base font-bold"><ClipboardCheck size={17} />Full & Final checklist</p>
                <span className="text-sm text-ink-500">{checklist.filter((c) => x.checklist[c.key]).length} of {checklist.length}</span>
              </div>
              {checklist.map((c) => <Checkbox key={c.key} isSelected={!!x.checklist[c.key]} onValueChange={(v) => saveChecklist(c.key, v)}>{c.label}</Checkbox>)}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-200 pt-4 dark:border-white/10">
                <p className="text-xs text-ink-500">Completing the exit leaves {x.person.name} with payslips, leave and attendance only, for 60 days after {day(x.approvedLwd ?? x.requestedLwd)}.</p>
                <Button color="primary" isDisabled={!allDone} startContent={<CheckCircle2 size={15} />} onPress={() => setConfirm("complete")}>Complete exit</Button>
              </div>
            </div>
          )}

          {self && x.status === "PENDING" && (
            <div className="flex justify-end"><Button variant="bordered" color="danger" onPress={() => setConfirm("withdraw")}>Withdraw resignation</Button></div>
          )}
        </div>

        <div className="flex flex-col gap-4 border border-ink-200 p-5 dark:border-white/10">
          <p className="text-base font-bold">Timeline</p>
          {x.status === "PENDING" && <div className="flex items-center gap-2 text-sm"><Hourglass size={14} className="text-amber-600" /><span><b>{x.approver?.name ?? "HR"}</b> · Pending</span></div>}
          <Timeline items={[...x.timeline].reverse().map((t) => ({ who: t.by, what: ACTION[t.action] ?? t.action, at: t.at, comment: <>{t.action !== "SUBMITTED" && t.comment}{t.file && <span className="mt-1 block"><FileLink file={t.file} /></span>}</>, tone: t.action === "COMMENT" ? "ink" : "brand" }))} />
          {["PENDING", "ACCEPTED"].includes(x.status) && (
            <div className="flex flex-col gap-2 border-t border-ink-200 pt-3 dark:border-white/10">
              <Textarea size="sm" minRows={2} placeholder="Write your comment here" value={comment} onValueChange={setComment} />
              <Button size="sm" variant="bordered" className="self-end" startContent={<MessageSquare size={14} />} isDisabled={!comment.trim()} isLoading={busy && !confirm}
                onPress={() => axios.post(`${BASE}/exit/${x.id}/comment`, { comment: comment.trim() }).then((r) => { setX(data(r)); setComment(""); }).catch(fail("Could not comment"))}>Comment</Button>
            </div>
          )}
        </div>
      </div>

      <Modal isOpen={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
        <ModalContent>
          {confirm === "accept" && <>
            <ModalHeader>Accept resignation application</ModalHeader>
            <ModalBody>
              <p className="flex gap-2 border-l-2 border-brand-500 bg-brand-50 p-3 text-sm dark:bg-brand-500/10"><Info size={15} className="mt-0.5 shrink-0 text-brand-600" /><span><b>Note:</b> with the approved LWD of <b>{day(add.approvedLwd)}</b>, the shortfall will be <b>{revised} day{revised === 1 ? "" : "s"}</b>.</span></p>
              <p className="text-sm">Are you sure you want to accept the application?</p>
            </ModalBody>
            <ModalFooter><Button variant="bordered" onPress={() => setConfirm(null)}>Cancel</Button><Button color="primary" isLoading={busy} onPress={() => post("accept", add, "Resignation accepted")}>Confirm</Button></ModalFooter>
          </>}
          {confirm === "revoke" && <>
            <ModalHeader>Revoke (retain employee)</ModalHeader>
            <ModalBody>
              <p className="text-sm">Are you sure you want to retain this employee? This reverses the resignation.</p>
              <Textarea label="Reason" size="sm" minRows={3} value={revoke.comment} onValueChange={(v) => setRevoke({ ...revoke, comment: v })} />
              <FilePicker value={revoke.file} onChange={(file) => setRevoke({ ...revoke, file })} label="Add attachment" />
            </ModalBody>
            <ModalFooter><Button variant="bordered" onPress={() => setConfirm(null)}>Cancel</Button><Button color="primary" isDisabled={revoke.comment.trim().length < 3} isLoading={busy} onPress={() => post("revoke", { comment: revoke.comment.trim(), fileId: revoke.file?.id ?? null }, "Resignation revoked")}>Confirm</Button></ModalFooter>
          </>}
          {confirm === "withdraw" && <>
            <ModalHeader>Withdraw your resignation</ModalHeader>
            <ModalBody><p className="text-sm">You stay on. Your manager and HR are told.</p><Textarea label="Comment (optional)" size="sm" value={comment} onValueChange={setComment} /></ModalBody>
            <ModalFooter><Button variant="bordered" onPress={() => setConfirm(null)}>Cancel</Button><Button color="danger" isLoading={busy} onPress={() => post("withdraw", { comment: comment.trim() }, "Resignation withdrawn")}>Withdraw</Button></ModalFooter>
          </>}
          {confirm === "complete" && <>
            <ModalHeader>Complete the exit</ModalHeader>
            <ModalBody><p className="text-sm">The F&F checklist is done. {x.person.name} keeps access to payslips, leave and attendance for 60 days after the last working day; then the account is switched off.</p></ModalBody>
            <ModalFooter><Button variant="bordered" onPress={() => setConfirm(null)}>Cancel</Button><Button color="primary" isLoading={busy} onPress={() => post("complete", { note: "" }, "Exit completed")}>Complete</Button></ModalFooter>
          </>}
        </ModalContent>
      </Modal>
    </div>
  );
}

// ── Manager / HR ──
function Requests({ list, openId, onOpen, onChanged }: { list: List; openId: number | null; onOpen: (id: number | null) => void; onChanged: () => void }) {
  const [status, setStatus] = useState("OPEN");
  const [start, setStart] = useState(false);
  const open = list.exits.find((e) => e.id === openId);
  const rows = useMemo(() => list.exits.filter((e) => status === "ALL" || (status === "OPEN" ? ["PENDING", "ACCEPTED"].includes(e.status) : e.status === status)), [list, status]);
  if (open) return <ExitDetail x={open} hr={list.hr} checklist={list.checklist} onChanged={onChanged} onBack={() => onOpen(null)} />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs aria-label="Status" size="sm" variant="bordered" selectedKey={status} onSelectionChange={(k) => setStatus(String(k))}>
          <Tab key="OPEN" title="Open" /><Tab key="COMPLETED" title="Completed" /><Tab key="ALL" title="All" />
        </Tabs>
        {list.hr && <Button color="primary" variant="bordered" startContent={<UserMinus size={15} />} onPress={() => setStart(true)}>Involuntary exit</Button>}
      </div>
      {rows.length ? <ExitTable rows={rows} showPerson onOpen={(id) => onOpen(id)} /> : <Empty icon={DoorOpen} title="No exits here" />}
      {list.hr && <Involuntary open={start} reasons={list.involuntaryReasons} onClose={() => setStart(false)} onDone={(id) => { setStart(false); onChanged(); onOpen(id); }} />}
    </div>
  );
}

function Involuntary({ open, reasons, onClose, onDone }: { open: boolean; reasons: string[]; onClose: () => void; onDone: (id: number) => void }) {
  const people = usePeople(open);
  const [f, setF] = useState({ userId: null as number | null, reason: "", lwd: addDaysIso(todayIso(), 0), remarks: "" });
  const [busy, setBusy] = useState(false);
  const submit = () => {
    setBusy(true);
    axios.post(`${BASE}/exit/initiate`, f).then((r) => { ok("Exit started", "HR, Admins and the manager are told."); onDone(data<{ id: number }>(r).id); }).catch(fail("Could not start")).finally(() => setBusy(false));
  };
  return (
    <Modal isOpen={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <ModalContent>
        <ModalHeader>Involuntary exit</ModalHeader>
        <ModalBody>
          <PersonPicker people={people} value={f.userId} onChange={(userId) => setF({ ...f, userId })} />
          <Select label="Reason" size="sm" selectedKeys={f.reason ? [f.reason] : []} onChange={(e) => setF({ ...f, reason: e.target.value })}>
            {reasons.map((r) => <SelectItem key={r}>{r}</SelectItem>)}
          </Select>
          <Input label="Last working day" size="sm" type="date" value={f.lwd} onValueChange={(v) => setF({ ...f, lwd: v })} />
          <Textarea label="Remarks" size="sm" minRows={2} value={f.remarks} onValueChange={(v) => setF({ ...f, remarks: v })} />
          <p className="text-[11px] text-ink-500">It is accepted straight away; HR, Admins and the manager get a notification to complete the exit.</p>
        </ModalBody>
        <ModalFooter><Button variant="bordered" onPress={onClose}>Cancel</Button><Button color="primary" isDisabled={!f.userId || !f.reason || !f.lwd} isLoading={busy} onPress={submit}>Start exit</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}
