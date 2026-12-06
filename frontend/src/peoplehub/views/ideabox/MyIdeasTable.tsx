/** My Ideas as a table: number, the idea, files, status, when, View. A click on a row (or View) opens the idea window. */
import { useState } from "react";
import { Eye } from "lucide-react";
import { Pagination } from "@/components/ui";
import { FileBadge } from "./files";
import { ideaHeadline } from "./IdeaText";
import { StatusBadge } from "./status";
import { type Idea, ago, when } from "./api";

const PER_PAGE = 10;

export function MyIdeasTable({ ideas, newId, onOpen }: { ideas: Idea[]; newId: number | null; onOpen: (index: number) => void }) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(ideas.length / PER_PAGE));
  const at = Math.min(page, pages);
  const start = (at - 1) * PER_PAGE;
  const rows = ideas.slice(start, start + PER_PAGE);
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-800">
        <table className="w-full min-w-[820px] table-fixed text-sm">
          <thead className="bg-ink-900 text-left text-[11px] uppercase tracking-wider text-white/80">
            <tr>
              <th className="w-[70px] px-4 py-3 font-bold">#</th>
              <th className="px-4 py-3 font-bold">Idea</th>
              <th className="w-[110px] px-4 py-3 font-bold">Files</th>
              <th className="w-[140px] px-4 py-3 font-bold">Status</th>
              <th className="w-[170px] px-4 py-3 font-bold">Submitted on</th>
              <th className="relative w-[100px] px-4 py-3 text-right font-bold"><span className="sr-only">Action</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((i, k) => {
              const index = start + k;
              const [day, time] = when(i.createdAt).split(" · ");
              return (
                <tr key={i.id} onClick={() => onOpen(index)} className={`group cursor-pointer border-t border-ink-100 transition hover:bg-[#fff6ee] dark:border-white/5 dark:hover:bg-white/5 ${i.id === newId ? "ib-rise bg-emerald-50/60" : ""}`}>
                  <td className="relative px-4 py-3 align-top">
                    <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-brand-500 opacity-0 transition group-hover:opacity-100" />
                    <span className="font-mono text-xs font-bold text-ink-500">#{ideas.length - index}</span>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <p className="truncate font-semibold text-ink-900 dark:text-white">{ideaHeadline(i.text)}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-500">{i.text.replace(/\*\*/g, "").replace(/\s+/g, " ").slice(0, 220)}</p>
                    {i.reason && <p className="mt-1 truncate text-xs italic text-ink-500" title={i.reason}>Reason: {i.reason}</p>}
                  </td>
                  <td className="px-4 py-3 align-top">
                    {i.files.length ? (
                      <span className="flex items-center gap-1" title={i.files.map((f) => f.name).join("\n")}>
                        {i.files.slice(0, 3).map((f) => <FileBadge key={f.id} name={f.name} size={22} />)}
                        {i.files.length > 3 && <span className="text-xs font-semibold text-ink-500">+{i.files.length - 3}</span>}
                      </span>
                    ) : <span className="text-xs text-ink-400">—</span>}
                  </td>
                  <td className="px-4 py-3 align-top"><StatusBadge status={i.status} size="sm" /></td>
                  <td className="px-4 py-3 align-top">
                    <p className="font-medium text-ink-800 dark:text-white/85">{day}</p>
                    <p className="text-xs text-ink-500">{time} · {ago(i.createdAt)}</p>
                  </td>
                  <td className="px-4 py-3 text-right align-top">
                    <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(index); }}
                      className="inline-flex items-center gap-1.5 bg-ink-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-brand-500 group-hover:bg-brand-500">
                      <Eye size={13} />View
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
          <span>Showing {start + 1}–{Math.min(start + PER_PAGE, ideas.length)} of {ideas.length}</span>
          <Pagination showControls page={at} total={pages} onChange={setPage} variant="light" />
        </div>
      )}
    </div>
  );
}
