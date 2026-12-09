/**
 * HRMS → Document Centre → Employee Documents (access id hub_hrms_documents_employee; Super Admin by default, shown to
 * employees as "HR Team"). Filters first: department, sub department and the employee (from every active employee),
 * then year, quarter, date range and status. Nothing shows until one employee is picked; then their documents and
 * requests as tables, with view, download, approve (publish or keep), send back, publish and delete. No documents →
 * "No documents uploaded for this employee" with Request and Upload for that employee.
 */
import { Fragment, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Clock, EyeOff, FileStack, Inbox, Send, Trash2, Undo2, Upload, UserRound, X } from "lucide-react";
import { Autocomplete, AutocompleteItem, Button, Select, SelectItem, Spinner } from "@/components/ui";
import { Avatar, BASE, Empty, Header, day, fail, ok, useLoad } from "../common";
import { ALL, PAGE, SIGNED_COPY, approve, publish, publishReply, remove, unpublish, sendBack, verifyReply, waitsForHr, type Audience, type Cat, type Doc, type PersonPage, type Req } from "./types";
import { AckStatus, Act, Acts, DocName, DocStatus, FilesCell, Filters, Pager, Pill, PortalStatus, ReplyStatus, seenByEmployee, ReqStatus, Stamp, TD, TH, Table } from "./parts";
import { ApproveForm, DeleteForm, RequestForm, SendBackForm, UploadForEmployee } from "./forms";
import { NO_PERIOD, PeriodFields, inPeriod, periodSet, yearsOf, type Period } from "./period";

const STATUS = [[ALL, "Any status"], ["VERIFY", "To verify"], ["APPROVED", "Approved / uploaded"], ["DRAFT", "Not published to employee"], ["ACK", "Acknowledgement pending"]] as const;

export default function EmployeeDocs() {
  const aud = useLoad<Audience>(`${BASE}/documents/audience`);
  const [params, setParams] = useSearchParams();
  const userId = Number(params.get("userId")) || null;
  const [dept, setDept] = useState(ALL);
  const [sub, setSub] = useState(ALL);
  const [period, setPeriod] = useState<Period>(NO_PERIOD);
  const [status, setStatus] = useState(ALL);
  const pick = (id: number | null) => setParams(id ? { userId: String(id) } : {}, { replace: true });

  const a = aud.d;
  const subs = useMemo(() => (a?.subDepartments ?? []).filter((s) => dept === ALL || String(s.departmentId) === dept), [a, dept]);
  const people = useMemo(() => {
    if (!a) return [];
    const subIds = new Set(sub !== ALL ? [Number(sub)] : dept !== ALL ? subs.map((s) => s.id) : []);
    return a.people.filter((p) => (sub === ALL && dept === ALL) || p.subDepartmentIds.some((s) => subIds.has(s)));
  }, [a, dept, sub, subs]);
  // a department change that leaves the chosen employee out of the list clears them
  useEffect(() => { if (userId && a && !people.some((p) => p.userId === userId)) pick(null); }, [people]); // eslint-disable-line react-hooks/exhaustive-deps
  const subName = (ids: number[]) => ids.map((i) => a?.subDepartments.find((s) => s.id === i)?.name).filter(Boolean).join(", ");

  return (
    <section className="flex flex-col gap-4">
      <Header eyebrow="Document Centre" title="Employee Documents" sub="Choose an employee to see, upload, request, approve and publish their documents." />
      <Filters shown={people.length} total={a?.people.length ?? 0} noun="employee" onReset={dept !== ALL || sub !== ALL || periodSet(period) || status !== ALL || userId ? () => { setDept(ALL); setSub(ALL); setPeriod(NO_PERIOD); setStatus(ALL); pick(null); } : undefined}>
        {aud.loading && !a ? <Spinner size="sm" /> : (
          <>
            <Select aria-label="Department" label="Department" size="sm" selectedKeys={[dept]} onSelectionChange={(k) => { setDept(String([...k][0] ?? ALL)); setSub(ALL); }}>
              {[<SelectItem key={ALL}>All departments</SelectItem>, ...(a?.departments ?? []).map((d) => <SelectItem key={String(d.id)}>{d.name}</SelectItem>)]}
            </Select>
            <Select aria-label="Sub department" label="Sub department" size="sm" selectedKeys={[sub]} onSelectionChange={(k) => setSub(String([...k][0] ?? ALL))}>
              {[<SelectItem key={ALL}>All sub departments</SelectItem>, ...subs.map((s) => <SelectItem key={String(s.id)}>{s.name}</SelectItem>)]}
            </Select>
            <Autocomplete aria-label="Employee" label="Employee" size="sm" className="lg:col-span-2" data-testid="employee-pick" placeholder={`Search ${people.length} employees`}
              selectedKey={userId ? String(userId) : null} onSelectionChange={(k) => pick(k ? Number(k) : null)} defaultItems={people}>
              {(p) => <AutocompleteItem key={String(p.userId)} textValue={p.name}>{p.name}{p.employeeId ? <span className="text-ink-400"> [{p.employeeId}]</span> : null}{p.subDepartmentIds.length ? <span className="text-ink-400"> · {subName(p.subDepartmentIds)}</span> : null}</AutocompleteItem>}
            </Autocomplete>
            <PeriodFields value={period} onChange={setPeriod} years={yearsOf([])} />
            <Select aria-label="Status" label="Status" size="sm" selectedKeys={[status]} onSelectionChange={(k) => setStatus(String([...k][0] ?? ALL))}>
              {STATUS.map(([k, v]) => <SelectItem key={k}>{v}</SelectItem>)}
            </Select>
          </>
        )}
      </Filters>
      {userId ? <PersonDocs key={userId} userId={userId} period={period} status={status} />
        : <Empty icon={UserRound} title="Choose an employee" text="Pick a department or sub department to narrow the list, then choose the employee. Their documents show here." />}
    </section>
  );
}

function PersonDocs({ userId, period, status }: { userId: number; period: Period; status: string }) {
  const l = useLoad<PersonPage>(`${BASE}/documents/employee/${userId}`);
  const [tab, setTab] = useState<"docs" | "reqs">("docs");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<"upload" | "request" | null>(null);
  const [approving, setApproving] = useState<Doc | null>(null);
  const [approvingReply, setApprovingReply] = useState<Doc | null>(null);
  const [del, setDel] = useState<Doc | null>(null);
  const [back, setBack] = useState<{ doc: Doc; reply: boolean } | null>(null);
  const [cats, setCats] = useState<Cat[] | null>(null);
  const d = l.d;
  if (l.loading && !d) return <div className="flex justify-center py-12"><Spinner /></div>;
  if (!d) return <p className="text-sm text-rose-600">{l.error}</p>;
  const categories = cats ?? d.categories;
  const reload = l.load;
  const docs = d.rows.filter((x) => inPeriod(x.uploadedAt, period) && (
    status === ALL || (status === "VERIFY" && waitsForHr(x)) || (status === "APPROVED" && x.status === "VERIFIED") || (status === "DRAFT" && !seenByEmployee(x)) || (status === "ACK" && x.ackRequired && !x.acknowledgedAt)));
  // Requests tab: only what is still in progress. A request waiting for upload, or uploaded and waiting for approval.
  // Approved, sent-back-and-replaced or cancelled requests leave the tab (the document itself is in Documents).
  const docOf = new Map(d.rows.map((x) => [x.id, x]));
  const awaiting = (r: Req) => r.status === "FULFILLED" && r.documentId != null && docOf.get(r.documentId)?.status === "SUBMITTED";
  const reqs = d.requests.filter((r) => (r.status === "OPEN" || awaiting(r)) && inPeriod(r.requestedAt, period));
  const openReqs = d.requests.filter((r) => r.status === "OPEN").length;
  const toVerify = d.rows.filter(waitsForHr).length;
  const pages = Math.max(1, Math.ceil(docs.length / PAGE));
  const cur = Math.min(page, pages);
  const cancel = (r: Req) => { if (window.confirm(`Cancel the request for ${r.title}?`)) axios.delete(`${BASE}/documents/requests/${r.id}`).then(() => { ok("Request cancelled", `${d.person.name} was told.`); reload(); }).catch(fail("Could not cancel")); };
  const buttons = (
    <>
      <Button variant="bordered" startContent={<Inbox size={15} />} data-testid="request-doc" onPress={() => setForm("request")}>Request document</Button>
      <Button color="primary" startContent={<Upload size={15} />} data-testid="upload-doc" onPress={() => setForm("upload")}>Upload document</Button>
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4 border border-ink-200 bg-white p-4 dark:border-white/10 dark:bg-ink-900" data-testid="person-card">
        <Avatar name={d.person.name} size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold text-ink-900 dark:text-white">{d.person.name}{d.person.employeeId && <span className="ml-2 text-sm font-medium text-ink-400">[{d.person.employeeId}]</span>}</p>
          <p className="truncate text-sm text-ink-500">{[d.person.designation, d.person.department, d.person.joinedOn && `joined ${day(d.person.joinedOn)}`].filter(Boolean).join(" · ") || "—"}</p>
        </div>
        <div className="flex flex-wrap gap-2">{toVerify > 0 && <Pill tone="sky">{toVerify} to verify</Pill>}{openReqs > 0 && <Pill tone="amber">{openReqs} open {openReqs === 1 ? "request" : "requests"}</Pill>}</div>
        {d.rows.length > 0 && <div className="flex flex-wrap gap-2">{buttons}</div>}
      </div>

      {d.rows.length === 0 && d.requests.length === 0 ? (
        <div className="flex flex-col items-center gap-3 border border-dashed border-ink-300 bg-white px-6 py-12 text-center dark:border-white/15 dark:bg-ink-900" data-testid="no-docs">
          <FileStack size={30} className="text-ink-300" />
          <p className="text-base font-bold text-ink-900 dark:text-white">No documents uploaded for this employee</p>
          <p className="max-w-md text-sm text-ink-500">Ask {d.person.name} for a document, or upload one for them.</p>
          <div className="flex flex-wrap justify-center gap-2">{buttons}</div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" className="flex gap-1.5">
              {([["docs", `Documents (${docs.length})`], ["reqs", `Requests (${reqs.length})`]] as const).map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`border px-3.5 py-1.5 text-sm font-semibold ${tab === k ? "border-brand-500 bg-brand-500 text-white" : "border-ink-200 bg-white text-ink-600 hover:border-ink-400 dark:border-white/10 dark:bg-transparent dark:text-ink-300"}`}>{label}</button>
              ))}
            </div>
            {d.rows.length === 0 && <div className="flex gap-2">{buttons}</div>}
          </div>
          {tab === "docs" ? (docs.length ? (
            <>
              <Table fixed minW="min-w-[1010px] min-[1680px]:min-w-[1360px]" testId="employee-table" head={<><TH w="w-[180px] min-[1680px]:w-[220px]">Document</TH><TH>Files</TH><TH w="w-[125px] min-[1680px]:w-[140px]">Uploaded</TH><TH w="w-[170px] min-[1680px]:w-[200px]">Status</TH><TH w="w-[150px] min-[1680px]:w-[160px]">Acknowledgement</TH><TH right w="w-[230px] min-[1680px]:w-[400px]">Actions</TH></>}>
                {docs.slice((cur - 1) * PAGE, cur * PAGE).map((x) => {
                  // the employee's signed copy: once the HR Team approves it, it replaces the original (only the approved
                  // copy shows, with its own upload time); while it waits for approval it is its own line under the original
                  const approved = SIGNED_COPY && x.reply?.file && x.reply.status === "VERIFIED" ? x.reply : null;
                  const signed = SIGNED_COPY && x.reply?.file && x.reply.status === "SUBMITTED" ? x.reply : null;
                  const span = signed ? 2 : undefined;
                  const bg = waitsForHr(x) ? "bg-sky-50/50 dark:bg-sky-500/5" : "";
                  return (<Fragment key={x.id}>
                  <tr data-doc={x.id} className={bg}>
                    <TD rowSpan={span}><DocName x={x} /></TD>
                    {approved ? <>
                      <TD><p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400" data-signed-approved={x.id}>Signed copy · approved</p><FilesCell files={[approved.file!]} title={`Signed copy · ${x.title}`} /></TD>
                      <TD><Stamp at={approved.at} sub="by employee" /></TD>
                    </> : <>
                      <TD><FilesCell files={x.files} title={x.title} /></TD>
                      <TD><Stamp at={x.uploadedAt} sub={x.byEmployee ? "by employee" : "HR Team"} /></TD>
                    </>}
                    <TD rowSpan={span}><div className="flex flex-col items-start gap-1"><DocStatus x={x} /><PortalStatus x={x} /><ReplyStatus x={x} hr />{x.verifiedAt && x.byEmployee && x.status === "VERIFIED" && <span className="text-[11px] text-ink-500">Approved {day(x.verifiedAt.slice(0, 10))}</span>}</div></TD>
                    <TD rowSpan={span}><AckStatus x={x} /></TD>
                    <TD rowSpan={span} right>
                      <Acts>
                        {x.byEmployee && x.status === "SUBMITTED" && <>
                          <Act label="Approve" icon={CheckCircle2} kind="good" text="Approve" testId="approve" onPress={() => setApproving(x)} />
                          <Act label="Send back" icon={Undo2} kind="warn" text="Send back" testId="sendback" onPress={() => setBack({ doc: x, reply: false })} />
                        </>}
                        {SIGNED_COPY && x.reply?.status === "SUBMITTED" && <>
                          <Act label="Approve signed copy" icon={CheckCircle2} kind="good" text="Approve" testId="approve-reply" onPress={() => setApprovingReply(x)} />
                          <Act label="Send back signed copy" icon={Undo2} kind="warn" text="Send back" testId="sendback-reply" onPress={() => setBack({ doc: x, reply: true })} />
                        </>}
                        {/* one switch: publish to the employee or take it off again; nothing while an approval is pending */}
                        {!(x.status === "SUBMITTED" || (SIGNED_COPY && x.reply?.status === "SUBMITTED")) && (seenByEmployee(x)
                          ? <Act label="Unpublish: hide from employee" icon={EyeOff} kind="warn" text="Unpublish" testId="unpublish" onPress={() => { if (window.confirm(`Hide ${x.title} from ${d.person.name}'s My Documents?`)) void unpublish(x, reload); }} />
                          : <Act label="Publish to employee" icon={Send} kind="view" text="Publish" testId="publish" onPress={() => void (x.published ? publishReply(x, reload) : publish(x, reload))} />)}
                        <Act label={`Delete ${x.title}`} icon={Trash2} kind="danger" text="Delete" testId="delete" onPress={() => setDel(x)} />
                      </Acts>
                    </TD>
                  </tr>
                  {signed && (
                    <tr data-reply={x.id} className={bg}>
                      <TD><p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-500">Signed copy</p><FilesCell files={[signed.file!]} title={`Signed copy · ${x.title}`} /></TD>
                      <TD><Stamp at={signed.at} sub="by employee" /></TD>
                    </tr>
                  )}
                  </Fragment>);
                })}
              </Table>
              <Pager page={cur} pages={pages} onPage={setPage} />
            </>
          ) : <Empty icon={FileStack} title={d.rows.length ? "Nothing matches" : "No documents uploaded for this employee"} text={d.rows.length ? "Change the year, quarter, dates or status." : "Upload one, or see the requests."} />)
          : (reqs.length ? (
            <Table testId="request-table" head={<><TH>Requested document</TH><TH>Requested on</TH><TH>Needed by</TH><TH>On upload</TH><TH>Status</TH><TH right>Actions</TH></>}>
              {reqs.map((r) => (
                <tr key={r.id} className={r.status === "OPEN" ? "bg-amber-50/50 dark:bg-amber-500/5" : ""}>
                  <TD><p className="font-semibold text-ink-900 dark:text-white">{r.title}</p><p className="mt-0.5 text-xs font-medium text-brand-600">{r.categoryLabel}</p>{r.note && <p className="mt-1 max-w-xs text-xs text-ink-500">{r.note}</p>}</TD>
                  <TD><Stamp at={r.requestedAt} sub="HR Team" /></TD>
                  <TD>{r.dueDate ? day(r.dueDate) : <span className="text-ink-400">—</span>}</TD>
                  <TD>{r.publish ? <Pill tone="emerald">Publish to employee</Pill> : <Pill tone="amber">HR Team only</Pill>}</TD>
                  <TD>{awaiting(r) ? <Pill tone="amber" icon={Clock}>Uploaded · approval pending</Pill> : <ReqStatus x={r} />}</TD>
                  <TD right>
                    {r.status === "OPEN" && <Acts><Act label="Cancel request" icon={X} kind="danger" text="Cancel request" testId="cancel" onPress={() => cancel(r)} /></Acts>}
                    {awaiting(r) && <Acts>
                      <Act label="Approve" icon={CheckCircle2} kind="good" text="Approve" testId="req-approve" onPress={() => setApproving(docOf.get(r.documentId!)!)} />
                      <Act label="Send back" icon={Undo2} kind="warn" text="Send back" testId="req-sendback" onPress={() => setBack({ doc: docOf.get(r.documentId!)!, reply: false })} />
                    </Acts>}
                  </TD>
                </tr>
              ))}
            </Table>
          ) : <Empty icon={Inbox} title="No open requests" text={`Nothing is waiting from ${d.person.name}${periodSet(period) ? " in this period" : ""}. Approved uploads are in Documents.`} />)}
        </>
      )}

      {form === "upload" && <UploadForEmployee person={d.person} categories={categories} onCats={setCats} onClose={() => setForm(null)} onSaved={() => { reload(); setTab("docs"); }} />}
      {form === "request" && <RequestForm person={d.person} categories={categories} onClose={() => setForm(null)} onSaved={() => { reload(); setTab("reqs"); }} />}
      {del && <DeleteForm doc={del} onClose={() => setDel(null)} onDelete={(why) => remove(del, why, reload)} />}
      {approvingReply && <ApproveForm signed doc={approvingReply} onClose={() => setApprovingReply(null)} onApprove={(pub) => verifyReply(approvingReply, true, "", reload, pub)} />}
      {approving && <ApproveForm doc={approving} onClose={() => setApproving(null)} onApprove={(pub) => approve(approving, pub, reload)} />}
      {back && <SendBackForm doc={back.doc} reply={back.reply} onClose={() => setBack(null)} onSend={(why) => (back.reply ? verifyReply(back.doc, false, why, reload) : sendBack(back.doc, why, reload))} />}
    </div>
  );
}
