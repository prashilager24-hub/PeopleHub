import { useState, useEffect, useRef, useCallback } from "react"
import axios from "axios"
import { Download, Send, Loader2 } from "lucide-react"
import { NativeSelect, PageHeader, Panel } from "@/peoplehub/blocks/page"
import { Button, Label, TextInput as Input, toast } from "@/peoplehub/ui"

const BASE = "/t2.0/authentificationUtilization"

const TEMPLATES = ["Full-time (Standard)", "Full-time (Senior)", "Internship", "Contract"]
const RELATIONS = ["D/O", "S/O", "W/O", "H/O"]

function getQueryParam(key: string): string {
  return new URLSearchParams(window.location.search).get(key) ?? ""
}

function fmt(n: number) { return n.toLocaleString("en-IN") }

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

export function OfferLetter() {
  const fromAts = {
    name: getQueryParam("name"),
    role: getQueryParam("role"),
    location: getQueryParam("location"),
    ctc: getQueryParam("ctc"),
  }
  const [f, setF] = useState({
    template: TEMPLATES[0],
    offerDate: new Date().toISOString().slice(0, 10),
    name: fromAts.name || "",
    relation: RELATIONS[0],
    guardianName: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    pincode: "",
    role: fromAts.role || "",
    location: fromAts.location || "Bengaluru",
    annualCtc: fromAts.ctc || "",
    variablePay: "",
    joining: "",
    probation: "120",
    manager: "",
  })
  const [downloading, setDownloading] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [previewError, setPreviewError] = useState(false)
  const [pdfUrl, setPdfUrl] = useState<string>("")
  const prevUrlRef = useRef<string>("")
  const debouncedF = useDebounce(f, 900)

  const ctc = Number(f.annualCtc) || 0
  const variable = Number(f.variablePay) || 0
  const fixed = ctc - variable

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF(s => ({ ...s, [k]: e.target.value }))

  const buildPayload = useCallback((form: typeof f) => ({
    offerDate: form.offerDate,
    candidateName: form.name,
    relation: form.relation,
    guardianName: form.guardianName,
    addressLine1: form.addressLine1,
    addressLine2: form.addressLine2,
    city: form.city,
    state: form.state,
    pincode: form.pincode,
    designation: form.role,
    location: form.location,
    annualCtc: form.annualCtc,
    variablePay: form.variablePay,
    joining: form.joining,
    probation: form.probation,
  }), [])

  // Auto-preview: only fire when minimum required fields are filled
  const canPreview = !!(debouncedF.name.trim() && debouncedF.role.trim() && Number(debouncedF.annualCtc) >= 1)

  useEffect(() => {
    if (!canPreview) return
    let cancelled = false
    setPreviewing(true)
    setPreviewError(false)
    axios.post(`${BASE}/offer-letter/generate`, buildPayload(debouncedF), { responseType: "blob" })
      .then(res => {
        if (cancelled) return
        const blob = new Blob([res.data], { type: "application/pdf" })
        const url = URL.createObjectURL(blob)
        setPdfUrl(url)
        // revoke previous blob URL
        if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current)
        prevUrlRef.current = url
      })
      .catch(() => { if (!cancelled) setPreviewError(true) })
      .finally(() => { if (!cancelled) setPreviewing(false) })
    return () => { cancelled = true }
  }, [debouncedF, buildPayload, canPreview])

  // Cleanup blob URL on unmount
  useEffect(() => () => { if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current) }, [])

  async function downloadPdf() {
    if (!f.name.trim()) { toast.error("Please enter the candidate name."); return }
    if (!f.annualCtc) { toast.error("Please enter the Annual CTC."); return }
    if (!f.joining) { toast.error("Please select the date of joining."); return }
    setDownloading(true)
    try {
      const res = await axios.post(`${BASE}/offer-letter/generate`, buildPayload(f), { responseType: "blob" })
      const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }))
      const a = document.createElement("a")
      a.href = url
      a.download = `${(f.name || "Offer").replace(/\s+/g, "_")}_Offer_Letter_TapMind.pdf`
      a.click()
      URL.revokeObjectURL(url)
      toast.success("Offer letter downloaded.")
    } catch {
      toast.error("Failed to generate offer letter.")
    } finally {
      setDownloading(false)
    }
  }

  const field = (k: keyof typeof f, label: string, type = "text") => (
    <div className="space-y-1.5">
      <Label htmlFor={`o-${k}`}>{label}</Label>
      <Input id={`o-${k}`} type={type} value={f[k]} onChange={set(k)} />
    </div>
  )

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Talent Acquisition"
        title="Offer Letter Generation"
        description="Fill in the details — the preview updates automatically. Download when ready."
        actions={
          <>
            <Button onClick={downloadPdf} disabled={downloading}>
              <Download /> {downloading ? "Generating…" : "Download PDF"}
            </Button>
            <Button variant="outline" onClick={() => toast.success(`Offer letter sent to ${f.name} for e-signature`)}>
              <Send /> Send for e-sign
            </Button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
        {/* ── Form ── */}
        <div className="space-y-4">
          <Panel title="Letter Details">
            <div className="grid gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="o-template">Template</Label>
                <NativeSelect id="o-template" value={f.template} onChange={set("template")}>
                  {TEMPLATES.map(t => <option key={t}>{t}</option>)}
                </NativeSelect>
              </div>
              {field("offerDate", "Offer Letter Date", "date")}
            </div>
          </Panel>

          <Panel title="Candidate">
            <div className="grid gap-4">
              {field("name", "Full Name")}
              <div className="grid grid-cols-[90px_1fr] gap-2">
                <div className="space-y-1.5">
                  <Label>Relation</Label>
                  <NativeSelect value={f.relation} onChange={set("relation")}>
                    {RELATIONS.map(r => <option key={r}>{r}</option>)}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="o-guardianName">Father / Guardian Name</Label>
                  <Input id="o-guardianName" value={f.guardianName} onChange={set("guardianName")} placeholder="e.g. Ravi Kumar" />
                </div>
              </div>
              {field("addressLine1", "Address Line 1")}
              {field("addressLine2", "Address Line 2 (optional)")}
              <div className="grid grid-cols-2 gap-2">
                {field("city", "City")}
                {field("state", "State")}
              </div>
              {field("pincode", "Pincode")}
            </div>
          </Panel>

          <Panel title="Role">
            <div className="grid gap-4">
              {field("role", "Designation")}
              {field("location", "Work Location")}
              {field("manager", "Reporting Manager")}
            </div>
          </Panel>

          <Panel title="Compensation">
            <div className="grid gap-4">
              {field("annualCtc", "Annual CTC (₹)", "number")}
              {field("variablePay", "Variable Pay (₹)", "number")}
              {ctc > 0 && (
                <p className="text-xs text-ink-400">Fixed: <span className="font-semibold text-ink-900 dark:text-white">₹{fmt(fixed)}</span> · Variable: <span className="font-semibold text-ink-900 dark:text-white">₹{fmt(variable)}</span></p>
              )}
            </div>
          </Panel>

          <Panel title="Joining">
            <div className="grid gap-4">
              {field("joining", "Date of Joining", "date")}
              {field("probation", "Probation (days)", "number")}
            </div>
          </Panel>
        </div>

        {/* ── PDF Preview ── */}
        <div className="relative rounded-xl border border-ink-200 dark:border-white/10 overflow-hidden" style={{ minHeight: "80vh" }}>
          {previewing && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/60 dark:bg-black/50 z-10">
              <Loader2 className="size-6 animate-spin text-brand-500" />
            </div>
          )}
          {!canPreview && !previewing && !pdfUrl && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-ink-400 text-sm">
              <span className="text-2xl">📄</span>
              <p className="font-medium text-ink-500 dark:text-ink-300">Preview will appear here</p>
              <p className="text-xs text-ink-400">Fill in Candidate Name, Role and Annual CTC to generate</p>
            </div>
          )}
          {previewError && !previewing && !pdfUrl && canPreview && (
            <div className="absolute inset-0 flex items-center justify-center text-ink-400 text-sm">
              Preview unavailable — check server logs
            </div>
          )}
          {pdfUrl && (
            <iframe
              src={`${pdfUrl}#toolbar=0`}
              className="w-full h-full border-0"
              style={{ minHeight: "80vh" }}
              title="Offer Letter Preview"
            />
          )}
        </div>
      </div>
    </div>
  )
}
