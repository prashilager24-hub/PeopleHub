/**
 * Signed in with a document that needs acknowledging (HR published it with "Acknowledgement required"): this window
 * stays over the app until each one is read and acknowledged. Server: GET /hrms/documents/pending-ack, POST .../:id/acknowledge.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { ArrowDown, ArrowLeft, CheckCircle2, Download, Eye, FileText, ShieldCheck } from "lucide-react";
import { BlobPreview, saveBlob } from "@/components/files/FileViewer";
import { Button, Modal, ModalBody, ModalContent, Spinner } from "@/components/ui";

const BASE = "/t2.0/authentificationUtilization/hrms";
interface Pending { id: number; title: string; categoryLabel: string; instruction: string; file: { id: number; name: string }; uploadedBy: string; publishedAt: string | null }
const data = (r: { data?: any }) => r.data?.response ?? r.data?.data ?? r.data;

/**
 * Two steps. First the document card with View. View opens the document inside this window as one long page;
 * the acknowledgement (tick + "I acknowledge") sits after its last page and only unlocks once the reader gets there.
 */
export default function DocAckGate() {
  const [list, setList] = useState<Pending[]>([]);
  const [reading, setReading] = useState(false);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [atEnd, setAtEnd] = useState(false);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // a failed check never blocks the app
    axios.get(`${BASE}/documents/pending-ack`).then((r) => { const rows = data(r); setList(Array.isArray(rows) ? rows : []); }).catch(() => setList([]));
  }, []);

  const doc = list[0];
  useEffect(() => { setReading(false); setBlob(null); setReady(false); setAtEnd(false); setAgree(false); setErr(""); }, [doc?.id]);

  const load = useCallback(async () => {
    if (!doc) return null;
    if (blob) return blob;
    const r = await axios.get(`${BASE}/files/${doc.file.id}`, { responseType: "blob" });
    setBlob(r.data as Blob);
    return r.data as Blob;
  }, [doc, blob]);
  const view = () => { setReading(true); setErr(""); load().catch(() => setErr("Could not open the document. Try again.")); };
  const download = () => { if (doc) load().then((b) => b && saveBlob(b, doc.file.name)).catch(() => setErr("Could not download the document. Try again.")); };

  // the acknowledgement unlocks when the end of the document scrolls into view
  useEffect(() => {
    if (!reading || !blob || !ready || !end.current) return;
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) setAtEnd(true); }, { threshold: 0.6 });
    io.observe(end.current);
    return () => io.disconnect();
  }, [reading, blob, ready]);

  const acknowledge = async () => {
    if (!doc) return;
    setBusy(true); setErr("");
    try {
      await axios.post(`${BASE}/documents/${doc.id}/acknowledge`);
      setList((l) => l.slice(1));
      // pages that show the acknowledgement (Document Centre) refresh themselves
      window.dispatchEvent(new CustomEvent("doc-acknowledged", { detail: doc.id }));
    } catch (e: any) { setErr(e?.response?.data?.message ?? "Could not save your acknowledgement. Try again."); }
    finally { setBusy(false); }
  };

  if (!doc) return null;
  return (
    <Modal isOpen isDismissable={false} hideCloseButton isKeyboardDismissDisabled size={reading ? "5xl" : "2xl"} placement="center" scrollBehavior="inside" classNames={{ base: "!rounded-none" }}>
      <ModalContent>
        <header className="relative shrink-0 overflow-hidden bg-ink-900 px-6 py-5 text-white">
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_90%_0%,rgba(255,106,31,0.38),transparent_55%)]" />
          <div className="relative flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-brand-400"><ShieldCheck size={14} />Acknowledgement required{list.length > 1 ? ` · 1 of ${list.length}` : ""}</p>
              <h2 className="mt-1 text-xl font-extrabold" data-testid="ack-title">{doc.title}</h2>
              <p className="mt-0.5 text-xs text-white/60">{doc.categoryLabel} · shared by {doc.uploadedBy}</p>
            </div>
            {reading && (
              <span className="flex shrink-0 gap-1.5">
                <Button size="sm" variant="flat" className="bg-white/10 text-white" startContent={<ArrowLeft size={14} />} onPress={() => setReading(false)}>Back</Button>
                <Button size="sm" variant="flat" className="bg-white/10 text-white" startContent={<Download size={14} />} onPress={download}>Download</Button>
              </span>
            )}
          </div>
        </header>
        <ModalBody className={reading ? "p-0" : undefined} data-testid="ack-body">
          {!reading ? (
            <div className="flex flex-col gap-4 py-5">
              <div className="border-l-4 border-brand-500 bg-[#fff6ee] p-4 dark:bg-white/5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">Instruction</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-900 dark:text-white">{doc.instruction}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3 border border-ink-200 p-3 dark:border-white/15">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-ink-900 text-brand-400"><FileText size={18} /></span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-ink-900 dark:text-white">{doc.file.name}</span><span className="text-xs text-ink-500">Read the whole document. The acknowledgement is at its end.</span></span>
                <Button size="sm" color="primary" startContent={<Eye size={14} />} onPress={view}>View document</Button>
                <Button size="sm" variant="bordered" startContent={<Download size={14} />} onPress={download}>Download</Button>
              </div>
              {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
            </div>
          ) : (
            <div className="flex flex-col">
              <p className="border-b border-ink-100 bg-[#fff6ee] px-6 py-3 text-sm text-ink-900 dark:border-white/5 dark:bg-white/5 dark:text-white"><span className="font-bold text-brand-700">Instruction: </span>{doc.instruction}</p>
              <div className="bg-ink-50 p-4 dark:bg-black/20">
                {blob ? <BlobPreview name={doc.file.name} blob={blob} onDownload={download} onReady={onReady} flow />
                  : err ? <p role="alert" className="p-8 text-center text-sm font-medium text-rose-600">{err}</p>
                  : <div className="flex items-center justify-center gap-2 p-10 text-sm text-ink-500"><Spinner size="sm" />Opening the document…</div>}
              </div>
              {blob && (
                <div ref={end} className="flex flex-col gap-3 border-t-4 border-brand-500 px-6 py-5" data-testid="ack-end">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-ink-500">End of document</p>
                  <label className={`flex items-start gap-2 text-sm ${atEnd ? "cursor-pointer text-ink-900 dark:text-white" : "cursor-not-allowed text-ink-400"}`}>
                    <input type="checkbox" disabled={!atEnd} checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#ff6a1f]" data-testid="ack-check" />
                    <span>I have read this document and I agree to its terms and conditions.</span>
                  </label>
                  {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
                  <div className="flex justify-end">
                    <Button color="primary" startContent={<CheckCircle2 size={15} />} isDisabled={!agree} isLoading={busy} onPress={() => void acknowledge()}>I acknowledge</Button>
                  </div>
                </div>
              )}
              {blob && !atEnd && (
                <div className="pointer-events-none sticky bottom-0 flex justify-center pb-3">
                  <span className="flex items-center gap-1.5 bg-ink-900 px-3 py-1.5 text-xs font-semibold text-white shadow-lg"><ArrowDown size={13} className="animate-bounce" />Scroll to the end to acknowledge</span>
                </div>
              )}
            </div>
          )}
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
