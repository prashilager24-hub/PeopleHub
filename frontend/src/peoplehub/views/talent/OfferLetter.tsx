import { useState, useEffect, useRef, useCallback } from "react"
import axios from "axios"
import { Download, Send, Loader2, Eye } from "lucide-react"
import { NativeSelect, PageHeader, Panel } from "@/peoplehub/blocks/page"
import { Button, Label, TextInput as Input, toast } from "@/peoplehub/ui"

const BASE = "/t2.0/authentificationUtilization"

const TEMPLATES = ["Full-time (Standard)", "Full-time (Senior)", "Internship", "Contract"]
const RELATIONS = ["D/O", "S/O", "W/O", "H/O"]

function getQueryParam(key: string): string {
  return new URLSearchParams(window.location.search).get(key) ?? ""
}

function fmt(n: number) { return n.toLocaleString("en-IN") }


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

  // Cleanup blob URL on unmount
  useEffect(() => () => { if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current) }, [])

  async function generatePreview() {
    if (!f.name.trim()) { toast.error("Please enter the candidate name."); return }
    if (!f.role.trim()) { toast.error("Please enter the designation."); return }
    if (!f.annualCtc || Number(f.annualCtc) < 1) { toast.error("Please enter a valid Annual CTC."); return }
    if (!f.joining) { toast.error("Please select the date of joining."); return }
    setPreviewing(true)
    setPreviewError(false)
    try {
      const res = await axios.post(`${BASE}/offer-letter/generate`, buildPayload(f), { responseType: "blob" })
      const blob = new Blob([res.data], { type: "application/pdf" })
      const url = URL.createObjectURL(blob)
      setPdfUrl(url)
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current)
      prevUrlRef.current = url
    } catch {
      setPreviewError(true)
      toast.error("Failed to generate preview. Check server logs.")
    } finally {
      setPreviewing(false)
    }
  }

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
        description="Fill in the details, then click Generate Preview. Download when ready."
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
          {!previewing && !pdfUrl && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-ink-400 text-sm">
              <span className="text-3xl">📄</span>
              <p className="font-medium text-ink-500 dark:text-ink-300">Preview will appear here</p>
              <p className="text-xs text-ink-400 mb-2">Fill in the form details, then generate a preview</p>
              <button
                onClick={generatePreview}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium transition-colors"
              >
                <Eye className="size-4" /> Generate Preview
              </button>
            </div>
          )}
          {previewError && !previewing && pdfUrl === "" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-ink-400 text-sm">
              <p className="text-red-500">Preview failed — check server logs</p>
              <button
                onClick={generatePreview}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium transition-colors"
              >
                <Eye className="size-4" /> Retry
              </button>
            </div>
          )}
          {pdfUrl && (
            <>
              <div className="absolute top-3 right-3 z-10">
                <button
                  onClick={generatePreview}
                  disabled={previewing}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/90 dark:bg-black/60 border border-ink-200 dark:border-white/10 text-xs font-medium text-ink-700 dark:text-ink-200 hover:bg-white dark:hover:bg-black/80 transition-colors shadow-sm disabled:opacity-50"
                >
                  <Eye className="size-3.5" /> Refresh Preview
                </button>
              </div>
              <iframe
                src={`${pdfUrl}#toolbar=0`}
                className="w-full h-full border-0"
                style={{ minHeight: "80vh" }}
                title="Offer Letter Preview"
              />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
