import { useState, useCallback } from "react"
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

  async function downloadDocx() {
    if (!f.name.trim()) { toast.error("Please enter the candidate name."); return }
    if (!f.role.trim()) { toast.error("Please enter the designation."); return }
    if (!f.annualCtc || Number(f.annualCtc) < 1) { toast.error("Please enter a valid Annual CTC."); return }
    if (!f.joining) { toast.error("Please select the date of joining."); return }
    setDownloading(true)
    try {
      const res = await axios.post(`${BASE}/offer-letter/generate`, buildPayload(f), {
        responseType: "blob",
      })
      const url = URL.createObjectURL(new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }))
      const a = document.createElement("a")
      a.href = url
      a.download = `${(f.name || "Offer").replace(/\s+/g, "_")}_Offer_Letter_TapMind.docx`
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
        description="Fill in the details and download the offer letter as a Word document."
        actions={
          <>
            <Button onClick={downloadDocx} disabled={downloading}>
              {downloading ? <Loader2 className="size-4 animate-spin" /> : <Download />}
              {downloading ? "Generating…" : "Download DOCX"}
            </Button>
            <Button variant="outline" onClick={() => toast.success(`Offer letter sent to ${f.name} for e-signature`)}>
              <Send /> Send for e-sign
            </Button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
        {/* ── Form ── */}
        <div className="space-y-4 xl:max-w-sm">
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

        {/* ── Download info ── */}
        <div className="rounded-xl border border-ink-200 dark:border-white/10 p-6 flex flex-col items-center justify-center gap-4 text-center" style={{ minHeight: "40vh" }}>
          <span className="text-5xl">📄</span>
          <div>
            <p className="font-semibold text-ink-700 dark:text-ink-200 text-base mb-1">Word Document (.docx)</p>
            <p className="text-sm text-ink-400 dark:text-ink-400 max-w-xs">
              Fill in the details on the left, then click <strong>Download DOCX</strong> to get the filled offer letter.
              You can open it in Word, make any final edits, and send.
            </p>
          </div>
          <button
            onClick={downloadDocx}
            disabled={downloading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-sm font-medium transition-colors"
          >
            {downloading ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            {downloading ? "Generating…" : "Download DOCX"}
          </button>
        </div>
      </div>
    </div>
  )
}
