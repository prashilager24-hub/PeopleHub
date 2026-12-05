/** One idea: who (or "Idea #n" on My Ideas), when, and the text (long ideas fold with Read more) */
import { useState } from "react";
import { Mail } from "lucide-react";
import { UserPhoto } from "@/components/common/UserPhoto";
import { type Idea, ago, when } from "./api";

const LONG = 280;

export function IdeaCard({ idea, mine, showPerson = true, number, fresh }: { idea: Idea; mine?: boolean; showPerson?: boolean; number?: number; fresh?: boolean }) {
  const [open, setOpen] = useState(false);
  const long = idea.text.length > LONG;
  return (
    <article className={`group relative flex min-w-0 flex-col gap-3 border bg-white p-4 transition hover:-translate-y-0.5 hover:border-brand-500/60 hover:shadow-md dark:bg-ink-800 ${fresh ? "ib-rise border-brand-500 shadow-[0_0_0_3px_rgba(255,122,48,0.15)]" : "border-ink-200 dark:border-white/10"}`}>
      <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-brand-500 opacity-0 transition group-hover:opacity-100" />
      {showPerson ? (
        <header className="flex items-center gap-3">
          <UserPhoto userId={idea.by.userId} name={idea.by.name} photo={idea.by.photo} size={36} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink-900 dark:text-white">
              {idea.by.name}{mine && <span className="ml-1.5 bg-brand-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">You</span>}
            </p>
            <p className="truncate text-xs text-ink-500">{idea.by.department || "No department"}</p>
          </div>
        </header>
      ) : (
        <header className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400"><Mail size={13} />Idea #{number ?? idea.id}</span>
          {fresh && <span className="bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">New</span>}
        </header>
      )}
      <p className={`whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-800 dark:text-white/85 ${long && !open ? "line-clamp-5" : ""}`}>{idea.text}</p>
      <footer className="mt-auto flex items-center justify-between gap-2 border-t border-ink-100 pt-2 text-xs text-ink-500 dark:border-white/10">
        <span title={when(idea.createdAt)}>{ago(idea.createdAt)} · {when(idea.createdAt).split(" · ")[1]}</span>
        {long && <button type="button" onClick={() => setOpen(!open)} className="font-semibold text-brand-700 hover:underline dark:text-brand-400">{open ? "Show less" : "Read more"}</button>}
      </footer>
    </article>
  );
}
