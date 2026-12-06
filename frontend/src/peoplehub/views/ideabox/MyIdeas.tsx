/**
 * Idea Box → My Ideas: 60 / 40. On the left the TapMind board with the Idea Box and the challenge (what to bring, what to
 * leave out); on the right the idea form. Press Submit: an envelope flies like a jet into the box's slot, then a green
 * thank-you that goes away by itself after 10 seconds. A person can drop a limited number of ideas a month (Settings).
 * Below: everything they submitted, as a table; a row opens the idea window. Only their own ideas appear here.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowDown, ArrowRight, Ban, CalendarClock, Lightbulb, Mail, Paperclip, PartyPopper, Rocket, UploadCloud, Users } from "lucide-react";
import { Button, Spinner, Textarea } from "@/components/ui";
import { hasModuleAccess } from "@/lib/permissions";
import { IdeaBoxArt } from "./IdeaBoxArt";
import { MyIdeasTable } from "./MyIdeasTable";
import { IdeaModal } from "./IdeaModal";
import { AttachPicker, useFileDrop } from "./files";
import { ideaHeadline } from "./IdeaText";
import { EnvelopeFlight, type Flight } from "./EnvelopeFlight";
import { SubmitButton } from "./SubmitButton";
import { IDEA_MAX, IDEA_MIN, type Idea, type Quota, ago, checkFiles, errText, ideaApi } from "./api";
import { ALL_IDEAS_PAGE, DARK_BTN, MY_IDEAS_PAGE, canSeeAllIdeas } from "./pages";

/** The challenge: what the box is for, and what it is not for */
const TODO = ["Ways to cut cost and save money", "Ways to earn more revenue", "Smarter, leaner ways to run the business"];
const NOT_TODO = ["Personal or day-to-day complaints", "Small routine issues"];

/** The thank-you goes away by itself after this long */
const THANKS_MS = 10_000;

export function MyIdeas() {
  const nav = useNavigate();
  const canSubmit = hasModuleAccess(MY_IDEAS_PAGE.access, "create");
  const canAll = canSeeAllIdeas();
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [burst, setBurst] = useState(0);
  const [landed, setLanded] = useState<Idea | null>(null);
  const [newId, setNewId] = useState<number | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [openAt, setOpenAt] = useState<number | null>(null);
  const pending = useRef<Idea | null>(null);
  const slotRef = useRef<SVGPolygonElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(() => {
    setLoadErr("");
    ideaApi.mine().then((r) => { setIdeas(r.ideas); setQuota(r.quota); }).catch((e) => setLoadErr(errText(e, "Could not load your ideas.")));
  }, []);
  useEffect(load, [load]);

  // the thank-you goes after 10 seconds (the clock waits while the idea window is open)
  useEffect(() => {
    if (!landed || openAt != null) return;
    const t = setTimeout(() => setLanded(null), THANKS_MS);
    return () => clearTimeout(t);
  }, [landed, openAt]);

  const total = ideas?.length ?? 0;
  const len = text.trim().length;
  const closed = !!quota && quota.left <= 0;
  const submit = async () => {
    if (busy || flight) return;
    if (closed) return setErr(`You have used all ${quota?.limit} ideas for this month.`);
    if (len < IDEA_MIN) return setErr(`Idea must have at least ${IDEA_MIN} characters.`);
    if (len > IDEA_MAX) return setErr(`Idea must have at most ${IDEA_MAX} characters.`);
    setBusy(true); setErr("");
    try {
      const saved = await ideaApi.submit(text, files);
      pending.current = saved;
      // keep the box in view, then fly from the button to the slot
      boxRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      await new Promise((r) => setTimeout(r, 150));
      const b = sendRef.current?.getBoundingClientRect(), s = slotRef.current?.getBoundingClientRect();
      setText(""); setFiles([]);
      if (b && s) setFlight({ key: Date.now(), from: { x: b.left + b.width / 2, y: b.top + b.height / 2 }, to: { x: s.left + s.width / 2, y: s.top + s.height / 2 } });
      else onLanded();
    } catch (e) {
      setErr(errText(e, "Could not submit your idea. Try again."));
      load(); // the limit may have been reached from another tab
    } finally {
      setBusy(false);
    }
  };

  // the envelope is in the box: lid jumps, green celebration, the idea joins the list
  const onLanded = () => {
    const idea = pending.current;
    pending.current = null;
    setFlight(null);
    setBurst((n) => n + 1);
    if (!idea) return;
    setLanded(idea);
    setNewId(idea.id);
    setIdeas((list) => [idea, ...(list ?? [])]);
    setQuota((q) => (q ? { ...q, used: q.used + 1, left: Math.max(0, q.left - 1) } : q));
  };

  const addFiles = (list: File[]) => {
    const next = [...files, ...list];
    const e = checkFiles(next);
    setErr(e);
    if (!e) setFiles(next);
  };
  const drop = useFileDrop(addFiles, canSubmit && !flight && !busy && !closed);

  const sendState = busy ? "sending" : flight ? "flying" : len >= IDEA_MIN ? "ready" : "idle";

  return (
    <div className="flex flex-col gap-5">
      {/* ── 60 / 40: the Idea Box and the idea form ── */}
      <section className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        {/* ── 60: the TapMind board, the box in the centre, the challenge ── */}
        <div className="relative flex min-w-0 flex-col overflow-hidden bg-ink-900 text-white">
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(255,106,31,0.35),transparent_50%),radial-gradient(circle_at_0%_100%,rgba(255,106,31,0.2),transparent_45%),radial-gradient(circle_at_50%_45%,rgba(255,122,48,0.12),transparent_45%)]" />
          <img src="/Tapmind.ico" alt="" aria-hidden className="pointer-events-none absolute -bottom-16 -right-12 h-[300px] w-[300px] rotate-[-12deg] select-none opacity-[0.12]" />
          <img src="/Tapmind.ico" alt="" aria-hidden className="pointer-events-none absolute -left-12 -top-14 h-[170px] w-[170px] rotate-[14deg] select-none opacity-[0.08]" />

          <div className="relative flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-400">TapMind Idea Box</p>
              <h1 className="mt-0.5 text-3xl font-extrabold leading-tight tracking-tight">Got an idea? <span className="text-brand-400">Drop it in.</span></h1>
              <p className="mt-1 max-w-xl text-sm text-white/70">Share an idea that helps TapMind save money or earn more. If we put it to work, you earn Kudos points.</p>
            </div>
            {ideas && (
              <span className="inline-flex items-center gap-2 bg-white/10 px-3 py-1.5 text-xs font-semibold ring-1 ring-white/15">
                <Lightbulb size={14} className="text-brand-400" />
                You have dropped <span key={total} className="ib-pop text-sm font-extrabold text-brand-400">{total}</span> {total === 1 ? "idea" : "ideas"}
              </span>
            )}
          </div>

          <div ref={boxRef} className="relative -mt-3 px-5">
            <IdeaBoxArt ready={len >= IDEA_MIN && !flight} burst={burst} slotRef={slotRef} />
          </div>

          {/* the challenge */}
          <div className="relative mt-auto grid gap-3 px-5 pb-5 sm:grid-cols-2">
            <div className="bg-white/[0.07] p-4 ring-1 ring-emerald-400/30">
              <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.16em] text-emerald-300"><Rocket size={14} />Ideas we are looking for</p>
              <ul className="mt-2 flex flex-col gap-1.5 text-sm text-white/90">
                {TODO.map((t) => <li key={t} className="flex items-center gap-2"><span aria-hidden className="h-1.5 w-1.5 bg-emerald-400" />{t}</li>)}
              </ul>
            </div>
            <div className="bg-white/[0.07] p-4 ring-1 ring-rose-400/30">
              <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.16em] text-rose-300"><Ban size={14} />Please keep out of the box</p>
              <ul className="mt-2 flex flex-col gap-1.5 text-sm text-white/90">
                {NOT_TODO.map((t) => <li key={t} className="flex items-center gap-2"><span aria-hidden className="h-1.5 w-1.5 bg-rose-400" />{t}</li>)}
              </ul>
              <p className="mt-2 text-xs text-white/50">Take these to your manager or HR instead.</p>
            </div>
          </div>
        </div>

        {/* ── 40: the idea form ── */}
        <div className="flex min-w-0 flex-col border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-800">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-5 py-3 dark:border-white/10">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink-900 dark:text-white"><Lightbulb size={18} className="text-brand-500" />Your idea</h2>
            {quota && (
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold ring-1 ${closed ? "bg-rose-50 text-rose-700 ring-rose-300" : quota.left <= 1 ? "bg-amber-50 text-amber-800 ring-amber-300" : "bg-emerald-50 text-emerald-700 ring-emerald-300"}`}>
                <CalendarClock size={13} />{quota.left} of {quota.limit} left this month
              </span>
            )}
          </div>

          <div className="flex flex-1 flex-col justify-center p-5">
            {landed && !flight ? (
              <div key={`${landed.id}-${openAt == null}`} className="ib-rise overflow-hidden border border-emerald-200 bg-white text-ink-900 shadow-xl" role="status">
                <div className="ib-green-bar h-1.5" />
                <div className="flex flex-col items-center gap-3 p-5 text-center">
                  <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden>
                    <circle cx="28" cy="28" r="24" fill="#10b98122" />
                    <circle className="ib-check-circle" cx="28" cy="28" r="24" fill="none" stroke="#10b981" strokeWidth="3.5" strokeLinecap="round" transform="rotate(-90 28 28)" />
                    <path className="ib-check-tick" d="M17 29 L25 37 L40 21" fill="none" stroke="#10b981" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <div>
                    <p className="inline-flex items-center gap-2 text-lg font-extrabold text-emerald-700"><PartyPopper size={20} />Idea received! It is in the box.</p>
                    <p className="text-sm text-ink-500">Thank you for thinking about the business. Your leaders and HR have been told. If it is implemented, you earn Kudos points.</p>
                  </div>
                  <blockquote className="w-full border-l-4 border-emerald-500 bg-emerald-50 px-4 py-2.5 text-left">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Idea #{total} · {ago(landed.createdAt)}</p>
                    <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-ink-800">{ideaHeadline(landed.text)}</p>
                    {landed.files.length > 0 && <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><Paperclip size={12} />{landed.files.length} {landed.files.length === 1 ? "file" : "files"} attached</p>}
                  </blockquote>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button size="sm" variant="bordered" startContent={<Mail size={14} />} onPress={() => setOpenAt(0)}>Open this idea</Button>
                    <Button size="sm" variant="bordered" startContent={<ArrowDown size={14} />} onPress={() => listRef.current?.scrollIntoView({ behavior: "smooth" })}>View my ideas</Button>
                    {canSubmit && !closed && <Button size="sm" className={DARK_BTN} startContent={<Lightbulb size={14} />} onPress={() => { setLanded(null); setTimeout(() => inputRef.current?.focus(), 0); }}>Drop another idea</Button>}
                  </div>
                  {/* the 10 second clock */}
                  <div className="h-1 w-full bg-emerald-100" aria-hidden><div className="ib-countdown h-full bg-emerald-500" style={{ animationDuration: `${THANKS_MS}ms`, animationPlayState: openAt != null ? "paused" : "running" }} /></div>
                </div>
              </div>
            ) : canSubmit && closed ? (
              <div className="flex flex-col items-center gap-2 border border-dashed border-ink-300 p-6 text-center dark:border-white/15">
                <CalendarClock size={28} className="text-brand-500" />
                <p className="text-base font-bold text-ink-900 dark:text-white">You have dropped all {quota?.limit} ideas for this month</p>
                <p className="text-sm text-ink-500">The box opens again for you on the 1st. Thank you for caring about the business.</p>
              </div>
            ) : canSubmit ? (
              <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
                <div {...drop.props} className={`relative bg-white text-ink-900 ring-2 transition focus-within:ring-brand-500 ${drop.over ? "ring-brand-500" : "ring-ink-200"}`}>
                  {drop.over && (
                    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 border-2 border-dashed border-brand-500 bg-brand-50/95 text-brand-700">
                      <UploadCloud size={30} className="ib-float" />
                      <p className="text-sm font-bold">Drop files to attach them</p>
                    </div>
                  )}
                  <Textarea
                    ref={inputRef}
                    aria-label="Your idea"
                    placeholder={"Your business idea: how will it save money or earn more for TapMind?\nA short title on the first line, then points starting with - or 1. Add the numbers you expect, such as the cost saved or the revenue gained."}
                    minRows={11} maxRows={16}
                    value={text}
                    isDisabled={!!flight}
                    onValueChange={(v) => { setText(v); if (err) setErr(""); }}
                    onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submit(); } }}
                    classNames={{ inputWrapper: "!border-0 !shadow-none !bg-transparent", input: "text-[15px] !text-ink-900" }}
                  />
                  <div className="border-t border-ink-100 px-3 py-2">
                    <AttachPicker files={files} onChange={setFiles} onError={setErr} disabled={!!flight || busy} />
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-ink-100 px-3 py-2">
                    <span className="flex items-center gap-3 text-xs text-ink-500">
                      <span className={len > IDEA_MAX ? "font-semibold text-rose-600" : len >= IDEA_MIN ? "font-semibold text-emerald-600" : ""}>{len}/{IDEA_MAX}</span>
                      <span className="hidden xl:inline">Ctrl + Enter to submit</span>
                    </span>
                    <SubmitButton ref={sendRef} state={sendState} disabled={len === 0} />
                  </div>
                </div>
                {err && <p className="bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 ring-1 ring-rose-300" role="alert">{err}</p>}
              </form>
            ) : (
              <p className="text-center text-sm text-ink-500">You can read your ideas here, but you do not have access to submit one.</p>
            )}
          </div>
        </div>
      </section>

      {/* ── what I submitted ── */}
      <section ref={listRef} className="flex scroll-mt-4 flex-col gap-3">
        <div className="flex items-end justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold text-ink-900 dark:text-white"><Mail size={18} className="text-brand-500" />My Ideas {ideas && <span className="text-ink-500">({ideas.length})</span>}</h2>
          {canAll && <Button size="sm" variant="light" endContent={<ArrowRight size={14} />} onPress={() => nav(ALL_IDEAS_PAGE.href)}>See all ideas</Button>}
        </div>
        {loadErr ? (
          <div className="flex items-center gap-3 border border-rose-500/40 bg-rose-500/5 p-4 text-sm"><span className="flex-1">{loadErr}</span><Button size="sm" variant="bordered" onPress={load}>Retry</Button></div>
        ) : !ideas ? (
          <div className="flex justify-center p-8"><Spinner /></div>
        ) : ideas.length === 0 ? (
          <div className="flex flex-col items-center gap-2 border border-dashed border-ink-300 p-8 text-center text-sm text-ink-500 dark:border-white/15">
            <Users size={26} className="text-brand-500" />
            You have not dropped any ideas yet. Your first one goes in the box above.
          </div>
        ) : (
          <MyIdeasTable ideas={ideas} newId={newId} onOpen={setOpenAt} />
        )}
      </section>

      {flight && <EnvelopeFlight flight={flight} onLanded={onLanded} />}
      {openAt != null && ideas && ideas[openAt] && (
        <IdeaModal ideas={ideas} index={openAt} onIndex={setOpenAt} onClose={() => setOpenAt(null)} showPerson={false} numberOf={(_, k) => ideas.length - k} />
      )}
    </div>
  );
}
