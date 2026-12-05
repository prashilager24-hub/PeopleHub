/**
 * The wooden Idea Box, drawn in SVG (no image file): pine box with a hinged lid, a slot on top, a keyhole, the
 * TapMind plate and a side pocket of idea slips. The envelope itself flies in from the Submit button (EnvelopeFlight)
 * and aims at `slotRef`.
 *   ready  – there is text to send: the slot glows and an arrow points at it
 *   burst  – bumped each time an idea lands: lid jumps, box squashes, sparks fly out of the slot, and a green
 *            celebration (glow, ring, "+1 idea", confetti) plays over the box
 */
import { type Ref } from "react";
import { Lightbulb, Sparkles } from "lucide-react";
import "./ideabox.css";

const SLOT = "122,71 192,71 200,66.5 130,66.5";
const SPARKS = Array.from({ length: 12 }, (_, i) => i * 30);
/** Confetti pieces: where each one flies, its turn, time and colour (fixed, so every celebration looks the same) */
const CONFETTI = Array.from({ length: 40 }, (_, i) => {
  const a = (i / 40) * Math.PI * 2 + (i % 3) * 0.25;
  const d = 90 + ((i * 37) % 80);
  return {
    x: `${Math.round(Math.cos(a) * d * 1.5)}px`, y: `${Math.round(Math.sin(a) * d - 40 + ((i * 53) % 120))}px`,
    r: `${(i % 2 ? 1 : -1) * (180 + ((i * 47) % 360))}deg`, t: `${1.3 + ((i * 13) % 9) / 10}s`,
    c: ["#10b981", "#34d399", "#ff7a30", "#ffc24a", "#059669", "#ffffff"][i % 6]!, round: i % 4 === 0,
  };
});
/** Ideas floating up around the box: position, size, speed, delay, icon */
const FLOATERS = [
  { l: "8%", b: "28%", s: 18, d: "6.5s", delay: "0s", bulb: true },
  { l: "18%", b: "58%", s: 12, d: "7.5s", delay: "2.2s", bulb: false },
  { l: "84%", b: "36%", s: 20, d: "6s", delay: "1.1s", bulb: true },
  { l: "74%", b: "64%", s: 12, d: "8s", delay: "3.4s", bulb: false },
  { l: "92%", b: "16%", s: 14, d: "7s", delay: "4.6s", bulb: false },
  { l: "4%", b: "8%", s: 14, d: "8.5s", delay: "5.2s", bulb: true },
];

export function IdeaBoxArt({ ready, burst, slotRef }: { ready: boolean; burst: number; slotRef: Ref<SVGPolygonElement> }) {
  return (
    <div className="relative mx-auto w-full max-w-[340px]">
      {/* glow and floating ideas */}
      <span aria-hidden className="ib-glow pointer-events-none absolute left-1/2 top-[52%] h-[78%] w-[92%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,122,48,0.32),rgba(255,122,48,0.08)_55%,transparent_72%)]" />
      {FLOATERS.map((f, i) => {
        const Icon = f.bulb ? Lightbulb : Sparkles;
        return (
          <span key={i} aria-hidden className="ib-float pointer-events-none absolute text-brand-500"
            style={{ left: f.l, bottom: f.b, ["--d" as string]: f.d, ["--delay" as string]: f.delay, ["--o" as string]: f.bulb ? 0.55 : 0.4 }}>
            <Icon size={f.s} strokeWidth={2.2} />
          </span>
        );
      })}

      {/* green glow when an idea lands */}
      {burst > 0 && <span key={`g${burst}`} aria-hidden className="ib-greenglow pointer-events-none absolute left-1/2 top-[52%] h-[86%] w-[100%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.5),rgba(16,185,129,0.12)_50%,transparent_70%)]" />}

      <svg viewBox="0 0 300 292" className="relative block h-auto w-full" role="img" aria-label="The Idea Box">
        <defs>
          <linearGradient id="ib-front" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#efcf9c" /><stop offset="1" stopColor="#dcae74" /></linearGradient>
          <linearGradient id="ib-right" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#cf9c62" /><stop offset="1" stopColor="#b8824a" /></linearGradient>
          <linearGradient id="ib-lidtop" x1="0" x2="1" y1="1" y2="0"><stop offset="0" stopColor="#f6dcae" /><stop offset="1" stopColor="#ebc68e" /></linearGradient>
          <linearGradient id="ib-plate" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#1c1c1c" /><stop offset="1" stopColor="#050505" /></linearGradient>
          <linearGradient id="ib-metal" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#eef1f4" /><stop offset="1" stopColor="#9aa1a9" /></linearGradient>
        </defs>

        {/* floor shadow */}
        <ellipse cx="162" cy="276" rx="122" ry="11" fill="#000" opacity="0.12" />

        <g key={`b${burst}`} className={burst ? "ib-squash" : undefined}>
          {/* ── body ── */}
          <polygon points="60,92 200,92 200,268 60,268" fill="url(#ib-front)" stroke="#a5713a" strokeWidth="1.4" strokeLinejoin="round" />
          <polygon points="200,92 250,64 250,240 200,268" fill="url(#ib-right)" stroke="#a5713a" strokeWidth="1.4" strokeLinejoin="round" />
          {/* pine grain and knots, front */}
          <g fill="none" stroke="#b47f45" strokeLinecap="round" opacity="0.38">
            <path d="M64 118 C95 113 125 123 196 116" strokeWidth="1.1" />
            <path d="M64 136 C100 131 140 142 196 135" strokeWidth="0.9" />
            <path d="M64 206 C100 200 150 212 196 204" strokeWidth="1.1" />
            <path d="M64 226 C92 222 130 232 196 223" strokeWidth="0.9" />
            <path d="M64 246 C110 240 150 252 196 244" strokeWidth="1" />
            <path d="M214 92 C218 140 212 190 218 252" strokeWidth="0.9" />
            <path d="M232 84 C236 130 230 180 236 244" strokeWidth="0.9" />
          </g>
          <ellipse cx="78" cy="214" rx="5" ry="3" fill="none" stroke="#a66f37" strokeWidth="1" opacity="0.5" />
          <ellipse cx="78" cy="214" rx="1.8" ry="1" fill="#a66f37" opacity="0.5" />
          <ellipse cx="182" cy="128" rx="4" ry="2.4" fill="none" stroke="#a66f37" strokeWidth="1" opacity="0.45" />
          {/* shadow under the lid */}
          <polygon points="60,94 200,94 200,101 60,101" fill="#7a4b20" opacity="0.18" />
          <polygon points="200,94 250,66 250,73 200,101" fill="#5d3612" opacity="0.22" />
          {/* corner edges */}
          <line x1="200" y1="92" x2="200" y2="268" stroke="#f5d9aa" strokeWidth="1" opacity="0.7" />

          {/* TapMind plate */}
          <g>
            <rect x="82" y="152" width="96" height="50" rx="4" fill="url(#ib-plate)" />
            <rect x="86" y="156" width="88" height="42" rx="2.5" fill="none" stroke="#ff7a30" strokeWidth="1.2" />
            <circle cx="88.5" cy="158.5" r="1.4" fill="#c9ced4" /><circle cx="171.5" cy="158.5" r="1.4" fill="#c9ced4" />
            <circle cx="88.5" cy="195.5" r="1.4" fill="#c9ced4" /><circle cx="171.5" cy="195.5" r="1.4" fill="#c9ced4" />
            <text x="130" y="173" textAnchor="middle" fill="#ff7a30" fontSize="8.5" fontWeight="700" letterSpacing="2.4" fontFamily="Poppins, sans-serif">TAPMIND</text>
            <text x="130" y="189" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="800" letterSpacing="1.6" fontFamily="Poppins, sans-serif">IDEA BOX</text>
          </g>

          {/* ── side pocket with idea slips ── */}
          <polygon points="209,165 231,165 261,148 239,148" fill="#6b4421" />
          <polygon points="215,168 227,168 236,138 224,136" fill="#ffffff" stroke="#d8d2c8" strokeWidth="0.8" />
          <line x1="221" y1="150" x2="230" y2="149" stroke="#ff7a30" strokeWidth="1" /><line x1="220" y1="155" x2="228" y2="154" stroke="#c7c0b4" strokeWidth="0.8" />
          <polygon points="228,164 240,164 252,140 240,138" fill="#fff6e8" stroke="#d8d2c8" strokeWidth="0.8" />
          <line x1="236" y1="150" x2="245" y2="149" stroke="#c7c0b4" strokeWidth="0.8" />
          <polygon points="231,165 261,148 261,240 231,257" fill="#c48d52" stroke="#a5713a" strokeWidth="1.2" strokeLinejoin="round" />
          <polygon points="209,165 231,165 231,257 209,257" fill="#e0b47a" stroke="#a5713a" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M212 190 C218 188 224 194 229 190" fill="none" stroke="#b47f45" strokeWidth="0.8" opacity="0.5" />

          {/* ── lid (jumps when an idea lands) ── */}
          <g key={`l${burst}`} className={burst ? "ib-lid-pop" : undefined}>
            <polygon points="52,80 208,80 262,50 106,50" fill="url(#ib-lidtop)" stroke="#a5713a" strokeWidth="1.4" strokeLinejoin="round" />
            <polygon points="52,80 208,80 208,95 52,95" fill="#e4b97f" stroke="#a5713a" strokeWidth="1.4" strokeLinejoin="round" />
            <polygon points="208,80 262,50 262,65 208,95" fill="#c99359" stroke="#a5713a" strokeWidth="1.4" strokeLinejoin="round" />
            <g fill="none" stroke="#b9854b" strokeLinecap="round" opacity="0.35">
              <path d="M80 74 C120 70 170 64 230 56" strokeWidth="0.9" />
              <path d="M96 62 C130 60 170 57 232 52" strokeWidth="0.8" />
            </g>
            {/* hinges at the back */}
            <rect x="120" y="47" width="14" height="4" rx="1" fill="url(#ib-metal)" />
            <rect x="200" y="47" width="14" height="4" rx="1" fill="url(#ib-metal)" />
            {/* the slot */}
            <polygon ref={slotRef} points={SLOT} fill="#2d1b0c" />
            <polygon points="122,71 192,71 194,69.8 124,69.8" fill="#120a04" />
            <line x1="122" y1="72.4" x2="192" y2="72.4" stroke="#fbe6c2" strokeWidth="1" />
            {ready && <polygon className="ib-slot-glow" points={SLOT} fill="#ff7a30" />}
            {/* keyhole plate */}
            <rect x="124" y="82.5" width="12" height="11" rx="2" fill="url(#ib-metal)" stroke="#7d848c" strokeWidth="0.6" />
            <circle cx="130" cy="86.6" r="1.5" fill="#1d1d1d" />
            <rect x="129.4" y="86.8" width="1.2" height="3.6" fill="#1d1d1d" />
          </g>
        </g>

        {/* arrow at the slot while there is something to send */}
        {ready && (
          <g className="ib-arrow">
            <path d="M161 14 L161 40 M152 31 L161 41 L170 31" fill="none" stroke="#ff7a30" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}

        {/* sparks out of the slot */}
        {burst > 0 && (
          <g key={`s${burst}`}>
            {SPARKS.map((a, i) => (
              <circle key={a} className="ib-spark" r={i % 2 ? 2.2 : 3} cx="161" cy="60" fill={i % 3 ? "#ff7a30" : "#ffc24a"} style={{ ["--a" as string]: `${a}deg`, transformOrigin: "161px 66px" }} />
            ))}
          </g>
        )}
      </svg>

      {/* celebration over the box */}
      {burst > 0 && (
        <div key={`c${burst}`} aria-hidden className="pointer-events-none absolute inset-0 z-10">
          <span className="ib-ring" />
          {CONFETTI.map((p, i) => (
            <span key={i} className={`ib-confetti ${p.round ? "rounded-full !h-2 !w-2" : ""}`}
              style={{ background: p.c, ["--x" as string]: p.x, ["--y" as string]: p.y, ["--r" as string]: p.r, ["--t" as string]: p.t }} />
          ))}
          <span className="ib-plus whitespace-nowrap bg-emerald-500 px-3 py-1 text-sm font-extrabold text-white shadow-lg">+1 idea</span>
        </div>
      )}
    </div>
  );
}
