/**
 * HRMS → Document Centre → My Documents (access id hub_hrms_documents_mine). What the HR Team asked for comes first,
 * highlighted, with Upload (several files at once); then two tabs: Documents (from the HR Team and my uploads, with
 * filters and upload time) and Requests (only what is still to upload; answered ones leave the tab).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { BadgeCheck, BellRing, Clock, FolderOpen, Inbox, Search, Send, ShieldCheck, Upload } from "lucide-react";
import { Button, Card, Input, Select, SelectItem, Spinner } from "@/components/ui";
import { BASE, Empty, Header, day, useLoad } from "../common";
import { ALL, PAGE, type Doc, type PersonPage, type Req } from "./types";
import { AckStatus, Act, Acts, LogButton, DocName, FilesCell, Filters, Pager, Pill, ReplyStatus, ReqStatus, Stamp, TD, TH, Table } from "./parts";
import { ReplyForm, UploadForRequest } from "./forms";
import { DocLogModal } from "./DocLog";
import { NO_PERIOD, PeriodFields, inPeriod, periodSet, yearsOf, type Period } from "./period";

const FROM = [[ALL, "Everything"], ["HR", "From the HR Team"], ["ME", "My uploads"]] as const;

export default function MyDocs() {
  const l = useLoad<PersonPage>(`${BASE}/documents/mine`);
  const loc = useLocation();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(ALL);
  const [from, setFrom] = useState(ALL);
  const [period, setPeriod] = useState<Period>(NO_PERIOD);
  const [page, setPage] = useState(1);
  const [answer, setAnswer] = useState<Req | null>(null);
  const [reply, setReply] = useState<Doc | null>(null);
  const [log, setLog] = useState<Doc | null>(null);
  const [tab, setTab] = useState<"docs" | "reqs">("docs");
  // a notification's View link reloads the page even when it is open; so does an acknowledgement at sign-in
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } l.load(); }, [loc.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const on = () => l.load(); window.addEventListener("doc-acknowledged", on); return () => window.removeEventListener("doc-acknowledged", on); }, [l.load]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = l.d?.rows ?? [];
  const years = useMemo(() => yearsOf(rows.map((x) => x.uploadedAt)), [rows]);
  if (l.loading && !l.d) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!l.d) return <Card className="p-10 text-center text-sm text-rose-600">{l.error}</Card>;
  const d = l.d;
  const cats = [...new Map(rows.map((x) => [x.category, x.categoryLabel])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  // only what is still to upload, newest first; an answered or cancelled request leaves the list
  const open = d.requests.filter((r) => r.status === "OPEN").sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  const pendingAck = rows.filter((x) => x.ackRequired && !x.acknowledgedAt).length;
  const shown = rows.filter((x) =>
    (!q.trim() || `${x.title} ${x.categoryLabel} ${x.files.map((f) => f.name).join(" ")}`.toLowerCase().includes(q.trim().toLowerCase()))
    && (cat === ALL || x.category === cat) && (from === ALL || (from === "ME") === x.byEmployee) && inPeriod(x.uploadedAt, period));
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const cur = Math.min(page, pages);
  const filtered = !!q.trim() || cat !== ALL || from !== ALL || periodSet(period);
  const at = <T,>(f: (v: T) => void) => (v: T) => { f(v); setPage(1); };
  const signedOf = (x: Doc) => (x.reply && x.reply.status !== "REJECTED" ? x.reply.file : null);
  const canReply = (x: Doc) => !x.byEmployee && !!x.signedCopyRequired && (!x.reply || x.reply.status === "REJECTED");

  return (
    <section className="flex flex-col gap-4">
      <Header eyebrow="Document Centre" title="My Documents" sub="What the HR Team sent you, what you uploaded, and what is asked from you." />

      {open.length > 0 && (
        <div className="border-2 border-amber-400 bg-amber-50/70 dark:bg-amber-500/10" data-testid="open-requests">
          <div className="flex items-center gap-2 border-b border-amber-300 px-4 py-2.5 text-sm font-bold text-amber-900 dark:border-amber-500/30 dark:text-amber-200">
            <BellRing size={16} className="animate-pulse" />The HR Team needs {open.length} {open.length === 1 ? "document" : "documents"} from you
          </div>
          <table className="border-collapse [&_td]:border-t [&_td]:border-amber-300 [&_td+td]:border-l w-full text-sm">
            <tbody className="divide-y divide-amber-200 dark:divide-amber-500/20">
              {open.map((r) => (
                <tr key={r.id} data-request={r.id}>
                  <td className="px-4 py-3"><p className="font-semibold text-ink-900 dark:text-white">{r.title}</p><p className="text-xs text-ink-600 dark:text-ink-300">{r.categoryLabel}{r.note ? ` · ${r.note}` : ""}</p></td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-600 dark:text-ink-300">Asked {day(r.requestedAt.slice(0, 10))}</td>
                  <td className="whitespace-nowrap px-4 py-3">{r.dueDate ? <Pill tone={r.overdue ? "rose" : "amber"}>{r.overdue ? "Overdue · was due" : "Due"} {day(r.dueDate)}</Pill> : <span className="text-xs text-ink-500">No due date</span>}</td>
                  <td className="px-4 py-3 text-right"><Button size="sm" color="primary" startContent={<Upload size={14} />} data-testid="upload-request" onPress={() => setAnswer(r)}>Upload</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pendingAck > 0 && (
        <p role="status" className="flex items-center gap-2 border-l-4 border-amber-400 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <ShieldCheck size={16} className="shrink-0" />{pendingAck} {pendingAck === 1 ? "document needs" : "documents need"} your acknowledgement. You are asked when you sign in.
        </p>
      )}

      <div role="tablist" className="flex gap-1.5" data-testid="my-tabs">
        {([["docs", `Documents (${rows.length})`], ["reqs", `Requests (${open.length})`]] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} data-testid={`tab-${k}`} onClick={() => setTab(k)}
            className={`border px-3.5 py-1.5 text-sm font-semibold ${tab === k ? "border-brand-500 bg-brand-500 text-white" : "border-ink-200 bg-white text-ink-600 hover:border-ink-400 dark:border-white/10 dark:bg-transparent dark:text-ink-300"}`}>{label}</button>
        ))}
      </div>

      {tab === "docs" && <>
      <Filters shown={shown.length} total={rows.length} onReset={filtered ? () => { setQ(""); setCat(ALL); setFrom(ALL); setPeriod(NO_PERIOD); setPage(1); } : undefined}>
        <Input aria-label="Search" label="Search" size="sm" placeholder="Name or file" value={q} onValueChange={at(setQ)} isClearable onClear={() => setQ("")} startContent={<Search size={14} className="text-ink-400" />} />
        <Select aria-label="Category" label="Category" size="sm" selectedKeys={[cat]} onSelectionChange={(k) => at(setCat)(String([...k][0] ?? ALL))}>
          {[<SelectItem key={ALL}>All categories</SelectItem>, ...cats.map(([k, v]) => <SelectItem key={k}>{v}</SelectItem>)]}
        </Select>
        <Select aria-label="From" label="From" size="sm" selectedKeys={[from]} onSelectionChange={(k) => at(setFrom)(String([...k][0] ?? ALL))}>
          {FROM.map(([k, v]) => <SelectItem key={k}>{v}</SelectItem>)}
        </Select>
        <PeriodFields value={period} onChange={at(setPeriod)} years={years} />
      </Filters>

      {shown.length ? (
        <>
          <Table fixed minW="min-w-[1040px] min-[1680px]:min-w-[1260px]" testId="my-table" head={<><TH w="w-[190px] min-[1680px]:w-[230px]">Document</TH><TH>Files</TH><TH w="w-[130px] min-[1680px]:w-[150px]">Uploaded on</TH><TH w="w-[170px] min-[1680px]:w-[190px]">Status</TH><TH w="w-[150px] min-[1680px]:w-[160px]">Acknowledgement</TH><TH right w="w-[230px] min-[1680px]:w-[270px]">Actions</TH></>}>
            {shown.slice((cur - 1) * PAGE, cur * PAGE).map((x) => (
              <tr key={x.id} data-doc={x.id} className="hover:bg-ink-50/60 dark:hover:bg-white/[.02]">
                <TD><DocName x={x} mine /></TD>
                {/* once I sent a signed copy, only that copy is shown (the HR Team's original comes back if it is sent back) */}
                {signedOf(x) ? <>
                  <TD><p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-500">Your signed copy</p><FilesCell files={[signedOf(x)!]} title={`Signed copy · ${x.title}`} /></TD>
                  <TD><Stamp at={x.reply!.at} sub="by you" /></TD>
                  <TD>{x.reply!.status === "VERIFIED" ? <Pill tone="emerald" icon={BadgeCheck}>Approved</Pill> : <Pill tone="amber" icon={Clock}>Approval pending</Pill>}</TD>
                </> : <>
                  <TD><FilesCell files={x.files} title={x.title} /></TD>
                  <TD><Stamp at={x.uploadedAt} sub={x.byEmployee ? "by you" : "HR Team"} /></TD>
                  <TD><div className="flex flex-col items-start gap-1">{x.byEmployee ? (x.status === "VERIFIED" ? <Pill tone="emerald" icon={BadgeCheck}>Approved</Pill> : <Pill tone="amber" icon={Clock}>Approval pending</Pill>) : <Pill tone="brand" icon={Upload}>From HR Team</Pill>}<ReplyStatus x={x} /></div></TD>
                </>}
                <TD><AckStatus x={x} /></TD>
                <TD right><Acts>{canReply(x) && <Act label={x.reply ? "Send the signed copy again" : "Send the signed copy"} icon={Send} text={x.reply ? "Send again" : "Send signed copy"} testId="reply" onPress={() => setReply(x)} />}<LogButton onPress={() => setLog(x)} /></Acts></TD>
              </tr>
            ))}
          </Table>
          <Pager page={cur} pages={pages} onPage={setPage} />
        </>
      ) : filtered ? <Empty icon={Search} title="Nothing matches" text="Change or clear the filters." />
        : <Empty icon={FolderOpen} title="No documents yet" text="Documents the HR Team sends you, and what you upload, show here." />}
      </>}

      {tab === "reqs" && (open.length ? (
          <Table testId="my-requests" head={<><TH>Requested document</TH><TH>Requested on</TH><TH>Needed by</TH><TH>Status</TH><TH right>Actions</TH></>}>
            {open.map((r) => (
              <tr key={r.id} className={r.status === "OPEN" ? "bg-amber-50/60 dark:bg-amber-500/5" : ""}>
                <TD><p className="font-semibold text-ink-900 dark:text-white">{r.title}</p><p className="mt-0.5 text-xs font-medium text-brand-600">{r.categoryLabel}</p>{r.note && <p className="mt-1 max-w-sm text-xs text-ink-500">{r.note}</p>}</TD>
                <TD><Stamp at={r.requestedAt} sub="HR Team" /></TD>
                <TD>{r.dueDate ? day(r.dueDate) : <span className="text-ink-400">—</span>}</TD>
                <TD><ReqStatus x={r} /></TD>
                <TD right>{r.status === "OPEN" && <Acts><Act label={`Upload ${r.title}`} icon={Upload} kind="view" text="Upload" onPress={() => setAnswer(r)} /></Acts>}</TD>
              </tr>
            ))}
          </Table>
      ) : <Empty icon={Inbox} title="Nothing to upload" text="Everything the HR Team asked for is uploaded. New requests show here." />)}
      {answer && <UploadForRequest request={answer} onClose={() => setAnswer(null)} onSaved={l.load} />}
      {log && <DocLogModal doc={log} onClose={() => setLog(null)} />}
      {reply && <ReplyForm doc={reply} onClose={() => setReply(null)} onSaved={l.load} />}
    </section>
  );
}
