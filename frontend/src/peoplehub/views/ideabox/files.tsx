/**
 * Idea Box supporting files: the picker in the submit form (drop or browse), the type badge, and the viewer in the idea
 * window (images as a gallery, PDF / video / Word / Excel / CSV / text read in place, anything else to download).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { renderAsync } from "docx-preview";
import * as XLSX from "xlsx";
import { Download, Eye, File as FileIcon, FileImage, FileSpreadsheet, FileText, FileVideo, Paperclip, Presentation, X } from "lucide-react";
import { Spinner } from "@/components/ui";
import { FILE_ACCEPT, FILE_MAX, FILE_MAX_MB, type IdeaFile, checkFiles, extOf, ideaApi, sizeText } from "./api";

export type Kind = "image" | "pdf" | "video" | "word" | "excel" | "csv" | "text" | "slides" | "other";

export function kindOf(name: string): Kind {
  const e = extOf(name);
  if ([".png", ".jpg", ".jpeg", ".gif", ".webp"].includes(e)) return "image";
  if (e === ".pdf") return "pdf";
  if ([".mp4", ".mov", ".webm"].includes(e)) return "video";
  if ([".doc", ".docx"].includes(e)) return "word";
  if ([".xls", ".xlsx"].includes(e)) return "excel";
  if (e === ".csv") return "csv";
  if (e === ".txt") return "text";
  if ([".ppt", ".pptx"].includes(e)) return "slides";
  return "other";
}

const LOOK: Record<Kind, { icon: typeof FileIcon; bg: string; label: string }> = {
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

/** Square coloured badge with the file type's icon */
export function FileBadge({ name, size = 36 }: { name: string; size?: number }) {
  const l = LOOK[kindOf(name)];
  const Icon = l.icon;
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center text-white ${l.bg}`} style={{ width: size, height: size }}>
      <Icon size={Math.round(size * 0.48)} />
      {size >= 32 && <span className="absolute -bottom-1 -right-1 bg-ink-900 px-1 text-[8px] font-bold uppercase leading-[12px] text-white">{extOf(name).slice(1, 5)}</span>}
    </span>
  );
}

// ── the picker in the submit form ─────────────────────────────────────────────

/** Local preview of a picked image (object URL freed when it goes) */
function useObjectUrl(file: File | Blob | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) { setUrl(null); return; }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}

function PickedChip({ file, onRemove, disabled }: { file: File; onRemove: () => void; disabled?: boolean }) {
  const isImg = kindOf(file.name) === "image";
  const url = useObjectUrl(isImg ? file : null);
  return (
    <li className="ib-pop flex min-w-0 items-center gap-2 border border-ink-200 bg-white py-1 pl-1 pr-2 text-xs">
      {url ? <img src={url} alt="" className="h-8 w-8 shrink-0 object-cover" /> : <FileBadge name={file.name} size={32} />}
      <span className="min-w-0">
        <span className="block max-w-[160px] truncate font-semibold text-ink-900" title={file.name}>{file.name}</span>
        <span className="text-[11px] text-ink-500">{sizeText(file.size)}</span>
      </span>
      <button type="button" disabled={disabled} aria-label={`Remove ${file.name}`} onClick={onRemove} className="ml-1 p-0.5 text-ink-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"><X size={14} /></button>
    </li>
  );
}

/** "Attach files" button + chips; files can also be dropped anywhere on `dropTarget` */
export function AttachPicker({ files, onChange, onError, disabled }: { files: File[]; onChange: (f: File[]) => void; onError: (e: string) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const add = (list: FileList | File[] | null) => {
    const next = [...files, ...Array.from(list ?? [])];
    const e = checkFiles(next);
    onError(e);
    if (!e) onChange(next);
    if (input.current) input.current.value = "";
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={disabled || files.length >= FILE_MAX} onClick={() => input.current?.click()}
          className="inline-flex items-center gap-1.5 border border-dashed border-ink-300 px-2.5 py-1.5 text-xs font-semibold text-ink-700 transition hover:border-brand-500 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-40">
          <Paperclip size={14} />Attach files
        </button>
        <span className="text-[11px] text-ink-500">Optional · drop files here · PDF, Word, Excel, slides, images, videos · up to {FILE_MAX}, {FILE_MAX_MB} MB each</span>
        <input ref={input} type="file" multiple accept={FILE_ACCEPT} className="hidden" onChange={(e) => add(e.target.files)} />
      </div>
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {files.map((f, i) => <PickedChip key={`${f.name}-${f.size}-${i}`} file={f} disabled={disabled} onRemove={() => { onError(""); onChange(files.filter((_, j) => j !== i)); }} />)}
        </ul>
      )}
    </div>
  );
}

/** Drag-and-drop handlers for a whole area; `over` is true while files hover it */
export function useFileDrop(onFiles: (f: File[]) => void, enabled: boolean) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const has = (e: React.DragEvent) => enabled && Array.from(e.dataTransfer.types).includes("Files");
  return {
    over,
    props: {
      onDragEnter: (e: React.DragEvent) => { if (!has(e)) return; e.preventDefault(); depth.current++; setOver(true); },
      onDragOver: (e: React.DragEvent) => { if (has(e)) e.preventDefault(); },
      onDragLeave: (e: React.DragEvent) => { if (!has(e)) return; depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); },
      onDrop: (e: React.DragEvent) => { if (!has(e)) return; e.preventDefault(); depth.current = 0; setOver(false); onFiles(Array.from(e.dataTransfer.files)); },
    },
  };
}

// ── the viewer in the idea window ─────────────────────────────────────────────

const cache = new Map<number, Promise<Blob>>();
const blobOf = (id: number) => {
  if (!cache.has(id)) cache.set(id, ideaApi.file(id).catch((e) => { cache.delete(id); throw e; }));
  return cache.get(id)!;
};

function useBlob(id: number | null) {
  const [state, setState] = useState<{ blob: Blob | null; err: boolean }>({ blob: null, err: false });
  useEffect(() => {
    if (id == null) return;
    let live = true;
    setState({ blob: null, err: false });
    blobOf(id).then((b) => live && setState({ blob: b, err: false })).catch(() => live && setState({ blob: null, err: true }));
    return () => { live = false; };
  }, [id]);
  return state;
}

export function downloadFile(f: IdeaFile) {
  blobOf(f.id).then((b) => {
    const url = URL.createObjectURL(b);
    const a = document.createElement("a"); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }).catch(() => undefined);
}

/** Image thumbnail loaded through the API */
function Thumb({ f }: { f: IdeaFile }) {
  const { blob, err } = useBlob(f.id);
  const url = useObjectUrl(blob);
  if (err) return <FileBadge name={f.name} size={40} />;
  return url ? <img src={url} alt={f.name} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" /> : <Spinner size="sm" />;
}

/** A sheet of a workbook or a CSV as a table (first 200 rows) */
function SheetView({ blob, name }: { blob: Blob; name: string }) {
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
  if (err) return <NoPreview />;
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
        <div className="max-h-[420px] overflow-auto border border-ink-200">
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

function DocxView({ blob }: { blob: Blob }) {
  const el = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ok" | "err">("loading");
  useEffect(() => {
    let live = true;
    blob.arrayBuffer().then(async (buf) => {
      if (!el.current) return;
      el.current.innerHTML = "";
      await renderAsync(buf, el.current, undefined, { className: "docx-preview-wrap", inWrapper: true, ignoreWidth: true });
      if (live) setState("ok");
    }).catch(() => live && setState("err"));
    return () => { live = false; };
  }, [blob]);
  return (
    <div className="relative">
      {state === "loading" && <Loading />}
      {state === "err" && <NoPreview />}
      <div ref={el} className="max-h-[520px] overflow-auto bg-ink-100 [&_.docx-preview-wrap]:!bg-transparent [&_.docx-preview-wrap]:!p-3 [&_section.docx-preview-wrap>section]:!mb-3 [&_section.docx-preview-wrap>section]:!w-full [&_section.docx-preview-wrap>section]:!max-w-full [&_section.docx-preview-wrap>section]:!min-h-0 [&_section.docx-preview-wrap>section]:!p-6" />
    </div>
  );
}

function TextView({ blob }: { blob: Blob }) {
  const [t, setT] = useState<string | null>(null);
  useEffect(() => { blob.text().then((x) => setT(x.slice(0, 100_000))); }, [blob]);
  return t == null ? <Loading /> : <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-words border border-ink-200 bg-ink-50 p-4 font-mono text-xs leading-relaxed text-ink-800">{t}</pre>;
}

const Loading = () => <div className="flex items-center justify-center gap-2 p-10 text-sm text-ink-500"><Spinner size="sm" />Opening the file…</div>;
const NoPreview = ({ f }: { f?: IdeaFile }) => (
  <div className="flex flex-col items-center gap-3 border border-dashed border-ink-300 p-8 text-center">
    {f && <FileBadge name={f.name} size={52} />}
    <p className="text-sm text-ink-600">{f && kindOf(f.name) === "slides" ? "Slides cannot be shown here." : "This file cannot be shown here."} Download it to open it.</p>
    {f && <button type="button" onClick={() => downloadFile(f)} className="inline-flex items-center gap-1.5 bg-ink-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-500"><Download size={14} />Download</button>}
  </div>
);

/** The open file, read in place */
function Preview({ f }: { f: IdeaFile }) {
  const { blob, err } = useBlob(f.id);
  const kind = kindOf(f.name);
  // PDFs and videos play from an object URL with the right type (the server may send octet-stream)
  const typed = useMemo(() => (blob && (kind === "pdf" || kind === "video" || kind === "image") ? new Blob([blob], { type: kind === "pdf" ? "application/pdf" : f.mime || blob.type }) : null), [blob, kind, f.mime]);
  const url = useObjectUrl(typed);
  if (err) return <div className="p-6 text-center text-sm text-rose-600">Could not open this file.</div>;
  if (kind === "slides" || kind === "other") return <NoPreview f={f} />;
  if (!blob) return <Loading />;
  switch (kind) {
    case "image": return url ? <div className="flex justify-center bg-[repeating-conic-gradient(#f1f1f1_0%_25%,#fff_0%_50%)] bg-[length:20px_20px] p-3"><img src={url} alt={f.name} className="max-h-[480px] max-w-full object-contain shadow-md" /></div> : <Loading />;
    case "pdf": return url ? <iframe title={f.name} src={url} className="h-[520px] w-full border border-ink-200 bg-white" /> : <Loading />;
    case "video": return url ? <video src={url} controls className="max-h-[480px] w-full bg-black" /> : <Loading />;
    case "word": return extOf(f.name) === ".docx" ? <DocxView blob={blob} /> : <NoPreview f={f} />;
    case "excel": case "csv": return <SheetView blob={blob} name={f.name} />;
    case "text": return <TextView blob={blob} />;
  }
}

/** Every file of an idea: images as a gallery, the rest as tiles; the chosen one opens below */
export function Attachments({ files }: { files: IdeaFile[] }) {
  const [open, setOpen] = useState<number | null>(files[0]?.id ?? null);
  useEffect(() => { setOpen(files[0]?.id ?? null); }, [files]);
  if (!files.length) return null;
  const cur = files.find((f) => f.id === open) ?? null;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {files.map((f) => {
          const active = f.id === open;
          const isImg = kindOf(f.name) === "image";
          return (
            <div key={f.id} className={`group relative flex min-w-0 flex-col border bg-white transition ${active ? "border-brand-500 shadow-[0_0_0_3px_rgba(255,122,48,0.18)]" : "border-ink-200 hover:-translate-y-0.5 hover:border-brand-400 hover:shadow-md"}`}>
              <button type="button" onClick={() => setOpen(f.id)} className="flex min-w-0 flex-col text-left" aria-label={`Open ${f.name}`}>
                <span className="flex h-24 items-center justify-center overflow-hidden bg-ink-50">
                  {isImg ? <Thumb f={f} /> : <FileBadge name={f.name} size={46} />}
                </span>
                <span className="flex min-w-0 flex-col px-2.5 py-2">
                  <span className="truncate text-xs font-semibold text-ink-900" title={f.name}>{f.name}</span>
                  <span className="text-[11px] text-ink-500">{LOOK[kindOf(f.name)].label} · {sizeText(f.size)}</span>
                </span>
              </button>
              <span className="absolute right-1.5 top-1.5 flex gap-1 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                <button type="button" onClick={() => setOpen(f.id)} aria-label={`View ${f.name}`} className="bg-white/90 p-1 text-ink-700 shadow hover:text-brand-600"><Eye size={13} /></button>
                <button type="button" onClick={() => downloadFile(f)} aria-label={`Download ${f.name}`} className="bg-white/90 p-1 text-ink-700 shadow hover:text-brand-600"><Download size={13} /></button>
              </span>
              {active && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-brand-500" />}
            </div>
          );
        })}
      </div>
      {cur && (
        <div key={cur.id} className="ib-rise flex flex-col gap-2 border border-ink-200 bg-white p-3">
          <div className="flex items-center gap-2.5">
            <FileBadge name={cur.name} size={28} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-900">{cur.name}</span>
            <span className="hidden text-xs text-ink-500 sm:inline">{sizeText(cur.size)}</span>
            <button type="button" onClick={() => downloadFile(cur)} className="inline-flex items-center gap-1.5 bg-ink-900 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-brand-500"><Download size={13} />Download</button>
          </div>
          <Preview f={cur} />
        </div>
      )}
    </div>
  );
}

