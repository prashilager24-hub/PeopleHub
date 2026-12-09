/**
 * The Idea Box submit button: TapMind dark with an orange edge. When the idea is long enough it glows and a light sheen
 * runs across it; on hover the paper plane lifts; while sending it spins; while the envelope flies the plane takes off.
 */
import { forwardRef } from "react";
import { Loader2, Send } from "lucide-react";

type State = "idle" | "ready" | "sending" | "flying";

export const SubmitButton = forwardRef<HTMLButtonElement, { state: State; disabled?: boolean; small?: boolean }>(function SubmitButton({ state, disabled, small }, ref) {
  const label = { idle: "Submit my idea", ready: "Submit my idea", sending: "Sending…", flying: "Flying in…" }[state];
  return (
    <button
      ref={ref}
      type="submit"
      disabled={disabled || state === "sending" || state === "flying"}
      className={[
        `ib-send group relative inline-flex items-center overflow-hidden font-extrabold uppercase tracking-wider text-white ${small ? "h-9 gap-2 px-4 text-xs" : "h-11 gap-2.5 px-6 text-sm"}`,
        "border-b-[3px] border-brand-500 bg-ink-900 transition duration-200",
        "enabled:hover:-translate-y-0.5 enabled:hover:bg-gradient-to-r enabled:hover:from-brand-600 enabled:hover:to-brand-500 enabled:hover:border-brand-800",
        "enabled:active:translate-y-0 enabled:active:scale-[0.97]",
        "disabled:cursor-not-allowed",
        state === "idle" ? "opacity-45" : "",
        state === "ready" ? "ib-send-ready" : "",
        state === "flying" ? "ib-send-flying" : "",
      ].join(" ")}
    >
      {state === "ready" && <span aria-hidden className="ib-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent" />}
      <span className="relative inline-flex h-6 w-6 items-center justify-center bg-brand-500 transition group-enabled:group-hover:bg-white group-enabled:group-hover:text-brand-600">
        {state === "sending" ? <Loader2 size={14} className="ib-spin" /> : <Send size={14} className="ib-plane" />}
      </span>
      <span className="relative whitespace-nowrap">{label}</span>
    </button>
  );
});
