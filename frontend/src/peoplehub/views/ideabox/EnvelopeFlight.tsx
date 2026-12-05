/**
 * The envelope flies like a jet from the Submit button into the box: it takes off, climbs, cruises over the box,
 * does a loop, swoops down, swings above the slot and slides in (clipped at the slot line). A contrail of puffs and
 * a small jet flame follow it. Web Animations API (framer-motion is off app-wide); "reduce motion" skips the flight.
 */
import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

const W = 76, H = 52;
const SCALE_AT_SLOT = 0.72;
const DURATION = 4200;
/** Share of the time spent flying the route, then swinging above the slot, then sliding in */
const ROUTE_END = 0.74, SWING_END = 0.88;

export interface Flight { key: number; from: { x: number; y: number }; to: { x: number; y: number } }
type P = { x: number; y: number };

/** Catmull-Rom spline through the waypoints, `steps` points per segment */
function spline(pts: P[], steps: number): P[] {
  const out: P[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!, p1 = pts[i]!, p2 = pts[i + 1]!, p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push(pts[pts.length - 1]!);
  return out;
}

/** The route, relative to the start (bottom-centre of the envelope on the button) */
function route(dx: number, dy: number, startY: number): { pts: P[]; loopFrom: number; loopTo: number } {
  const dir = dx < 0 ? -1 : 1; // the way the box lies
  const r = 46; // loop radius
  // cruising height: above both ends, but the top of the loop stays on screen
  const top = Math.max(Math.min(0, dy) - 150, 24 + 2 * r + 1.25 * H - startY);
  const mid = dx * 0.5;
  const head: P[] = [
    { x: 0, y: 0 },
    { x: -dir * 30, y: -70 }, // take-off: climbs away first
    { x: dir * 40, y: top + 40 }, // banks round towards the box
    { x: mid - dir * 20, y: top + 10 },
    { x: mid, y: top }, // bottom of the loop
  ];
  // vertical loop: up and over in the direction of travel, back to the bottom
  const loop: P[] = [];
  for (let k = 1; k <= 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    loop.push({ x: mid + dir * r * Math.sin(a), y: top - r + r * Math.cos(a) });
  }
  const tail: P[] = [
    { x: mid + dir * (dx * dir * 0.3 + 30), y: top + 20 }, // swoops on
    { x: dx + dir * 50, y: dy - 110 },
    { x: dx, y: dy - 34 }, // just above the slot
  ];
  const headPts = spline([...head], 6);
  const loopPts = spline([head[head.length - 1]!, ...loop], 3).slice(1);
  const tailPts = spline([loop[loop.length - 1]!, ...tail], 7).slice(1);
  return { pts: [...headPts, ...loopPts, ...tailPts], loopFrom: headPts.length - 1, loopTo: headPts.length + loopPts.length - 1 };
}

export function EnvelopeFlight({ flight, onLanded }: { flight: Flight; onLanded: () => void }) {
  const el = useRef<HTMLDivElement>(null);
  const done = useRef(onLanded);
  done.current = onLanded;
  const dir = flight.to.x - flight.from.x < 0 ? -1 : 1;

  useLayoutEffect(() => {
    const node = el.current;
    if (!node) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { done.current(); return; }
    const dx = flight.to.x - flight.from.x, dy = flight.to.y - flight.from.y;
    const { pts, loopFrom, loopTo } = route(dx, dy, flight.from.y);

    // constant speed along the route: offsets by distance travelled
    const dist = [0];
    for (let i = 1; i < pts.length; i++) dist.push(dist[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
    const total = dist[dist.length - 1] || 1;

    // heading: the tangent, turned so "upright" means flying towards the box; the loop turns it a full circle
    let prev = 0, turns = 0;
    const frames: Keyframe[] = [];
    pts.forEach((p, i) => {
      const a = pts[Math.min(i + 1, pts.length - 1)]!, b = pts[Math.max(i - 1, 0)]!;
      let ang = (Math.atan2(a.y - b.y, a.x - b.x) * 180) / Math.PI;
      if (dir < 0) ang = ang - 180;
      while (ang - prev > 180) ang -= 360;
      while (ang - prev < -180) ang += 360;
      prev = ang;
      const inLoop = i >= loopFrom && i <= loopTo;
      if (!inLoop) { turns = Math.round(ang / 360); }
      // outside the loop keep it readable (tilt at most 40°), with a little swing
      const shown = inLoop ? ang : turns * 360 + Math.max(-40, Math.min(40, ang - turns * 360)) + Math.sin(i * 0.7) * 6;
      const k = dist[i]! / total;
      const scale = k < 0.08 ? 1 + k * 2.5 : 1.2 - (1.2 - SCALE_AT_SLOT) * Math.max(0, (k - 0.75) / 0.25);
      frames.push({ offset: (k * ROUTE_END), transform: `translate(${p.x}px, ${p.y}px) scale(${scale}) rotate(${shown}deg)`, opacity: k < 0.03 ? k / 0.03 : 1, clipPath: "inset(0 0 0 0)" });
    });
    const end = turns * 360;
    const above = (y: number, r: number) => `translate(${dx}px, ${dy + y}px) scale(${SCALE_AT_SLOT}) rotate(${end + r}deg)`;
    // swing above the slot like a leaf, then line up and slide in
    frames.push(
      { offset: ROUTE_END + (SWING_END - ROUTE_END) * 0.3, transform: above(-30, 14), opacity: 1, clipPath: "inset(0 0 0 0)" },
      { offset: ROUTE_END + (SWING_END - ROUTE_END) * 0.6, transform: above(-24, -10), opacity: 1, clipPath: "inset(0 0 0 0)" },
      { offset: ROUTE_END + (SWING_END - ROUTE_END) * 0.85, transform: above(-12, 4), opacity: 1, clipPath: "inset(0 0 0 0)" },
      { offset: SWING_END, transform: above(0, 0), opacity: 1, clipPath: "inset(0 0 0 0)" },
      { offset: 1, transform: above(H * SCALE_AT_SLOT, 0), opacity: 1, clipPath: "inset(0 0 100% 0)" },
    );
    const anim = node.animate(frames, { duration: DURATION, easing: "cubic-bezier(.4,.05,.45,1)", fill: "forwards" });

    // contrail while it flies the route
    const puffs = window.setInterval(() => {
      if ((anim.currentTime as number) > DURATION * ROUTE_END) return;
      const r = node.getBoundingClientRect();
      const puff = document.createElement("span");
      puff.className = "ib-puff";
      puff.style.left = `${r.left + r.width / 2}px`;
      puff.style.top = `${r.top + r.height / 2}px`;
      puff.addEventListener("animationend", () => puff.remove());
      document.body.appendChild(puff);
    }, 45);

    anim.onfinish = () => { window.clearInterval(puffs); done.current(); };
    return () => { window.clearInterval(puffs); anim.cancel(); };
  }, [flight.key, flight.from.x, flight.from.y, flight.to.x, flight.to.y]);

  return createPortal(
    <div
      ref={el}
      aria-hidden
      className="pointer-events-none fixed z-[9999] drop-shadow-[0_10px_16px_rgba(0,0,0,0.28)]"
      // bottom-centre of the envelope sits on the start point, so it lands bottom-first in the slot
      style={{ left: flight.from.x - W / 2, top: flight.from.y - H, width: W, height: H, transformOrigin: "50% 100%", opacity: 0 }}
    >
      {/* jet flame behind (the side away from the box) */}
      <span className="ib-flame absolute top-1/2 h-3 w-9 -translate-y-1/2 rounded-full bg-gradient-to-r from-transparent via-[#ffc24a] to-[#ff7a30] blur-[1px]"
        style={dir < 0 ? { left: "100%", marginLeft: -4, transformOrigin: "0 50%", transform: "scaleX(-1)" } : { right: "100%", marginRight: -4, transformOrigin: "100% 50%" }} />
      <svg viewBox="0 0 76 52" width={W} height={H} className="relative">
        <rect x="1" y="1" width="74" height="50" rx="3" fill="#fffaf2" stroke="#e7d9c4" />
        <path d="M2 49 L30 26 M74 49 L46 26" stroke="#e7d9c4" strokeWidth="1.2" fill="none" />
        <path d="M1.5 3 L38 30 L74.5 3 Z" fill="#ff7a30" />
        <path d="M1.5 3 L38 30 L74.5 3" fill="none" stroke="#e85511" strokeWidth="1" />
        <circle cx="38" cy="29" r="7.5" fill="#0b0b0b" />
        <path d="M38 24.6 a3 3 0 0 1 1.9 5.3 v1.3 h-3.8 v-1.3 a3 3 0 0 1 1.9 -5.3 Z M36.6 32.2 h2.8" fill="#ffc24a" stroke="#ffc24a" strokeWidth="0.6" strokeLinejoin="round" />
      </svg>
    </div>,
    document.body,
  );
}
