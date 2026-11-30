/**
 * People Hub → HRMS → Reports (HR): Attendance, Leaves, Working Hours and Overtime for a date range and department,
 * one line per person, with an Excel download (one sheet per report). Attendance and hours come from the Taskly worklog.
 */
import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { CalendarCheck2, Download, Flame, Timer, Umbrella } from "lucide-react";
import { Autocomplete, AutocompleteItem, Button, Card, Input, Spinner, Tab, Tabs } from "@/components/ui";
import { BarsChart } from "@/peoplehub/blocks/charts";
import { BASE, Header, Stat, StatusChip, day, hours, todayIso, useLoad } from "./common";

interface Row {
  userId: number; name: string; employeeId: string | null; department: string; workingDays: number; present: number; leave: number; absent: number; regularized: number; holidays: number;
  minutes: number; overtimeMinutes: number; avgMinutes: number; overtimeDays: number; leaveByType: Record<string, number>; pendingLeave: number; worklogLeave: number;
}
interface Report { from: string; to: string; dayMinutes: number; types: { code: string; name: string }[]; rows: Row[]; leaves: { userId: number; name: string; code: string; status: string; from: string; to: string; days: number; reason: string }[]; departments: { id: number; name: string }[] }

const h2 = (m: number) => Math.round((m / 60) * 10) / 10;
const n1 = (n: number) => (Number.isInteger(n) ? n : Number(n.toFixed(1)));

export default function ReportsPage() {
  const t = todayIso();
  const [from, setFrom] = useState(`${t.slice(0, 7)}-01`);
  const [to, setTo] = useState(t);
  const [dept, setDept] = useState<string | null>(null);
  const [tab, setTab] = useState("attendance");
  const { d, loading, error } = useLoad<Report>(from && to ? `${BASE}/reports` : null, { from, to, departmentId: dept ?? undefined });
  const tot = useMemo(() => {
    const r = d?.rows ?? [];
    return { present: r.reduce((s, x) => s + x.present, 0), leave: r.reduce((s, x) => s + x.leave, 0), absent: r.reduce((s, x) => s + x.absent, 0), minutes: r.reduce((s, x) => s + x.minutes, 0), ot: r.reduce((s, x) => s + x.overtimeMinutes, 0) };
  }, [d]);

  const download = () => {
    if (!d) return;
    const wb = XLSX.utils.book_new();
    const base = (r: Row) => ({ Employee: r.name, "Employee ID": r.employeeId ?? "", Department: r.department });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d.rows.map((r) => ({ ...base(r), "Working days": r.workingDays, Present: r.present, Leave: r.leave, Absent: r.absent, Regularized: r.regularized, Holidays: r.holidays }))), "Attendance");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d.rows.map((r) => ({ ...base(r), ...Object.fromEntries(d.types.map((x) => [x.name, r.leaveByType[x.code] ?? 0])), "Pending": r.pendingLeave, "Leave marked in worklog": r.worklogLeave }))), "Leaves");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d.leaves.map((l) => ({ Employee: l.name, Type: l.code, From: l.from, To: l.to, Days: l.days, Status: l.status, Reason: l.reason }))), "Leave requests");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d.rows.map((r) => ({ ...base(r), "Hours worked": h2(r.minutes), "Days worked": r.present, "Average hours / day": h2(r.avgMinutes) }))), "Working hours");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d.rows.map((r) => ({ ...base(r), [`Days over ${h2(d.dayMinutes)} h`]: r.overtimeDays, "Overtime hours": h2(r.overtimeMinutes) }))), "Overtime");
    XLSX.writeFile(wb, `HRMS report ${from} to ${to}.xlsx`);
  };

  return (
    <section className="flex flex-col gap-6">
      <Header title="Reports" sub="Attendance, leaves, working hours and overtime by date range and department. Attendance and hours come from the Taskly worklog.">
        <Button color="primary" startContent={<Download size={15} />} isDisabled={!d?.rows.length} onPress={download}>Download Excel</Button>
      </Header>
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <Input type="date" label="From" size="sm" className="w-44" value={from} onValueChange={setFrom} />
        <Input type="date" label="To" size="sm" className="w-44" value={to} onValueChange={setTo} />
        <Autocomplete label="Department" size="sm" className="w-72" selectedKey={dept} onSelectionChange={(k) => setDept(k ? String(k) : null)} defaultItems={d?.departments ?? []} placeholder="All departments">
          {(x) => <AutocompleteItem key={String(x.id)}>{x.name}</AutocompleteItem>}
        </Autocomplete>
        <div className="flex gap-1.5">
          {[["This month", `${t.slice(0, 7)}-01`, t], ["Last 30 days", new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10), t], ["This year", `${t.slice(0, 4)}-01-01`, t]].map(([l, a, b]) => (
            <Button key={l} size="sm" variant="light" onPress={() => { setFrom(a!); setTo(b!); }}>{l}</Button>
          ))}
        </div>
      </Card>
      {loading && !d ? <div className="flex justify-center py-10"><Spinner /></div> : error ? <Card className="p-6 text-sm text-rose-600">{error}</Card> : d && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Present days" value={n1(tot.present)} hint={`${d.rows.length} people · ${day(d.from)} – ${day(d.to)}`} icon={CalendarCheck2} tone="emerald" />
            <Stat label="Leave days" value={n1(tot.leave)} hint={`${n1(tot.absent)} absent days`} icon={Umbrella} tone="ink" />
            <Stat label="Hours worked" value={Math.round(tot.minutes / 60).toLocaleString("en-IN")} icon={Timer} />
            <Stat label="Overtime hours" value={Math.round(tot.ot / 60).toLocaleString("en-IN")} hint={`beyond ${h2(d.dayMinutes)} h a day`} icon={Flame} tone="amber" />
          </div>
          <Card className="p-0">
            <div className="px-5 pt-3">
              <Tabs aria-label="Report" selectedKey={tab} onSelectionChange={(k) => setTab(String(k))}>
                <Tab key="attendance" title="Attendance">
                  <Table rows={d.rows} cols={[["Working days", (r) => r.workingDays], ["Present", (r) => n1(r.present)], ["Leave", (r) => n1(r.leave)], ["Absent", (r) => r.absent], ["Regularized", (r) => r.regularized], ["Attendance %", (r) => (r.workingDays ? `${Math.round((r.present / r.workingDays) * 100)}%` : "—")]]} />
                </Tab>
                <Tab key="leaves" title="Leaves">
                  <div className="flex flex-col gap-5 pb-5">
                    <Table rows={d.rows.filter((r) => Object.values(r.leaveByType).some(Boolean) || r.pendingLeave || r.worklogLeave)} cols={[...d.types.map((x) => [x.code, (r: Row) => n1(r.leaveByType[x.code] ?? 0) || "—"] as [string, (r: Row) => React.ReactNode]), ["Pending", (r) => n1(r.pendingLeave) || "—"], ["In worklog", (r) => n1(r.worklogLeave) || "—"]]} empty="No leave in this range" />
                    {d.leaves.length > 0 && (
                      <div className="overflow-x-auto"><p className="mb-2 text-sm font-bold">Leave requests</p>
                        <table className="w-full min-w-[720px] text-sm"><thead className="bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr>{["Employee", "Type", "Dates", "Days", "Reason", "Status"].map((x) => <th key={x} className="px-3 py-2 font-semibold">{x}</th>)}</tr></thead>
                          <tbody>{d.leaves.map((l, i) => <tr key={i} className="border-t border-ink-100 dark:border-white/5"><td className="px-3 py-2">{l.name}</td><td className="px-3 py-2">{l.code}</td><td className="px-3 py-2 tabular-nums">{day(l.from)}{l.to !== l.from ? ` – ${day(l.to)}` : ""}</td><td className="px-3 py-2 tabular-nums">{l.days}</td><td className="px-3 py-2 text-ink-600">{l.reason}</td><td className="px-3 py-2"><StatusChip s={l.status} /></td></tr>)}</tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </Tab>
                <Tab key="hours" title="Working Hours">
                  <div className="flex flex-col gap-5 pb-5">
                    <BarsChart data={[...d.rows].filter((r) => r.minutes).sort((a, b) => b.avgMinutes - a.avgMinutes).slice(0, 15).map((r) => ({ name: r.name.split(" ")[0]!, avg: h2(r.avgMinutes) }))} x="name" series={[{ key: "avg", label: "Average hours / day" }]} height={240} format={(v) => `${v} h`} />
                    <Table rows={d.rows} cols={[["Days worked", (r) => n1(r.present)], ["Hours worked", (r) => hours(r.minutes)], ["Average / day", (r) => hours(r.avgMinutes)]]} />
                  </div>
                </Tab>
                <Tab key="overtime" title="Overtime">
                  <Table rows={[...d.rows].filter((r) => r.overtimeMinutes > 0).sort((a, b) => b.overtimeMinutes - a.overtimeMinutes)} cols={[[`Days over ${h2(d.dayMinutes)} h`, (r) => r.overtimeDays], ["Overtime", (r) => hours(r.overtimeMinutes)], ["Hours worked", (r) => hours(r.minutes)]]} empty="No overtime in this range" />
                </Tab>
              </Tabs>
            </div>
          </Card>
        </>
      )}
    </section>
  );
}

function Table({ rows, cols, empty = "Nobody in this range" }: { rows: Row[]; cols: [string, (r: Row) => React.ReactNode][]; empty?: string }) {
  const [q, setQ] = useState("");
  const list = rows.filter((r) => `${r.name} ${r.department}`.toLowerCase().includes(q.toLowerCase()));
  if (!rows.length) return <p className="py-8 text-center text-sm text-ink-500">{empty}</p>;
  return (
    <div className="flex flex-col gap-3 pb-5 pt-2">
      <Input size="sm" className="w-64" placeholder="Search" value={q} onValueChange={setQ} />
      <div className="max-h-[560px] overflow-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="sticky top-0 bg-ink-50 text-left text-xs text-ink-500 dark:bg-ink-800"><tr><th className="px-3 py-2 font-semibold">Employee</th><th className="px-3 py-2 font-semibold">Department</th>{cols.map(([h]) => <th key={h} className="px-3 py-2 text-right font-semibold">{h}</th>)}</tr></thead>
          <tbody>{list.map((r) => (
            <tr key={r.userId} className="border-t border-ink-100 dark:border-white/5">
              <td className="px-3 py-2 font-semibold">{r.name}{r.employeeId && <span className="ml-1 text-[11px] font-normal text-ink-400">{r.employeeId}</span>}</td>
              <td className="max-w-[220px] truncate px-3 py-2 text-ink-500">{r.department}</td>
              {cols.map(([h, f]) => <td key={h} className="px-3 py-2 text-right tabular-nums">{f(r)}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
