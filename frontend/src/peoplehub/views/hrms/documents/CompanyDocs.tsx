/**
 * HRMS → Document Centre → Company Documents (access id hub_hrms_documents_company). One table: every company document
 * with its files, when it was uploaded (date and time) and acknowledgement. Everyone views and downloads; whoever manages
 * the page (Super Admin by default) adds and deletes, and sees who acknowledged and who has not.
 */
import { useMemo, useState } from "react";
import { Building2, Plus, Search, ShieldCheck, Trash2, Users } from "lucide-react";
import { Button, Card, Input, Select, SelectItem, Spinner } from "@/components/ui";
import { BASE, Empty, Header, day, useLoad } from "../common";
import { ALL, PAGE, remove, type CompanyPage, type Doc } from "./types";
import { AckStatus, Act, Acts, DocName, FilesCell, Filters, Pager, Pill, Stamp, TD, TH, Table } from "./parts";
import { AckListModal, AddCompanyDocs, DeleteForm } from "./forms";
import { NO_PERIOD, PeriodFields, inPeriod, periodSet, yearsOf, type Period } from "./period";

const ACK_FILTER = [[ALL, "Any acknowledgement"], ["REQ", "Acknowledgement required"], ["PENDING", "Pending"], ["DONE", "Acknowledged"], ["NONE", "Not needed"]] as const;

export default function CompanyDocs() {
  const l = useLoad<CompanyPage>(`${BASE}/documents/company`);
  const [q, setQ] = useState("");
  const [type, setType] = useState(ALL);
  const [ack, setAck] = useState(ALL);
  const [period, setPeriod] = useState<Period>(NO_PERIOD);
  const [page, setPage] = useState(1);
  const [add, setAdd] = useState(false);
  const [list, setList] = useState<Doc | null>(null);
  const [del, setDel] = useState<Doc | null>(null);
  const rows = l.d?.rows ?? [];
  const manage = !!l.d?.manage;
  const years = useMemo(() => yearsOf(rows.map((x) => x.uploadedAt)), [rows]);
  const shown = rows.filter((x) => {
    if (q.trim() && !`${x.title} ${x.categoryLabel} ${x.files.map((f) => f.name).join(" ")}`.toLowerCase().includes(q.trim().toLowerCase())) return false;
    if (type !== ALL && x.category !== type) return false;
    if (ack === "REQ" && !x.ackRequired) return false;
    if (ack === "NONE" && x.ackRequired) return false;
    if (ack === "PENDING" && !(x.ackRequired && (manage ? (x.ackCount ?? 0) < (x.ackTotal ?? 0) : !x.acknowledgedAt))) return false;
    if (ack === "DONE" && !(x.ackRequired && (manage ? (x.ackCount ?? 0) >= (x.ackTotal ?? 0) : !!x.acknowledgedAt))) return false;
    return inPeriod(x.uploadedAt, period);
  });
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const cur = Math.min(page, pages);
  const pending = manage ? 0 : rows.filter((x) => x.ackRequired && !x.acknowledgedAt).length;
  const filtered = !!q.trim() || type !== ALL || ack !== ALL || periodSet(period);
  const reset = () => { setQ(""); setType(ALL); setAck(ALL); setPeriod(NO_PERIOD); setPage(1); };
  const at = <T,>(f: (v: T) => void) => (v: T) => { f(v); setPage(1); };

  if (l.loading && !l.d) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!l.d) return <Card className="p-10 text-center text-sm text-rose-600">{l.error}</Card>;
  return (
    <section className="flex flex-col gap-4">
      <Header eyebrow="Document Centre" title="Company Documents" sub="Policies, the handbook, holiday calendars and forms for everyone.">
        {manage && <Button color="primary" startContent={<Plus size={15} />} onPress={() => setAdd(true)}>Add documents</Button>}
      </Header>
      {pending > 0 && (
        <p role="status" className="flex items-center gap-2 border-l-4 border-amber-400 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <ShieldCheck size={16} className="shrink-0" />{pending} {pending === 1 ? "document needs" : "documents need"} your acknowledgement. You are asked when you sign in.
        </p>
      )}
      <Filters shown={shown.length} total={rows.length} onReset={filtered ? reset : undefined}>
        <Input aria-label="Search" label="Search" size="sm" placeholder="Name or file" value={q} onValueChange={at(setQ)} isClearable onClear={() => setQ("")} startContent={<Search size={14} className="text-ink-400" />} />
        <Select aria-label="Type" label="Type" size="sm" selectedKeys={[type]} onSelectionChange={(k) => at(setType)(String([...k][0] ?? ALL))}>
          {[<SelectItem key={ALL}>All types</SelectItem>, ...l.d.categories.map((c) => <SelectItem key={c}>{c}</SelectItem>)]}
        </Select>
        <Select aria-label="Acknowledgement" label="Acknowledgement" size="sm" selectedKeys={[ack]} onSelectionChange={(k) => at(setAck)(String([...k][0] ?? ALL))}>
          {ACK_FILTER.map(([k, v]) => <SelectItem key={k}>{v}</SelectItem>)}
        </Select>
        <PeriodFields value={period} onChange={at(setPeriod)} years={years} />
      </Filters>
      {shown.length ? (
        <>
          <Table testId="company-table" head={<><TH>Document</TH><TH>Files</TH><TH>Uploaded on</TH><TH>Acknowledgement</TH>{manage && <TH right>Actions</TH>}</>}>
            {shown.slice((cur - 1) * PAGE, cur * PAGE).map((x) => (
              <tr key={x.id} data-doc={x.id} className="hover:bg-ink-50/60 dark:hover:bg-white/[.02]">
                <TD><DocName x={x} company /></TD>
                <TD><FilesCell files={x.files} title={x.title} /></TD>
                <TD><Stamp at={x.uploadedAt} sub="HR Team" /></TD>
                <TD>{manage ? <AckSummary x={x} onList={() => setList(x)} /> : <AckStatus x={x} />}</TD>
                {manage && <TD right><Acts><Act label={`Delete ${x.title}`} icon={Trash2} kind="danger" text="Delete" testId="delete" onPress={() => setDel(x)} /></Acts></TD>}
              </tr>
            ))}
          </Table>
          <Pager page={cur} pages={pages} onPage={setPage} />
        </>
      ) : filtered ? <Empty icon={Search} title="Nothing matches" text="Change or clear the filters." />
        : <Empty icon={Building2} title="No company documents yet" text={manage ? "Add policies and the handbook here." : "The HR Team adds policies and the handbook here."} />}
      {add && <AddCompanyDocs onClose={() => setAdd(false)} types={l.d.categories} onDone={() => { setAdd(false); l.load(); }} />}
      {list && <AckListModal doc={list} onClose={() => setList(null)} />}
      {del && <DeleteForm doc={del} onClose={() => setDel(null)} onDelete={(why) => remove(del, why, l.load)} />}
    </section>
  );
}

/** For the managers: x of y acknowledged, the deadline, and the list of who has and has not */
function AckSummary({ x, onList }: { x: Doc; onList: () => void }) {
  if (!x.ackRequired) return <span className="text-xs text-ink-400">Not needed</span>;
  const done = x.ackCount ?? 0, total = x.ackTotal ?? 0;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const late = !!x.ackDeadline && x.ackDeadline < new Date().toISOString().slice(0, 10) && done < total;
  return (
    <div className="flex min-w-[170px] flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-xs"><span className="font-semibold text-ink-900 dark:text-white">{done} of {total} acknowledged</span><span className="text-ink-500">{pct}%</span></div>
      <div className="h-1.5 bg-ink-100 dark:bg-white/10"><div className={`h-full ${done >= total ? "bg-emerald-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} /></div>
      <div className="flex items-center gap-2">
        {x.ackDeadline ? <Pill tone={late ? "rose" : "ink"}>{late ? "Overdue" : "By"} {day(x.ackDeadline)}</Pill> : <span className="text-[11px] text-ink-500">No deadline</span>}
        <button type="button" data-testid="ack-list" onClick={onList} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"><Users size={13} />Who acknowledged</button>
      </div>
    </div>
  );
}
