import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Eye } from "lucide-react";
import { formatDistanceToNowStrict } from "date-fns";
import { cn } from "@heroui/theme";

import { notificationsApi, type Level, type MyNotification } from "./api";

const DOT: Record<Level, string> = { info: "bg-sky-500", success: "bg-emerald-500", warning: "bg-amber-500", urgent: "bg-rose-600" };

/**
 * The bell's notifications as a small moving list (the bottom half of HR Activity on My Space, for everyone).
 * Moves up slowly like the HR Activity ticker, pauses on hover; a click (or View) opens the page where to act and marks it read.
 */
export default function NotificationsPanel({ height = 190 }: { height?: number }) {
    const nav = useNavigate();
    const [items, setItems] = useState<MyNotification[] | null>(null);
    const load = useCallback(() => { notificationsApi.mine().then(setItems).catch(() => setItems([])); }, []);
    useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);

    const open = (n: MyNotification) => {
        if (!n.read) { setItems((l) => l?.map((x) => (x.id === n.id ? { ...x, read: true } : x)) ?? l); notificationsApi.read(n.id).catch(load); }
        if (!n.linkUrl) return;
        if (n.linkUrl.startsWith("/")) nav(n.linkUrl); else window.open(n.linkUrl, "_blank", "noreferrer");
    };

    const list = (items ?? []).slice(0, 12);
    const unread = list.filter((n) => !n.read).length;
    const move = list.length > 3; // a short list stands still

    const row = (n: MyNotification, copy: number) => (
        <li key={`${copy}-${n.id}`} aria-hidden={copy === 1} className="flex items-start gap-2 py-2 hover:bg-ink-50 dark:hover:bg-white/5" data-note={copy === 0 ? n.id : undefined}>
            <button type="button" tabIndex={copy === 1 ? -1 : 0} onClick={() => open(n)} title={n.body || n.title} className="flex min-w-0 flex-1 items-start gap-2.5 text-left focus-ring">
                <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", DOT[n.level] ?? DOT.info, n.read && "opacity-30")} aria-hidden />
                <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-[13px] text-ink-900 dark:text-white", n.read ? "font-medium" : "font-semibold")}>{n.title}</span>
                    <span className="block text-[11px] text-ink-400">{formatDistanceToNowStrict(new Date(n.createdAt), { addSuffix: true })}</span>
                </span>
            </button>
            {n.linkUrl && (
                <button type="button" tabIndex={copy === 1 ? -1 : 0} onClick={() => open(n)} aria-label={`View: ${n.title}`}
                    className="mt-0.5 inline-flex shrink-0 items-center gap-1 border border-brand-200 bg-brand-50 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-brand-700 hover:bg-brand-500 hover:text-white focus-ring dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300">
                    <Eye size={12} />View
                </button>
            )}
        </li>
    );

    return (
        <div className="flex min-w-0 flex-col">
            <div className="mb-1 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-ink-900 dark:text-white">
                    Notifications
                    {unread > 0 && <span className="bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{unread} new</span>}
                </h2>
                <Bell size={15} className="text-ink-400" aria-hidden />
            </div>
            {items === null ? <p className="py-4 text-xs text-ink-400">Loading…</p>
                : list.length === 0 ? <p className="flex items-center gap-2 py-4 text-xs text-ink-400"><Bell size={14} />You are all caught up</p>
                : (
                    <div className={cn("hr-ticker-wrap relative overflow-hidden", move && "[mask-image:linear-gradient(to_bottom,transparent,black_8%,black_92%,transparent)]")} style={{ height }}>
                        <ul className={cn("flex flex-col", move && "hr-ticker")} style={{ ["--hr-dur" as string]: `${list.length * 4}s` }}>
                            {(move ? [0, 1] : [0]).flatMap((copy) => list.map((n) => row(n, copy)))}
                        </ul>
                    </div>
                )}
        </div>
    );
}
