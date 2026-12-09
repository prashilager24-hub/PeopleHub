/**
 * An idea's text, laid out for reading: the plain text people type is read for structure, nothing is stored differently.
 *   first short line (no full stop)  → title          "# Title" / "## Section"  → headings
 *   a short line ending with ":"     → section heading  "Problem: text"            → label + text
 *   "- ", "* ", "• "                 → points          "1. ", "1) ", "a) "        → numbered steps
 *   "> "                             → quote           **bold** and links          → inline
 */
import { Fragment, type ReactNode } from "react";

type Block =
  | { t: "title" | "head"; text: string }
  | { t: "p"; lines: string[] }
  | { t: "ul" | "ol"; items: string[] }
  | { t: "kv"; label: string; text: string }
  | { t: "quote"; lines: string[] };

const BULLET = /^\s*(?:[-*•–·]|•)\s+(.*)$/;
const NUMBER = /^\s*(?:\d{1,2}|[a-zA-Z])[.)]\s+(.*)$/;
const HASH = /^\s*(#{1,3})\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;
const LABEL = /^([A-Z][\w &/'’-]{1,28}):\s+(.+)$/;
const isCaps = (l: string) => /[A-Z]/.test(l) && l === l.toUpperCase() && l.length <= 60 && !/[.!?]$/.test(l);

export function parseIdea(text: string): Block[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: Block[] = [];
  const last = () => out[out.length - 1];
  let seenContent = false;
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) { out.push({ t: "p", lines: [] }); return; } // a gap ends a paragraph or a list
    const rest = lines.slice(i + 1).some((l) => l.trim());
    let m: RegExpMatchArray | null;
    if ((m = line.match(HASH))) out.push({ t: m[1]!.length === 1 && !seenContent ? "title" : "head", text: m[2]! });
    else if ((m = line.match(BULLET))) { const b = last(); if (b?.t === "ul") b.items.push(m[1]!); else out.push({ t: "ul", items: [m[1]!] }); }
    else if ((m = line.match(NUMBER)) && (last()?.t === "ol" || /^\s*(1|a|A)[.)]/.test(line))) { const b = last(); if (b?.t === "ol") b.items.push(m[1]!); else out.push({ t: "ol", items: [m[1]!] }); }
    else if ((m = line.match(QUOTE))) { const b = last(); if (b?.t === "quote") b.lines.push(m[1]!); else out.push({ t: "quote", lines: [m[1]!] }); }
    else if (line.endsWith(":") && line.length <= 80 && rest) out.push({ t: "head", text: line.slice(0, -1) });
    else if ((m = line.match(LABEL))) out.push({ t: "kv", label: m[1]!, text: m[2]! });
    else if (!seenContent && rest && line.length <= 90 && !/[.!?,;]$/.test(line)) out.push({ t: "title", text: line });
    else if (isCaps(line) && rest) out.push({ t: "head", text: line });
    else { const b = last(); if (b?.t === "p" && b.lines.length) b.lines.push(line); else out.push({ t: "p", lines: [line] }); }
    seenContent = true;
  });
  return out.filter((b) => !(b.t === "p" && b.lines.length === 0));
}

/** One line for lists and tables: the title, or the start of the text, without markers */
export function ideaHeadline(text: string): string {
  const first = parseIdea(text)[0];
  if (!first) return text;
  const plain = (s: string) => s.replace(/\*\*/g, "");
  switch (first.t) {
    case "title": case "head": return plain(first.text);
    case "kv": return plain(`${first.label}: ${first.text}`);
    case "p": case "quote": return plain(first.lines.join(" "));
    case "ul": case "ol": return plain(first.items.join(" · "));
  }
}

/** **bold** and links */
function inline(s: string): ReactNode {
  return s.split(/(\*\*[^*]+\*\*|https?:\/\/[^\s)]+)/g).map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i} className="font-bold text-ink-900 dark:text-white">{part.slice(2, -2)}</strong>;
    if (/^https?:\/\//.test(part)) return <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="break-all font-semibold text-brand-700 underline decoration-brand-300 underline-offset-2 hover:decoration-brand-600">{part}</a>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

export function IdeaText({ text }: { text: string }) {
  const blocks = parseIdea(text);
  return (
    <div className="flex flex-col gap-3.5 text-[15px] leading-relaxed text-ink-800 dark:text-white/85">
      {blocks.map((b, i) => {
        switch (b.t) {
          case "title":
            return (
              <h2 key={i} className="text-xl font-extrabold leading-snug tracking-tight text-ink-900 dark:text-white">
                {inline(b.text)}
                <span aria-hidden className="mt-2 block h-1 w-12 bg-brand-500" />
              </h2>
            );
          case "head":
            return <h3 key={i} className="mt-1 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-400"><span aria-hidden className="h-3.5 w-1 bg-brand-500" />{inline(b.text)}</h3>;
          case "kv":
            return (
              <div key={i} className="grid gap-1 border-l-[3px] border-brand-500 bg-[#fff6ee] px-3.5 py-2.5 dark:bg-white/5 sm:grid-cols-[150px_1fr] sm:gap-3">
                <span className="text-xs font-extrabold uppercase tracking-wider text-brand-700 dark:text-brand-400 sm:pt-0.5">{b.label}</span>
                <span className="break-words">{inline(b.text)}</span>
              </div>
            );
          case "ul":
            return (
              <ul key={i} className="flex flex-col gap-2">
                {b.items.map((it, k) => <li key={k} className="flex gap-3"><span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 rotate-45 bg-brand-500" /><span className="min-w-0 break-words">{inline(it)}</span></li>)}
              </ul>
            );
          case "ol":
            return (
              <ol key={i} className="flex flex-col gap-2">
                {b.items.map((it, k) => <li key={k} className="flex gap-3"><span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center bg-ink-900 text-[11px] font-extrabold text-brand-400">{k + 1}</span><span className="min-w-0 break-words">{inline(it)}</span></li>)}
              </ol>
            );
          case "quote":
            return <blockquote key={i} className="border-l-4 border-ink-300 bg-ink-50 px-4 py-2 italic text-ink-700 dark:border-white/20 dark:bg-white/5 dark:text-white/75">{b.lines.map((l, k) => <p key={k}>{inline(l)}</p>)}</blockquote>;
          case "p":
            return <p key={i} className="break-words">{b.lines.map((l, k) => <Fragment key={k}>{k > 0 && <br />}{inline(l)}</Fragment>)}</p>;
        }
      })}
    </div>
  );
}
