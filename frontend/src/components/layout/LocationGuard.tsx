import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { LogOut, MapPin } from "lucide-react";
import { Button } from "@/components/ui";
import { LocationHelp } from "@/components/auth/LocationHelp";
import { GeoError, getLocationWithNetwork, watchPermission, type GeoProblem } from "@/lib/geo";

/**
 * While signed in: reports the browser location every 5 minutes (and when the tab comes back into view) to
 * /activity/ping, which keeps Admin → User Locations up to date. If location is turned off or blocked, Taskly is
 * covered by a "Turn on location" screen until it is back (a slow reading alone never blocks).
 */
const PING = "/t2.0/authentificationUtilization/activity/ping";
const EVERY_MS = 5 * 60 * 1000;

export default function LocationGuard() {
  const [problem, setProblem] = useState<GeoProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useRef(0);

  const check = useCallback(async (force = false) => {
    if (!localStorage.getItem("authUserLD")) return;
    if (!force && Date.now() - last.current < 60000) return; // at most once a minute
    last.current = Date.now();
    setBusy(true);
    try {
      const location = await getLocationWithNetwork({ maxAgeMs: 30000 });
      setProblem(null);
      axios.post(PING, { location }).catch(() => undefined);
    } catch (e) {
      const p = e instanceof GeoError ? e.problem : "UNAVAILABLE";
      if (p === "TIMEOUT") { axios.post(PING, {}).catch(() => undefined); return; } // still seen, just no fix this time
      setProblem(p);
      axios.post(PING, { off: p }).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    check(true);
    const t = setInterval(() => check(true), EVERY_MS);
    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVisible);
    let stop = () => undefined as void;
    watchPermission((st) => { if (st === "denied") { setProblem("DENIED"); axios.post(PING, { off: "DENIED" }).catch(() => undefined); } else if (st === "granted") check(true); })
      .then((f) => { stop = f; });
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVisible); stop(); };
  }, [check]);

  if (!problem) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-950/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="loc-off-title">
      <div className="w-full max-w-md border border-ink-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-ink-900">
        <div className="mb-4 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center bg-brand-600 text-white"><MapPin size={20} /></span>
          <div>
            <h2 id="loc-off-title" className="text-lg font-bold text-ink-900 dark:text-white">Turn on your location</h2>
            <p className="text-xs text-ink-500 dark:text-ink-400">Taskly can be used only with location on.</p>
          </div>
        </div>
        <LocationHelp problem={problem} busy={busy} onRetry={() => check(true)} compact />
        <div className="mt-4 flex justify-end">
          <Button size="sm" variant="light" startContent={<LogOut size={14} />} onPress={() => { window.location.href = "/logout"; }}>Sign out</Button>
        </div>
      </div>
    </div>
  );
}
