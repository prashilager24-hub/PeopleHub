/**
 * Idea Box supporting files: the picker in the submit form (drop or browse), the type badge, and the viewer in the idea
 * window (images as a gallery, PDF / video / Word / Excel / CSV / text read in place, anything else to download).
 */
import { useEffect, useRef, useState } from "react";
import { BlobPreview, KIND_LOOK, kindOf } from "@/components/files/FileViewer";
import { Download, Eye, Paperclip, X } from "lucide-react";
import { Spinner } from "@/components/ui";
import { FILE_ACCEPT, FILE_MAX, FILE_MAX_MB, type IdeaFile, checkFiles, extOf, ideaApi, sizeText } from "./api";

export { kindOf, type Kind } from "@/components/files/FileViewer";
const LOOK = KIND_LOOK;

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

function PickedChip({ file, onRemove, disabled, small }: { file: File; onRemove: () => void; disabled?: boolean; small?: boolean }) {
  const isImg = kindOf(file.name) === "image";
  const url = useObjectUrl(isImg && !small ? file : null);
  // short screens: one slim line per file (type badge, name, size, remove)
  if (small) return (
    <li className="ib-pop flex min-w-0 max-w-full items-center gap-1.5 border border-ink-200 bg-white py-0.5 pl-1 pr-1 text-[11px]" title={file.name}>
      <FileBadge name={file.name} size={16} />
      <span className="max-w-[120px] truncate font-semibold text-ink-900">{file.name}</span>
      <span className="shrink-0 whitespace-nowrap text-ink-500">· {sizeText(file.size)}</span>
      <button type="button" disabled={disabled} aria-label={`Remove ${file.name}`} onClick={onRemove} className="p-0.5 text-ink-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"><X size={12} /></button>
    </li>
  );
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
export function AttachPicker({ files, onChange, onError, disabled, short }: { files: File[]; onChange: (f: File[]) => void; onError: (e: string) => void; disabled?: boolean; short?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const add = (list: FileList | File[] | null) => {
    const next = [...files, ...Array.from(list ?? [])];
    const e = checkFiles(next);
    onError(e);
    if (!e) onChange(next);
    if (input.current) input.current.value = "";
  };
  return (
    <div className={`flex flex-col ${short ? "gap-1.5" : "gap-2"}`}>
      <div className={`flex items-center gap-2 ${short ? "flex-nowrap" : "flex-wrap"}`}>
        <button type="button" disabled={disabled || files.length >= FILE_MAX} onClick={() => input.current?.click()}
          className="inline-flex shrink-0 items-center gap-1.5 border border-dashed border-ink-300 px-2.5 py-1.5 text-xs font-semibold text-ink-700 transition hover:border-brand-500 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-40">
          <Paperclip size={14} />Attach files
        </button>
        <span className="min-w-0 flex-1 text-[11px] leading-snug text-ink-500">{short ? `Optional · up to ${FILE_MAX} files, ${FILE_MAX_MB} MB each` : <>Optional: screenshots or documents that explain your idea. Drop files here · up to {FILE_MAX}, {FILE_MAX_MB} MB each</>}</span>
        <input ref={input} type="file" multiple accept={FILE_ACCEPT} className="hidden" onChange={(e) => add(e.target.files)} />
      </div>
      {files.length > 0 && (
        <ul className={`flex flex-wrap ${short ? "gap-1" : "gap-2"}`}>
          {files.map((f, i) => <PickedChip key={`${f.name}-${f.size}-${i}`} file={f} small={short} disabled={disabled} onRemove={() => { onError(""); onChange(files.filter((_, j) => j !== i)); }} />)}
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

/** The open file, read in place */
function Preview({ f }: { f: IdeaFile }) {
  const { blob, err } = useBlob(f.id);
  if (err) return <div className="p-6 text-center text-sm text-rose-600">Could not open this file.</div>;
  if (!blob) return <div className="flex items-center justify-center gap-2 p-10 text-sm text-ink-500"><Spinner size="sm" />Opening the file…</div>;
  return <BlobPreview name={f.name} blob={blob} mime={f.mime ?? undefined} onDownload={() => downloadFile(f)} />;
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

