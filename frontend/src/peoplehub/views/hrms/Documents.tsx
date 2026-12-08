/**
 * People Hub → HRMS → Document Centre, laid out like a file explorer: three modules on top, then folders you open,
 * a path to go back up, search, and the files as cards (or rows for HR's long lists).
 *   Company Documents  folders by type (policies, handbook…). HR adds them; one that needs acknowledgement stops each
 *                      employee at sign-in (DocAckGate) until they acknowledge it.
 *   Employee Documents HR only. "Needs attention" folders (to verify, not published, waiting for acknowledgement,
 *                      open requests), then a folder per category and a folder per employee. Upload / request from here.
 *   My Documents       what HR asked me for (upload it there), then folders of what HR sent me and what I uploaded.
 * Forms are in documents/forms.tsx, the pieces in documents/parts.tsx.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import axios from "axios";
import { useLocation, useSearchParams } from "react-router-dom";
import { Building2, CheckCircle2, Clock, FileStack, FolderOpen, Inbox, Plus, Search, Send, ShieldCheck, Upload, UserRound, Users, type LucideIcon } from "lucide-react";
import { Button, Card, Input, Pagination, Select, SelectItem, Spinner } from "@/components/ui";
import { BASE, Empty, Header, day, fail, ok, useLoad } from "./common";
import { ALL, PAGE, publish, remove, verify, verifyReply, waitsForHr, type Audience, type Cat, type Doc, type Page, type Req } from "./documents/types";
import { AddCompanyDocs, EmployeeDocForm, ReplyForm, RequestForm, SendBackForm } from "./documents/forms";
import { Crumbs, DocRow, DocTile, FolderGrid, FolderTile, ListBox, Pill, ReqRow, SectionTitle, TileGrid } from "./documents/parts";

type Module = "company" | "employee" | "mine";

export default function DocumentsPage() {
  const mine = useLoad<Page>(`${BASE}/documents`);
  // ?tab=company|employee|mine (the bell's Open links here): opens that module, and reloads even when the page is already open
  const [params] = useSearchParams();
  const loc = useLocation();
  const [tab, setTab] = useState<Module>((params.get("tab") as Module) ?? "company");
  const reload = mine.load;
  const first = useRef(true);
  useEffect(() => {
    const want = params.get("tab") as Module | null;
    if (want) setTab(want);
    if (first.current) { first.current = false; return; }
    reload();
  }, [loc.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // acknowledged in the sign-in window: show it here at once
  useEffect(() => { const on = () => reload(); window.addEventListener("doc-acknowledged", on); return () => window.removeEventListener("doc-acknowledged", on); }, [reload]);
  const d = mine.d;
  if (mine.loading && !d) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!d) return <Card className="p-10 text-center text-sm text-rose-600">{mine.error}</Card>;
  const setCats = (categories: Cat[]) => mine.setD({ ...d, categories });
  const active: Module = tab === "employee" && !d.hr ? "mine" : tab;
  // ?folder=… (from a notification) opens that folder, e.g. s:verify for HR
  const start = params.get("folder") ?? "";

  const me = d.person.userId;
  const openReqs = d.requests.filter((x) => x.status === "OPEN").length;
  const modules: { key: Module; icon: LucideIcon; label: string; sub: string; alert?: number }[] = [
    { key: "company", icon: Building2, label: "Company Documents", sub: `Policies, handbook and forms · ${d.company.length} ${d.company.length === 1 ? "file" : "files"}` },
    ...(d.hr ? [{ key: "employee" as Module, icon: Users, label: "Employee Documents", sub: "Everyone's files, uploads to verify and requests" }] : []),
    { key: "mine", icon: FolderOpen, label: "My Documents", sub: openReqs ? `${openReqs} ${openReqs === 1 ? "document" : "documents"} requested from you` : `${d.documents.filter((x) => x.uploadedById !== me).length} from HR · ${d.documents.filter((x) => x.uploadedById === me).length} uploaded`, alert: openReqs },
  ];

  return (
    <section className="flex flex-col gap-5">
      <Header title="Document Centre" sub="Company policies, the documents HR shares with each employee, and your own documents, in folders." />
      <div role="tablist" aria-label="Document Centre" className={`grid gap-3 ${modules.length === 3 ? "md:grid-cols-3" : "sm:grid-cols-2"}`}>
        {modules.map((m) => {
          const on = active === m.key;
          return (
            <button key={m.key} role="tab" aria-selected={on} type="button" onClick={() => setTab(m.key)} data-module={m.key}
              className={`relative flex items-center gap-3 border p-4 text-left transition focus-ring ${on ? "border-brand-500 bg-brand-50/70 shadow-[inset_0_-3px_0_#ff6a1f] dark:bg-brand-500/10" : "border-ink-200 bg-white hover:border-ink-300 dark:border-white/10 dark:bg-ink-900"}`}>
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center ${on ? "bg-brand-500 text-white" : "bg-ink-100 text-ink-500 dark:bg-white/5 dark:text-ink-300"}`}><m.icon size={20} /></span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[15px] font-bold ${on ? "text-brand-700 dark:text-brand-300" : "text-ink-900 dark:text-white"}`}>{m.label}</span>
                <span className="block truncate text-xs text-ink-500">{m.sub}</span>
              </span>
              {!!m.alert && <span className="flex h-6 min-w-6 items-center justify-center bg-brand-500 px-1.5 text-xs font-bold text-white">{m.alert}</span>}
            </button>
          );
        })}
      </div>
      {active === "company" && <Company key="company" d={d} onChanged={reload} />}
      {active === "employee" && d.hr && <EmployeeDocs key={`employee:${start}`} start={start} d={d} onCats={setCats} />}
      {active === "mine" && <Mine key={`mine:${start}`} start={start} d={d} onChanged={reload} onCats={setCats} />}
    </section>
  );
}

// ── the explorer frame ──────────────────────────────────────────────────────────────────────────

function Explorer({ crumbs, q, onQ, placeholder, actions, children }: {
  crumbs: { label: string; onClick?: () => void }[]; q: string; onQ: (v: string) => void; placeholder: string; actions?: ReactNode; children: ReactNode;
}) {
  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 px-5 py-3.5 dark:border-white/5">
        <div className="min-w-0 flex-1"><Crumbs parts={crumbs} /></div>
        <Input aria-label="Search" size="sm" className="w-full sm:w-72" placeholder={placeholder} value={q} onValueChange={onQ} isClearable onClear={() => onQ("")} startContent={<Search size={14} className="text-ink-400" />} />
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="flex flex-col gap-6 p-5">{children}</div>
    </Card>
  );
}

const latest = (rows: Doc[]) => rows.reduce((a, x) => (x.uploadedAt > a ? x.uploadedAt : a), "");
const hit = (x: Doc, q: string) => `${x.title} ${x.categoryLabel} ${x.file.name} ${x.owner ?? ""} ${x.description}`.toLowerCase().includes(q.trim().toLowerCase());
const files = (n: number) => `${n} ${n === 1 ? "file" : "files"}`;
const sub = (rows: Doc[]) => (rows.length ? `${files(rows.length)} · updated ${day(latest(rows).slice(0, 10))}` : "Empty");

// ── Company Documents ───────────────────────────────────────────────────────────────────────────

function Company({ d, onChanged }: { d: Page; onChanged: () => void }) {
  const [folder, setFolder] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [add, setAdd] = useState(false);
  const cats = useMemo(() => [...new Set([...d.companyCategories, ...d.company.map((x) => x.category)])], [d]);
  const pending = d.hr ? [] : d.company.filter((x) => x.ackRequired && !x.acknowledgedAt);
  const tile = (x: Doc) => <DocTile key={x.id} x={x} hr={d.hr} onDelete={d.hr ? () => remove(x, onChanged) : undefined} />;
  const inFolder = folder ? d.company.filter((x) => x.category === folder) : [];
  const found = q.trim() ? (folder ? inFolder : d.company).filter((x) => hit(x, q)) : null;
  const root = () => { setFolder(null); setQ(""); };
  return (
    <Explorer crumbs={[{ label: "Company Documents", onClick: root }, ...(folder ? [{ label: folder }] : [])]} q={q} onQ={setQ}
      placeholder={folder ? `Search in ${folder}` : "Search company documents"}
      actions={d.hr && <Button color="primary" startContent={<Plus size={15} />} onPress={() => setAdd(true)}>Add documents</Button>}>
      {pending.length > 0 && (
        <p role="status" className="flex items-center gap-2 border-l-4 border-amber-400 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <ShieldCheck size={16} className="shrink-0" />{pending.length} {pending.length === 1 ? "document needs" : "documents need"} your acknowledgement. You are asked when you sign in.
        </p>
      )}
      {found ? (
        found.length ? <><SectionTitle>{files(found.length)} found</SectionTitle><TileGrid>{found.map(tile)}</TileGrid></> : <Empty icon={Search} title="Nothing found" text="Try another word." />
      ) : folder ? (
        inFolder.length ? <TileGrid>{inFolder.map(tile)}</TileGrid> : <Empty icon={FolderOpen} title="This folder is empty" text={d.hr ? "Add a document and choose this type." : "HR has not added anything here yet."} />
      ) : d.company.length || d.hr ? (
        <>
          <div>
            <SectionTitle>Folders</SectionTitle>
            <FolderGrid>{cats.map((c) => { const rows = d.company.filter((x) => x.category === c); return <FolderTile key={c} f={{ key: c, label: c, count: rows.length, sub: sub(rows), tone: rows.length ? "brand" : "ink", alert: pending.filter((x) => x.category === c).length }} onOpen={() => setFolder(c)} />; })}</FolderGrid>
          </div>
          {d.company.length > 0 && (
            <div>
              <SectionTitle>Recently added</SectionTitle>
              <TileGrid>{[...d.company].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)).slice(0, 3).map(tile)}</TileGrid>
            </div>
          )}
        </>
      ) : <Empty icon={Building2} title="No company documents yet" text="HR adds policies and the handbook here." />}
      {add && <AddCompanyDocs onClose={() => setAdd(false)} types={d.companyCategories} onDone={() => { setAdd(false); onChanged(); }} />}
    </Explorer>
  );
}

// ── Employee Documents (HR) ─────────────────────────────────────────────────────────────────────

const SMART: { key: string; label: string; icon: LucideIcon; tone: "sky" | "amber" | "rose"; test: (x: Doc) => boolean; empty: string }[] = [
  { key: "s:verify", label: "Waiting for verification", icon: CheckCircle2, tone: "sky", test: waitsForHr, empty: "Nothing to verify. Uploads and signed copies from employees land here." },
  { key: "s:draft", label: "Not published", icon: Send, tone: "amber", test: (x) => !x.published, empty: "Everything you uploaded is published." },
  { key: "s:ack", label: "Waiting for acknowledgement", icon: Clock, tone: "amber", test: (x) => x.ackRequired && x.published && !x.acknowledgedAt, empty: "Everyone has acknowledged what they had to." },
];

function EmployeeDocs({ d, onCats, start }: { d: Page; onCats: (c: Cat[]) => void; start?: string }) {
  const all = useLoad<Doc[]>(`${BASE}/documents/employees`);
  const reqs = useLoad<Req[]>(`${BASE}/documents/requests`);
  const aud = useLoad<Audience>(`${BASE}/documents/audience`);
  const [folder, setFolder] = useState<string | null>(start || null);
  const [q, setQ] = useState("");
  const [who, setWho] = useState("");
  const [allPeople, setAllPeople] = useState(false);
  const [dept, setDept] = useState(ALL);
  const [page, setPage] = useState(1);
  const [reqView, setReqView] = useState<"OPEN" | "ALL">("OPEN");
  const [form, setForm] = useState(false);
  const [ask, setAsk] = useState(false);
  const [back, setBack] = useState<{ doc: Doc; reply: boolean } | null>(null);
  const rows = all.d ?? [];
  const requests = reqs.d ?? [];
  const reload = () => { all.load(); reqs.load(); };
  const open = (k: string | null) => { setFolder(k); setQ(""); setDept(ALL); setPage(1); };

  const deptOf = useMemo(() => {
    const subToDep = new Map((aud.d?.subDepartments ?? []).map((s) => [s.id, s.departmentId]));
    return new Map((aud.d?.people ?? []).map((p) => [p.userId, p.subDepartmentId == null ? null : subToDep.get(p.subDepartmentId) ?? null]));
  }, [aud.d]);
  const depts = useMemo(() => [...(aud.d?.departments ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [aud.d]);
  const cats = useMemo(() => [...new Map(rows.map((x) => [x.category, x.categoryLabel])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [rows]);
  const people = useMemo(() => {
    const m = new Map<number, { id: number; name: string; dept: string; docs: Doc[] }>();
    for (const x of rows) if (x.userId != null) { const p = m.get(x.userId) ?? { id: x.userId, name: x.owner ?? "?", dept: x.department, docs: [] }; p.docs.push(x); m.set(x.userId, p); }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);

  const smart = SMART.find((s) => s.key === folder);
  const person = folder?.startsWith("p:") ? people.find((p) => String(p.id) === folder.slice(2)) : undefined;
  const catKey = folder?.startsWith("c:") ? folder.slice(2) : null;
  const label = smart?.label ?? person?.name ?? (catKey ? cats.find((c) => c[0] === catKey)?.[1] ?? catKey : folder === "requests" ? "Requests" : folder === "all" ? "All documents" : "");
  const base = smart ? rows.filter(smart.test) : person ? person.docs : catKey ? rows.filter((x) => x.category === catKey) : rows;
  const shown = base.filter((x) => (!q.trim() || hit(x, q)) && (dept === ALL || (x.userId != null && String(deptOf.get(x.userId) ?? "") === dept)));
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const cur = Math.min(page, pages);
  const openReqs = requests.filter((x) => x.status === "OPEN");

  const list = (docs: Doc[]) => (
    <>
      <ListBox>{docs.slice((cur - 1) * PAGE, cur * PAGE).map((x) => (
        <DocRow key={x.id} x={x} onPublish={() => void publish(x, reload)} onVerify={() => void verify(x, true, "", reload)} onSendBack={() => setBack({ doc: x, reply: false })} onDelete={() => remove(x, reload)}
          onApproveReply={() => void verifyReply(x, true, "", reload)} onSendBackReply={() => setBack({ doc: x, reply: true })} />
      ))}</ListBox>
      {pages > 1 && <div className="flex justify-center"><Pagination showControls page={cur} total={pages} onChange={setPage} variant="light" /></div>}
    </>
  );
  const cancel = (x: Req) => { if (window.confirm(`Cancel the request for ${x.title} from ${x.employee}?`)) axios.delete(`${BASE}/documents/requests/${x.id}`).then(() => { ok("Request cancelled"); reload(); }).catch(fail("Could not cancel")); };
  const whoShown = people.filter((p) => `${p.name} ${p.dept}`.toLowerCase().includes(who.trim().toLowerCase()));

  let body: ReactNode;
  if (all.loading && !all.d) body = <div className="flex justify-center py-10"><Spinner /></div>;
  else if (all.error) body = <p className="text-sm text-rose-600">{all.error}</p>;
  else if (folder === "requests") {
    const rs = (reqView === "OPEN" ? openReqs : requests).filter((x) => !q.trim() || `${x.title} ${x.employee} ${x.categoryLabel}`.toLowerCase().includes(q.trim().toLowerCase()));
    body = (
      <>
        <div className="flex gap-1.5">
          {([["OPEN", `Open (${openReqs.length})`], ["ALL", `All (${requests.length})`]] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setReqView(k)} className={`border px-3 py-1.5 text-xs font-semibold ${reqView === k ? "border-brand-500 bg-brand-500 text-white" : "border-ink-200 text-ink-600 hover:border-ink-400 dark:border-white/10 dark:text-ink-300"}`}>{l}</button>
          ))}
        </div>
        {rs.length ? <ListBox>{rs.map((x) => <ReqRow key={x.id} x={x} hr onCancel={() => cancel(x)} />)}</ListBox>
          : <Empty icon={Inbox} title={reqView === "OPEN" ? "No open requests" : "No requests yet"} text="Ask employees for a document: they are told, upload it, and you see it in Waiting for verification." />}
      </>
    );
  } else if (folder || q.trim()) {
    body = (
      <>
        {!person && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-500">{shown.length} of {base.length} {base.length === 1 ? "document" : "documents"}</p>
            <Select aria-label="Department" size="sm" className="w-full sm:w-72" selectedKeys={[dept]} onSelectionChange={(k) => { setDept(String([...k][0] ?? ALL)); setPage(1); }}>
              {[<SelectItem key={ALL}>All departments</SelectItem>, ...depts.map((x) => <SelectItem key={String(x.id)}>{x.name}</SelectItem>)]}
            </Select>
          </div>
        )}
        {person && <p className="text-sm text-ink-500">{person.dept || "—"} · {files(person.docs.length)}</p>}
        {shown.length ? list(shown) : <Empty icon={smart ? smart.icon : FolderOpen} title={q.trim() || dept !== ALL ? "Nothing matches" : "This folder is empty"} text={q.trim() || dept !== ALL ? "Change the search or the department." : smart?.empty} />}
      </>
    );
  } else {
    body = (
      <>
        <div>
          <SectionTitle>Needs attention</SectionTitle>
          <FolderGrid>
            {SMART.map((s) => { const n = rows.filter(s.test).length; return <FolderTile key={s.key} f={{ key: s.key, label: s.label, count: n, icon: s.icon, tone: n ? s.tone : "ink", alert: n, sub: n ? files(n) : "All clear" }} onOpen={() => open(s.key)} />; })}
            <FolderTile f={{ key: "requests", label: "Requests", count: requests.length, icon: Inbox, tone: openReqs.length ? "rose" : "ink", alert: openReqs.length, sub: `${openReqs.length} open · ${requests.length} in all` }} onOpen={() => open("requests")} />
          </FolderGrid>
        </div>
        <div>
          <SectionTitle right={<button type="button" onClick={() => open("all")} className="text-xs font-semibold text-brand-600 hover:underline">All {rows.length} documents</button>}>By category</SectionTitle>
          {cats.length ? <FolderGrid>{cats.map(([k, l]) => { const r = rows.filter((x) => x.category === k); return <FolderTile key={k} f={{ key: `c:${k}`, label: l, count: r.length, sub: sub(r), icon: FileStack }} onOpen={() => open(`c:${k}`)} />; })}</FolderGrid>
            : <Empty icon={Users} title="No employee documents yet" text="Upload pay slips, letters and other documents for your employees." />}
        </div>
        {people.length > 0 && (
          <div>
            <SectionTitle right={<Input aria-label="Find an employee" size="sm" className="w-full sm:w-60" placeholder="Find an employee" value={who} onValueChange={setWho} isClearable onClear={() => setWho("")} startContent={<UserRound size={14} className="text-ink-400" />} />}>By employee ({people.length})</SectionTitle>
            {whoShown.length ? (
              <FolderGrid>{(allPeople || who.trim() ? whoShown : whoShown.slice(0, 9)).map((p) => {
                const waiting = p.docs.filter(waitsForHr).length;
                return <FolderTile key={p.id} f={{ key: `p:${p.id}`, label: p.name, count: p.docs.length, sub: `${files(p.docs.length)} · ${p.dept || "—"}`, icon: UserRound, tone: "sky", alert: waiting }} onOpen={() => open(`p:${p.id}`)} />;
              })}</FolderGrid>
            ) : <p className="text-sm text-ink-500">No one matches.</p>}
            {!who.trim() && whoShown.length > 9 && <button type="button" onClick={() => setAllPeople((v) => !v)} className="mt-3 text-sm font-semibold text-brand-600 hover:underline">{allPeople ? "Show fewer" : `Show all ${whoShown.length} employees`}</button>}
          </div>
        )}
      </>
    );
  }

  return (
    <Explorer crumbs={[{ label: "Employee Documents", onClick: () => open(null) }, ...(folder ? [{ label }] : q.trim() ? [{ label: "Search" }] : [])]}
      q={q} onQ={(v) => { setQ(v); setPage(1); }} placeholder={folder ? `Search in ${label}` : "Search every employee's documents"}
      actions={<>
        <Button variant="bordered" startContent={<Inbox size={15} />} onPress={() => setAsk(true)}>Request</Button>
        <Button color="primary" startContent={<Upload size={15} />} onPress={() => setForm(true)}>Upload</Button>
      </>}>
      {body}
      {form && <EmployeeDocForm hr categories={d.categories} onCats={onCats} onClose={() => setForm(false)} onSaved={reload} />}
      {ask && <RequestForm categories={d.categories} onClose={() => setAsk(false)} onSaved={() => { reload(); open("requests"); }} />}
      {back && <SendBackForm doc={back.doc} reply={back.reply} onClose={() => setBack(null)} onSend={(why) => (back.reply ? verifyReply : verify)(back.doc, false, why, reload)} />}
    </Explorer>
  );
}

// ── My Documents ────────────────────────────────────────────────────────────────────────────────

function Mine({ d, onChanged, onCats, start }: { d: Page; onChanged: () => void; onCats: (c: Cat[]) => void; start?: string }) {
  const [folder, setFolder] = useState<string | null>(start || null);
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<Req | null>(null);
  const [reply, setReply] = useState<Doc | null>(null);
  const me = d.person.userId;
  const fromHr = d.documents.filter((x) => x.uploadedById !== me);
  const uploads = d.documents.filter((x) => x.uploadedById === me);
  const openReqs = d.requests.filter((x) => x.status === "OPEN");
  const pending = fromHr.filter((x) => x.ackRequired && x.published && !x.acknowledgedAt).length;
  const cats = [...new Map(fromHr.map((x) => [x.category, x.categoryLabel])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const tile = (x: Doc) => x.uploadedById === me
    ? <DocTile key={x.id} x={x} />
    : <DocTile key={x.id} x={x} onReply={() => setReply(x)} />;
  const catKey = folder?.startsWith("c:") ? folder.slice(2) : null;
  const label = folder === "uploads" ? "My uploads" : folder === "requests" ? "Requests" : catKey ? cats.find((c) => c[0] === catKey)?.[1] ?? catKey : "";
  const inFolder = folder === "uploads" ? uploads : catKey ? fromHr.filter((x) => x.category === catKey) : [];
  const found = q.trim() && folder !== "requests" ? (folder ? inFolder : d.documents).filter((x) => hit(x, q)) : null;
  const root = () => { setFolder(null); setQ(""); };
  const rejected = uploads.filter((x) => x.status === "REJECTED").length;

  let body: ReactNode;
  if (found) body = found.length ? <><SectionTitle>{files(found.length)} found</SectionTitle><TileGrid>{found.map(tile)}</TileGrid></> : <Empty icon={Search} title="Nothing found" text="Try another word." />;
  else if (folder === "requests") body = d.requests.length ? <ListBox>{d.requests.map((x) => <ReqRow key={x.id} x={x} onUpload={() => setAnswer(x)} />)}</ListBox> : <Empty icon={Inbox} title="Nothing requested" text="HR has not asked you for any document." />;
  else if (folder) body = inFolder.length ? <TileGrid>{inFolder.map(tile)}</TileGrid> : <Empty icon={FolderOpen} title="This folder is empty" text={folder === "uploads" ? "When HR asks you for a document, upload it from the request." : undefined} />;
  else body = (
    <>
      {openReqs.length > 0 && (
        <div>
          <SectionTitle right={<Pill tone="amber">{openReqs.length} waiting</Pill>}>Requested from you</SectionTitle>
          <div className="border-l-4 border-amber-400"><ListBox>{openReqs.map((x) => <ReqRow key={x.id} x={x} onUpload={() => setAnswer(x)} />)}</ListBox></div>
        </div>
      )}
      {pending > 0 && (
        <p role="status" className="flex items-center gap-2 border-l-4 border-amber-400 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <ShieldCheck size={16} className="shrink-0" />{pending} {pending === 1 ? "document needs" : "documents need"} your acknowledgement. You are asked when you sign in.
        </p>
      )}
      <div>
        <SectionTitle>Folders</SectionTitle>
        <FolderGrid>
          {cats.map(([k, l]) => { const r = fromHr.filter((x) => x.category === k); return <FolderTile key={k} f={{ key: `c:${k}`, label: l, count: r.length, sub: sub(r) }} onOpen={() => setFolder(`c:${k}`)} />; })}
          <FolderTile f={{ key: "uploads", label: "My uploads", count: uploads.length, icon: Upload, tone: rejected ? "rose" : "sky", alert: rejected, sub: rejected ? `${rejected} sent back by HR` : files(uploads.length) }} onOpen={() => setFolder("uploads")} />
          <FolderTile f={{ key: "requests", label: "Requests", count: d.requests.length, icon: Inbox, tone: openReqs.length ? "amber" : "ink", sub: `${openReqs.length} open · ${d.requests.length} in all` }} onOpen={() => setFolder("requests")} />
        </FolderGrid>
      </div>
      {fromHr.length > 0 && (
        <div>
          <SectionTitle>Recently from HR</SectionTitle>
          <TileGrid>{[...fromHr].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)).slice(0, 3).map(tile)}</TileGrid>
        </div>
      )}
    </>
  );

  return (
    <Explorer crumbs={[{ label: "My Documents", onClick: root }, ...(folder ? [{ label }] : [])]} q={q} onQ={setQ} placeholder={folder ? `Search in ${label}` : "Search my documents"}>
      {body}
      {answer && <EmployeeDocForm categories={d.categories} onCats={onCats} selfId={me} request={answer} onClose={() => setAnswer(null)} onSaved={onChanged} />}
      {reply && <ReplyForm doc={reply} onClose={() => setReply(null)} onSaved={onChanged} />}
    </Explorer>
  );
}
