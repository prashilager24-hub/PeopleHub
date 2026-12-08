/** Building blocks of My Profile: a section card (view ↔ edit), read-only values, masked values, form fields */
import { useState, type ReactNode } from "react";
import { CheckCircle2, Eye, EyeOff, Lock, Pencil } from "lucide-react";
import { cn } from "@heroui/theme";

import { addToast, Button, Input, Select, SelectItem } from "@/components/ui";
import { errorText } from "@/components/access/api";
import { today } from "./api";

/** A value on the read-only side; an empty value shows a dash */
export const View = ({ label, children, wide }: { label: string; children?: ReactNode; wide?: boolean }) => (
    <div className={cn("min-w-0", wide && "sm:col-span-2 lg:col-span-3")}>
        <p className="text-[11px] font-medium text-ink-500 dark:text-ink-400">{label}</p>
        <div className="mt-0.5 break-words text-sm font-medium text-ink-900 dark:text-white">{children || children === 0 ? children : <span className="text-ink-300 dark:text-ink-600">—</span>}</div>
    </div>
);

/** A sensitive value: masked, with an eye to show it */
export function Secret({ value, masked }: { value: string; masked: string }) {
    const [show, setShow] = useState(false);
    if (!value) return null;
    return (
        <span className="inline-flex items-center gap-2">
            <span className="font-mono tracking-wide">{show ? value : masked}</span>
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide" : "Show"} className="text-ink-400 hover:text-brand-600 focus-ring">{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
        </span>
    );
}

export const Grid = ({ children, cols = 3 }: { children: ReactNode; cols?: 2 | 3 }) => (
    <div className={cn("grid gap-x-6 gap-y-4 sm:grid-cols-2", cols === 3 && "lg:grid-cols-3")}>{children}</div>
);

/** A labelled group inside a card (e.g. "Present address") */
export const Group = ({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) => (
    <div className="min-w-0">
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-ink-100 pb-1.5 dark:border-white/10">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-700 dark:text-ink-200">{title}</p>{right}
        </div>
        {children}
    </div>
);

// ── form fields ──
export function Txt({ label, value, onChange, err, placeholder, upper, max, type = "text", hint }: { label: string; value: string; onChange: (v: string) => void; err?: string; placeholder?: string; upper?: boolean; max?: number; type?: string; hint?: string }) {
    return (
        <Input size="sm" label={label} labelPlacement="outside" placeholder={placeholder ?? " "} type={type} value={value} maxLength={max}
            onValueChange={(v) => onChange(upper ? v.toUpperCase() : v)} isInvalid={!!err} errorMessage={err} description={!err ? hint : undefined} />
    );
}
export function DateField({ label, value, onChange, err, future }: { label: string; value: string; onChange: (v: string) => void; err?: string; future?: boolean }) {
    return <Input size="sm" type="date" label={label} labelPlacement="outside" placeholder=" " max={future ? undefined : today()} value={value} onValueChange={onChange} isInvalid={!!err} errorMessage={err} />;
}
export function Pick({ label, value, onChange, options, err }: { label: string; value: string; onChange: (v: string) => void; options: string[]; err?: string }) {
    return (
        <Select size="sm" label={label} labelPlacement="outside" placeholder="Select" selectedKeys={value ? [value] : []} isInvalid={!!err} errorMessage={err}
            onSelectionChange={(k) => onChange(String([...k][0] ?? ""))}>
            {options.map((o) => <SelectItem key={o}>{o}</SelectItem>)}
        </Select>
    );
}

/**
 * A section of the sheet. Reading: `view`. Editing (only if allowed): `form` on a draft copy; Save sends it and the
 * card shows the saved values. `invalid` lists what blocks saving (the fields themselves show why).
 */
export function SectionCard<T>({ id, icon, title, sub, value, canEdit, locked, status, view, form, invalid, save, start }: {
    id: string; icon: ReactNode; title: string; sub?: string; value: T; canEdit?: boolean; locked?: string; status?: { done: number; total: number };
    view: (v: T) => ReactNode; form?: (d: T, set: (d: T) => void) => ReactNode; invalid?: (d: T) => boolean; save?: (d: T) => Promise<unknown>; start?: (v: T) => T;
}) {
    const [draft, setDraft] = useState<T | null>(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const editing = draft !== null;
    const complete = status && status.done === status.total;

    const submit = async () => {
        if (!draft || !save) return;
        if (invalid?.(draft)) { setErr("Fix the highlighted fields first."); return; }
        setBusy(true); setErr("");
        try { await save(draft); setDraft(null); addToast({ title: `${title} saved`, color: "success" }); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
    };

    return (
        <section id={id} className={cn("scroll-mt-20 border bg-white transition-colors dark:bg-ink-900", editing ? "border-brand-400 shadow-[0_0_0_3px_rgba(255,106,31,0.12)]" : "border-ink-200 dark:border-white/10")}>
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-3.5 dark:border-white/10">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">{icon}</span>
                    <div className="min-w-0">
                        <h2 className="text-[15px] font-bold text-ink-900 dark:text-white">{title}</h2>
                        {sub && <p className="text-xs text-ink-500">{sub}</p>}
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {locked && <span className="inline-flex items-center gap-1.5 bg-ink-100 px-2.5 py-1 text-[11px] font-semibold text-ink-600 dark:bg-white/10 dark:text-ink-300"><Lock size={12} />{locked}</span>}
                    {status && !editing && (complete
                        ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600"><CheckCircle2 size={14} />Complete</span>
                        : <span className="text-xs font-semibold text-amber-600">{status.done} of {status.total} filled</span>)}
                    {canEdit && form && !editing && <Button size="sm" variant="bordered" startContent={<Pencil size={13} />} onPress={() => { setErr(""); setDraft(start ? start(structuredClone(value)) : structuredClone(value)); }}>Edit</Button>}
                </div>
            </header>
            <div className="px-5 py-5">
                {editing && form ? form(draft as T, setDraft) : view(value)}
                {editing && (
                    <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-ink-100 pt-4 dark:border-white/10">
                        {err && <p className="mr-auto text-sm font-medium text-rose-600" role="alert">{err}</p>}
                        <Button size="sm" variant="bordered" isDisabled={busy} onPress={() => { setDraft(null); setErr(""); }}>Cancel</Button>
                        <Button size="sm" color="primary" isLoading={busy} onPress={submit}>Save</Button>
                    </div>
                )}
            </div>
        </section>
    );
}
