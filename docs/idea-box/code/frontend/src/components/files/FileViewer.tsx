/**
 * The one file viewer of the application. Any page opens a file with `viewFile({ name, load })`; the window
 * (FileViewerHost, mounted once in Layout) shows it in place: PDF, Word (.docx), images, Excel / CSV, text and video.
 * Anything else (old .doc, slides) says so and offers Download. Idea Box uses `BlobPreview` inside its own window.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { renderAsync } from "docx-preview";
import * as XLSX from "xlsx";
import { ChevronLeft, ChevronRight, Download, File as FileIcon, FileImage, FileSpreadsheet, FileText, FileVideo, Maximize2, Presentation, X, ZoomIn, ZoomOut } from "lucide-react";
import { Button, Modal, ModalBody, ModalContent, ModalHeader, Spinner } from "@/components/ui";

export type Kind = "image" | "pdf" | "video" | "word" | "excel" | "csv" | "text" | "slides" | "other";
const extOf = (name: string) => { const i = name.lastIndexOf("."); return i < 0 ? "" : name.slice(i).toLowerCase(); };

export function kindOf(name: string): Kind {
  const e = extOf(name);
  if ([".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp"].includes(e)) return "image";
  if (e === ".pdf") return "pdf";
  if ([".mp4", ".mov", ".webm"].includes(e)) return "video";
  if ([".doc", ".docx"].includes(e)) return "word";
  if ([".xls", ".xlsx"].includes(e)) return "excel";
  if (e === ".csv") return "csv";
  if (e === ".txt") return "text";
  if ([".ppt", ".pptx"].includes(e)) return "slides";
  return "other";
}
export const KIND_LOOK: Record<Kind, { icon: typeof FileIcon; bg: string; label: string }> = {
  image: { icon: FileImage, bg: "bg-violet-500", label: "Image" },
  pdf: { icon: FileText, bg: "bg-rose-600", label: "PDF" },
  video: { icon: FileVideo, bg: "bg-sky-600", label: "Video" },
  word: { icon: FileText, bg: "bg-blue-600", label: "Word" },
  excel: { icon: FileSpreadsheet, bg: "bg-emerald-600", label: "Excel" },
  csv: { icon: FileSpreadsheet, bg: "bg-emerald-600", label: "CSV" },
  text: { icon: FileText, bg: "bg-ink-600", label: "Text" },
  slides: { icon: Presentation, bg: "bg-orange-600", label: "Slides" },
  other: { icon: FileIcon, bg: "bg-ink-500", label: "File" },
};

/** Save a blob under its name */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function useObjectUrl(blob: Blob | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) { setUrl(null); return; }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

const Loading = () => <div className="flex items-center justify-center gap-2 p-10 text-sm text-ink-500"><Spinner size="sm" />Opening the file…</div>;
function NoPreview({ name, onDownload, text }: { name: string; onDownload?: () => void; text?: string }) {
  const l = KIND_LOOK[kindOf(name)];
  return (
    <div className="flex flex-col items-center gap-3 border border-dashed border-ink-300 p-10 text-center">
      <span className={`flex h-14 w-14 items-center justify-center text-white ${l.bg}`}><l.icon size={26} /></span>
      <p className="max-w-md text-sm text-ink-600">{text ?? (extOf(name) === ".doc" ? "Old Word files (.doc) cannot be shown here. Download it to open it." : kindOf(name) === "slides" ? "Slides cannot be shown here. Download them to open them." : "This file cannot be shown here. Download it to open it.")}</p>
      {onDownload && <Button size="sm" color="primary" startContent={<Download size={14} />} onPress={onDownload}>Download</Button>}
    </div>
  );
}

function SheetView({ blob, name, tall, flow }: { blob: Blob; name: string; tall?: boolean; flow?: boolean }) {
  const [book, setBook] = useState<XLSX.WorkBook | null>(null);
  const [sheet, setSheet] = useState(0);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let live = true;
    (kindOf(name) === "csv" ? blob.text().then((t) => XLSX.read(t, { type: "string" })) : blob.arrayBuffer().then((b) => XLSX.read(b, { type: "array" })))
      .then((wb) => live && setBook(wb)).catch(() => live && setErr(true));
    return () => { live = false; };
  }, [blob, name]);
  const rows = useMemo(() => {
    if (!book) return [];
    const ws = book.Sheets[book.SheetNames[sheet]!];
    return ws ? (XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, blankrows: false, defval: "" }) as unknown[][]) : [];
  }, [book, sheet]);
  if (err) return <NoPreview name={name} />;
  if (!book) return <Loading />;
  const [head = [], ...body] = rows;
  const cols = Math.max(head.length, ...body.slice(0, 200).map((r) => r.length));
  return (
    <div className="flex flex-col gap-2">
      {book.SheetNames.length > 1 && (
        <div className="flex flex-wrap gap-1">
          {book.SheetNames.map((s, i) => (
            <button key={s} type="button" onClick={() => setSheet(i)} className={`px-2.5 py-1 text-xs font-semibold ${i === sheet ? "bg-ink-900 text-white" : "bg-ink-100 text-ink-700 hover:bg-ink-200"}`}>{s}</button>
          ))}
        </div>
      )}
      {rows.length === 0 ? <p className="p-4 text-sm text-ink-500">This sheet is empty.</p> : (
        <div className={`${flow ? "" : tall ? "max-h-[70vh]" : "max-h-[420px]"} overflow-auto border border-ink-200`}>
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-emerald-50 text-left text-emerald-900">
              <tr>{Array.from({ length: cols }, (_, c) => <th key={c} className="whitespace-nowrap border-b border-emerald-200 px-2.5 py-1.5 font-bold">{String(head[c] ?? "")}</th>)}</tr>
            </thead>
            <tbody>
              {body.slice(0, 200).map((r, i) => (
                <tr key={i} className="odd:bg-white even:bg-ink-50/60">
                  {Array.from({ length: cols }, (_, c) => <td key={c} className="whitespace-nowrap border-b border-ink-100 px-2.5 py-1.5 text-ink-800">{String(r[c] ?? "")}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {body.length > 200 && <p className="text-xs text-ink-500">Showing the first 200 of {body.length} rows. Download for the full file.</p>}
    </div>
  );
}

function DocxView({ blob, tall, flow, onDownload, onReady }: { blob: Blob; tall?: boolean; flow?: boolean; onDownload?: () => void; onReady?: () => void }) {
  const el = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ok" | "err">("loading");
  useEffect(() => {
    let live = true;
    blob.arrayBuffer().then(async (buf) => {
      if (!el.current) return;
      // a real .docx is a zip ("PK"); anything else is damaged or not Word at all
      const b = new Uint8Array(buf.slice(0, 2));
      if (b[0] !== 0x50 || b[1] !== 0x4b) throw new Error("not a docx");
      el.current.innerHTML = "";
      await renderAsync(buf, el.current, undefined, { className: "docx-preview-wrap", inWrapper: true, ignoreWidth: false, ignoreHeight: true });
      if (live) setState("ok");
    }).catch(() => live && setState("err"));
    return () => { live = false; };
  }, [blob]);
  useEffect(() => { if (state !== "loading") onReady?.(); }, [state, onReady]);
  return (
    <div className="relative">
      {state === "loading" && <Loading />}
      {state === "err" && <NoPreview name="file.docx" onDownload={onDownload} text={DAMAGED} />}
      <div ref={el} hidden={state === "err"} className={`${flow ? "" : tall ? "max-h-[72vh] overflow-auto" : "max-h-[520px] overflow-auto"} border border-ink-200 bg-[#eef0f3] dark:border-white/10 dark:bg-black/30 [&_.docx-preview-wrap-wrapper]:!bg-transparent [&_.docx-preview-wrap-wrapper]:!px-3 [&_.docx-preview-wrap-wrapper]:!py-6 [&_section.docx-preview-wrap]:!mx-auto [&_section.docx-preview-wrap]:!mb-5 [&_section.docx-preview-wrap]:!max-w-full [&_section.docx-preview-wrap]:!bg-white [&_section.docx-preview-wrap]:!text-[#1f2328] [&_section.docx-preview-wrap]:!shadow-[0_1px_3px_rgba(15,23,42,.12),0_10px_30px_-12px_rgba(15,23,42,.35)] [&_section.docx-preview-wrap]:ring-1 [&_section.docx-preview-wrap]:ring-black/5`} />
    </div>
  );
}

const DAMAGED = "This file is damaged or incomplete, so it cannot be shown. Ask the HR Team to upload it again.";

// ── PDF: drawn page by page with pdf.js (served by our backend, which already ships it) ──
const PDFJS = "/t2.0/authentificationUtilization/vendor/pdfjs";
let pdfLib: Promise<any> | null = null;
const loadPdfLib = () => (pdfLib ??= import(/* @vite-ignore */ `${PDFJS}/pdf.min.mjs`)
  .then((m) => { m.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.mjs`; return m; })
  .catch((e) => { pdfLib = null; throw e; }));

/** One page: a white sheet of the right shape at once, drawn when it comes near the screen */
function PdfPage({ doc, n, width, ratio, root, onSeen }: { doc: any; n: number; width: number; ratio: number; root: HTMLElement | null; onSeen: (n: number) => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [r, setR] = useState(ratio);
  useEffect(() => {
    const el = holder.current; if (!el) return;
    const io = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) setNear(true); if (e.intersectionRatio > 0.4) onSeen(n); } }, { root, rootMargin: "800px 0px", threshold: [0, 0.4] });
    io.observe(el); return () => io.disconnect();
  }, [root, n, onSeen]);
  useEffect(() => {
    if (!near || !width) return;
    let task: any = null, live = true;
    doc.getPage(n).then((page: any) => {
      if (!live || !canvas.current) return;
      const base = page.getViewport({ scale: 1 });
      setR(base.height / base.width);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp = page.getViewport({ scale: (width / base.width) * dpr });
      const c = canvas.current;
      c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      task = page.render({ canvas: c, canvasContext: c.getContext("2d"), viewport: vp });
      task.promise.catch(() => { /* cancelled */ });
    });
    return () => { live = false; task?.cancel?.(); };
  }, [near, width, doc, n]);
  return (
    <div ref={holder} data-pdf-page={n} className="flex flex-col items-center gap-1.5">
      <div className="relative bg-white shadow-[0_1px_3px_rgba(15,23,42,.12),0_10px_30px_-12px_rgba(15,23,42,.35)] ring-1 ring-black/5" style={{ width, height: Math.round(width * r) }}>
        <canvas ref={canvas} className="block h-full w-full" />
      </div>
      <span className="text-[11px] font-semibold text-ink-400">Page {n}</span>
    </div>
  );
}

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2];

/** A PDF in our own reader: toolbar (pages, zoom, fit width) over the pages. `flow`: the pages only, as tall as they are */
function PdfView({ blob, name, tall, flow, onDownload, onReady }: { blob: Blob; name: string; tall?: boolean; flow?: boolean; onDownload?: () => void; onReady?: () => void }) {
  const [doc, setDoc] = useState<any>(null);
  const [state, setState] = useState<"loading" | "ok" | "err" | "fallback">("loading");
  const [ratio, setRatio] = useState(1.414);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  const [w, setW] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    let live = true, d: any = null;
    setState("loading"); setDoc(null); setPage(1); setZoom(1);
    loadPdfLib().then(
      (lib) => blob.arrayBuffer().then((buf) => lib.getDocument({ data: new Uint8Array(buf) }).promise).then(async (x: any) => {
        d = x; if (!live) return;
        const p1 = await x.getPage(1); const v = p1.getViewport({ scale: 1 });
        if (!live) return;
        setRatio(v.height / v.width); setDoc(x); setState("ok");
      }).catch(() => live && setState("err")),
      () => live && setState("fallback"));
    return () => { live = false; d?.destroy?.(); };
  }, [blob]);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setW(e.contentRect.width));
    ro.observe(el); return () => ro.disconnect();
  }, [state]);
  const seen = useCallback((n: number) => setPage(n), []);
  useEffect(() => { if (state !== "loading") onReady?.(); }, [state, onReady]);
  const fallbackUrl = useObjectUrl(useMemo(() => (state === "fallback" ? new Blob([blob], { type: "application/pdf" }) : null), [state, blob]));

  if (state === "err") return <NoPreview name={name} onDownload={onDownload} text={DAMAGED} />;
  if (state === "fallback") return fallbackUrl ? <iframe title={name} src={fallbackUrl} className={`${flow ? "h-[80vh]" : tall ? "h-[72vh]" : "h-[520px]"} w-full border border-ink-200 bg-white`} /> : <Loading />;
  const fit = Math.max(200, Math.min((w || 800) - (flow ? 24 : 48), 880));
  const width = Math.round(fit * (flow ? 1 : zoom));
  const pages = doc ? doc.numPages as number : 0;
  const go = (n: number) => { const t = Math.min(Math.max(1, n), pages); scroller?.querySelector(`[data-pdf-page="${t}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }); setPage(t); };
  const zi = ZOOMS.indexOf(zoom);
  const tool = "flex h-8 w-8 items-center justify-center text-white/80 transition hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent";

  return (
    <div ref={box} className="w-full overflow-hidden border border-ink-200 dark:border-white/10" data-testid="pdf-reader">
      {!flow && (
        <div className="flex items-center justify-between gap-2 bg-ink-900 px-2 py-1.5 text-white">
          <div className="flex items-center gap-0.5">
            <button type="button" className={tool} aria-label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)}><ChevronLeft size={17} /></button>
            <span className="flex items-center gap-1.5 px-1 text-xs font-semibold">
              <input aria-label="Page" value={page} onChange={(e) => { const n = Number(e.target.value); if (n) go(n); }} className="h-7 w-10 border border-white/15 bg-white/10 text-center text-xs font-bold text-white outline-none focus:border-brand-400" />
              <span className="whitespace-nowrap text-white/60">of {pages || "…"}</span>
            </span>
            <button type="button" className={tool} aria-label="Next page" disabled={page >= pages} onClick={() => go(page + 1)}><ChevronRight size={17} /></button>
          </div>
          <div className="flex items-center gap-0.5">
            <button type="button" className={tool} aria-label="Zoom out" disabled={zi <= 0} onClick={() => setZoom(ZOOMS[zi - 1]!)}><ZoomOut size={16} /></button>
            <span className="w-12 text-center text-xs font-bold tabular-nums">{Math.round(zoom * 100)}%</span>
            <button type="button" className={tool} aria-label="Zoom in" disabled={zi >= ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[zi + 1]!)}><ZoomIn size={16} /></button>
            <span className="mx-1 h-5 w-px bg-white/15" />
            <button type="button" onClick={() => setZoom(1)} className={`flex h-8 items-center gap-1.5 px-2.5 text-xs font-semibold transition hover:bg-white/10 ${zoom === 1 ? "text-brand-400" : "text-white/80"}`}><Maximize2 size={14} />Fit width</button>
          </div>
        </div>
      )}
      <div ref={setScroller} className={`${flow ? "" : tall ? "h-[68vh] overflow-auto" : "h-[480px] overflow-auto"} bg-[#eef0f3] dark:bg-black/30`}>
        {state === "loading" || !doc ? <Loading /> : (
          <div className="mx-auto flex w-max min-w-full flex-col items-center gap-5 px-3 py-6">
            {Array.from({ length: pages }, (_, i) => <PdfPage key={i} doc={doc} n={i + 1} width={width} ratio={ratio} root={flow ? null : scroller} onSeen={seen} />)}
          </div>
        )}
      </div>
    </div>
  );
}

function TextView({ blob, tall, flow }: { blob: Blob; tall?: boolean; flow?: boolean }) {
  const [t, setT] = useState<string | null>(null);
  useEffect(() => { blob.text().then((x) => setT(x.slice(0, 100_000))); }, [blob]);
  return t == null ? <Loading /> : <pre className={`${flow ? "" : tall ? "max-h-[70vh] overflow-auto" : "max-h-[420px] overflow-auto"} whitespace-pre-wrap break-words border border-ink-200 bg-ink-50 p-4 font-mono text-xs leading-relaxed text-ink-800`}>{t}</pre>;
}

/** A loaded file shown in place. `tall`: fill the viewer window */
/** `flow`: no inner scrolling; the document is as tall as it is (used where the reader must reach the end) */
export function BlobPreview({ name, blob, mime, onDownload, tall, flow, onReady }: { name: string; blob: Blob; mime?: string; onDownload?: () => void; tall?: boolean; flow?: boolean; onReady?: () => void }) {
  const kind = kindOf(name);
  // PDFs, pictures and videos play from an object URL with the right type (the server may send octet-stream)
  const typed = useMemo(() => (kind === "video" || kind === "image" ? new Blob([blob], { type: mime || blob.type }) : null), [blob, kind, mime]);
  const url = useObjectUrl(typed);
  // PDF and Word say when they are laid out; anything else is ready once shown (images once loaded)
  const selfReady = !(kind === "pdf" || kind === "word" && extOf(name) === ".docx" || kind === "image");
  useEffect(() => { if (selfReady) onReady?.(); }, [selfReady, onReady]);
  switch (kind) {
    case "image": return url ? <div className="flex justify-center bg-[repeating-conic-gradient(#f1f1f1_0%_25%,#fff_0%_50%)] bg-[length:20px_20px] p-3"><img src={url} alt={name} onLoad={() => onReady?.()} onError={() => onReady?.()} className={`${flow ? "" : tall ? "max-h-[70vh]" : "max-h-[480px]"} max-w-full object-contain shadow-md`} /></div> : <Loading />;
    case "pdf": return <PdfView blob={blob} name={name} tall={tall} flow={flow} onDownload={onDownload} onReady={onReady} />;
    case "video": return url ? <video src={url} controls className="max-h-[70vh] w-full bg-black" /> : <Loading />;
    case "word": return extOf(name) === ".docx" ? <DocxView blob={blob} tall={tall} flow={flow} onDownload={onDownload} onReady={onReady} /> : <NoPreview name={name} onDownload={onDownload} />;
    case "excel": case "csv": return <SheetView blob={blob} name={name} tall={tall} flow={flow} />;
    case "text": return <TextView blob={blob} tall={tall} flow={flow} />;
    default: return <NoPreview name={name} onDownload={onDownload} />;
  }
}

// ── the window ──────────────────────────────────────────────────────────────────────────────────

export interface ViewTarget { name: string; load: () => Promise<Blob>; mime?: string; title?: string }
const EVENT = "view-file";
/** Open a file in the viewer window, from anywhere */
export const viewFile = (t: ViewTarget) => window.dispatchEvent(new CustomEvent<ViewTarget>(EVENT, { detail: t }));

export function FileViewerHost() {
  const [t, setT] = useState<ViewTarget | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => { const on = (e: Event) => setT((e as CustomEvent<ViewTarget>).detail); window.addEventListener(EVENT, on); return () => window.removeEventListener(EVENT, on); }, []);
  useEffect(() => {
    if (!t) return;
    let live = true;
    setBlob(null); setErr(false);
    t.load().then((b) => live && setBlob(b)).catch(() => live && setErr(true));
    return () => { live = false; };
  }, [t]);
  if (!t) return null;
  const l = KIND_LOOK[kindOf(t.name)];
  const download = () => { if (blob) saveBlob(blob, t.name); else void t.load().then((b) => saveBlob(b, t.name)); };
  return (
    <Modal isOpen onOpenChange={(o) => { if (!o) setT(null); }} size="5xl" scrollBehavior="inside" hideCloseButton>
      <ModalContent>
        <ModalHeader className="flex items-center gap-3 border-b border-ink-100 py-3 dark:border-white/5">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center text-white ${l.bg}`}><l.icon size={18} /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-bold" data-testid="viewer-title">{t.title ?? t.name}</span>
            {t.title && <span className="block truncate text-xs font-normal text-ink-500">{t.name}</span>}
          </span>
          <Button size="sm" color="primary" startContent={<Download size={14} />} onPress={download}>Download</Button>
          <Button isIconOnly size="sm" variant="light" aria-label="Close" onPress={() => setT(null)}><X size={18} /></Button>
        </ModalHeader>
        <ModalBody className="p-4" data-testid="viewer-body">
          {err ? <div className="p-8 text-center text-sm text-rose-600">Could not open this file.</div>
            : blob ? <BlobPreview name={t.name} blob={blob} mime={t.mime} onDownload={download} tall /> : <Loading />}
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
