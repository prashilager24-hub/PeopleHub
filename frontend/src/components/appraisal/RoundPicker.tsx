import { useMemo } from "react";
import { Select, SelectItem } from "@/components/ui";
import { periodLabel } from "./format";

/** One round / share the page can show: a department in an appraisal cycle (and, for an Admin, one leader) */
export interface PickItem { department: string; period: string; leader?: string; /** things waiting for the viewer in it */ todo?: number }

/**
 * Pick what to look at with dropdowns instead of a row of buttons: the appraisal cycle, the department of that cycle and,
 * when it applies, the leader. `value` is the index of the shown item in `items`.
 */
export function RoundPicker({ items, value, onChange, withLeader = false }: { items: PickItem[]; value: number; onChange: (index: number) => void; withLeader?: boolean }) {
    const cur = items[value];
    const periods = useMemo(() => [...new Set(items.map((x) => x.period))], [items]);
    const depts = useMemo(() => {
        const m = new Map<string, number>();
        for (const x of items) if (x.period === cur?.period) m.set(x.department, (m.get(x.department) ?? 0) + (x.todo ?? 0));
        return [...m.entries()].map(([name, todo]) => ({ name, todo })).sort((a, b) => a.name.localeCompare(b.name));
    }, [items, cur?.period]);
    const leaders = useMemo(() => items.map((x, i) => ({ x, i })).filter(({ x }) => x.department === cur?.department && x.period === cur?.period && x.leader), [items, cur]);
    if (!cur || items.length < 2) return null;

    const find = (pred: (x: PickItem) => boolean) => items.findIndex(pred);
    const pickPeriod = (p: string) => { const i = find((x) => x.period === p && x.department === cur.department); onChange(i >= 0 ? i : Math.max(0, find((x) => x.period === p))); };
    const pickDept = (name: string) => onChange(Math.max(0, find((x) => x.period === cur.period && x.department === name)));

    return (
        <div className="flex flex-wrap items-end gap-3">
            <Select label="Appraisal cycle" size="sm" className="w-56" selectedKeys={new Set([cur.period])} disallowEmptySelection onSelectionChange={(k) => pickPeriod(String(Array.from(k)[0]))}>
                {periods.map((p) => <SelectItem key={p} textValue={periodLabel(p)}>{periodLabel(p)}</SelectItem>)}
            </Select>
            <Select label="Department" size="sm" className="w-72" selectedKeys={new Set([cur.department])} disallowEmptySelection onSelectionChange={(k) => pickDept(String(Array.from(k)[0]))}>
                {depts.map((d) => <SelectItem key={d.name} textValue={d.name}>{d.name}{d.todo ? ` (${d.todo} to do)` : ""}</SelectItem>)}
            </Select>
            {withLeader && leaders.length > 1 && (
                <Select label="Leader" size="sm" className="w-56" selectedKeys={new Set([String(value)])} disallowEmptySelection onSelectionChange={(k) => onChange(Number(Array.from(k)[0]))}>
                    {leaders.map(({ x, i }) => <SelectItem key={String(i)} textValue={x.leader}>{x.leader}</SelectItem>)}
                </Select>
            )}
        </div>
    );
}
