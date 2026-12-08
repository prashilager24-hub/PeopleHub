/**
 * "How to share a great idea": what the Idea Box is for, what to leave out, how to write an idea that gets picked up,
 * and an example. Opened from the button on the Idea Box board (My Ideas).
 */
import { Ban, Lightbulb, ListChecks, Rocket, X } from "lucide-react";
import { Button, Modal, ModalBody, ModalContent } from "@/components/ui";

/** What the box is for */
export const TODO = [
  "Save costs and eliminate unnecessary expenses",
  "Discover new revenue opportunities",
  "Improve products, processes and productivity",
  "Automate repetitive work and save time",
  "Improve customer and partner experiences",
  "Find smarter ways to grow our business",
];
/** What the box is not for */
export const NOT_TODO = [
  "Personal complaints or individual concerns",
  "Routine operational issues and daily tasks",
  "Individual leave, salary or HR requests",
  "Issues to raise through your manager or HR",
];

/** How to write it: the parts of a strong idea */
const STEPS = [
  { t: "A clear title", d: "One line that says what you want to change, e.g. \"Automate monthly reporting\"." },
  { t: "The problem today", d: "What happens now and why it costs time, money or customers." },
  { t: "Your idea", d: "What we should do instead. Keep it simple; steps or bullet points help." },
  { t: "The impact", d: "Hours saved, cost cut or revenue gained. A rough number is better than none." },
  { t: "What it needs", d: "People, tools or budget to make it happen, if you know." },
];

const TIPS = [
  "One idea per submission, so each can be reviewed on its own.",
  "Small ideas count: saving 30 minutes a day adds up to over 120 hours a year.",
  "Attach screenshots, sheets or examples if they make it clearer.",
  "Write it for someone outside your team: no unexplained short forms.",
];

export function IdeaGuide({ onClose, onStart }: { onClose: () => void; onStart?: () => void }) {
  return (
    <Modal isOpen onOpenChange={(o) => { if (!o) onClose(); }} size="4xl" scrollBehavior="inside" hideCloseButton placement="center">
      <ModalContent>
        <div className="flex items-start justify-between gap-3 border-b border-ink-100 px-6 py-4 dark:border-white/10">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">TapMind Idea Box</p>
            <h2 className="text-xl font-extrabold text-ink-900 dark:text-white">How to share a great idea</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center text-ink-500 hover:bg-ink-100 hover:text-ink-900 focus-ring dark:hover:bg-white/10 dark:hover:text-white"><X size={18} /></button>
        </div>
        <ModalBody className="gap-5 px-6 py-5">
          {/* what to bring / what to leave out */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-400/30 dark:bg-emerald-500/10">
              <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-300"><Rocket size={14} />Ideas that make a difference</p>
              <ul className="mt-2 flex flex-col gap-1.5 text-sm text-ink-800 dark:text-ink-100">
                {TODO.map((t) => <li key={t} className="flex gap-2"><span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 bg-emerald-500" />{t}</li>)}
              </ul>
            </div>
            <div className="flex flex-col border border-rose-200 bg-rose-50/60 p-4 dark:border-rose-400/30 dark:bg-rose-500/10">
              <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-rose-700 dark:text-rose-300"><Ban size={14} />Let's keep ideas business-focused</p>
              <ul className="mt-2 flex flex-col gap-1.5 text-sm text-ink-800 dark:text-ink-100">
                {NOT_TODO.map((t) => <li key={t} className="flex gap-2"><span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 bg-rose-500" />{t}</li>)}
              </ul>
              <p className="mt-auto pt-3 text-xs text-ink-500">Have a personal concern? Your manager or HR team is the right place to discuss it.</p>
            </div>
          </div>

          {/* how to write it + example */}
          <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
            <div>
              <p className="flex items-center gap-2 text-sm font-extrabold text-ink-900 dark:text-white"><ListChecks size={16} className="text-brand-600" />Write it in five parts</p>
              <ol className="mt-2 flex flex-col gap-2">
                {STEPS.map((s, i) => (
                  <li key={s.t} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center bg-ink-900 text-xs font-bold text-white dark:bg-white dark:text-ink-900">{i + 1}</span>
                    <span className="min-w-0 text-sm"><b className="text-ink-900 dark:text-white">{s.t}.</b> <span className="text-ink-600 dark:text-ink-300">{s.d}</span></span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="border-l-4 border-brand-500 bg-ink-50 p-4 dark:bg-white/5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300">Example</p>
              <p className="mt-1 text-sm font-extrabold text-ink-900 dark:text-white">Automate Monthly Reporting</p>
              <ul className="mt-1.5 flex flex-col gap-1 text-[13px] text-ink-700 dark:text-ink-200">
                <li>- Problem: the report takes 10 hours every month, copied by hand.</li>
                <li>- Idea: pull the numbers automatically into one sheet.</li>
                <li>- Impact: down to 2 hours, saving 8 hours a month.</li>
                <li>- Needs: a few days of a developer's time.</li>
              </ul>
            </div>
          </div>

          {/* tips */}
          <div>
            <p className="flex items-center gap-2 text-sm font-extrabold text-ink-900 dark:text-white"><Lightbulb size={16} className="text-brand-600" />Good to know</p>
            <ul className="mt-2 grid gap-x-6 gap-y-1.5 text-sm text-ink-600 dark:text-ink-300 md:grid-cols-2">
              {TIPS.map((t) => <li key={t} className="flex gap-2"><span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 bg-brand-500" />{t}</li>)}
            </ul>
          </div>
        </ModalBody>
        <div className="flex justify-end gap-2 border-t border-ink-100 px-6 py-3 dark:border-white/10">
          <Button variant="bordered" onPress={onClose}>Close</Button>
          {onStart && <Button color="primary" startContent={<Lightbulb size={15} />} onPress={() => { onClose(); onStart(); }}>Write my idea</Button>}
        </div>
      </ModalContent>
    </Modal>
  );
}
