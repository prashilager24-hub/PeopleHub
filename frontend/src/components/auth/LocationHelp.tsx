import { LocateFixed, MapPinOff, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui";
import { platform, type GeoProblem } from "@/lib/geo";

/**
 * "Turn on location" help, used on the sign-in page and on the in-app "Location is off" screen.
 * Says what is wrong (blocked for this site / location service off / too slow / not supported) and the exact steps
 * for this browser and system, with a Try again button.
 */
export function LocationHelp({ problem, busy, onRetry, compact = false }: { problem: GeoProblem; busy?: boolean; onRetry: () => void; compact?: boolean }) {
  const { browser, os } = platform();
  const title = problem === "DENIED" ? "Location is blocked for this site"
    : problem === "UNAVAILABLE" ? `Location is turned off on ${os === "your device" ? "this device" : `this ${os} device`}`
    : problem === "TIMEOUT" ? "Your location could not be found in time"
    : "This browser cannot share your location";
  const steps: string[] = problem === "DENIED"
    ? browser === "Firefox"
      ? ["Click the icon left of the address bar.", "Next to “Access your location”, remove “Blocked”.", "Click Try again and choose Allow."]
      : browser === "Safari"
        ? [os === "iOS" ? "Open Settings → Safari → Location, and choose Ask or Allow." : "Safari menu → Settings for this website → Location: Allow.", "Come back and click Try again."]
        : ["Click the icon left of the address bar (site information).", "Set Location to Allow (or click “Reset permission”).", "Click Try again."]
    : problem === "UNAVAILABLE"
      ? os === "Windows" ? ["Open Settings → Privacy & security → Location.", "Turn on “Location services” and “Let desktop apps access your location”.", "Click Try again."]
        : os === "macOS" ? [`Open System Settings → Privacy & Security → Location Services.`, `Turn it on, and turn it on for ${browser}.`, "Click Try again."]
        : os === "Android" ? ["Swipe down and turn on Location.", `Settings → Apps → ${browser} → Permissions → Location: Allow.`, "Click Try again."]
        : os === "iOS" ? ["Settings → Privacy & Security → Location Services: On.", `Turn it on for ${browser} (While Using).`, "Click Try again."]
        : ["Turn on your device's location service.", "Click Try again."]
      : problem === "TIMEOUT" ? ["Check that location is on and you have a connection.", "Move near a window or connect to Wi-Fi.", "Click Try again."]
      : ["Use a recent Chrome, Edge, Firefox or Safari.", "Open Taskly from its https:// address."];

  return (
    <div role="alert" className="flex flex-col gap-4 border border-amber-500/40 bg-amber-50 p-4 text-ink-800 dark:bg-amber-500/10 dark:text-ink-100">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-amber-500/15 text-amber-600 dark:text-amber-400"><MapPinOff size={18} /></span>
        <div className="min-w-0">
          <p className="text-sm font-bold">{title}</p>
          <p className="mt-0.5 text-xs text-ink-600 dark:text-ink-300">Taskly needs your location {compact ? "to keep you signed in" : "to sign you in"}. Turn it on in a few steps:</p>
        </div>
      </div>
      <ol className="ml-1 flex list-none flex-col gap-1.5 text-sm">
        {steps.map((s, i) => (
          <li key={s} className="flex gap-2.5"><span className="flex h-5 w-5 shrink-0 items-center justify-center bg-ink-900 text-[11px] font-bold text-white dark:bg-white dark:text-ink-900">{i + 1}</span><span>{s}</span></li>
        ))}
      </ol>
      <Button color="primary" variant="flat" startContent={!busy && <RefreshCw size={15} />} isLoading={busy} onPress={onRetry}>Try again</Button>
      <p className="flex items-start gap-1.5 text-[11px] text-ink-500 dark:text-ink-400"><ShieldCheck size={13} className="mt-px shrink-0" />Your location, IP address and device time are recorded at sign-in and while you use Taskly, for account security. You can see them in My profile → Active logs.</p>
    </div>
  );
}

/** Small status line under the Sign in button */
export function LocationStatus({ state, accuracy }: { state: "checking" | "on" | "needed" | "off"; accuracy?: number | null }) {
  const text = state === "on" ? `Location on${accuracy != null ? ` · accurate to about ${accuracy < 1000 ? `${accuracy} m` : `${(accuracy / 1000).toFixed(1)} km`}` : ""}`
    : state === "checking" ? "Checking your location…" : state === "needed" ? "Your browser will ask for your location when you sign in" : "Location is off";
  const tone = state === "on" ? "text-emerald-400" : state === "off" ? "text-amber-400" : "text-ink-400";
  return <p className={`flex items-center justify-center gap-1.5 text-xs ${tone}`}><LocateFixed size={13} />{text}</p>;
}
