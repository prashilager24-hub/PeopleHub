/**
 * People Hub → PMS → EPA Review (real data, server /epa). Built to the approved EPA preview:
 * each person uploads their EPA Excel (one tab per quarter: Q4-OND-2025, Q1-JFM-2026, …); the page shows the EPA
 * year's summary (quarters uploaded, average Self / Assessor 1 / Assessor 2), one table of quarters with the final
 * ratings, and "View data" for a quarter's KRAs, milestones, team outcomes, organisational questions and comments.
 * Data comes only from the upload (re-upload to change). Accessor 1 / 2 see their team; HR and Admins see everyone.
 */
import { Fragment, useMemo, useRef, useState } from "react";
import axios from "axios";
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronDown, Download, FileSpreadsheet, Info, Trash2, Upload, Users, XCircle } from "lucide-react";
import { Button, Card, Chip, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner, Tab, Tabs } from "@/components/ui";
import { Empty, Header, data, fail, ok, useLoad } from "@/peoplehub/views/hrms/common";

const EPA = "/t2.0/authentificationUtilization/epa";

type Who = "self" | "a1" | "a2";
type Trio = Record<Who, number | null>;
type Notes = Record<Who, string>;
interface Kra { category: string; title: string; weight: number; progress: number | null; ratings: Trio; comments: Notes; milestones: { title: string; detail: string }[] }
interface QuarterData {
  weights: { section1: number; individual: number; team: number; section2: number };
  kras: Kra[]; team: { name: string; label: string; delivered: string; weight: number | null; ratings: Trio }[]; teamComments: Notes;
  org: { name: string; question: string; weight: number | null; progress: number | null; ratings: Trio; comments: Notes }[];
  scores: { individual: Trio; team: Trio; core: Trio; section2: Trio; final: Trio };
}
interface Quarter { key: string; label: string; months: string; sheet: string; cycle: string; template: string; individualPct: number; teamPct: number; final: Trio; kraCount: number; uploadId: number; uploadedByName: string; uploadedAt: string; data: QuarterData | null }
interface Page { person: { userId: number; name: string; employeeId: string | null; departments: string }; me: boolean; canUpload: boolean; canDelete: boolean; accessors: { userId: number; name: string }[]; quarters: Quarter[] }
interface Person { userId: number; name: string; employeeId: string | null; departments: string; quarters: number; latest: { key: string; label: string; months: string; final: Trio } | null }
interface Check { fileName: string; ignored: string[]; saved: string[]; quarters: { key: string; label: string; months: string; sheet: string; cycle: string; template: string; individualPct: number; teamPct: number; final: Trio; kraCount: number; warnings: string[]; errors: string[]; replaces: boolean }[] }

const WHO: { k: Who; label: string; short: string; tone: string }[] = [
  { k: "self", label: "Self", short: "Self", tone: "text-brand-600 dark:text-brand-400" },
  { k: "a1", label: "Assessor 1", short: "A1", tone: "text-sky-700 dark:text-sky-400" },
  { k: "a2", label: "Assessor 2", short: "A2", tone: "text-teal-700 dark:text-teal-400" },
];
const fmt = (n: number | null | undefined) => (n == null ? "—" : n.toFixed(2));
const pct = (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n * 1000) / 10}%`);
const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };

export function EpaReview() {
  const team = useLoad<{ all: boolean; people: Person[] }>(`${EPA}/people`);
  const [tab, setTab] = useState("mine");
  const [open, setOpen] = useState<number | null>(null);
  const hasTeam = (team.d?.people.length ?? 0) > 0;
  return (
    <section className="flex flex-col gap-6">
      <Header eyebrow="PMS" title="EPA Review" sub="Your quarterly Employee Performance Assessment from your EPA Excel: Self, Assessor 1 and Assessor 2 ratings, and each quarter's KRAs and comments." />
      {hasTeam ? (
        <Tabs aria-label="EPA" selectedKey={tab} onSelectionChange={(k) => { setTab(String(k)); setOpen(null); }}>
          <Tab key="mine" title="My EPA"><div className="pt-2"><EpaView userId={null} /></div></Tab>
          <Tab key="team" title={<span className="flex items-center gap-2"><Users size={15} />{team.d?.all ? "Everyone's EPA" : "Team EPA"}</span>}>
            <div className="pt-2">
              {open ? (
                <div className="flex flex-col gap-4">
                  <div><Button variant="light" startContent={<ArrowLeft size={15} />} onPress={() => { setOpen(null); team.load(); }}>Back to the list</Button></div>
                  <EpaView userId={open} />
                </div>
              ) : <TeamList people={team.d?.people ?? []} onOpen={setOpen} />}
            </div>
          </Tab>
        </Tabs>
      ) : <EpaView userId={null} />}
    </section>
  );
}

function TeamList({ people, onOpen }: { people: Person[]; onOpen: (id: number) => void }) {
  const [q, setQ] = useState("");
  const rows = people.filter((p) => !q || `${p.name} ${p.employeeId ?? ""} ${p.departments}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-200 px-5 py-3 dark:border-white/10">
        <p className="text-sm text-ink-500">{people.filter((p) => p.quarters).length} of {people.length} people have uploaded their EPA.</p>
        <input aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, ID or team" className="w-full max-w-xs border border-ink-200 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-brand-500 dark:border-white/10" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr>{["Person", "Team", "Quarters", "Latest quarter", "Self", "A1", "A2", ""].map((h, i) => <th key={i} className={`px-4 py-2.5 font-semibold ${i >= 4 && i <= 6 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.userId} className="border-t border-ink-100 dark:border-white/5">
                <td className="px-4 py-2.5"><p className="font-semibold">{p.name}</p>{p.employeeId && <p className="text-xs text-ink-500">{p.employeeId}</p>}</td>
                <td className="px-4 py-2.5 text-xs text-ink-600 dark:text-ink-300">{p.departments || "—"}</td>
                <td className="px-4 py-2.5">{p.quarters || <span className="text-ink-400">Not uploaded</span>}</td>
                <td className="px-4 py-2.5">{p.latest ? <><p className="font-semibold">{p.latest.label}</p><p className="text-xs text-ink-500">{p.latest.months}</p></> : "—"}</td>
                {WHO.map((w) => <td key={w.k} className={`num px-4 py-2.5 text-right font-bold ${w.tone}`}>{fmt(p.latest?.final[w.k])}</td>)}
                <td className="px-4 py-2.5 text-right"><Button size="sm" variant="bordered" onPress={() => onOpen(p.userId)}>Open</Button></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-ink-500">Nobody matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function EpaView({ userId }: { userId: number | null }) {
  const { d, loading, error, load } = useLoad<Page>(EPA, userId ? { userId } : undefined);
  const fileRef = useRef<HTMLInputElement>(null);
  const [check, setCheck] = useState<{ file: File; result: Check } | null>(null);
  const [busy, setBusy] = useState(false);
  const cycles = useMemo(() => [...new Set((d?.quarters ?? []).map((q) => q.cycle))].sort().reverse(), [d]);
  const [cycle, setCycle] = useState<string | null>(null);
  const current = cycle && cycles.includes(cycle) ? cycle : cycles[0] ?? null;
  const quarters = (d?.quarters ?? []).filter((q) => q.cycle === current).sort((a, b) => a.key.localeCompare(b.key));
  const [openKey, setOpenKey] = useState<string | null>(null);

  const send = (file: File, dryRun: boolean) => axios.post(`${EPA}/upload`, file, {
    params: { ...(userId ? { userId } : {}), dryRun: dryRun ? 1 : 0 },
    headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) },
  }).then((r) => data<Check>(r));

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (fileRef.current) fileRef.current.value = "";
    setBusy(true);
    send(file, true).then((result) => setCheck({ file, result })).catch(fail("Could not read the file")).finally(() => setBusy(false));
  };
  const save = () => {
    if (!check) return;
    setBusy(true);
    send(check.file, false).then((r) => { ok("EPA saved", `${r.saved.length} quarter${r.saved.length === 1 ? "" : "s"} uploaded.`); setCheck(null); load(); })
      .catch(fail("Could not save")).finally(() => setBusy(false));
  };
  const remove = (q: Quarter) => {
    if (!d || !window.confirm(`Remove ${q.label} from ${d.me ? "your" : `${d.person.name}'s`} EPA?`)) return;
    axios.delete(`${EPA}/${d.person.userId}/${q.key}`).then(() => { ok("Quarter removed"); load(); }).catch(fail("Could not remove"));
  };
  const download = (q: Quarter) => {
    axios.get(`${EPA}/file/${q.uploadId}`, { responseType: "blob" }).then((r) => {
      const url = URL.createObjectURL(r.data as Blob);
      const a = document.createElement("a");
      a.href = url; a.download = `EPA-${d?.person.name ?? ""}-${q.sheet}.xlsx`.replace(/\s+/g, "_");
      a.click(); URL.revokeObjectURL(url);
    }).catch((e) => fail("Could not download")(e));
  };

  if (loading && !d) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!d) return <Card className="p-10 text-center text-sm text-rose-600">{error}</Card>;

  const picker = <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => pick(e.target.files?.[0])} />;
  const uploadButton = d.canUpload && (
    <Button color="primary" startContent={<Upload size={15} />} isLoading={busy} onPress={() => fileRef.current?.click()}>
      {d.quarters.length ? "Upload again" : "Upload EPA Excel"}
    </Button>
  );

  return (
    <div className="flex flex-col gap-5">
      {picker}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-lg font-extrabold">{d.me ? "My EPA" : d.person.name}</p>
          <p className="text-xs text-ink-500">
            {[d.person.employeeId, d.person.departments].filter(Boolean).join(" · ")}
            {d.accessors.length > 0 && <> · Assessors: {d.accessors.map((a) => a.name).join(", ")}</>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {cycles.length > 1 && cycles.map((c) => (
            <button key={c} type="button" onClick={() => setCycle(c)} className={`border px-3 py-1 text-xs font-semibold ${c === current ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 text-ink-600 hover:border-ink-400 dark:border-white/10 dark:text-ink-300"}`}>EPA {c}</button>
          ))}
          {d.quarters.length > 0 && uploadButton}
        </div>
      </div>

      {!d.quarters.length ? (
        <Card className="p-0">
          {d.canUpload ? (
            <div className="grid place-items-center gap-4 px-4 py-14 text-center">
              <FileSpreadsheet size={40} className="text-brand-500" />
              <div>
                <p className="text-lg font-extrabold">Upload {d.me ? "your" : `${d.person.name}'s`} EPA</p>
                <p className="mx-auto mt-1 max-w-xl text-sm text-ink-500">In your EPA Google Sheet use File → Download → Microsoft Excel (.xlsx). Keep each quarter's tab named like <b>Q4-OND-2025</b> or <b>Q1-JFM-2026</b>; every quarter in the file is read, and you check it before it is saved.</p>
              </div>
              {uploadButton}
            </div>
          ) : <Empty icon={FileSpreadsheet} title="No EPA uploaded yet" text={`${d.person.name} has not uploaded their EPA.`} />}
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-900 md:grid-cols-4">
            <div className="border-b border-r border-ink-200 p-4 dark:border-white/10 md:border-b-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">EPA {current}</p>
              <p className="num mt-1 text-3xl font-extrabold">{quarters.length}<span className="text-base font-medium text-ink-500"> / 4 quarters</span></p>
              <p className="text-xs text-ink-500">Oct – Sep</p>
            </div>
            {WHO.map((w, i) => (
              <div key={w.k} className={`border-ink-200 p-4 dark:border-white/10 ${i < 2 ? "border-r" : ""} ${i === 0 ? "border-b md:border-b-0" : ""}`}>
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Average · {w.label}</p>
                <p className={`num mt-1 text-3xl font-extrabold ${w.tone}`}>{fmt(avg(quarters.map((q) => q.final[w.k])))}<span className="text-base font-medium text-ink-500"> / 10</span></p>
                <p className="text-xs text-ink-500">{quarters.filter((q) => q.final[w.k] != null).length} of {quarters.length} rated</p>
              </div>
            ))}
          </div>

          <Card className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800">
                  <tr>{["Quarter", "Self", "A1", "A2", "KRAs", ""].map((h, i) => <th key={i} className={`px-4 py-2.5 font-semibold ${i >= 1 && i <= 4 ? "text-right" : ""}`}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {quarters.map((q) => (
                    <Fragment key={q.key}>
                      <tr className="border-t border-ink-100 dark:border-white/5">
                        <td className="px-4 py-3">
                          <p className="font-bold">{q.label}</p>
                          <p className="text-xs text-ink-500">{q.months}{q.template === "TEAM" && <> · <span className="font-semibold text-ink-700 dark:text-ink-200">With team outcomes ({q.individualPct}/{q.teamPct})</span></>}</p>
                        </td>
                        {WHO.map((w) => <td key={w.k} className={`num px-4 py-3 text-right text-base font-extrabold ${w.tone}`}>{fmt(q.final[w.k])}</td>)}
                        <td className="num px-4 py-3 text-right">{q.kraCount}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <Button size="sm" variant={openKey === q.key ? "solid" : "bordered"} color={openKey === q.key ? "primary" : "default"} endContent={<ChevronDown size={14} className={openKey === q.key ? "rotate-180" : ""} />} onPress={() => setOpenKey(openKey === q.key ? null : q.key)}>View data</Button>
                            <Button isIconOnly size="sm" variant="light" aria-label={`Download the Excel for ${q.label}`} onPress={() => download(q)}><Download size={15} /></Button>
                            {d.canDelete && <Button isIconOnly size="sm" variant="light" aria-label={`Remove ${q.label}`} onPress={() => remove(q)}><Trash2 size={15} /></Button>}
                          </div>
                        </td>
                      </tr>
                      {openKey === q.key && (
                        <tr className="bg-ink-50/60 dark:bg-white/[0.02]">
                          <td colSpan={6} className="px-4 pb-6 pt-2">
                            {q.data ? <QuarterDetail q={q} data={q.data} /> : <p className="text-sm text-ink-500">No details saved for this quarter.</p>}
                            <p className="mt-3 text-[11px] text-ink-400">From tab “{q.sheet}”, uploaded by {q.uploadedByName || "—"} on {new Date(q.uploadedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}.</p>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <UploadCheck check={check?.result ?? null} busy={busy} onCancel={() => setCheck(null)} onSave={save} />
    </div>
  );
}

const Ratings = ({ r }: { r: Trio }) => <>{WHO.map((w) => <td key={w.k} className={`num px-3 py-2.5 text-right font-bold ${w.tone}`}>{fmt(r[w.k])}</td>)}</>;

function CommentToggle({ notes }: { notes: Notes }) {
  const has = WHO.filter((w) => notes[w.k]?.trim());
  const [who, setWho] = useState<Who | null>(null);
  if (!has.length) return null;
  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-1">
        {has.map((w) => (
          <button key={w.k} type="button" onClick={() => setWho(who === w.k ? null : w.k)} className={`border px-2 py-0.5 text-[11px] font-semibold ${who === w.k ? "border-ink-800 bg-ink-800 text-white dark:border-white dark:bg-white dark:text-ink-900" : "border-ink-200 text-ink-600 dark:border-white/10 dark:text-ink-300"}`}>
            {w.label} comments
          </button>
        ))}
      </div>
      {who && <p className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap border-l-2 border-brand-500 pl-3 text-[13px] text-ink-700 dark:text-ink-200">{notes[who]}</p>}
    </div>
  );
}

function QuarterDetail({ q, data: x }: { q: Quarter; data: QuarterData }) {
  const team = q.template === "TEAM";
  const calc: { label: string; weight: string; r: Trio; strong?: boolean }[] = [
    { label: "Individual deliverables", weight: `${pct(x.weights.individual)} of core`, r: x.scores.individual },
    ...(team ? [{ label: "Team outcomes", weight: `${pct(x.weights.team)} of core`, r: x.scores.team }] : []),
    { label: "Section 1 · Core responsibilities", weight: `${pct(x.weights.section1)} of final`, r: x.scores.core },
    { label: "Section 2 · Organizational contributions", weight: `${pct(x.weights.section2)} of final`, r: x.scores.section2 },
    { label: "Final rating", weight: "out of 10", r: x.scores.final, strong: true },
  ];
  const head = (cols: string[]) => <thead className="bg-ink-100 text-left text-[11px] uppercase tracking-wider text-ink-500 dark:bg-ink-800"><tr>{cols.map((h, i) => <th key={i} className={`px-3 py-2 font-semibold ${["Self", "A1", "A2", "Weight", "Progress"].includes(h) ? "text-right" : ""}`}>{h}</th>)}</tr></thead>;
  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-500">How the rating is calculated</p>
        <div className="overflow-x-auto border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-900">
          <table className="w-full min-w-[560px] text-sm">
            {head(["Part", "Counts as", "Self", "A1", "A2"])}
            <tbody>{calc.map((c) => <tr key={c.label} className={`border-t border-ink-100 dark:border-white/5 ${c.strong ? "font-extrabold" : ""}`}><td className="px-3 py-2.5">{c.label}</td><td className="px-3 py-2.5 text-xs text-ink-500">{c.weight}</td><Ratings r={c.r} /></tr>)}</tbody>
          </table>
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-500">Section 1 · Individual deliverables</p>
        <div className="overflow-x-auto border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-900">
          <table className="w-full min-w-[760px] text-sm">
            {head(["KRA", "Weight", "Progress", "Self", "A1", "A2"])}
            <tbody>
              {x.kras.map((k, i) => (
                <tr key={i} className="border-t border-ink-100 align-top dark:border-white/5">
                  <td className="px-3 py-3">
                    {k.category && <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">{k.category}</p>}
                    <p className="font-bold">{k.title}</p>
                    {k.milestones.length > 0 && (
                      <ol className="mt-2 grid gap-1.5">
                        {k.milestones.map((m, j) => (
                          <li key={j} className="grid grid-cols-[22px_1fr] gap-1 text-[13px]">
                            <span className="text-[11px] font-bold text-brand-600">{String(j + 1).padStart(2, "0")}</span>
                            <span><b className="font-semibold">{m.title}</b>{m.detail && <span className="block text-ink-500">{m.detail}</span>}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                    <CommentToggle notes={k.comments} />
                  </td>
                  <td className="num px-3 py-3 text-right font-bold">{pct(k.weight)}</td>
                  <td className="num px-3 py-3 text-right">{pct(k.progress)}</td>
                  <Ratings r={k.ratings} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {team && x.team.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-500">Section 1 · Team outcomes</p>
          <div className="overflow-x-auto border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-900">
            <table className="w-full min-w-[700px] text-sm">
              {head(["Outcome", "What the team delivered", "Weight", "Self", "A1", "A2"])}
              <tbody>{x.team.map((t, i) => <tr key={i} className="border-t border-ink-100 align-top dark:border-white/5"><td className="px-3 py-2.5"><p className="font-bold">{t.name}</p><p className="text-xs text-ink-500">{t.label}</p></td><td className="whitespace-pre-wrap px-3 py-2.5 text-[13px]">{t.delivered || "—"}</td><td className="num px-3 py-2.5 text-right">{pct(t.weight)}</td><Ratings r={t.ratings} /></tr>)}</tbody>
            </table>
            <div className="px-3 pb-3"><CommentToggle notes={x.teamComments} /></div>
          </div>
        </div>
      )}

      {x.org.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-500">Section 2 · Organizational contributions</p>
          <div className="overflow-x-auto border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-900">
            <table className="w-full min-w-[700px] text-sm">
              {head(["Question", "Weight", "Self", "A1", "A2"])}
              <tbody>{x.org.map((o, i) => <tr key={i} className="border-t border-ink-100 align-top dark:border-white/5"><td className="px-3 py-3"><p className="font-bold">{o.name}</p><p className="text-[13px] text-ink-500">{o.question}</p><CommentToggle notes={o.comments} /></td><td className="num px-3 py-3 text-right">{pct(o.weight)}</td><Ratings r={o.ratings} /></tr>)}</tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function UploadCheck({ check, busy, onCancel, onSave }: { check: Check | null; busy: boolean; onCancel: () => void; onSave: () => void }) {
  const good = check?.quarters.filter((q) => !q.errors.length) ?? [];
  return (
    <Modal isOpen={!!check} onOpenChange={(o) => { if (!o) onCancel(); }} size="3xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span>Check the upload</span>
          <span className="text-xs font-normal text-ink-500">{check?.fileName} · nothing is saved until you press Save</span>
        </ModalHeader>
        <ModalBody>
          <div className="flex flex-col gap-3">
            {check?.quarters.map((q) => (
              <div key={q.key + q.sheet} className={`border p-3 ${q.errors.length ? "border-rose-300 bg-rose-50/60 dark:border-rose-500/40 dark:bg-rose-500/5" : "border-ink-200 dark:border-white/10"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {q.errors.length ? <XCircle size={18} className="text-rose-600" /> : <CheckCircle2 size={18} className="text-emerald-600" />}
                    <p className="font-bold">{q.label}</p>
                    <span className="text-xs text-ink-500">{q.months} · tab “{q.sheet}”</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {!q.errors.length && <Chip size="sm" variant="flat">{q.template === "TEAM" ? `With team outcomes ${q.individualPct}/${q.teamPct}` : "Individual only"}</Chip>}
                    {q.replaces && <Chip size="sm" color="warning" variant="flat">Replaces the one uploaded</Chip>}
                  </div>
                </div>
                {!q.errors.length && (
                  <div className="mt-2 flex flex-wrap gap-4 text-sm">
                    {WHO.map((w) => <span key={w.k}>{w.label}: <b className={`num ${w.tone}`}>{fmt(q.final[w.k])}</b></span>)}
                    <span className="text-ink-500">{q.kraCount} KRAs</span>
                  </div>
                )}
                {[...q.errors.map((t) => ({ t, bad: true })), ...q.warnings.map((t) => ({ t, bad: false }))].map((m, i) => (
                  <p key={i} className={`mt-1.5 flex items-start gap-1.5 text-xs ${m.bad ? "text-rose-700 dark:text-rose-400" : "text-amber-700 dark:text-amber-400"}`}>
                    <AlertTriangle size={13} className="mt-0.5 shrink-0" />{m.t}
                  </p>
                ))}
              </div>
            ))}
            {!!check?.ignored.length && <p className="flex items-start gap-1.5 text-xs text-ink-500"><Info size={13} className="mt-0.5 shrink-0" />Not read (not a quarter tab): {check.ignored.join(", ")}</p>}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="bordered" onPress={onCancel}>Cancel</Button>
          <Button color="primary" isDisabled={!good.length} isLoading={busy} onPress={onSave}>{good.length ? `Save ${good.length} quarter${good.length === 1 ? "" : "s"}` : "Nothing to save"}</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

