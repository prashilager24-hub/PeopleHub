import { useState } from "react"
import axios from "axios"
import { Download, Send } from "lucide-react"
import { NativeSelect, PageHeader, Panel } from "@/peoplehub/blocks/page"
import { Button, Label, TextInput as Input, Logo, toast } from "@/peoplehub/ui"

const BASE = "/api/t2.0/peoplehub"

const TEMPLATES = ["Full-time (Standard)", "Full-time (Senior)", "Internship", "Contract"]
const RELATIONS = ["D/O", "S/O", "W/O", "H/O"]

function getQueryParam(key: string): string {
  return new URLSearchParams(window.location.search).get(key) ?? ""
}

// Convert number to Indian words
function toWords(n: number): string {
  if (n === 0) return "Zero"
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"]
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]
  function below100(x: number) {
    if (x < 20) return ones[x]
    return tens[Math.floor(x / 10)] + (x % 10 ? " " + ones[x % 10] : "")
  }
  function below1000(x: number) {
    if (x < 100) return below100(x)
    return ones[Math.floor(x / 100)] + " Hundred" + (x % 100 ? " " + below100(x % 100) : "")
  }
  const crore = Math.floor(n / 10000000); n %= 10000000
  const lakh = Math.floor(n / 100000); n %= 100000
  const thousand = Math.floor(n / 1000); n %= 1000
  const rest = n
  const parts: string[] = []
  if (crore) parts.push(below100(crore) + " Crore")
  if (lakh) parts.push(below100(lakh) + " Lakh")
  if (thousand) parts.push(below1000(thousand) + " Thousand")
  if (rest) parts.push(below1000(rest))
  return parts.join(" ") + " Only"
}

function formatInr(n: number): string {
  return "INR " + n.toLocaleString("en-IN")
}

function fmt(n: number) { return n.toLocaleString("en-IN") }

function joinDay(dateStr: string): string {
  if (!dateStr) return "—"
  const d = new Date(dateStr + "T00:00:00")
  const day = d.toLocaleDateString("en-IN", { weekday: "long" })
  const date = d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
  return `${day}, ${date}`
}

function offerDate(dateStr: string): string {
  if (!dateStr) return "—"
  const d = new Date(dateStr + "T00:00:00")
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
}

function computeSalary(annualCtc: number, variablePay: number) {
  if (!annualCtc) return {
    basic: 0, hra: 0, conveyance: 0, internet: 0, mobile: 0, specialAllowance: 0, pfEmployer: 0,
    totalA: 0, totalFixed: 0, gross: 0, gratuity: 0, healthInsurance: 0, accidentInsurance: 0, cafeteria: 0, totalD: 0, totalCtc: 0
  }
  const fixed = annualCtc - variablePay
  const basic = Math.round(fixed * 0.5)
  const hra = Math.round(fixed * 0.25)
  const conveyance = 30000
  const internet = 12000
  const mobile = 12000
  const pfEmployer = Math.min(Math.round(basic * 0.12), 36000)
  const specialAllowance = Math.max(0, fixed - basic - hra - conveyance - internet - mobile - pfEmployer)
  const totalA = basic + hra + conveyance + internet + mobile + specialAllowance
  const totalFixed = totalA + pfEmployer
  const gross = totalFixed + variablePay
  const gratuity = Math.round((basic / 26) * 15)
  const healthInsurance = 35000
  const accidentInsurance = 1800
  const cafeteria = 39785
  const totalD = gratuity + healthInsurance + accidentInsurance + cafeteria
  const totalCtc = gross + totalD
  return {
    basic, hra, conveyance, internet, mobile, specialAllowance, pfEmployer,
    totalA, totalFixed, gross, gratuity, healthInsurance, accidentInsurance, cafeteria, totalD, totalCtc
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

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF(s => ({ ...s, [k]: e.target.value }))

  async function downloadDocx() {
    setDownloading(true)
    try {
      const res = await axios.post(`${BASE}/offer-letter/generate`, {
        offerDate: f.offerDate,
        candidateName: f.name,
        relation: f.relation,
        guardianName: f.guardianName,
        addressLine1: f.addressLine1,
        addressLine2: f.addressLine2,
        city: f.city,
        state: f.state,
        pincode: f.pincode,
        designation: f.role,
        location: f.location,
        annualCtc: f.annualCtc,
        variablePay: f.variablePay,
        joining: f.joining,
        probation: f.probation,
      }, { responseType: "blob" })
      const url = URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement("a")
      a.href = url
      a.download = `${(f.name || "Offer").replace(/\s+/g, "_")}_Offer_Letter_TapMind.docx`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error("Failed to generate offer letter. Please try again.")
    } finally {
      setDownloading(false)
    }
  }

  const ctc = Number(f.annualCtc) || 0
  const variable = Number(f.variablePay) || 0
  const fixed = ctc - variable
  const s = computeSalary(ctc, variable)
  const first = f.name.split(" ")[0] || "Candidate"

  const field = (k: keyof typeof f, label: string, type = "text") => (
    <div className="space-y-1.5">
      <Label htmlFor={`o-${k}`}>{label}</Label>
      <Input id={`o-${k}`} type={type} value={f[k]} onChange={set(k)} />
    </div>
  )

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          eyebrow="Talent Acquisition"
          title="Offer Letter Generation"
          description="Fill in the details to generate a branded offer letter instantly, then download it or send it for e-signature."
          actions={
            <>
              <Button variant="outline" onClick={downloadDocx} disabled={downloading}>
                <Download /> {downloading ? "Generating…" : "Download DOCX"}
              </Button>
              <Button onClick={() => toast.success(`Offer letter sent to ${f.name} for e-signature`, { description: "New hire notification will trigger once it's signed." })}>
                <Send /> Send for e-sign
              </Button>
            </>
          }
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
        {/* ── Form ── */}
        <Panel title="Offer details" className="no-print h-fit">
          <div className="grid gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="o-template">Template</Label>
              <NativeSelect id="o-template" value={f.template} onChange={set("template")}>
                {TEMPLATES.map(t => <option key={t}>{t}</option>)}
              </NativeSelect>
            </div>
            {field("offerDate", "Offer Letter Date", "date")}

            <div className="border-t border-ink-200 dark:border-white/10 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400 mb-3">Candidate</p>
              {field("name", "Full Name")}
              <div className="grid grid-cols-[90px_1fr] gap-2 mt-3">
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
              <div className="mt-3 space-y-3">
                {field("addressLine1", "Address Line 1")}
                {field("addressLine2", "Address Line 2 (optional)")}
                <div className="grid grid-cols-2 gap-2">
                  {field("city", "City")}
                  {field("state", "State")}
                </div>
                {field("pincode", "Pincode")}
              </div>
            </div>

            <div className="border-t border-ink-200 dark:border-white/10 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400 mb-3">Role</p>
              {field("role", "Designation")}
              {field("location", "Work Location")}
              {field("manager", "Reporting Manager")}
            </div>

            <div className="border-t border-ink-200 dark:border-white/10 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400 mb-3">Compensation</p>
              {field("annualCtc", "Annual CTC (₹)", "number")}
              {field("variablePay", "Variable Pay (₹)", "number")}
              <p className="text-xs text-ink-400 mt-1">Fixed: ₹{fmt(fixed || 0)}</p>
            </div>

            <div className="border-t border-ink-200 dark:border-white/10 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-ink-400 mb-3">Joining</p>
              {field("joining", "Date of Joining", "date")}
              {field("probation", "Probation (days)", "number")}
            </div>
          </div>
        </Panel>

        {/* ── Preview ── */}
        <div className="rounded-xl border border-ink-200 dark:border-white/10 bg-ink-50 dark:bg-white/[0.03] p-3 sm:p-6 print:border-0 print:bg-transparent print:p-0">
          <article className="mx-auto max-w-3xl bg-white text-[12px] leading-relaxed text-slate-700 shadow-sm print:shadow-none">

            {/* ── Page 1 ── */}
            <div className="p-10">
              <header className="flex items-start justify-between border-b border-slate-200 pb-5">
                <div>
                  <Logo variant="dark" className="h-7" />
                  <p className="mt-1.5 text-[11px] text-slate-500">Outer Ring Road, Bengaluru 560103</p>
                </div>
              </header>

              <div className="mt-6">
                <p className="font-semibold">{offerDate(f.offerDate)}</p>
                <div className="mt-3 leading-6">
                  <p className="font-semibold">{f.name || "Candidate Name"},</p>
                  {f.guardianName && <p>{f.relation} {f.guardianName},</p>}
                  {f.addressLine1 && <p>{f.addressLine1}</p>}
                  {f.addressLine2 && <p>{f.addressLine2}</p>}
                  {(f.city || f.state || f.pincode) && (
                    <p>{[f.city, f.state && f.pincode ? `${f.state} - ${f.pincode}` : f.state || f.pincode].filter(Boolean).join(", ")}</p>
                  )}
                </div>
              </div>

              <p className="mt-5"><strong>Subject: Offer of Employment</strong></p>
              <p className="mt-4">Dear <strong>{f.name || "Candidate"}</strong>,</p>

              <p className="mt-4">
                We are pleased to refer to your application for a position at TapMind Technologies Private Limited.
                We sincerely appreciate your interest in our organization and, following the discussions held with you,
                are delighted to extend a formal offer of employment.
              </p>
              <p className="mt-3">
                Your employment with the Company will be governed by the Terms of Employment as detailed in this
                offer letter and the accompanying employment agreement.
              </p>

              <p className="mt-4">Designation: <strong>{f.role || "—"}</strong></p>
              <p className="mt-1">Work Location: <strong>{f.location || "—"}</strong></p>

              <p className="mt-4">
                Your annual cost to company will be{" "}
                <strong>{ctc ? `${formatInr(ctc)} (${toWords(ctc)})` : "—"}</strong>{" "}
                of which{" "}
                <strong>{fixed ? `${formatInr(fixed)} (${toWords(fixed)})` : "—"}</strong>{" "}
                would be fixed salary, payable on a monthly basis,{" "}
                <strong>{variable ? `${formatInr(variable)} (${toWords(variable)})` : "—"}</strong>{" "}
                would be variable salary payable annually in accordance with the Company's Variable Pay Policy.
                Applicable taxes and other deductions, if any, will be deducted from your monthly gross salary.
              </p>

              <p className="mt-4">
                Your date of joining will be <strong>{f.joining ? joinDay(f.joining) : "—"}</strong> at
                10:30 AM at our {f.location || "Bengaluru"} office.
              </p>

              <p className="mt-4">Kindly refer to:</p>
              <ul className="mt-1 ml-5 list-disc leading-7">
                <li>Annexure 1 for Compensation and Benefits.</li>
                <li>Annexure 2 for Declaration.</li>
              </ul>
            </div>

            {/* ── Page 2 — General Terms ── */}
            <div className="border-t border-slate-200 p-10">
              <h3 className="text-center text-[11px] font-bold uppercase tracking-widest underline">General Terms &amp; Conditions</h3>

              <p className="mt-5 font-bold">OFFER ACCEPTANCE</p>
              <p className="mt-1">You are required to send an email to ta@tapmind.com acknowledging the receipt and acceptance of this offer letter within 48 hours of receiving this offer. Failure to do so will result in the cancellation of this offer.</p>

              <p className="mt-4 font-bold">COMMENCEMENT</p>
              <p className="mt-1">Based on our discussions, you have confirmed that you will join us on <strong>{f.joining ? offerDate(f.joining) : "—"}</strong>. By accepting this offer, you agree to join us on the date mentioned above. You must provide us with proof of the resignation acceptance email from your current organization within seven calendar days of accepting this offer. If there's a change in joining date after you accept this offer, you must inform us at least five calendar days before the above-mentioned joining date. It is the company's discretion whether to accept the new joining date or cancel the offer.</p>

              <p className="mt-4 font-bold">BACKGROUND VERIFICATION</p>
              <p className="mt-1">TapMind follows a strict Background Verification process, which is further detailed in terms of Employment. This offer and your employment with the Company is subject to the satisfactory completion of background verification and reference checks, which may occur at any time before or after the effective start date of your employment. Hence, we request you to submit authentic documents at the time of joining. Any discrepancy in the authenticity of the documents will lead to immediate cancellation of the offer or termination of employment.</p>

              <p className="mt-4 font-bold">PROBATION</p>
              <p className="mt-1">You will be on probation for {f.probation || 120} days from the date of joining. On successfully completing probation, the employee's reporting manager will conduct a performance review and confirm the employment only if found to be performing at desired levels.</p>

              <p className="mt-4 font-bold">TERMINATION</p>
              <ul className="mt-1 ml-5 list-disc leading-6">
                <li>The employee will have {f.probation || 120} days probation period during which either party can terminate the contract with 7 calendar days of written notice.</li>
                <li>Upon confirmation after the probation period, either party may terminate this agreement at any time by giving 60 calendar days written notice.</li>
              </ul>

              <p className="mt-5">Congratulations, and we eagerly look forward to having you onboard and being a part of an exciting digital marketing domain. Before joining, we strongly encourage you to visit our company's website <a href="https://tapmind.com" className="underline text-brand-600">https://tapmind.com</a> and familiarize yourself with our history, culture, product, and service offerings.</p>
            </div>

            {/* ── Annexure 1 ── */}
            <div className="border-t border-slate-200 p-10">
              <h3 className="text-center font-bold uppercase tracking-widest">Annexure 1</h3>
              <h4 className="mt-1 text-center text-[11px] font-bold uppercase underline">Compensation &amp; Benefits</h4>
              <p className="mt-2 text-[11px]">The annual compensation structure as per the Company guidelines is as below:</p>

              <table className="mt-4 w-full border-collapse text-[11px] table-fixed">
                <thead>
                  <tr className="bg-slate-100">
                    <td colSpan={5} className="border border-slate-300 px-3 py-2 font-bold">Annexure I — Annual Salary Computation</td>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td colSpan={2} className="border border-slate-300 px-3 py-1.5 font-semibold">Name</td>
                    <td colSpan={3} className="border border-slate-300 px-3 py-1.5 font-semibold">{f.name || "—"}</td>
                  </tr>
                  <tr>
                    <td colSpan={2} className="border border-slate-300 px-3 py-1.5 font-semibold">Designation</td>
                    <td colSpan={3} className="border border-slate-300 px-3 py-1.5 font-semibold">{f.role || "—"}</td>
                  </tr>
                  <tr>
                    <td colSpan={2} className="border border-slate-300 px-3 py-1.5 font-semibold">Annual Gross Salary (INR)</td>
                    <td colSpan={3} className="border border-slate-300 px-3 py-1.5 font-semibold">{ctc ? fmt(ctc) : "—"}</td>
                  </tr>
                  <tr className="bg-slate-50">
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold w-8">Sl No</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold">Components</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold text-right w-24">Monthly</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold text-right w-24">Annual</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold w-32">Comments</td>
                  </tr>
                  {/* Base Pay */}
                  <tr><td colSpan={2} className="border border-slate-300 px-3 py-1 font-semibold bg-slate-50">Base Pay</td><td className="border border-slate-300 px-2 py-1 text-right font-semibold">INR</td><td className="border border-slate-300 px-2 py-1 text-right font-semibold">INR</td><td className="border border-slate-300" /></tr>
                  {[
                    ["A", "Basic Salary", s.basic],
                    ["", "House Rent Allowance", s.hra],
                    ["", "Conveyance Allowance", s.conveyance],
                    ["", "Internet Allowance", s.internet],
                    ["", "Mobile Allowance", s.mobile],
                    ["", "Special Allowance", s.specialAllowance],
                  ].map(([sl, label, annual]) => (
                    <tr key={String(label)}>
                      <td className="border border-slate-300 px-2 py-1 text-center">{sl}</td>
                      <td className="border border-slate-300 px-2 py-1">{label}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right">{fmt(Math.round(Number(annual) / 12))}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right">{fmt(Number(annual))}</td>
                      <td className="border border-slate-300 px-2 py-1" />
                    </tr>
                  ))}
                  <tr className="font-semibold bg-slate-50">
                    <td colSpan={2} className="border border-slate-300 px-3 py-1.5">Total A</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{fmt(Math.round(s.totalA / 12))}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{fmt(s.totalA)}</td>
                    <td className="border border-slate-300" />
                  </tr>
                  {/* Company Contributions */}
                  <tr><td colSpan={5} className="border border-slate-300 px-3 py-1 font-semibold bg-slate-50">Company Contributions</td></tr>
                  <tr>
                    <td className="border border-slate-300 px-2 py-1 text-center">B</td>
                    <td className="border border-slate-300 px-2 py-1">Provident Fund</td>
                    <td className="border border-slate-300 px-2 py-1 text-right">{fmt(Math.round(s.pfEmployer / 12))}</td>
                    <td className="border border-slate-300 px-2 py-1 text-right">{fmt(s.pfEmployer)}</td>
                    <td className="border border-slate-300 px-2 py-1 text-[10px]">The company will contribute 12% within the wage ceiling of Rs.25,000 (Max Rs.3000) to your PF Account.</td>
                  </tr>
                  <tr className="font-semibold bg-slate-50">
                    <td colSpan={2} className="border border-slate-300 px-3 py-1.5">Total B</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{fmt(Math.round(s.pfEmployer / 12))}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{fmt(s.pfEmployer)}</td>
                    <td className="border border-slate-300" />
                  </tr>
                  <tr className="font-semibold bg-slate-50">
                    <td colSpan={2} className="border border-slate-300 px-3 py-1.5">Total Fixed CTC (A+B)</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{fmt(Math.round(s.totalFixed / 12))}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{fmt(s.totalFixed)}</td>
                    <td className="border border-slate-300" />
                  </tr>
                  {/* Variable Pay */}
                  <tr><td colSpan={5} className="border border-slate-300 px-3 py-1 font-semibold bg-slate-50">Variable Pay</td></tr>
                  <tr>
                    <td className="border border-slate-300 px-2 py-1 text-center">C</td>
                    <td className="border border-slate-300 px-2 py-1">Variable Pay</td>
                    <td className="border border-slate-300 px-2 py-1 text-right">—</td>
                    <td className="border border-slate-300 px-2 py-1 text-right">{variable ? fmt(variable) : "—"}</td>
                    <td className="border border-slate-300 px-2 py-1 text-[10px]">Will be paid as per the agreement terms &amp; conditions</td>
                  </tr>
                  <tr className="font-semibold bg-slate-50">
                    <td colSpan={2} className="border border-slate-300 px-3 py-1.5">Total C</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">—</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{variable ? fmt(variable) : "—"}</td>
                    <td className="border border-slate-300" />
                  </tr>
                  <tr className="font-semibold bg-slate-50">
                    <td colSpan={2} className="border border-slate-300 px-3 py-1.5">Gross Salary (A+B+C)</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{fmt(Math.round(s.gross / 12))}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{fmt(s.gross)}</td>
                    <td className="border border-slate-300" />
                  </tr>
                  {/* Additional Benefits */}
                  <tr><td colSpan={5} className="border border-slate-300 px-3 py-1 font-semibold bg-slate-50">Additional Benefits</td></tr>
                  {[
                    ["D", "Gratuity", s.gratuity, "As per the Payment of Gratuity Act"],
                    ["", "Health Insurance", s.healthInsurance, "Rs.3 lakh Coverage for Self, Spouse, Parents, and Kids"],
                    ["", "Personal Accident Insurance", s.accidentInsurance, "In case of death due to an accident, the policy pays out a lump sum amount of Rs. 10,00,000 to the nominee of the policyholder."],
                    ["", "Cafeteria facilities", s.cafeteria, ""],
                  ].map(([sl, label, annual, comment]) => (
                    <tr key={String(label)}>
                      <td className="border border-slate-300 px-2 py-1 text-center">{sl}</td>
                      <td className="border border-slate-300 px-2 py-1">{label}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right">{fmt(Math.round(Number(annual) / 12))}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right">{fmt(Number(annual))}</td>
                      <td className="border border-slate-300 px-2 py-1 text-[10px]">{comment}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold bg-slate-50">
                    <td colSpan={2} className="border border-slate-300 px-3 py-1.5">Total D</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{fmt(Math.round(s.totalD / 12))}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{fmt(s.totalD)}</td>
                    <td className="border border-slate-300" />
                  </tr>
                  <tr className="font-semibold bg-slate-100">
                    <td colSpan={2} className="border border-slate-300 px-3 py-2">Total Cost to Company</td>
                    <td className="border border-slate-300 px-2 py-2 text-right">{fmt(Math.round(s.totalCtc / 12))}</td>
                    <td className="border border-slate-300 px-2 py-2 text-right">{fmt(s.totalCtc)}</td>
                    <td className="border border-slate-300" />
                  </tr>
                </tbody>
              </table>

              <p className="mt-4 text-[11px]">Please feel free to send in your queries to <a href="mailto:ta@tapmind.com" className="underline text-brand-600">ta@tapmind.com</a> for any further clarifications concerning compensation. The organization reserves the right to modify policies and the salary structure at its discretion.</p>
            </div>

            {/* ── Annexure 2 ── */}
            <div className="border-t border-slate-200 p-10">
              <h3 className="text-center font-bold uppercase tracking-widest">Annexure 2</h3>
              <h4 className="mt-1 text-center text-[11px] font-bold uppercase underline">Declaration</h4>

              <p className="mt-4">I hereby represent and warrant that as on my effective start date of employment with the Company, I will have:</p>
              <p className="mt-2">(a) terminated my employment with any current/previous employer or any other employment or contractor relationships, and (b) satisfactorily performed and completed all my obligations which apply/applied to me vis-à-vis any current/previous employer and any other employment or contractor relationships.</p>
              <p className="mt-3">As part of my association with the Company, I must fully understand this philosophy and its policies governing it. I shall maintain utmost discipline and good conduct in dealing with my colleagues, customers, etc. I will be required to comply with all such rules and regulations as the Company may frame from time to time.</p>
              <p className="mt-3">This Offer of Employment is being made to me by the Company based on the information and particulars furnished by me in my application (including resume) at the time of my interview and subsequent discussions. Suppose it transpires that I have made a false statement (or have not disclosed a material fact), the management may take such action as it deems fit in its sole discretion, including termination of my employment.</p>
              <p className="mt-3">We welcome you to the TapMind family and look forward to a fruitful collaboration.</p>

              <p className="mt-6">I, <strong>{f.name || "—"}</strong>, have read, understood, and accept the terms and conditions of the offer of employment as set out above.</p>

              <div className="mt-8 grid grid-cols-2 gap-8">
                <div>
                  <p className="mt-6 border-t border-slate-300 pt-2 text-[11px] text-slate-500">Date:</p>
                </div>
                <div>
                  <p className="mt-6 border-t border-slate-300 pt-2 text-[11px] text-slate-500">Signature:</p>
                </div>
              </div>
            </div>

          </article>
        </div>
      </div>
    </div>
  )
}
