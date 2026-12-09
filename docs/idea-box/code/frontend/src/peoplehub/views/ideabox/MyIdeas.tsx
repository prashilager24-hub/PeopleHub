/**
 * Idea Box → My Ideas: the page heading, then 60 / 40. On the left the TapMind board with a large Idea Box and a "How to share a
 * great idea" button (IdeaGuide); on the right the idea form: a title and a description (more than 75 characters), files.
 * Both panels have a fixed height, so long text or many files never move the box (and the envelope's flight path). Press Submit: an envelope flies like a jet into the box's slot, then a green
 * thank-you that goes away by itself after 10 seconds. A person can drop a limited number of ideas a month (Settings).
 * Below: everything they submitted, as a table; a row opens the idea window. Only their own ideas appear here.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Award, BookOpen, CalendarClock, Lightbulb, Mail, Paperclip, PartyPopper, Rocket, UploadCloud, Users } from "lucide-react";
import { Button, Input, Spinner, Textarea } from "@/components/ui";
import { hasModuleAccess } from "@/lib/permissions";
import { IdeaBoxArt } from "./IdeaBoxArt";
import { MyIdeasTable } from "./MyIdeasTable";
import { IdeaModal } from "./IdeaModal";
import { AttachPicker, useFileDrop } from "./files";
import { ideaHeadline } from "./IdeaText";
import { EnvelopeFlight, type Flight } from "./EnvelopeFlight";
import { SubmitButton } from "./SubmitButton";
import { IdeaGuide } from "./IdeaGuide";
import { IDEA_MAX, IDEA_MIN, TITLE_MAX, TITLE_MIN, type Idea, type Quota, ago, checkFiles, errText, ideaApi } from "./api";
import { ALL_IDEAS_PAGE, MY_IDEAS_PAGE, canSeeAllIdeas } from "./pages";


/** Example shown in the empty idea box */
const PLACEHOLDER = `Tell us how it can make a difference (more than 75 characters)...

For example:
- Current process takes 10 hours every month.
- Automating it could reduce the effort to 2 hours.
- Expected savings: 8 working hours per month.
- Benefit: Faster reporting and improved productivity.`;

/** The thank-you goes away by itself after this long */
const THANKS_MS = 10_000;

export function MyIdeas() {
  const nav = useNavigate();
  const canSubmit = hasModuleAccess(MY_IDEAS_PAGE.access, "create");
  const canAll = canSeeAllIdeas();
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [burst, setBurst] = useState(0);
  const [landed, setLanded] = useState<Idea | null>(null);
  const [newId, setNewId] = useState<number | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [openAt, setOpenAt] = useState<number | null>(null);
  const [guide, setGuide] = useState(false);
  const pending = useRef<Idea | null>(null);
  const slotRef = useRef<SVGPolygonElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  // Sizes follow the window height on wide screens: "roomy" shows everything, "mid" drops the recognition card,
  // "tight" also shrinks the heading, labels, fonts and buttons so the description keeps real room to type.
  const { h: fit, vh } = useFitHeight(sectionRef);
  const tier: "roomy" | "mid" | "tight" = fit == null || fit >= 600 ? "roomy" : fit >= 470 ? "mid" : "tight";
  const tight = tier === "tight";
  const shortScreen = vh != null && vh < 800;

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
  const tlen = title.trim().length;
  const ready = len >= IDEA_MIN && tlen >= TITLE_MIN;
  const closed = !!quota && quota.left <= 0;
  const submit = async () => {
    if (busy || flight) return;
    if (closed) return setErr(`You have used all ${quota?.limit} ideas for this month.`);
    if (tlen < TITLE_MIN) return setErr("Give your idea a title.");
    if (tlen > TITLE_MAX) return setErr(`The title can have at most ${TITLE_MAX} characters.`);
    if (len < IDEA_MIN) return setErr(`The description must be more than ${IDEA_MIN - 1} characters (now ${len}).`);
    if (len > IDEA_MAX) return setErr(`The description can have at most ${IDEA_MAX} characters.`);
    setBusy(true); setErr("");
    try {
      const saved = await ideaApi.submit(title.trim(), text, files);
      pending.current = saved;
      // keep the box in view, then fly from the button to the slot
      boxRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      await new Promise((r) => setTimeout(r, 150));
      const b = sendRef.current?.getBoundingClientRect(), s = slotRef.current?.getBoundingClientRect();
      setTitle(""); setText(""); setFiles([]);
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

  const sendState = busy ? "sending" : flight ? "flying" : ready ? "ready" : "idle";

  return (
    <div className={`flex flex-col ${shortScreen ? "gap-3" : "gap-5"}`}>
      <header data-testid="ideabox-heading">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">TapMind ideas that matter</p>
        <h1 className={`mt-0.5 font-extrabold leading-tight tracking-tight text-ink-900 dark:text-white ${shortScreen ? "text-xl" : "text-2xl 2xl:text-3xl"}`}>Big ideas start with you. <span className="text-brand-500">Make an impact!</span></h1>
        {!shortScreen && <p className="mt-1 text-sm font-bold text-brand-600">Your ideas. Our growth. Shared success.</p>}
      </header>
      {/* ── 60 / 40: the Idea Box and the idea form, both a fixed height ── */}
      <section ref={sectionRef} style={fit ? { height: fit } : undefined} className="grid gap-4 lg:grid-cols-[3fr_2fr]" data-testid="ideabox-section">
        {/* ── 60: the TapMind board, the box in the centre ── */}
        <div className="relative flex h-[460px] min-w-0 flex-col overflow-hidden bg-ink-900 text-white lg:h-full" data-testid="ideabox-board">
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(255,106,31,0.35),transparent_50%),radial-gradient(circle_at_0%_100%,rgba(255,106,31,0.2),transparent_45%),radial-gradient(circle_at_50%_45%,rgba(255,122,48,0.12),transparent_45%)]" />
          <img src="/Tapmind.ico" alt="" aria-hidden className="pointer-events-none absolute -bottom-16 -right-12 h-[300px] w-[300px] rotate-[-12deg] select-none opacity-[0.12]" />
          <img src="/Tapmind.ico" alt="" aria-hidden className="pointer-events-none absolute -left-12 -top-14 h-[170px] w-[170px] rotate-[14deg] select-none opacity-[0.08]" />

          <div className={`relative flex min-h-0 flex-1 items-center justify-center ${tight ? "px-3 pt-3" : "px-5 pt-5"}`}>
            <div ref={boxRef} className="w-full max-w-[380px] sm:max-w-[400px] lg:max-w-[500px] 2xl:max-w-[540px]" style={fit ? { maxWidth: Math.min(540, fit - (tight ? 95 : 120)) } : undefined}>
              <IdeaBoxArt ready={ready && !flight} burst={burst} slotRef={slotRef} />
            </div>
          </div>

          {/* how to share a great idea: opens the guide */}
          <div className={`relative flex flex-wrap items-center justify-between gap-3 ${tight ? "px-3 pb-3" : "px-5 pb-5"}`}>
            {ideas ? (
              <span className="inline-flex shrink-0 items-center gap-2 bg-white/10 px-3 py-1.5 text-xs font-semibold ring-1 ring-white/15">
                <Rocket size={14} className="text-brand-400" />
                {total === 0 ? "Share your first idea!" : <>You've shared <span key={total} className="ib-pop text-sm font-extrabold text-brand-400">{total}</span> great {total === 1 ? "idea" : "ideas"}!</>}
              </span>
            ) : <span />}
            <button type="button" onClick={() => setGuide(true)} className="inline-flex items-center gap-2 bg-white px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-ink-900 transition hover:bg-brand-500 hover:text-white focus-ring">
              <BookOpen size={15} />How to share a great idea
            </button>
          </div>
        </div>

        {/* ── 40: the idea form ── */}
        <div className="flex h-[620px] min-w-0 flex-col overflow-hidden border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-800 lg:h-full" data-testid="idea-form-panel">
          <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 dark:border-white/10 ${tight ? "px-3 py-2" : "px-4 py-3"}`}>
            <h2 className={`flex items-center gap-2 font-extrabold text-ink-900 dark:text-white ${tight ? "text-sm" : "text-base 2xl:text-lg"}`}><Lightbulb size={tight ? 16 : 18} className="text-brand-500" />{tight ? "Share your idea" : "Your idea can make a difference"}</h2>
            {quota && (
              <span data-testid="idea-quota" className={`inline-flex items-center gap-1.5 font-bold ring-1 ${tight ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"} ${closed ? "bg-rose-50 text-rose-700 ring-rose-300" : quota.left <= 1 ? "bg-amber-50 text-amber-800 ring-amber-300" : "bg-emerald-50 text-emerald-700 ring-emerald-300"}`}>
                <CalendarClock size={13} />{tight ? `${quota.left} of ${quota.limit} left this month` : `${quota.left} of ${quota.limit} ${quota.limit === 1 ? "idea" : "ideas"} remaining this month`}
              </span>
            )}
          </div>

          <div className={`flex min-h-0 flex-1 flex-col overflow-y-auto ${tight ? "p-3" : "p-4"}`}>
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
                    <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm font-semibold text-ink-800">{landed.title || ideaHeadline(landed.text)}</p>
                    {landed.files.length > 0 && <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><Paperclip size={12} />{landed.files.length} {landed.files.length === 1 ? "file" : "files"} attached</p>}
                  </blockquote>
                  {/* the 10 second clock */}
                  <div className="h-1 w-full bg-emerald-100" aria-hidden><div className="ib-countdown h-full bg-emerald-500" style={{ animationDuration: `${THANKS_MS}ms`, animationPlayState: openAt != null ? "paused" : "running" }} /></div>
                </div>
              </div>
            ) : canSubmit && closed ? (
              <div className="flex flex-col items-center gap-2 border border-dashed border-ink-300 p-6 text-center dark:border-white/15">
                <CalendarClock size={28} className="text-brand-500" />
                <p className="text-base font-bold text-ink-900 dark:text-white">You've shared all {quota?.limit} ideas for this month</p>
                <p className="text-sm text-ink-500">The box opens again for you on the 1st. Thank you for caring about the business.</p>
              </div>
            ) : canSubmit ? (
              <form className={`flex min-h-0 flex-1 flex-col ${tight ? "gap-2" : "gap-3"}`} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
                <Input aria-label="Title of idea" label={tight ? undefined : "Title of idea"} labelPlacement="outside" isRequired placeholder={tight ? "Title of your idea (required)" : "e.g. Automate monthly reporting"} size={tight ? "sm" : "md"} data-testid="idea-title"
                  value={title} maxLength={TITLE_MAX} isDisabled={!!flight} onValueChange={(v) => { setTitle(v); if (err) setErr(""); }}
                  classNames={{ inputWrapper: "!rounded-none", input: `${tight ? "text-sm" : "text-[15px]"} font-semibold` }} />
                <div {...drop.props} onClick={(e) => { if (e.target === e.currentTarget) inputRef.current?.focus(); }} className={`relative flex min-h-0 flex-1 cursor-text flex-col bg-white text-ink-900 ring-2 transition focus-within:ring-brand-500 ${drop.over ? "ring-brand-500" : "ring-ink-200"}`}>
                  {drop.over && (
                    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 border-2 border-dashed border-brand-500 bg-brand-50/95 text-brand-700">
                      <UploadCloud size={30} className="ib-float" />
                      <p className="text-sm font-bold">Drop files to attach them</p>
                    </div>
                  )}
                  <Textarea
                    ref={inputRef}
                    aria-label="Description of idea"
                    data-testid="idea-description"
                    placeholder={PLACEHOLDER}
                    disableAutosize
                    value={text}
                    isDisabled={!!flight}
                    onValueChange={(v) => { setText(v); if (err) setErr(""); }}
                    onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submit(); } }}
                    className="min-h-0 flex-1"
                    classNames={{ base: "min-h-0 flex-1", inputWrapper: "!h-full !min-h-0 !border-0 !shadow-none !bg-transparent", innerWrapper: "h-full", input: `!h-full resize-none !text-ink-900 ${tight ? "text-sm" : "text-[15px]"}` }}
                  />
                  <div className={`max-h-[104px] shrink-0 cursor-default overflow-y-auto border-t border-ink-100 px-3 ${tight ? "py-1.5" : "py-2"}`} data-testid="idea-files">
                    <AttachPicker files={files} onChange={setFiles} onError={setErr} disabled={!!flight || busy} short={tier !== "roomy"} />
                  </div>
                  <div className={`flex cursor-default items-center justify-between gap-3 border-t border-ink-100 px-3 ${tight ? "py-1.5" : "py-2"}`}>
                    <span className="flex items-center gap-3 text-xs text-ink-500">
                      <span className={len > IDEA_MAX ? "font-semibold text-rose-600" : len >= IDEA_MIN ? "font-semibold text-emerald-600" : ""}>{len < IDEA_MIN ? `${len}/${IDEA_MIN} min` : `${len}/${IDEA_MAX}`}</span>
                      <span className="hidden whitespace-nowrap 2xl:inline">Ctrl + Enter to submit</span>
                    </span>
                    <SubmitButton ref={sendRef} state={sendState} disabled={len === 0 || tlen === 0} small={tight} />
                  </div>
                </div>
                {err && <p className="shrink-0 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 ring-1 ring-rose-300" role="alert">{err}</p>}
                {tier === "roomy" && <div className="flex shrink-0 gap-3 border-l-4 border-brand-500 bg-brand-50 px-4 py-2.5 dark:bg-brand-500/10">
                  <Award size={20} className="mt-0.5 shrink-0 text-brand-600" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300">Great ideas deserve recognition!</p>
                    <p className="text-[13px] font-extrabold text-ink-900 dark:text-white">Your idea could create our next big improvement.</p>
                    <p className="mt-0.5 text-xs text-ink-600 dark:text-ink-300">Implemented ideas earn Kudos points and recognition.</p>
                  </div>
                </div>}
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
            You haven't shared any ideas yet. Your first one goes in the box above.
          </div>
        ) : (
          <MyIdeasTable ideas={ideas} newId={newId} onOpen={setOpenAt} />
        )}
      </section>

      {guide && <IdeaGuide onClose={() => setGuide(false)} onStart={canSubmit && !closed ? () => setTimeout(() => inputRef.current?.focus(), 50) : undefined} />}
      {flight && <EnvelopeFlight flight={flight} onLanded={onLanded} />}
      {openAt != null && ideas && ideas[openAt] && (
        <IdeaModal ideas={ideas} index={openAt} onIndex={setOpenAt} onClose={() => setOpenAt(null)} showPerson={false} numberOf={(_, k) => ideas.length - k} />
      )}
    </div>
  );
}

/**
 * On wide screens (lg and up) the Idea Box and the form fill the screen below the heading, whatever the window height,
 * so the page does not scroll to reach Submit. Returns the height to use (null on narrow screens: they stack and scroll).
 */
function useFitHeight(ref: RefObject<HTMLElement | null>) {
  const [h, setH] = useState<number | null>(null);
  const [vh, setVh] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let box: HTMLElement | null = el.parentElement;
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    const measure = () => {
      setVh(window.innerHeight);
      if (window.innerWidth < 1024) { setH(null); return; }
      const top = box ? el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop : el.getBoundingClientRect().top + window.scrollY;
      const view = box ? box.clientHeight : window.innerHeight;
      setH(Math.round(Math.min(720, Math.max(330, view - top - 20))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    // the window, and anything above the section changing size (a banner, the heading wrapping)
    if (box) { ro.observe(box); if (box.firstElementChild) ro.observe(box.firstElementChild); }
    if (el.parentElement) ro.observe(el.parentElement);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [ref]);
  return { h, vh };
}
