/**
 * People Hub → HRMS → Team Change Request. Pick the team to leave and the team to join, with a reason and a date; only
 * the new team's EL approves (HR when it has no EL). On approval the person moves to the new team (their department).
 */
import { useMemo, useState } from "react";
import axios from "axios";
import { ArrowRight, Check, Inbox, Repeat2, X } from "lucide-react";
import { Autocomplete, AutocompleteItem, Button, Card, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem, Spinner, Tab, Tabs, Textarea } from "@/components/ui";
import { BASE, Empty, Header, StatusChip, addDaysIso, day, fail, ok, todayIso, useLoad } from "./common";

interface Change { id: number; userId: number; name: string; from: { id: number; name: string }; to: { id: number; name: string; group: string | null }; reason: string; effectiveDate: string; status: string; approver: { userId: number; name: string } | null; actedBy: string | null; actedAt: string | null; note: string | null; createdAt: string }
interface Team { id: number; name: string; group: string | null; el: { userId: number; name: string } | null }
interface Page { hr: boolean; mine: Change[]; waiting: Change[]; all: Change[]; myTeams: { id: number; name: string }[]; teams: Team[] }

export default function TeamChangePage() {
  const { d, loading, error, load } = useLoad<Page>(`${BASE}/team-change`);
  const [tab, setTab] = useState<string | null>(null);
  if (loading && !d) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!d) return <Card className="p-10 text-center text-sm text-rose-600">{error}</Card>;
  const t = tab ?? (d.waiting.length ? "approvals" : "request");
  return (
    <section className="flex flex-col gap-6">
      <Header title="Team Change Request" sub="Ask to move to another team. Only the new team's Executive Leader approves it; then you move to that team." />
      <Card className="p-0">
        <div className="px-5 pt-3">
          <Tabs aria-label="Team change" selectedKey={t} onSelectionChange={(k) => setTab(String(k))}>
            <Tab key="request" title="My requests"><div className="pb-6 pt-3"><Mine d={d} onChanged={load} /></div></Tab>
            {(d.waiting.length > 0 || d.hr) && <Tab key="approvals" title={<span className="flex items-center gap-2">Approvals{d.waiting.length > 0 && <Chip size="sm" variant="flat" color="primary">{d.waiting.length}</Chip>}</span>}>
              <div className="pb-6 pt-3">{d.waiting.length ? <ChangeTable rows={d.waiting} approve onChanged={load} /> : <Empty icon={Inbox} title="Nothing waiting for you" text="Requests to join a team you lead come here." />}</div>
            </Tab>}
            {d.hr && <Tab key="all" title="All requests (HR)"><div className="pb-6 pt-3">{d.all.length ? <ChangeTable rows={d.all} approve onChanged={load} /> : <Empty icon={Repeat2} title="No requests yet" />}</div></Tab>}
          </Tabs>
        </div>
      </Card>
    </section>
  );
}

function Mine({ d, onChanged }: { d: Page; onChanged: () => void }) {
  const waiting = d.mine.find((x) => x.status === "PENDING");
  const [f, setF] = useState({ fromId: d.myTeams.length === 1 ? String(d.myTeams[0]!.id) : "", toId: "", reason: "", effectiveDate: addDaysIso(todayIso(), 14) });
  const [busy, setBusy] = useState(false);
  const options = useMemo(() => d.teams.filter((x) => !d.myTeams.some((m) => m.id === x.id)), [d]);
  const to = d.teams.find((x) => String(x.id) === f.toId);
  const submit = () => {
    setBusy(true);
    axios.post(`${BASE}/team-change`, { fromId: Number(f.fromId), toId: Number(f.toId), reason: f.reason.trim(), effectiveDate: f.effectiveDate })
      .then(() => { ok("Request sent", `It is with ${to?.el?.name ?? "HR"}.`); setF({ ...f, toId: "", reason: "" }); onChanged(); }).catch(fail("Could not send")).finally(() => setBusy(false));
  };
  return (
    <div className="flex flex-col gap-6">
      {waiting ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-amber-500 bg-amber-50 p-4 dark:bg-amber-500/10">
          <p className="text-sm"><b>{waiting.from.name}</b> <ArrowRight size={13} className="inline" /> <b>{waiting.to.name}</b> from {day(waiting.effectiveDate)} — waiting for {waiting.approver?.name ?? "HR"}.</p>
          <Button size="sm" variant="bordered" onPress={() => axios.post(`${BASE}/team-change/${waiting.id}/cancel`).then(() => { ok("Request cancelled"); onChanged(); }).catch(fail("Could not cancel"))}>Cancel request</Button>
        </div>
      ) : d.myTeams.length === 0 ? <Empty icon={Repeat2} title="You are not in a team yet" text="HR adds you to a team in Department Management." /> : (
        <div className="grid max-w-4xl grid-cols-1 gap-4 md:grid-cols-2">
          <Select label="Current team" size="sm" selectedKeys={f.fromId ? [f.fromId] : []} onChange={(e) => setF({ ...f, fromId: e.target.value })}>
            {d.myTeams.map((x) => <SelectItem key={String(x.id)}>{x.name}</SelectItem>)}
          </Select>
          <Autocomplete label="Team you want to join" size="sm" selectedKey={f.toId || null} onSelectionChange={(k) => setF({ ...f, toId: k ? String(k) : "" })} defaultItems={options}>
            {(x) => <AutocompleteItem key={String(x.id)} textValue={x.name}>{x.name}<span className="text-ink-400">{x.group ? ` · ${x.group}` : ""}{x.el ? ` · EL ${x.el.name}` : ""}</span></AutocompleteItem>}
          </Autocomplete>
          <Textarea label="Why do you want to move?" size="sm" minRows={3} className="md:col-span-2" value={f.reason} onValueChange={(v) => setF({ ...f, reason: v })} />
          <Input type="date" label="From (preferred date)" size="sm" min={todayIso()} value={f.effectiveDate} onValueChange={(v) => setF({ ...f, effectiveDate: v })} />
          <div className="flex items-end text-sm text-ink-500">{to ? <>Approved by <b className="ml-1 text-ink-900 dark:text-white">{to.el?.name ?? "HR (the team has no EL)"}</b></> : "The new team's EL approves."}</div>
          <Button color="primary" className="self-start md:col-span-2 md:justify-self-start" isDisabled={!f.fromId || !f.toId || f.reason.trim().length < 5} isLoading={busy} onPress={submit}>Send request</Button>
        </div>
      )}
      {d.mine.length > 0 && <ChangeTable rows={d.mine} onChanged={onChanged} />}
    </div>
  );
}

function ChangeTable({ rows, approve, onChanged }: { rows: Change[]; approve?: boolean; onChanged: () => void }) {
  const [deciding, setDeciding] = useState<{ c: Change; approve: boolean } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const decide = () => {
    if (!deciding) return;
    setBusy(true);
    axios.post(`${BASE}/team-change/${deciding.c.id}/decide`, { approve: deciding.approve, note: note.trim() || null })
      .then(() => { ok(deciding.approve ? "Approved — they are moved to the new team" : "Rejected"); setDeciding(null); setNote(""); onChanged(); }).catch(fail("Could not save")).finally(() => setBusy(false));
  };
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr>{[...(approve ? ["Employee"] : []), "From", "To", "Date", "Reason", "Status", ""].map((h, i) => <th key={i} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-t border-ink-100 align-top dark:border-white/5">
                {approve && <td className="px-3 py-2.5 font-semibold">{c.name}</td>}
                <td className="px-3 py-2.5">{c.from.name}</td>
                <td className="px-3 py-2.5 font-semibold">{c.to.name}{c.to.group && <span className="block text-[11px] font-normal text-ink-400">{c.to.group}</span>}</td>
                <td className="px-3 py-2.5 tabular-nums">{day(c.effectiveDate)}</td>
                <td className="max-w-[260px] px-3 py-2.5 text-ink-600 dark:text-ink-300">{c.reason}{c.note && <span className="mt-0.5 block text-xs text-ink-500">“{c.note}” — {c.actedBy}</span>}</td>
                <td className="px-3 py-2.5"><StatusChip s={c.status} />{c.status === "PENDING" && <span className="mt-0.5 block text-[11px] text-ink-400">with {c.approver?.name ?? "HR"}</span>}</td>
                <td className="px-3 py-2.5 text-right">{approve && c.status === "PENDING" && (
                  <div className="flex justify-end gap-1.5">
                    <Button size="sm" color="primary" startContent={<Check size={14} />} onPress={() => setDeciding({ c, approve: true })}>Approve</Button>
                    <Button size="sm" variant="bordered" startContent={<X size={14} />} onPress={() => setDeciding({ c, approve: false })}>Reject</Button>
                  </div>
                )}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal isOpen={!!deciding} onOpenChange={(o) => { if (!o) setDeciding(null); }}>
        <ModalContent>
          <ModalHeader>{deciding?.approve ? "Approve team change" : "Reject team change"}</ModalHeader>
          <ModalBody>
            {deciding && <p className="text-sm"><b>{deciding.c.name}</b>: {deciding.c.from.name} → <b>{deciding.c.to.name}</b> from {day(deciding.c.effectiveDate)}<br /><span className="text-ink-500">“{deciding.c.reason}”</span></p>}
            {deciding?.approve && <p className="text-xs text-ink-500">They move to {deciding.c.to.name} now. HR is told to check their reporting manager.</p>}
            <Textarea label={deciding?.approve ? "Note (optional)" : "Why are you rejecting it?"} size="sm" minRows={2} value={note} onValueChange={setNote} />
          </ModalBody>
          <ModalFooter><Button variant="bordered" onPress={() => setDeciding(null)}>Cancel</Button>
            <Button color={deciding?.approve ? "primary" : "danger"} isDisabled={!deciding?.approve && !note.trim()} isLoading={busy} onPress={decide}>{deciding?.approve ? "Approve" : "Reject"}</Button></ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
