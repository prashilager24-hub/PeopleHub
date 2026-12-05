/**
 * Idea Box → My Ideas: the TapMind board with the Idea Box in the centre. Write an idea, press Submit: an envelope flies
 * like a jet from the button into the box's slot, then a green celebration. Beside it: their own numbers, how it works
 * and tips. Below: everything they submitted. Only their own ideas appear on this page.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowDown, ArrowRight, Clock, GraduationCap, HeartHandshake, Lightbulb, Mail, PartyPopper, PiggyBank, Smile, Target, Users, Wand2 } from "lucide-react";
import { Button, Spinner, Textarea } from "@/components/ui";
import { hasModuleAccess } from "@/lib/permissions";
import { IdeaBoxArt } from "./IdeaBoxArt";
import { IdeaCard } from "./IdeaCard";
import { EnvelopeFlight, type Flight } from "./EnvelopeFlight";
import { SubmitButton } from "./SubmitButton";
import { IDEA_MAX, IDEA_MIN, type Idea, ago, errText, ideaApi } from "./api";
import { ALL_IDEAS_PAGE, DARK_BTN, MY_IDEAS_PAGE, canSeeAllIdeas } from "./pages";

/** Starters: a tap fills the box with the first words */
const STARTERS = [
  { label: "Save time", icon: Clock, text: "To save time, we could " },
  { label: "Cut costs", icon: PiggyBank, text: "To cut costs, we could " },
  { label: "Happier workplace", icon: Smile, text: "To make work happier, we could " },
  { label: "Delight clients", icon: HeartHandshake, text: "To delight our clients, we could " },
  { label: "Learn & grow", icon: GraduationCap, text: "To help us learn and grow, we could " },
];

const STEPS = [
  { n: 1, t: "Write it", d: "The problem and your idea, in your own words." },
  { n: 2, t: "Drop it in", d: "Press Submit and it flies into the box." },
  { n: 3, t: "HR reads it", d: "HR and leadership go through every idea." },
];

const TIPS = [
  { icon: Target, t: "Name the problem first, then your fix." },
  { icon: Users, t: "Say who it helps: a team, clients, everyone." },
  { icon: Wand2, t: "Small and practical beats big and vague." },
];

export function MyIdeas() {
  const nav = useNavigate();
  const canSubmit = hasModuleAccess(MY_IDEAS_PAGE.access, "create");
  const canAll = canSeeAllIdeas();
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [burst, setBurst] = useState(0);
  const [landed, setLanded] = useState<Idea | null>(null);
  const [newId, setNewId] = useState<number | null>(null);
  const pending = useRef<Idea | null>(null);
  const slotRef = useRef<SVGPolygonElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(() => {
    setLoadErr("");
    ideaApi.mine().then(setIdeas).catch((e) => setLoadErr(errText(e, "Could not load your ideas.")));
  }, []);
  useEffect(load, [load]);

  // their own numbers only
  const stats = useMemo(() => {
    const list = ideas ?? [];
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    return {
      total: list.length,
      month: list.filter((i) => i.createdAt.startsWith(ym)).length,
      year: list.filter((i) => i.createdAt.startsWith(String(now.getFullYear()))).length,
      last: list[0]?.createdAt ?? null,
    };
  }, [ideas]);

  const len = text.trim().length;
  const submit = async () => {
    if (busy || flight) return;
    if (len < IDEA_MIN) return setErr(`Idea must have at least ${IDEA_MIN} characters.`);
    if (len > IDEA_MAX) return setErr(`Idea must have at most ${IDEA_MAX} characters.`);
    setBusy(true); setErr("");
    try {
      const saved = await ideaApi.submit(text);
      pending.current = saved;
      // keep the box in view, then fly from the button to the slot
      boxRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      await new Promise((r) => setTimeout(r, 150));
      const b = sendRef.current?.getBoundingClientRect(), s = slotRef.current?.getBoundingClientRect();
      setText("");
      if (b && s) setFlight({ key: Date.now(), from: { x: b.left + b.width / 2, y: b.top + b.height / 2 }, to: { x: s.left + s.width / 2, y: s.top + s.height / 2 } });
      else onLanded();
    } catch (e) {
      setErr(errText(e, "Could not submit your idea. Try again."));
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
  };

  const applyStarter = (t: string) => {
    setText((v) => (v.trim() ? `${v.trimEnd()}\n${t}` : t));
    setErr("");
    setTimeout(() => { const el = inputRef.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 0);
  };

  const sendState = busy ? "sending" : flight ? "flying" : len >= IDEA_MIN ? "ready" : "idle";

  return (
    <div className="flex flex-col gap-5">
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_330px]">
        {/* ── the TapMind board: the box in the centre ── */}
        <div className="relative overflow-hidden bg-ink-900 text-white">
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(255,106,31,0.35),transparent_50%),radial-gradient(circle_at_0%_100%,rgba(255,106,31,0.2),transparent_45%),radial-gradient(circle_at_50%_45%,rgba(255,122,48,0.12),transparent_45%)]" />
          <img src="/Tapmind.ico" alt="" aria-hidden className="pointer-events-none absolute -bottom-16 -right-12 h-[300px] w-[300px] rotate-[-12deg] select-none opacity-[0.12]" />
          <img src="/Tapmind.ico" alt="" aria-hidden className="pointer-events-none absolute -left-12 -top-14 h-[170px] w-[170px] rotate-[14deg] select-none opacity-[0.08]" />
          <img src="/Tapmind.ico" alt="" aria-hidden className="pointer-events-none absolute left-[6%] top-[46%] h-[70px] w-[70px] rotate-[-8deg] select-none opacity-[0.06]" />

          <div className="relative flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-400">TapMind Idea Box</p>
              <h1 className="mt-0.5 text-3xl font-extrabold leading-tight tracking-tight">Got an idea? <span className="text-brand-400">Drop it in.</span></h1>
              <p className="mt-1 text-sm text-white/60">Small fix or big change, every idea counts.</p>
            </div>
            {ideas && (
              <span className="inline-flex items-center gap-2 bg-white/10 px-3 py-1.5 text-xs font-semibold ring-1 ring-white/15">
                <Lightbulb size={14} className="text-brand-400" />
                You have dropped <span key={stats.total} className="ib-pop text-sm font-extrabold text-brand-400">{stats.total}</span> {stats.total === 1 ? "idea" : "ideas"}
              </span>
            )}
          </div>

          <div ref={boxRef} className="relative -mt-3 px-5">
            <IdeaBoxArt ready={len >= IDEA_MIN && !flight} burst={burst} slotRef={slotRef} />
          </div>

          <div className="relative px-5 pb-5">
            {landed && !flight ? (
              <div key={landed.id} className="ib-rise mx-auto max-w-2xl overflow-hidden bg-white text-ink-900 shadow-xl" role="status">
                <div className="ib-green-bar h-1.5" />
                <div className="flex flex-col items-center gap-3 p-5 text-center">
                  <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden>
                    <circle cx="28" cy="28" r="24" fill="#10b98122" />
                    <circle className="ib-check-circle" cx="28" cy="28" r="24" fill="none" stroke="#10b981" strokeWidth="3.5" strokeLinecap="round" transform="rotate(-90 28 28)" />
                    <path className="ib-check-tick" d="M17 29 L25 37 L40 21" fill="none" stroke="#10b981" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <div>
                    <p className="inline-flex items-center gap-2 text-lg font-extrabold text-emerald-700"><PartyPopper size={20} />Idea received! It is in the box.</p>
                    <p className="text-sm text-ink-500">Thank you for sharing it. HR will go through it.</p>
                  </div>
                  <blockquote className="w-full border-l-4 border-emerald-500 bg-emerald-50 px-4 py-2.5 text-left">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Idea #{stats.total} · {ago(landed.createdAt)}</p>
                    <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-ink-800">{landed.text}</p>
                  </blockquote>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button size="sm" variant="bordered" startContent={<ArrowDown size={14} />} onPress={() => listRef.current?.scrollIntoView({ behavior: "smooth" })}>View my ideas</Button>
                    {canAll && <Button size="sm" variant="bordered" startContent={<Users size={14} />} onPress={() => nav(ALL_IDEAS_PAGE.href)}>See all ideas</Button>}
                    {canSubmit && <Button size="sm" className={DARK_BTN} startContent={<Lightbulb size={14} />} onPress={() => { setLanded(null); setTimeout(() => inputRef.current?.focus(), 0); }}>Drop another idea</Button>}
                  </div>
                </div>
              </div>
            ) : canSubmit ? (
              <form className="mx-auto flex max-w-2xl flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
                <div className="flex flex-wrap justify-center gap-2">
                  {STARTERS.map(({ label, icon: Icon, text: t }) => (
                    <button key={label} type="button" onClick={() => applyStarter(t)} disabled={!!flight}
                      className="group inline-flex items-center gap-1.5 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/85 ring-1 ring-white/15 transition hover:-translate-y-0.5 hover:bg-brand-500 hover:text-white hover:ring-brand-500 disabled:opacity-50">
                      <Icon size={13} className="text-brand-400 transition group-hover:text-white" />{label}
                    </button>
                  ))}
                </div>
                <div className="bg-white text-ink-900 shadow-lg ring-2 ring-transparent transition focus-within:ring-brand-500">
                  <Textarea
                    ref={inputRef}
                    aria-label="Your idea"
                    placeholder="Write your idea here… What is the problem, and what would you do about it?"
                    minRows={3} maxRows={8}
                    value={text}
                    isDisabled={!!flight}
                    onValueChange={(v) => { setText(v); if (err) setErr(""); }}
                    onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submit(); } }}
                    classNames={{ inputWrapper: "!border-0 !shadow-none !bg-transparent", input: "text-[15px] !text-ink-900" }}
                  />
                  <div className="flex items-center justify-between gap-3 border-t border-ink-100 px-3 py-2">
                    <span className="flex items-center gap-3 text-xs text-ink-500">
                      <span className={len > IDEA_MAX ? "font-semibold text-rose-600" : len >= IDEA_MIN ? "font-semibold text-emerald-600" : ""}>{len}/{IDEA_MAX}</span>
                      <span className="hidden sm:inline">Ctrl + Enter to submit</span>
                    </span>
                    <SubmitButton ref={sendRef} state={sendState} disabled={len === 0} />
                  </div>
                </div>
                {err && <p className="bg-rose-500/15 px-3 py-2 text-sm font-medium text-rose-200 ring-1 ring-rose-400/40" role="alert">{err}</p>}
              </form>
            ) : (
              <p className="text-center text-sm text-white/60">You can read your ideas here, but you do not have access to submit one.</p>
            )}
          </div>
        </div>

        {/* ── beside the board: their own numbers, how it works, tips ── */}
        <aside className="flex flex-col gap-5 border border-ink-200 bg-white p-5 dark:border-white/10 dark:bg-ink-800">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">My idea box</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {[
                { k: "Ideas dropped", v: stats.total },
                { k: "This month", v: stats.month },
                { k: "This year", v: stats.year },
                { k: "Last idea", v: stats.last ? ago(stats.last) : "—", small: true },
              ].map((x) => (
                <div key={x.k} className="border border-ink-100 bg-[#fff6ee] p-3 dark:border-white/10 dark:bg-white/5">
                  <p className={`font-extrabold leading-none text-ink-900 dark:text-white ${x.small ? "text-base" : "text-2xl"}`}><span key={String(x.v)} className="ib-pop">{ideas ? x.v : "—"}</span></p>
                  <p className="mt-1 text-[11px] text-ink-500">{x.k}</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">How it works</p>
            <ol className="mt-2 flex flex-col gap-2.5">
              {STEPS.map((s) => (
                <li key={s.n} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center bg-ink-900 text-xs font-extrabold text-brand-400">{s.n}</span>
                  <span className="min-w-0 text-sm text-ink-900 dark:text-white"><b>{s.t}</b><span className="block text-xs text-ink-500">{s.d}</span></span>
                </li>
              ))}
            </ol>
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Tips for a great idea</p>
            <ul className="mt-2 flex flex-col gap-2">
              {TIPS.map(({ icon: Icon, t }) => (
                <li key={t} className="flex items-start gap-2.5 text-sm text-ink-700 dark:text-white/80"><Icon size={16} className="mt-0.5 shrink-0 text-brand-500" />{t}</li>
              ))}
            </ul>
          </div>
        </aside>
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
            <Mail size={26} className="text-brand-500" />
            You have not dropped any ideas yet. Your first one goes in the box above.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {ideas.map((i, k) => <IdeaCard key={i.id} idea={i} showPerson={false} number={ideas.length - k} fresh={i.id === newId} />)}
          </div>
        )}
      </section>

      {flight && <EnvelopeFlight flight={flight} onLanded={onLanded} />}
    </div>
  );
}
