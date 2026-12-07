/**
 * Signed in with a document that needs acknowledging (HR published it with "Acknowledgement required"): this window
 * stays over the app until each one is read and acknowledged. Server: GET /hrms/documents/pending-ack, POST .../:id/acknowledge.
 */
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { CheckCircle2, Download, FileText, ShieldCheck } from "lucide-react";
import { Button, Modal, ModalBody, ModalContent } from "@/components/ui";

const BASE = "/t2.0/authentificationUtilization/hrms";
interface Pending { id: number; title: string; categoryLabel: string; instruction: string; file: { id: number; name: string }; uploadedBy: string; publishedAt: string | null }
const data = (r: { data?: any }) => r.data?.response ?? r.data?.data ?? r.data;

export default function DocAckGate() {
  const [list, setList] = useState<Pending[]>([]);
  const [agree, setAgree] = useState(false);
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    // a failed check never blocks the app
    axios.get(`${BASE}/documents/pending-ack`).then((r) => { const rows = data(r); setList(Array.isArray(rows) ? rows : []); }).catch(() => setList([]));
  }, []);

  const doc = list[0];
  useEffect(() => { setAgree(false); setOpened(false); setErr(""); }, [doc?.id]);

  const open = useCallback(async () => {
    if (!doc) return;
    try {
      const r = await axios.get(`${BASE}/files/${doc.file.id}`, { responseType: "blob" });
      const url = URL.createObjectURL(r.data as Blob);
      const a = document.createElement("a");
      a.href = url; a.download = doc.file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setOpened(true);
    } catch { setErr("Could not open the document. Try again."); }
  }, [doc]);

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
    <Modal isOpen isDismissable={false} hideCloseButton isKeyboardDismissDisabled size="2xl" placement="center" scrollBehavior="inside" classNames={{ base: "!rounded-none" }}>
      <ModalContent>
        <header className="relative shrink-0 overflow-hidden bg-ink-900 px-6 py-5 text-white">
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_90%_0%,rgba(255,106,31,0.38),transparent_55%)]" />
          <p className="relative flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-brand-400"><ShieldCheck size={14} />Acknowledgement required{list.length > 1 ? ` · 1 of ${list.length}` : ""}</p>
          <h2 className="relative mt-1 text-xl font-extrabold">{doc.title}</h2>
          <p className="relative mt-0.5 text-xs text-white/60">{doc.categoryLabel} · shared by {doc.uploadedBy}</p>
        </header>
        <ModalBody>
          <div className="flex flex-col gap-4 py-5">
            <div className="border-l-4 border-brand-500 bg-[#fff6ee] p-4 dark:bg-white/5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">Instruction</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-900 dark:text-white">{doc.instruction}</p>
            </div>
            <button type="button" onClick={() => void open()} className="flex items-center gap-3 border border-ink-200 p-3 text-left transition hover:border-brand-500 dark:border-white/15">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-ink-900 text-brand-400"><FileText size={18} /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-ink-900 dark:text-white">{doc.file.name}</span><span className="text-xs text-ink-500">Open the document and read it first</span></span>
              <Download size={16} className="text-ink-500" />
            </button>
            <label className={`flex items-start gap-2 text-sm ${opened ? "cursor-pointer text-ink-900 dark:text-white" : "cursor-not-allowed text-ink-400"}`}>
              <input type="checkbox" disabled={!opened} checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#ff6a1f]" />
              <span>I have read this document and I agree to its terms and conditions.{!opened && <span className="block text-xs">Open the document first.</span>}</span>
            </label>
            {err && <p role="alert" className="text-sm font-medium text-rose-600">{err}</p>}
            <div className="flex justify-end">
              <Button color="primary" startContent={<CheckCircle2 size={15} />} isDisabled={!agree} isLoading={busy} onPress={() => void acknowledge()}>I acknowledge</Button>
            </div>
          </div>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
