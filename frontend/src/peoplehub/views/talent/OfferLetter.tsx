import { useState, useCallback } from "react"
import axios from "axios"
import { Download, Eye, Send, Loader2, FileText } from "lucide-react"
import { viewFile } from "@/components/files/FileViewer"
import { NativeSelect, PageHeader, Panel } from "@/peoplehub/blocks/page"
import { Button, Label, TextInput as Input, toast } from "@/peoplehub/ui"

const BASE = "/t2.0/authentificationUtilization"

const TEMPLATES = ["Full-time (Standard)", "Full-time (Senior)", "Internship", "Contract"]
const RELATIONS = ["D/O", "S/O", "W/O", "H/O"]

function getQueryParam(key: string): string {
  return new URLSearchParams(window.location.search).get(key) ?? ""
}

function fmt(n: number) { return n.toLocaleString("en-IN") }

function fmtDate(iso: string) {
  if (!iso) return "—"
  const d = new Date(iso + "T00:00:00")
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
}

function computeSalary(ctc: number, variable: number) {
  const fixedCtc = ctc - variable
  const basicAnnual    = Math.round(fixedCtc * 0.5)
  const basicMonthly   = Math.round(basicAnnual / 12)
  const hraAnnual      = Math.round(basicAnnual * 0.5)
  const hraMonthly     = Math.round(hraAnnual / 12)
  const convAnnual     = Math.round(basicAnnual * 0.15)
  const convMonthly    = Math.round(convAnnual / 12)
  const internetAnnual = 12000;  const internetMonthly = 1000
  const pfAnnual       = Math.min(Math.round(basicAnnual * 0.12), 36000)
  const pfMonthly      = Math.round(pfAnnual / 12)
  const specialAnnual  = fixedCtc - basicAnnual - hraAnnual - convAnnual - internetAnnual * 2 - pfAnnual
  const specialMonthly = Math.round(specialAnnual / 12)
  const totalAAnnual   = basicAnnual + hraAnnual + convAnnual + internetAnnual * 2 + specialAnnual
  const totalAMonthly  = Math.round(totalAAnnual / 12)
  const fixedCtcMonthly = Math.round(fixedCtc / 12)
  const gratuityAnnual  = Math.round(basicAnnual * 15 / 312)
  const gratuityMonthly = Math.round(gratuityAnnual / 12)
  const health = 35000; const accident = 1800; const cafeteria = 39785
  const totalDAnnual    = gratuityAnnual + health + accident + cafeteria
  const totalDMonthly   = Math.round(totalDAnnual / 12)
  const totalCtcAnnual  = fixedCtc + variable + totalDAnnual
  const totalCtcMonthly = Math.round(totalCtcAnnual / 12)
  return {
    fixedCtc, basicAnnual, basicMonthly, hraAnnual, hraMonthly,
    convAnnual, convMonthly, internetAnnual, internetMonthly,
    specialAnnual, specialMonthly, totalAAnnual, totalAMonthly,
    pfAnnual, pfMonthly, fixedCtcMonthly, variable,
    gratuityAnnual, gratuityMonthly, health, accident, cafeteria,
    totalDAnnual, totalDMonthly, totalCtcAnnual, totalCtcMonthly,
  }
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

  const ctc      = Number(f.annualCtc) || 0
  const variable = Number(f.variablePay) || 0
  const sal      = ctc > 0 ? computeSalary(ctc, variable) : null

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

  async function downloadDocx(view = false) {
    if (!f.name.trim())          { toast.error("Please enter the candidate name."); return }
    if (!f.guardianName.trim())  { toast.error("Please enter the father / guardian name."); return }
    if (!f.addressLine1.trim())  { toast.error("Please enter Address Line 1."); return }
    if (!f.city.trim())          { toast.error("Please enter the city."); return }
    if (!f.state.trim())         { toast.error("Please enter the state."); return }
    if (!f.pincode.trim())       { toast.error("Please enter the pincode."); return }
    if (!f.role.trim())          { toast.error("Please enter the designation."); return }
    if (!f.location.trim())      { toast.error("Please enter the work location."); return }
    if (!f.manager.trim())       { toast.error("Please enter the reporting manager."); return }
    if (!f.annualCtc || Number(f.annualCtc) < 1) { toast.error("Please enter a valid Annual CTC."); return }
    if (!f.joining)              { toast.error("Please select the date of joining."); return }
    setDownloading(true)
    try {
      const res = await axios.post(`${BASE}/offer-letter/generate`, buildPayload(f), {
        responseType: "blob",
      })
      const blob = new Blob([res.data], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })
      const fileName = `${(f.name || "Offer").replace(/\s+/g, "_")}_Offer_Letter_TapMind.docx`
      if (view) { viewFile({ name: fileName, title: `Offer letter · ${f.name}`, load: () => Promise.resolve(blob) }); return }
      const url = URL.createObjectURL(blob)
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

  const field = (k: keyof typeof f, label: string, type = "text", req = false) => (
    <div className="space-y-1.5">
      <Label htmlFor={`o-${k}`}>{label}{req && <span className="text-rose-500 ml-0.5">*</span>}</Label>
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
            <Button variant="outline" onClick={() => void downloadDocx(true)} disabled={downloading}>
              <Eye /> View
            </Button>
            <Button onClick={() => void downloadDocx()} disabled={downloading}>
              {downloading ? <Loader2 className="size-4 animate-spin" /> : <Download />}
              {downloading ? "Generating…" : "Download DOCX"}
            </Button>
            {/* <Button variant="outline" onClick={() => toast.success(`Offer letter sent to ${f.name} for e-signature`)}>
              <Send /> Send for e-sign
            </Button> */}
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[400px_1fr]">

        {/* ── Left: Form ── */}
        <div className="space-y-4">
          <Panel title="Letter Details">
            <div className="grid gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="o-template">Template</Label>
                <NativeSelect id="o-template" value={f.template} onChange={set("template")}>
                  {TEMPLATES.map(t => <option key={t}>{t}</option>)}
                </NativeSelect>
              </div>
              {field("offerDate", "Offer Letter Date", "date", true)}
            </div>
          </Panel>

          <Panel title="Candidate">
            <div className="grid gap-4">
              {field("name", "Full Name", "text", true)}
              <div className="grid grid-cols-[90px_1fr] gap-2">
                <div className="space-y-1.5">
                  <Label>Relation <span className="text-rose-500">*</span></Label>
                  <NativeSelect value={f.relation} onChange={set("relation")}>
                    {RELATIONS.map(r => <option key={r}>{r}</option>)}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="o-guardianName">Father / Guardian Name <span className="text-rose-500">*</span></Label>
                  <Input id="o-guardianName" value={f.guardianName} onChange={set("guardianName")} />
                </div>
              </div>
              {field("addressLine1", "Address Line 1", "text", true)}
              {field("addressLine2", "Address Line 2 (optional)")}
              <div className="grid grid-cols-2 gap-2">
                {field("city", "City", "text", true)}
                {field("state", "State", "text", true)}
              </div>
              {field("pincode", "Pincode", "text", true)}
            </div>
          </Panel>

          <Panel title="Role">
            <div className="grid gap-4">
              {field("role", "Designation", "text", true)}
              {field("location", "Work Location", "text", true)}
              {field("manager", "Reporting Manager", "text", true)}
            </div>
          </Panel>

          <Panel title="Compensation">
            <div className="grid gap-4">
              {field("annualCtc", "Annual CTC (₹)", "number", true)}
              {field("variablePay", "Variable Pay (₹)", "number")}
            </div>
          </Panel>

          <Panel title="Joining">
            <div className="grid gap-4">
              {field("joining", "Date of Joining", "date", true)}
              {field("probation", "Probation (days)", "number")}
            </div>
          </Panel>
        </div>

        {/* ── Right: Live offer summary ── */}
        <div className="space-y-4 xl:sticky xl:top-6 xl:self-start">

          {/* Offer card */}
          <div className="rounded-xl border border-ink-200 dark:border-white/10 overflow-hidden">
            <div className="px-5 py-4 bg-brand-600 dark:bg-brand-700">
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/60 mb-1">Offer Letter</p>
              <p className="text-xl font-bold text-white leading-tight">{f.name || <span className="opacity-40">Candidate Name</span>}</p>
              <p className="text-sm text-white/80 mt-0.5">
                {f.role || <span className="opacity-40">Designation</span>}
                {f.location ? <> &middot; {f.location}</> : ""}
              </p>
            </div>
            <div className="grid grid-cols-2 divide-x divide-y divide-ink-100 dark:divide-white/10">
              {[
                ["Offer Date",    fmtDate(f.offerDate)],
                ["Joining Date",  fmtDate(f.joining)],
                ["Annual CTC",    ctc ? `₹${fmt(ctc)}` : "—"],
                ["Variable Pay",  variable ? `₹${fmt(variable)}` : "Nil"],
              ].map(([label, value]) => (
                <div key={label} className="px-4 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-400 mb-0.5">{label}</p>
                  <p className="text-sm font-semibold text-ink-800 dark:text-ink-100">{value}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Salary breakdown */}
          {sal ? (
            <div className="rounded-xl border border-ink-200 dark:border-white/10 overflow-hidden">
              <div className="px-5 py-3 border-b border-ink-100 dark:border-white/10 flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-widest text-ink-500 dark:text-ink-400">Annexure I — Salary Breakdown</p>
                <p className="text-xs text-ink-400">Monthly / Annual</p>
              </div>

              <table className="w-full text-xs">
                <tbody>
                  {/* Section A */}
                  <SalSection label="A — Base Pay" />
                  <SalRow label="Basic Salary"         m={sal.basicMonthly}    a={sal.basicAnnual} />
                  <SalRow label="House Rent Allowance" m={sal.hraMonthly}      a={sal.hraAnnual} />
                  <SalRow label="Conveyance Allowance" m={sal.convMonthly}     a={sal.convAnnual} />
                  <SalRow label="Internet Allowance"   m={sal.internetMonthly} a={sal.internetAnnual} />
                  <SalRow label="Mobile Allowance"     m={sal.internetMonthly} a={sal.internetAnnual} />
                  <SalRow label="Special Allowance"    m={sal.specialMonthly}  a={sal.specialAnnual} />
                  <SalRowTotal label="Total A"         m={sal.totalAMonthly}   a={sal.totalAAnnual} />

                  {/* Section B */}
                  <SalSection label="B — Company Contributions" />
                  <SalRow label="Provident Fund"       m={sal.pfMonthly}       a={sal.pfAnnual} note="12% · max ₹3,000/mo" />
                  <SalRowTotal label="Total B"         m={sal.pfMonthly}       a={sal.pfAnnual} />

                  {/* Fixed CTC */}
                  <SalRowFixed label="Total Fixed CTC (A+B)" m={sal.fixedCtcMonthly} a={sal.fixedCtc} />

                  {/* Section C */}
                  <SalSection label="C — Variable Pay" />
                  <SalRow label="Variable Pay"         m={null}  a={sal.variable} note="Per agreement" />
                  <SalRowTotal label="Total C"         m={null}  a={sal.variable} />
                  <SalRowFixed label="Gross Salary (A+B+C)" m={sal.fixedCtcMonthly} a={ctc} />

                  {/* Section D */}
                  <SalSection label="D — Additional Benefits" />
                  <SalRow label="Gratuity"             m={sal.gratuityMonthly} a={sal.gratuityAnnual} note="Per Gratuity Act" />
                  <SalRow label="Health Insurance"     m={Math.round(sal.health / 12)} a={sal.health} note="₹3L coverage" />
                  <SalRow label="Personal Accident"    m={Math.round(sal.accident / 12)} a={sal.accident} note="₹10L coverage" />
                  <SalRow label="Cafeteria"            m={Math.round(sal.cafeteria / 12)} a={sal.cafeteria} />
                  <SalRowTotal label="Total D"         m={sal.totalDMonthly}   a={sal.totalDAnnual} />

                  {/* Grand total */}
                  <tr className="bg-brand-50 dark:bg-brand-900/20 border-t-2 border-brand-200 dark:border-brand-800">
                    <td className="px-5 py-2.5 font-bold text-brand-700 dark:text-brand-300">Total Cost to Company</td>
                    <td className="px-4 py-2.5 text-right font-bold text-brand-700 dark:text-brand-300 tabular-nums">₹{fmt(sal.totalCtcMonthly)}</td>
                    <td className="px-5 py-2.5 text-right font-bold text-brand-700 dark:text-brand-300 tabular-nums">₹{fmt(sal.totalCtcAnnual)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-ink-200 dark:border-white/10 p-10 flex flex-col items-center justify-center gap-3 text-center">
              <FileText className="size-8 text-ink-300 dark:text-ink-600" />
              <div>
                <p className="text-sm font-medium text-ink-500 dark:text-ink-400">Salary breakdown will appear here</p>
                <p className="text-xs text-ink-400 mt-1">Enter the Annual CTC to see the full Annexure I computation</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Salary table helpers ──────────────────────────────────────────────────────

function SalSection({ label }: { label: string }) {
  return (
    <tr className="bg-ink-50 dark:bg-white/5">
      <td colSpan={3} className="px-5 py-1.5 font-semibold text-[10px] uppercase tracking-widest text-ink-500 dark:text-ink-400">
        {label}
      </td>
    </tr>
  )
}

function SalRow({ label, m, a, note }: { label: string; m: number | null; a: number; note?: string }) {
  return (
    <tr className="border-t border-ink-100 dark:border-white/5 hover:bg-ink-50/50 dark:hover:bg-white/[.03]">
      <td className="px-5 py-2 text-ink-700 dark:text-ink-200">
        {label}
        {note && <span className="ml-1.5 text-ink-400 text-[10px]">({note})</span>}
      </td>
      <td className="px-4 py-2 text-right tabular-nums text-ink-600 dark:text-ink-300">
        {m != null ? `₹${fmt(m)}` : "—"}
      </td>
      <td className="px-5 py-2 text-right tabular-nums text-ink-800 dark:text-ink-200 font-medium">
        ₹{fmt(a)}
      </td>
    </tr>
  )
}

function SalRowTotal({ label, m, a }: { label: string; m: number | null; a: number }) {
  return (
    <tr className="border-t border-ink-200 dark:border-white/10 bg-ink-50/80 dark:bg-white/[.04]">
      <td className="px-5 py-2 font-semibold text-ink-700 dark:text-ink-200">{label}</td>
      <td className="px-4 py-2 text-right tabular-nums font-semibold text-ink-700 dark:text-ink-200">
        {m != null ? `₹${fmt(m)}` : "—"}
      </td>
      <td className="px-5 py-2 text-right tabular-nums font-semibold text-ink-700 dark:text-ink-200">
        ₹{fmt(a)}
      </td>
    </tr>
  )
}

function SalRowFixed({ label, m, a }: { label: string; m: number; a: number }) {
  return (
    <tr className="border-t-2 border-ink-200 dark:border-white/15 bg-ink-100/60 dark:bg-white/[.06]">
      <td className="px-5 py-2.5 font-bold text-ink-800 dark:text-ink-100">{label}</td>
      <td className="px-4 py-2.5 text-right tabular-nums font-bold text-ink-800 dark:text-ink-100">₹{fmt(m)}</td>
      <td className="px-5 py-2.5 text-right tabular-nums font-bold text-ink-800 dark:text-ink-100">₹{fmt(a)}</td>
    </tr>
  )
}
