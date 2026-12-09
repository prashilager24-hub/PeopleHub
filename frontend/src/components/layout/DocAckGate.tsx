/**
 * At sign-in. 1) A document that needs acknowledging: this window stays over the app until each one is acknowledged.
 * One step: the document opens straight away as one long page; at its end a short note and the I acknowledge button,
 * which lights up once the reader has scrolled there (no View step, no tick box).
 * 2) Then, if the HR Team asked for documents, a reminder of what is still to upload (once per sign-in session).
 * Server: GET /hrms/documents/pending-ack, POST .../:id/acknowledge, GET /hrms/documents/my-requests.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ArrowDown, BellRing, CheckCircle2, Clock, Download, ShieldCheck, Upload } from "lucide-react";
import { BlobPreview, saveBlob } from "@/components/files/FileViewer";
import { Button, Modal, ModalBody, ModalContent, ModalFooter, Spinner } from "@/components/ui";

const BASE = "/t2.0/authentificationUtilization/hrms";
interface Pending { id: number; title: string; categoryLabel: string; instruction: string; ackDeadline: string | null; file: { id: number; name: string }; uploadedBy: string }
interface OpenReq { id: number; title: string; categoryLabel: string; dueDate: string | null; overdue: boolean; note: string }
const data = (r: { data?: any }) => r.data?.response ?? r.data?.data ?? r.data;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayText = (s: string) => `${s.slice(8, 10)} ${MON[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`;
const REMINDED = "doc-requests-reminded";

export default function DocAckGate() {
  const [list, setList] = useState<Pending[] | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const [atEnd, setAtEnd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // a failed check never blocks the app
    axios.get(`${BASE}/documents/pending-ack`).then((r) => { const rows = data(r); setList(Array.isArray(rows) ? rows : []); }).catch(() => setList([]));
  }, []);

  const doc = list?.[0];
  // each document opens at once
  useEffect(() => {
    setBlob(null); setReady(false); setAtEnd(false); setErr("");
    if (!doc) return;
    let live = true;
    // shown by itself on every page until acknowledged: not a "file opened" in the Master Log
    axios.get(`${BASE}/files/${doc.file.id}`, { responseType: "blob", headers: { "X-Auto": "1" } })
      .then((r) => { if (live) setBlob(r.data as Blob); })
      .catch(() => { if (live) setErr("Could not open the document. Close the app and sign in again, or tell the HR Team."); });
    return () => { live = false; };
  }, [doc?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // the button lights up when the end of the document scrolls into view
  useEffect(() => {
    if (!blob || !ready || !end.current) return;
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) setAtEnd(true); }, { threshold: 0.6 });
    io.observe(end.current);
    return () => io.disconnect();
  }, [blob, ready]);

  const acknowledge = async () => {
    if (!doc) return;
    setBusy(true); setErr("");
    try {
      await axios.post(`${BASE}/documents/${doc.id}/acknowledge`);
      setList((l) => (l ?? []).slice(1));
      window.dispatchEvent(new CustomEvent("doc-acknowledged", { detail: doc.id }));
    } catch (e: any) { setErr(e?.response?.data?.message ?? "Could not save your acknowledgement. Try again."); }
    finally { setBusy(false); }
  };

  if (list === null) return null;
  if (!doc) return <RequestReminder />;
  const late = !!doc.ackDeadline && doc.ackDeadline < new Date().toISOString().slice(0, 10);
  return (
    <Modal isOpen isDismissable={false} hideCloseButton isKeyboardDismissDisabled size="5xl" placement="center" scrollBehavior="inside" classNames={{ base: "!rounded-none" }}>
      <ModalContent>
        <header className="relative shrink-0 overflow-hidden bg-ink-900 px-6 py-5 text-white">
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_90%_0%,rgba(255,106,31,0.38),transparent_55%)]" />
          <div className="relative flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-brand-400"><ShieldCheck size={14} />Acknowledgement required{list.length > 1 ? ` · 1 of ${list.length}` : ""}</p>
              <h2 className="mt-1 text-xl font-extrabold" data-testid="ack-title">{doc.title}</h2>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-white/60">
                <span>{doc.categoryLabel} · shared by {doc.uploadedBy}</span>
                {doc.ackDeadline && <span className={`inline-flex items-center gap-1 font-semibold ${late ? "text-rose-300" : "text-amber-300"}`}><Clock size={12} />{late ? "Overdue · was due" : "Acknowledge by"} {dayText(doc.ackDeadline)}</span>}
              </p>
            </div>
            <Button size="sm" variant="flat" className="shrink-0 bg-white/10 text-white" startContent={<Download size={14} />} isDisabled={!blob} onPress={() => blob && saveBlob(blob, doc.file.name)}>Download</Button>
          </div>
        </header>
        <ModalBody className="p-0" data-testid="ack-body">
          <div className="flex flex-col">
            {doc.instruction && <p className="border-b border-ink-100 bg-[#fff6ee] px-6 py-3 text-sm text-ink-900 dark:border-white/5 dark:bg-white/5 dark:text-white"><span className="font-bold text-brand-700">Instruction: </span>{doc.instruction}</p>}
            <div className="bg-ink-50 p-4 dark:bg-black/20">
              {blob ? <BlobPreview name={doc.file.name} blob={blob} onDownload={() => saveBlob(blob, doc.file.name)} onReady={onReady} flow />
                : err ? <p role="alert" className="p-8 text-center text-sm font-medium text-rose-600">{err}</p>
                : <div className="flex items-center justify-center gap-2 p-10 text-sm text-ink-500"><Spinner size="sm" />Opening the document…</div>}
            </div>
            {blob && (
              <div ref={end} className={`flex flex-col gap-4 border-t-4 px-6 py-6 transition-colors ${atEnd ? "border-emerald-500 bg-emerald-50/60 dark:bg-emerald-500/10" : "border-ink-200 dark:border-white/10"}`} data-testid="ack-end">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-ink-500">End of document</p>
                <p className="border-l-4 border-brand-500 bg-white px-4 py-3 text-sm text-ink-800 dark:bg-ink-900 dark:text-ink-100" data-testid="ack-note">By pressing <b>I acknowledge</b>, you confirm that you have read, understood and will follow <b>{doc.title}</b>.</p>
                {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
                <div className="flex flex-wrap items-center justify-end gap-3">
                  {!atEnd && <span className="text-xs text-ink-500">Scroll to the end of the document to acknowledge.</span>}
                  <Button color="primary" size="lg" data-testid="ack-button" startContent={<CheckCircle2 size={18} />} isDisabled={!atEnd} isLoading={busy} onPress={() => void acknowledge()}
                    className={atEnd ? "animate-[ackglow_1.6s_ease-in-out_infinite] px-8 text-base font-bold shadow-[0_0_0_4px_rgba(255,106,31,.25)]" : "px-8 text-base font-bold"}>I acknowledge</Button>
                </div>
              </div>
            )}
            {blob && !atEnd && (
              <div className="pointer-events-none sticky bottom-0 flex justify-center pb-3">
                <span className="flex items-center gap-1.5 bg-ink-900 px-3 py-1.5 text-xs font-semibold text-white shadow-lg"><ArrowDown size={13} className="animate-bounce" />Scroll to the end to acknowledge</span>
              </div>
            )}
          </div>
          <style>{"@keyframes ackglow{0%,100%{box-shadow:0 0 0 4px rgba(255,106,31,.25)}50%{box-shadow:0 0 0 10px rgba(255,106,31,.08)}}"}</style>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}

/** What the HR Team still needs from me, shown once per sign-in session */
function RequestReminder() {
  const nav = useNavigate();
  const [rows, setRows] = useState<OpenReq[]>([]);
  useEffect(() => {
    try { if (sessionStorage.getItem(REMINDED)) return; } catch { /* no storage: show it */ }
    axios.get(`${BASE}/documents/my-requests`).then((r) => { const x = data(r); setRows(Array.isArray(x) ? x : []); }).catch(() => setRows([]));
  }, []);
  const close = () => { try { sessionStorage.setItem(REMINDED, "1"); } catch { /* ignore */ } setRows([]); };
  if (!rows.length) return null;
  return (
    <Modal isOpen onOpenChange={(o) => { if (!o) close(); }} size="xl" placement="center" classNames={{ base: "!rounded-none" }}>
      <ModalContent>
        <header className="flex items-center gap-3 bg-amber-400 px-6 py-4 text-ink-900">
          <BellRing size={20} className="animate-pulse" />
          <div><p className="text-[11px] font-extrabold uppercase tracking-[0.16em]">Reminder</p><h2 className="text-lg font-extrabold" data-testid="request-reminder">The HR Team needs {rows.length} {rows.length === 1 ? "document" : "documents"} from you</h2></div>
        </header>
        <ModalBody className="py-4">
          <ul className="flex flex-col divide-y divide-ink-100 border border-ink-200 dark:divide-white/5 dark:border-white/10">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-ink-900 dark:text-white">{r.title}</span><span className="block truncate text-xs text-ink-500">{r.categoryLabel}{r.note ? ` · ${r.note}` : ""}</span></span>
                {r.dueDate && <span className={`whitespace-nowrap text-xs font-semibold ${r.overdue ? "text-rose-600" : "text-amber-700"}`}>{r.overdue ? "Overdue · " : "Due "}{dayText(r.dueDate)}</span>}
              </li>
            ))}
          </ul>
        </ModalBody>
        <ModalFooter>
          <Button variant="bordered" onPress={close}>Later</Button>
          <Button color="primary" startContent={<Upload size={15} />} onPress={() => { close(); nav("/hub/hrms/documents/mine"); }}>Upload now</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
