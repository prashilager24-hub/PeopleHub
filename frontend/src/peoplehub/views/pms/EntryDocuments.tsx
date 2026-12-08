import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { viewFile } from "@/components/files/FileViewer";
import { Download, Eye, FileText, Paperclip, Trash2, Upload, X } from "lucide-react";
import { addToast, Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner } from "@/components/ui";

/**
 * Supporting documents of a Target & Goals entry (PDF, Word, Excel, images, videos).
 * Server: /target-goals/documents (files are kept privately and downloaded through the API).
 */
const BASE = "/t2.0/authentificationUtilization/target-goals";
export type EntryKind = "TARGET" | "GOAL";
export const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.gif,.webp,.mp4,.mov,.webm,.mkv,.avi";
const DOC_MAX_MB = 50, DOC_MAX_FILES = 10;
const OK_EXT = new Set(DOC_ACCEPT.split(","));

interface Doc { id: number; fileName: string; size: number; uploadedBy: string | null; uploadedAt: string; canDelete: boolean }
const data = <T,>(r: { data?: any }): T => r.data?.response ?? r.data?.data ?? r.data;
const errText = (e: any, fallback: string) => e?.response?.data?.message ?? fallback;
const sizeText = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const extOf = (n: string) => (n.match(/\.[^.]+$/)?.[0] ?? "").toLowerCase();

/** Checks picked files; returns an error text, or "" when all are fine */
export function checkFiles(files: File[]): string {
  if (files.length > DOC_MAX_FILES) return `Up to ${DOC_MAX_FILES} files at a time.`;
  const bad = files.find((f) => !OK_EXT.has(extOf(f.name)));
  if (bad) return `"${bad.name}" is not accepted. Use PDF, Word, Excel, an image or a video.`;
  const big = files.find((f) => f.size > DOC_MAX_MB * 1048576);
  if (big) return `"${big.name}" is larger than ${DOC_MAX_MB} MB.`;
  return "";
}

/** Uploads files to an entry */
export function uploadDocuments(type: EntryKind, entryId: number, files: File[]) {
  const fd = new FormData();
  fd.append("type", type); fd.append("entryId", String(entryId));
  files.forEach((f) => fd.append("files", f));
  return axios.post(`${BASE}/documents`, fd);
}

/** File picker with the chosen files listed (used in the Add forms) */
export function AttachField({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState("");
  const add = (list: FileList | null) => {
    const next = [...files, ...Array.from(list ?? [])];
    const e = checkFiles(next); setErr(e);
    if (!e) onChange(next);
    if (input.current) input.current.value = "";
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="bordered" startContent={<Paperclip size={14} />} onPress={() => input.current?.click()}>Attach documents</Button>
        <span className="text-xs text-ink-500">PDF, Word, Excel, images or videos · up to {DOC_MAX_FILES} files, {DOC_MAX_MB} MB each · optional</span>
        <input ref={input} type="file" multiple accept={DOC_ACCEPT} className="hidden" onChange={(e) => add(e.target.files)} />
      </div>
      {files.length > 0 && (
        <ul className="flex flex-col gap-1">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-2 text-sm text-ink-700 dark:text-ink-200">
              <FileText size={14} className="shrink-0 text-ink-400" /><span className="truncate">{f.name}</span><span className="text-xs text-ink-400">{sizeText(f.size)}</span>
              <button type="button" aria-label={`Remove ${f.name}`} className="ml-auto text-ink-400 hover:text-rose-600 focus-ring" onClick={() => onChange(files.filter((_, j) => j !== i))}><X size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      {err && <p className="text-xs text-rose-600">{err}</p>}
    </div>
  );
}

/** The paperclip in the entries tables: number of documents, opens the documents window */
export function DocsCell({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} title={count ? `${count} document${count === 1 ? "" : "s"}` : "Attach documents"}
      className={`inline-flex items-center gap-1 text-xs font-semibold focus-ring ${count ? "text-brand-600 hover:underline" : "text-ink-400 hover:text-brand-600"}`}>
      <Paperclip size={13} />{count || "Add"}
    </button>
  );
}

/** One entry's documents: download, remove, add more */
export function DocumentsModal({ entry, onClose, onChanged }: { entry: { type: EntryKind; id: number; title: string }; onClose: () => void; onChanged: () => void }) {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [canUpload, setCanUpload] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    axios.get(`${BASE}/documents`, { params: { type: entry.type, entryId: entry.id } })
      .then((r) => { const d = data<{ canUpload: boolean; docs: Doc[] }>(r); setDocs(d.docs); setCanUpload(d.canUpload); })
      .catch((e) => setErr(errText(e, "Could not load the documents.")));
  }, [entry]);
  useEffect(() => { load(); }, [load]);

  const download = (d: Doc) => {
    axios.get(`${BASE}/documents/${d.id}/file`, { responseType: "blob" }).then((r) => {
      const url = URL.createObjectURL(r.data as Blob);
      const a = document.createElement("a"); a.href = url; a.download = d.fileName; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }).catch(() => addToast({ title: "Could not download", description: d.fileName, color: "danger" }));
  };
  const remove = (d: Doc) => {
    if (!window.confirm(`Remove "${d.fileName}"?`)) return;
    axios.delete(`${BASE}/documents/${d.id}`).then(() => { load(); onChanged(); })
      .catch((e) => addToast({ title: "Could not remove", description: errText(e, "Please try again."), color: "danger" }));
  };
  const upload = () => {
    if (!files.length) return;
    setBusy(true); setErr("");
    uploadDocuments(entry.type, entry.id, files)
      .then(() => { addToast({ title: "Documents attached", color: "success" }); setFiles([]); load(); onChanged(); })
      .catch((e) => setErr(errText(e, "Could not upload. Please try again.")))
      .finally(() => setBusy(false));
  };

  return (
    <Modal isOpen onOpenChange={(o) => { if (!o) onClose(); }} size="lg">
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span className="flex items-center gap-2"><Paperclip size={18} />Supporting documents</span>
          <span className="text-xs font-normal text-ink-500">{entry.title}</span>
        </ModalHeader>
        <ModalBody className="gap-3">
          {!docs && !err && <span className="flex items-center gap-2 text-sm text-ink-500"><Spinner size="sm" /> Loading…</span>}
          {docs && !docs.length && <p className="text-sm text-ink-500">No documents attached yet.</p>}
          {docs && docs.length > 0 && (
            <ul className="divide-y divide-ink-100 border border-ink-200 dark:divide-white/5 dark:border-white/10">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center gap-3 px-3 py-2">
                  <FileText size={16} className="shrink-0 text-ink-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink-900 dark:text-white">{d.fileName}</p>
                    <p className="text-xs text-ink-500">{sizeText(d.size)} · {d.uploadedBy ?? "—"} · {new Date(d.uploadedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
                  </div>
                  <Button isIconOnly size="sm" variant="light" aria-label={`View ${d.fileName}`} onPress={() => viewFile({ name: d.fileName, load: () => axios.get(`${BASE}/documents/${d.id}/file`, { responseType: "blob" }).then((r) => r.data as Blob) })}><Eye size={15} /></Button>
                  <Button isIconOnly size="sm" variant="light" aria-label={`Download ${d.fileName}`} onPress={() => download(d)}><Download size={15} /></Button>
                  {d.canDelete && <Button isIconOnly size="sm" variant="light" color="danger" aria-label={`Remove ${d.fileName}`} onPress={() => remove(d)}><Trash2 size={15} /></Button>}
                </li>
              ))}
            </ul>
          )}
          {canUpload && <AttachField files={files} onChange={setFiles} />}
          {err && <p className="text-sm text-rose-600">{err}</p>}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>Close</Button>
          {canUpload && <Button color="primary" startContent={<Upload size={15} />} isDisabled={!files.length} isLoading={busy} onPress={upload}>Upload</Button>}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
