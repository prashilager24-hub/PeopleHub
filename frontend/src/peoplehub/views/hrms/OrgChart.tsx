/**
 * People Hub → HRMS → Org Chart: who reports to whom, from each active person's reporting manager. Expand / collapse,
 * search to find someone (their chain opens and they are highlighted).
 */
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Minus, Network, Plus, Search } from "lucide-react";
import { Button, Card, Input, Spinner } from "@/components/ui";
import { Avatar, BASE, Empty, Header, useLoad } from "./common";

interface P { userId: number; name: string; designation: string | null; employeeId: string | null; role: string | null; department: string; managerId: number | null }

export default function OrgChartPage() {
  const { d, loading, error } = useLoad<{ people: P[] }>(`${BASE}/org-chart`);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [focus, setFocus] = useState<number | null>(null);
  const { kids, roots, byId, size } = useMemo(() => {
    const people = d?.people ?? [];
    const byId = new Map(people.map((p) => [p.userId, p]));
    const kids = new Map<number, P[]>();
    for (const p of people) if (p.managerId) kids.set(p.managerId, [...(kids.get(p.managerId) ?? []), p]);
    for (const v of kids.values()) v.sort((a, b) => a.name.localeCompare(b.name));
    const size = new Map<number, number>();
    const count = (id: number): number => { if (size.has(id)) return size.get(id)!; const n = (kids.get(id) ?? []).reduce((s, k) => s + 1 + count(k.userId), 0); size.set(id, n); return n; };
    people.forEach((p) => count(p.userId));
    // top: people with no manager; the biggest trees first, people with nobody under them at the end
    const roots = people.filter((p) => !p.managerId).sort((a, b) => (size.get(b.userId)! - size.get(a.userId)!) || a.name.localeCompare(b.name));
    return { kids, roots, byId, size };
  }, [d]);
  // the first level open by default
  useEffect(() => { if (d && open.size === 0) setOpen(new Set(roots.filter((r) => (size.get(r.userId) ?? 0) > 0).map((r) => r.userId))); }, [d]); // eslint-disable-line react-hooks/exhaustive-deps

  const matches = q.trim().length >= 2 ? (d?.people ?? []).filter((p) => `${p.name} ${p.designation ?? ""} ${p.department}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8) : [];
  const show = (id: number) => {
    const next = new Set(open);
    let m = byId.get(id)?.managerId ?? null;
    while (m) { next.add(m); m = byId.get(m)?.managerId ?? null; }
    setOpen(next); setFocus(id); setQ("");
    setTimeout(() => document.getElementById(`org-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
  };
  const toggle = (id: number) => { const n = new Set(open); if (n.has(id)) n.delete(id); else n.add(id); setOpen(n); };
  const all = (on: boolean) => setOpen(on ? new Set([...kids.keys()]) : new Set());

  if (loading && !d) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!d) return <Card className="p-10 text-center text-sm text-rose-600">{error}</Card>;
  const top = roots.filter((r) => (size.get(r.userId) ?? 0) > 0);
  const loose = roots.filter((r) => (size.get(r.userId) ?? 0) === 0);

  const Node = ({ p, depth }: { p: P; depth: number }) => {
    const ch = kids.get(p.userId) ?? [];
    const isOpen = open.has(p.userId);
    return (
      <li className="relative">
        <div id={`org-${p.userId}`} className={`flex items-center gap-3 border px-3 py-2 ${focus === p.userId ? "border-brand-500 bg-brand-50 dark:bg-brand-500/15" : "border-ink-200 bg-white dark:border-white/10 dark:bg-ink-900"}`}>
          {ch.length ? (
            <button type="button" aria-label={isOpen ? `Collapse ${p.name}` : `Expand ${p.name}`} onClick={() => toggle(p.userId)} className="text-ink-500 hover:text-ink-900">{isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</button>
          ) : <span className="w-4" />}
          <Avatar name={p.name} size={34} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-ink-900 dark:text-white">{p.name}</p>
            <p className="truncate text-xs text-ink-500">{[p.designation ?? p.role, p.department].filter(Boolean).join(" · ")}</p>
          </div>
          {ch.length > 0 && <span className="shrink-0 text-[11px] text-ink-500">{ch.length} direct{(size.get(p.userId) ?? 0) > ch.length ? ` · ${size.get(p.userId)} in all` : ""}</span>}
        </div>
        {isOpen && ch.length > 0 && (
          <ul className="ml-5 mt-2 flex flex-col gap-2 border-l border-ink-200 pl-5 dark:border-white/10" style={{ maxWidth: `calc(100% - ${depth * 4}px)` }}>
            {ch.map((k) => <Node key={k.userId} p={k} depth={depth + 1} />)}
          </ul>
        )}
      </li>
    );
  };

  return (
    <section className="flex flex-col gap-6">
      <Header title="Org Chart" sub={`Who reports to whom, from each person's reporting manager. ${d.people.length} people.`}>
        <Button size="sm" variant="bordered" startContent={<Plus size={14} />} onPress={() => all(true)}>Expand all</Button>
        <Button size="sm" variant="bordered" startContent={<Minus size={14} />} onPress={() => all(false)}>Collapse all</Button>
      </Header>
      <Card className="flex flex-col gap-4 p-5">
        <div className="relative max-w-md">
          <Input size="sm" placeholder="Find someone" value={q} onValueChange={setQ} startContent={<Search size={14} className="text-ink-400" />} />
          {matches.length > 0 && (
            <ul className="absolute z-20 mt-1 w-full border border-ink-200 bg-white shadow-pop dark:border-white/10 dark:bg-ink-900">
              {matches.map((m) => <li key={m.userId}><button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-ink-50 dark:hover:bg-white/5" onClick={() => show(m.userId)}><b>{m.name}</b> <span className="text-ink-500">· {m.department || m.role}</span></button></li>)}
            </ul>
          )}
        </div>
        {top.length === 0 ? <Empty icon={Network} title="No reporting lines yet" text="Set each person's reporting manager in Access Management → Users." /> : (
          <ul className="flex flex-col gap-2">{top.map((r) => <Node key={r.userId} p={r} depth={0} />)}</ul>
        )}
        {loose.length > 0 && (
          <div className="border-t border-ink-200 pt-4 dark:border-white/10">
            <p className="mb-2 text-sm font-bold">No reporting manager set ({loose.length})</p>
            <div className="flex flex-wrap gap-2">{loose.map((p) => <span key={p.userId} id={`org-${p.userId}`} className={`border px-2 py-1 text-xs ${focus === p.userId ? "border-brand-500 bg-brand-50" : "border-ink-200 dark:border-white/10"}`}>{p.name}</span>)}</div>
          </div>
        )}
      </Card>
    </section>
  );
}
