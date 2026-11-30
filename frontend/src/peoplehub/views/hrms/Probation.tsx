/**
 * People Hub → HRMS → Probation (confirmation or extension).
 * Employee: their probation timeline (day 30 / 60 / 90 feedback, decision by day 105, window to day 115), the manager's
 * feedback with the confirmation %, their own feedback, and an appeal against an extension / rejection.
 * Manager (accessor 1): gives the 30/60/90 feedback for their people. HR: everyone, decides, moves dates, starts probation.
 */
import { useState } from "react";
import axios from "axios";
import { AlertTriangle, CalendarClock, CheckCircle2, Flag, Hourglass, MessageSquareQuote, Plus, Scale, Star, UserCheck } from "lucide-react";
import {
  Button, Card, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Progress, Select, SelectItem, Slider, Spinner, Tab, Tabs, Textarea,
} from "@/components/ui";
import { BASE, Empty, Header, PersonPicker, Stat, StatusChip, data, day, fail, ok, todayIso, useLoad, usePeople } from "./common";

interface Q { key: string; label: string }
interface Feedback { checkpoint: number; author: "MANAGER" | "EMPLOYEE"; by: string; ratings: Record<string, number>; strengths: string; improve: string; comments: string; confirmPct: number | null; at: string }
interface Prob {
  userId: number; name: string; start: string; end: string; decisionDue: string; windowEnd: string; day: number; status: string; open: boolean; overdue: boolean; dueSoon: boolean;
  checkpoints: { day: number; date: string; reached: boolean; manager: Feedback | null; employee: Feedback | null }[]; latestConfirmPct: number | null;
  decisionNote: string | null; decidedBy: string | null; decidedAt: string | null; appealNote: string | null; appealedAt: string | null; overrideNote: string | null;
  manager?: { userId: number; name: string } | null; department?: string;
}
interface Page { hr: boolean; mine: Prob | null; managed: Prob[]; everyone: Prob[]; questions: Q[]; employeeQuestions: Q[]; rules: { length: number; due: number; window: number } }

export default function ProbationPage() {
  const { d, setD, loading, error } = useLoad<Page>(`${BASE}/probation`);
  const [tab, setTab] = useState<string | null>(null);
  if (loading && !d) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!d) return <Card className="p-10 text-center text-sm text-rose-600">{error}</Card>;
  const first = d.mine ? "mine" : d.managed.length ? "team" : d.hr ? "all" : "mine";
  const t = tab ?? first;
  return (
    <section className="flex flex-col gap-6">
      <Header title="Probation" sub={`Confirmation or extension. Feedback at day 30, 60 and 90; the decision is due on day ${d.rules.due} and the window closes on day ${d.rules.window}.`} />
      <Card className="p-0">
        <div className="px-5 pt-3">
          <Tabs aria-label="Probation" selectedKey={t} onSelectionChange={(k) => setTab(String(k))}>
            <Tab key="mine" title="My probation"><div className="pb-6 pt-3">{d.mine ? <Mine p={d.mine} page={d} onPage={setD} /> : <Empty icon={UserCheck} title="You are not on probation" text="New joiners see their probation here: the feedback at day 30, 60 and 90 and the confirmation." />}</div></Tab>
            {d.managed.length > 0 && <Tab key="team" title={<span className="flex items-center gap-2">My team<Chip size="sm" variant="flat">{d.managed.length}</Chip></span>}><div className="pb-6 pt-3"><Team list={d.managed} page={d} onPage={setD} /></div></Tab>}
            {d.hr && <Tab key="all" title="All (HR)"><div className="pb-6 pt-3"><Everyone page={d} onPage={setD} /></div></Tab>}
          </Tabs>
        </div>
      </Card>
    </section>
  );
}

/** Start → day 30 → 60 → 90 → decision → window */
function Track({ p, rules }: { p: Prob; rules: Page["rules"] }) {
  const pct = Math.min(100, Math.max(0, (p.day / rules.window) * 100));
  const marks = [{ d: 30, l: "Day 30" }, { d: 60, l: "Day 60" }, { d: 90, l: "Day 90" }, { d: rules.due, l: `Decision (${rules.due})` }, { d: rules.window, l: `Window (${rules.window})` }];
  return (
    <div className="flex flex-col gap-2">
      <div className="relative h-2 bg-ink-100 dark:bg-white/10"><div className={`absolute inset-y-0 left-0 ${p.overdue ? "bg-rose-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} />
        {marks.map((m) => <span key={m.l} className="absolute -top-1 h-4 w-0.5 bg-ink-400" style={{ left: `${(m.d / rules.window) * 100}%` }} />)}
      </div>
      <div className="relative h-8 text-[10px] text-ink-500">
        {marks.map((m) => <span key={m.l} className="absolute -translate-x-1/2 whitespace-nowrap text-center" style={{ left: `${(m.d / rules.window) * 100}%` }}>{m.l}</span>)}
      </div>
    </div>
  );
}

function Ratings({ q, f }: { q: Q[]; f: Feedback }) {
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {q.map((x) => (
        <li key={x.key} className="flex items-center justify-between gap-3">
          <span className="text-ink-600 dark:text-ink-300">{x.label}</span>
          <span className="flex gap-0.5">{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={13} className={n <= (f.ratings[x.key] ?? 0) ? "fill-amber-400 text-amber-400" : "text-ink-200"} />)}</span>
        </li>
      ))}
    </ul>
  );
}
function FeedbackCard({ f, q, title }: { f: Feedback; q: Q[]; title: string }) {
  return (
    <div className="flex flex-col gap-3 border border-ink-200 p-4 dark:border-white/10">
      <div className="flex items-center justify-between gap-2"><p className="text-sm font-bold">{title}</p><span className="text-[11px] text-ink-500">{f.by} · {day(f.at.slice(0, 10))}</span></div>
      {f.confirmPct != null && (
        <div><div className="flex justify-between text-xs"><span className="text-ink-500">Confirmation outlook</span><b>{f.confirmPct}%</b></div><Progress size="sm" value={f.confirmPct} color={f.confirmPct >= 70 ? "success" : f.confirmPct >= 40 ? "warning" : "danger"} aria-label="Confirmation %" /></div>
      )}
      <Ratings q={q} f={f} />
      {f.strengths && <p className="text-sm"><b className="text-emerald-700">Going well: </b>{f.strengths}</p>}
      {f.improve && <p className="text-sm"><b className="text-amber-700">To improve: </b>{f.improve}</p>}
      {f.comments && <p className="text-sm text-ink-600 dark:text-ink-300">{f.comments}</p>}
    </div>
  );
}

function FeedbackForm({ open, onClose, who, p, checkpoint, page, onPage }: { open: boolean; onClose: () => void; who: "MANAGER" | "EMPLOYEE"; p: Prob; checkpoint: number; page: Page; onPage: (d: Page) => void }) {
  const q = who === "MANAGER" ? page.questions : page.employeeQuestions;
  const prev = p.checkpoints.find((c) => c.day === checkpoint)?.[who === "MANAGER" ? "manager" : "employee"];
  const [ratings, setRatings] = useState<Record<string, number>>(prev?.ratings ?? {});
  const [f, setF] = useState({ strengths: prev?.strengths ?? "", improve: prev?.improve ?? "", comments: prev?.comments ?? "", confirmPct: prev?.confirmPct ?? 70 });
  const [busy, setBusy] = useState(false);
  const submit = () => {
    setBusy(true);
    axios.post(`${BASE}/probation/${p.userId}/feedback`, { checkpoint, ratings, strengths: f.strengths, improve: f.improve, comments: f.comments, confirmPct: who === "MANAGER" ? f.confirmPct : null })
      .then((r) => { onPage(data(r)); ok("Feedback saved", who === "MANAGER" ? `${p.name} can see it now.` : "Your manager can see it now."); onClose(); }).catch(fail("Could not save")).finally(() => setBusy(false));
  };
  return (
    <Modal isOpen={open} onOpenChange={(o) => { if (!o) onClose(); }} size="2xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader>{who === "MANAGER" ? `Day ${checkpoint} feedback for ${p.name}` : `My day ${checkpoint} feedback`}</ModalHeader>
        <ModalBody>
          <p className="text-xs text-ink-500">Rate each from 1 (needs a lot of work) to 5 (excellent).</p>
          {q.map((x) => (
            <div key={x.key} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm">{x.label}</span>
              <span className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-label={`${x.label}: ${n}`} onClick={() => setRatings({ ...ratings, [x.key]: n })}
                  className={`flex h-8 w-8 items-center justify-center border text-sm font-bold ${ratings[x.key] === n ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 hover:border-brand-400 dark:border-white/10"}`}>{n}</button>
              ))}</span>
            </div>
          ))}
          <Textarea label={who === "MANAGER" ? "What is going well" : "What is going well for me"} size="sm" minRows={2} value={f.strengths} onValueChange={(v) => setF({ ...f, strengths: v })} />
          <Textarea label={who === "MANAGER" ? "What to improve" : "What would help me"} size="sm" minRows={2} value={f.improve} onValueChange={(v) => setF({ ...f, improve: v })} />
          <Textarea label="Other comments" size="sm" minRows={2} value={f.comments} onValueChange={(v) => setF({ ...f, comments: v })} />
          {who === "MANAGER" && (
            <div className="border border-ink-200 p-3 dark:border-white/10">
              <Slider label="Confirmation outlook (shown to the employee)" size="sm" step={5} minValue={0} maxValue={100} value={f.confirmPct} onChange={(v) => setF({ ...f, confirmPct: Number(v) })} getValue={(v) => `${v}%`} />
              <p className="mt-1 text-[11px] text-ink-500">How likely is confirmation at this point? 70%+ = on track.</p>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="bordered" onPress={onClose}>Cancel</Button>
          <Button color="primary" isDisabled={q.some((x) => !ratings[x.key])} isLoading={busy} onPress={submit}>Submit feedback</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function Checkpoints({ p, page, onPage, as }: { p: Prob; page: Page; onPage: (d: Page) => void; as: "MANAGER" | "EMPLOYEE" | "HR" }) {
  const [form, setForm] = useState<{ who: "MANAGER" | "EMPLOYEE"; cp: number } | null>(null);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {p.checkpoints.map((c) => (
        <div key={c.day} className={`flex flex-col gap-3 border p-4 ${c.reached ? "border-ink-200 dark:border-white/10" : "border-dashed border-ink-200 opacity-70 dark:border-white/10"}`}>
          <div className="flex items-center justify-between"><p className="text-base font-extrabold">Day {c.day}</p><span className="text-xs text-ink-500">{day(c.date)}</span></div>
          {!c.reached ? <p className="text-sm text-ink-500">Opens on {day(c.date)}.</p> : (
            <>
              {c.manager ? <FeedbackCard f={c.manager} q={page.questions} title="Manager's feedback" /> : <p className="flex items-center gap-1.5 text-sm text-ink-500"><Hourglass size={14} />Manager's feedback not given yet</p>}
              {c.employee ? <FeedbackCard f={c.employee} q={page.employeeQuestions} title={as === "EMPLOYEE" ? "My feedback" : "Employee's own feedback"} /> : <p className="flex items-center gap-1.5 text-sm text-ink-500"><Hourglass size={14} />{as === "EMPLOYEE" ? "You have not shared yours yet" : "Employee's feedback not given yet"}</p>}
              {p.open && as === "EMPLOYEE" && <Button size="sm" variant={c.employee ? "light" : "bordered"} onPress={() => setForm({ who: "EMPLOYEE", cp: c.day })}>{c.employee ? "Edit my feedback" : "Give my feedback"}</Button>}
              {p.open && (as === "MANAGER" || as === "HR") && <Button size="sm" color={c.manager ? "default" : "primary"} variant={c.manager ? "light" : "solid"} onPress={() => setForm({ who: "MANAGER", cp: c.day })}>{c.manager ? "Edit manager feedback" : "Give feedback"}</Button>}
            </>
          )}
        </div>
      ))}
      {form && <FeedbackForm open who={form.who} p={p} checkpoint={form.cp} page={page} onPage={onPage} onClose={() => setForm(null)} />}
    </div>
  );
}

function Summary({ p }: { p: Prob }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Stat label="Day" value={p.open ? p.day : "—"} hint={`started ${day(p.start)}`} icon={CalendarClock} />
      <Stat label="Probation ends" value={day(p.end)} icon={Flag} tone="ink" />
      <Stat label="Decision due" value={day(p.decisionDue)} hint={`window to ${day(p.windowEnd)}`} icon={Scale} tone={p.overdue ? "rose" : p.dueSoon ? "amber" : "ink"} />
      <Stat label="Confirmation outlook" value={p.latestConfirmPct != null ? `${p.latestConfirmPct}%` : "—"} hint="latest manager feedback" icon={CheckCircle2} tone="emerald" />
    </div>
  );
}

function Mine({ p, page, onPage }: { p: Prob; page: Page; onPage: (d: Page) => void }) {
  const [appeal, setAppeal] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const canAppeal = ["EXTENDED", "REJECTED"].includes(p.status) && !p.appealedAt && !!p.decidedAt && todayIso() <= p.windowEnd;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><StatusChip s={p.status} />{p.overdue && <Chip size="sm" color="danger" variant="flat" startContent={<AlertTriangle size={12} />}>Decision overdue</Chip>}</div>
      <Summary p={p} />
      {p.open && <Track p={p} rules={page.rules} />}
      {p.decidedAt && (
        <div className={`border-l-4 p-4 ${p.status === "CONFIRMED" ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10" : "border-amber-500 bg-amber-50 dark:bg-amber-500/10"}`}>
          <p className="font-bold">{p.status === "CONFIRMED" ? "You are confirmed — congratulations!" : p.status === "EXTENDED" ? `Your probation is extended to ${day(p.end)}` : p.status === "APPEALED" ? "Your appeal is with HR" : "Not confirmed"}</p>
          <p className="mt-1 text-sm">“{p.decisionNote}” — {p.decidedBy}, {day(p.decidedAt.slice(0, 10))}</p>
          {p.appealNote && <p className="mt-2 text-sm"><b>Your appeal:</b> {p.appealNote}</p>}
          {canAppeal && <Button size="sm" className="mt-3" variant="bordered" onPress={() => setAppeal(true)}>Appeal (until {day(p.windowEnd)})</Button>}
        </div>
      )}
      <Checkpoints p={p} page={page} onPage={onPage} as="EMPLOYEE" />
      <Modal isOpen={appeal} onOpenChange={setAppeal}>
        <ModalContent>
          <ModalHeader>Appeal the decision</ModalHeader>
          <ModalBody><Textarea label="Why should it be looked at again?" minRows={4} value={note} onValueChange={setNote} /><p className="text-[11px] text-ink-500">HR reviews appeals made before {day(p.windowEnd)}.</p></ModalBody>
          <ModalFooter><Button variant="bordered" onPress={() => setAppeal(false)}>Cancel</Button>
            <Button color="primary" isDisabled={note.trim().length < 10} isLoading={busy} onPress={() => { setBusy(true); axios.post(`${BASE}/probation/appeal`, { note: note.trim() }).then((r) => { onPage(data(r)); setAppeal(false); ok("Appeal sent to HR"); }).catch(fail("Could not appeal")).finally(() => setBusy(false)); }}>Send appeal</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}

function PersonRow({ p, onOpen }: { p: Prob; onOpen: () => void }) {
  const given = p.checkpoints.filter((c) => c.reached && c.manager).length, due = p.checkpoints.filter((c) => c.reached).length;
  return (
    <tr className="border-t border-ink-100 dark:border-white/5">
      <td className="px-3 py-2.5"><button type="button" onClick={onOpen} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">{p.name}</button>{p.department && <p className="text-xs text-ink-500">{p.department}</p>}</td>
      <td className="px-3 py-2.5 tabular-nums">{p.open ? p.day : "—"}</td>
      <td className="px-3 py-2.5">{p.manager?.name ?? "—"}</td>
      <td className="px-3 py-2.5 tabular-nums">{given} / {due}{given < due && <span className="ml-1 text-xs text-amber-700">due</span>}</td>
      <td className="px-3 py-2.5 tabular-nums">{p.latestConfirmPct != null ? `${p.latestConfirmPct}%` : "—"}</td>
      <td className="px-3 py-2.5 tabular-nums">{day(p.decisionDue)}{p.overdue ? <Chip size="sm" color="danger" variant="flat" className="ml-1">overdue</Chip> : p.dueSoon ? <Chip size="sm" color="warning" variant="flat" className="ml-1">soon</Chip> : null}</td>
      <td className="px-3 py-2.5"><StatusChip s={p.status} /></td>
    </tr>
  );
}
function PeopleTable({ list, onOpen }: { list: Prob[]; onOpen: (p: Prob) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-sm">
        <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr>{["Employee", "Day", "Manager", "Feedback given", "Outlook", "Decision due", "Status"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{list.map((p) => <PersonRow key={p.userId} p={p} onOpen={() => onOpen(p)} />)}</tbody>
      </table>
    </div>
  );
}

function Team({ list, page, onPage }: { list: Prob[]; page: Page; onPage: (d: Page) => void }) {
  const [open, setOpen] = useState<number | null>(list[0]?.userId ?? null);
  const p = list.find((x) => x.userId === open);
  return (
    <div className="flex flex-col gap-5">
      <PeopleTable list={list} onOpen={(x) => setOpen(x.userId)} />
      {p && <div className="flex flex-col gap-4 border-t border-ink-200 pt-5 dark:border-white/10"><p className="text-lg font-bold">{p.name}</p><Track p={p} rules={page.rules} /><Checkpoints p={p} page={page} onPage={onPage} as="MANAGER" /></div>}
    </div>
  );
}

function Everyone({ page, onPage }: { page: Page; onPage: (d: Page) => void }) {
  const [filter, setFilter] = useState("OPEN");
  const [open, setOpen] = useState<Prob | null>(null);
  const [start, setStart] = useState(false);
  const list = page.everyone.filter((p) => (filter === "OPEN" ? p.open : filter === "ALL" ? true : p.status === filter));
  const current = open ? page.everyone.find((x) => x.userId === open.userId) ?? null : null;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs aria-label="Filter" size="sm" variant="bordered" selectedKey={filter} onSelectionChange={(k) => setFilter(String(k))}>
          <Tab key="OPEN" title={`Open (${page.everyone.filter((p) => p.open).length})`} /><Tab key="APPEALED" title="Appeals" /><Tab key="CONFIRMED" title="Confirmed" /><Tab key="REJECTED" title="Rejected" /><Tab key="ALL" title="All" />
        </Tabs>
        <Button color="primary" variant="bordered" startContent={<Plus size={15} />} onPress={() => setStart(true)}>Start probation</Button>
      </div>
      {list.length ? <PeopleTable list={list} onOpen={setOpen} /> : <Empty icon={UserCheck} title="Nobody here" text="Start probation for a new joiner: it runs from their date of joining." />}
      {current && <HrPanel p={current} page={page} onPage={onPage} onClose={() => setOpen(null)} />}
      <StartProbation open={start} onClose={() => setStart(false)} onPage={onPage} />
    </div>
  );
}

function HrPanel({ p, page, onPage, onClose }: { p: Prob; page: Page; onPage: (d: Page) => void; onClose: () => void }) {
  const [dec, setDec] = useState<{ decision: "CONFIRMED" | "EXTENDED" | "REJECTED"; note: string; extendDays: string } | null>(null);
  const [ov, setOv] = useState<{ end: string; decisionDue: string; windowEnd: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const save = (url: string, body: unknown, msg: string, done: () => void) => {
    setBusy(true);
    axios.post(`${BASE}/probation/${p.userId}/${url}`, body).then((r) => { onPage(data(r)); ok(msg); done(); }).catch(fail("Could not save")).finally(() => setBusy(false));
  };
  return (
    <>
    <Modal isOpen onOpenChange={(o) => { if (!o) onClose(); }} size="5xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="flex flex-wrap items-center gap-3">{p.name} <StatusChip s={p.status} /></ModalHeader>
        <ModalBody className="pb-6">
          <Summary p={p} />
          {p.open && <Track p={p} rules={page.rules} />}
          {p.overrideNote && <p className="text-xs text-ink-500">Dates changed by HR: “{p.overrideNote}”</p>}
          {p.decidedAt && <p className="text-sm">Decision: <b>{p.status}</b> — “{p.decisionNote}” ({p.decidedBy}, {day(p.decidedAt.slice(0, 10))})</p>}
          {p.appealNote && <p className="flex gap-2 border-l-4 border-violet-500 bg-violet-50 p-3 text-sm dark:bg-violet-500/10"><MessageSquareQuote size={16} className="shrink-0 text-violet-600" /><span><b>Appeal:</b> {p.appealNote}</span></p>}
          <Checkpoints p={p} page={page} onPage={onPage} as="HR" />
        </ModalBody>
        <ModalFooter className="flex-wrap">
          <Button variant="light" className="mr-auto" onPress={() => setOv({ end: p.end, decisionDue: p.decisionDue, windowEnd: p.windowEnd, note: "" })}>Override dates</Button>
          {p.open && <>
            <Button color="danger" variant="bordered" onPress={() => setDec({ decision: "REJECTED", note: "", extendDays: "" })}>Reject</Button>
            <Button variant="bordered" onPress={() => setDec({ decision: "EXTENDED", note: "", extendDays: "30" })}>Extend</Button>
            <Button color="primary" onPress={() => setDec({ decision: "CONFIRMED", note: "", extendDays: "" })}>Confirm</Button>
          </>}
        </ModalFooter>
      </ModalContent>
    </Modal>
      <Modal isOpen={!!dec} onOpenChange={(o) => { if (!o) setDec(null); }}>
        <ModalContent>
          <ModalHeader>{dec?.decision === "CONFIRMED" ? `Confirm ${p.name}` : dec?.decision === "EXTENDED" ? "Extend probation" : "Reject (not confirmed)"}</ModalHeader>
          {dec && <ModalBody>
            {dec.decision === "EXTENDED" && (
              <Select label="Extend by" size="sm" selectedKeys={[dec.extendDays]} onChange={(e) => e.target.value && setDec({ ...dec, extendDays: e.target.value })}>
                {["15", "30", "45", "60", "90"].map((n) => <SelectItem key={n}>{`${n} days`}</SelectItem>)}
              </Select>
            )}
            <Textarea label="Note (the employee sees it)" minRows={3} value={dec.note} onValueChange={(v) => setDec({ ...dec, note: v })} />
            {dec.decision !== "CONFIRMED" && <p className="text-[11px] text-ink-500">The employee can appeal until {day(p.windowEnd)}.</p>}
          </ModalBody>}
          <ModalFooter><Button variant="bordered" onPress={() => setDec(null)}>Cancel</Button>
            <Button color={dec?.decision === "REJECTED" ? "danger" : "primary"} isDisabled={(dec?.note.trim().length ?? 0) < 3} isLoading={busy}
              onPress={() => dec && save("decide", { decision: dec.decision, note: dec.note.trim(), extendDays: dec.extendDays ? Number(dec.extendDays) : null }, "Decision saved", () => setDec(null))}>Save decision</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal isOpen={!!ov} onOpenChange={(o) => { if (!o) setOv(null); }}>
        <ModalContent>
          <ModalHeader>Override dates</ModalHeader>
          {ov && <ModalBody>
            <p className="text-sm text-ink-500">Move the end, the decision date or the window by hand (manual override on the timelapse).</p>
            <div className="grid grid-cols-3 gap-3">
              <Input type="date" label="Probation ends" size="sm" value={ov.end} onValueChange={(v) => setOv({ ...ov, end: v })} />
              <Input type="date" label="Decision due" size="sm" value={ov.decisionDue} onValueChange={(v) => setOv({ ...ov, decisionDue: v })} />
              <Input type="date" label="Window closes" size="sm" value={ov.windowEnd} onValueChange={(v) => setOv({ ...ov, windowEnd: v })} />
            </div>
            <Textarea label="Reason" size="sm" value={ov.note} onValueChange={(v) => setOv({ ...ov, note: v })} />
          </ModalBody>}
          <ModalFooter><Button variant="bordered" onPress={() => setOv(null)}>Cancel</Button>
            <Button color="primary" isDisabled={(ov?.note.trim().length ?? 0) < 3} isLoading={busy} onPress={() => ov && save("override", ov, "Dates changed", () => setOv(null))}>Save</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}

function StartProbation({ open, onClose, onPage }: { open: boolean; onClose: () => void; onPage: (d: Page) => void }) {
  const people = usePeople(open);
  const [userId, setUserId] = useState<number | null>(null);
  const [start, setStart] = useState("");
  const [busy, setBusy] = useState(false);
  const person = people.find((p) => p.userId === userId);
  return (
    <Modal isOpen={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <ModalContent>
        <ModalHeader>Start probation</ModalHeader>
        <ModalBody>
          <PersonPicker people={people} value={userId} onChange={(id) => { setUserId(id); setStart(people.find((p) => p.userId === id)?.joinedOn ?? ""); }} />
          <Input type="date" label="Start date" size="sm" value={start} onValueChange={setStart} description={person?.joinedOn ? `Date of joining: ${day(person.joinedOn)}` : "No date of joining on record: give a start date (or set it in Onboarding)"} />
          <p className="text-[11px] text-ink-500">90 days; feedback at day 30, 60 and 90; decision on day 105; window to day 115. The employee and their manager are told.</p>
        </ModalBody>
        <ModalFooter><Button variant="bordered" onPress={onClose}>Cancel</Button>
          <Button color="primary" isDisabled={!userId || !start} isLoading={busy} onPress={() => { setBusy(true); axios.post(`${BASE}/probation/start`, { userId, startDate: start || null }).then((r) => { onPage(data(r)); ok("Probation started"); onClose(); }).catch(fail("Could not start")).finally(() => setBusy(false)); }}>Start</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
