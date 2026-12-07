import path from 'path';
import fs from 'fs';
import { Router, Request, Response } from 'express';
import puppeteer from 'puppeteer-core';

const router = Router();

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const LOGO_PATH = path.join(__dirname, '..', '..', '..', '..', 'frontend', 'public', 'peoplehub-logo-email.png');

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(n: number): string { return n.toLocaleString('en-IN') }

function toWords(n: number): string {
  if (!n) return 'Zero'
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
  function below100(x: number) { return x < 20 ? ones[x] : tens[Math.floor(x / 10)] + (x % 10 ? ' ' + ones[x % 10] : '') }
  function below1000(x: number) { return x < 100 ? below100(x) : ones[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' + below100(x % 100) : '') }
  let m = n
  const crore = Math.floor(m / 10000000); m %= 10000000
  const lakh = Math.floor(m / 100000); m %= 100000
  const thousand = Math.floor(m / 1000); m %= 1000
  const parts: string[] = []
  if (crore) parts.push(below100(crore) + ' Crore')
  if (lakh) parts.push(below100(lakh) + ' Lakh')
  if (thousand) parts.push(below1000(thousand) + ' Thousand')
  if (m) parts.push(below1000(m))
  return parts.join(' ') + ' Only'
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

function formatDate(dateStr: string): string {
  if (!dateStr) return ''
  const d = new Date(dateStr + 'T00:00:00')
  const months = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December']
  return `${ordinal(d.getDate())} ${months[d.getMonth()]} ${d.getFullYear()}`
}

function formatDateLong(dateStr: string): string {
  if (!dateStr) return ''
  const d = new Date(dateStr + 'T00:00:00')
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const months = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December']
  return `${days[d.getDay()]}, ${ordinal(d.getDate())} ${months[d.getMonth()]} ${d.getFullYear()}`
}

// ── Salary computation ────────────────────────────────────────────────────────

interface SalaryData {
  ctc: number; variable: number; fixed: number
  basic: number; hra: number; conveyance: number; internet: number; mobile: number
  specialAllowance: number; totalA: number
  pfEmployer: number; totalB: number; totalFixed: number
  gross: number
  gratuity: number; healthInsurance: number; accidentInsurance: number; cafeteria: number; totalD: number
  totalCTC: number
}

function computeSalary(annualCtc: string, variablePay: string): SalaryData {
  const ctc = Number(annualCtc) || 0
  const variable = Number(variablePay) || 0
  const fixed = ctc - variable
  const basic = Math.round(fixed * 0.5)
  const hra = Math.round(basic * 0.5)
  const conveyance = Math.round(basic * 0.15)
  const internet = 12000
  const mobile = 12000
  const pfEmployer = Math.min(Math.round(basic * 0.12), 36000)
  const specialAllowance = Math.max(0, fixed - basic - hra - conveyance - internet - mobile - pfEmployer)
  const totalA = basic + hra + conveyance + internet + mobile + specialAllowance
  const totalB = pfEmployer
  const totalFixed = totalA + totalB
  const gross = totalFixed + variable
  const gratuity = Math.round(basic / 12 * 15 / 26)
  const healthInsurance = 35000
  const accidentInsurance = 1800
  const cafeteria = 40000
  const totalD = gratuity + healthInsurance + accidentInsurance + cafeteria
  const totalCTC = gross + totalD
  return { ctc, variable, fixed, basic, hra, conveyance, internet, mobile, specialAllowance, totalA, pfEmployer, totalB, totalFixed, gross, gratuity, healthInsurance, accidentInsurance, cafeteria, totalD, totalCTC }
}

// ── HTML template ─────────────────────────────────────────────────────────────

function logoDataUrl(): string {
  try {
    const buf = fs.readFileSync(LOGO_PATH)
    return `data:image/png;base64,${buf.toString('base64')}`
  } catch {
    return ''
  }
}

function buildHtml(p: {
  offerDate: string; candidateName: string; relation: string; guardianName: string
  addressLine1: string; addressLine2: string; city: string; state: string; pincode: string
  designation: string; location: string; joining: string; probation: string
  s: SalaryData
}): string {
  const { offerDate, candidateName, relation, guardianName, addressLine1, addressLine2, city, state, pincode, designation, location, joining, probation, s } = p
  const logo = logoDataUrl()
  const mo = (annual: number) => fmt(Math.round(annual / 12))
  const dateFormatted = formatDate(offerDate)
  const joiningLong = formatDateLong(joining)
  const joiningShort = formatDate(joining)
  const statePin = [state, pincode].filter(Boolean).join(' - ')
  const probDays = Number(probation) || 120
  const noticeDays = probDays <= 90 ? 7 : 60

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8"/>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Times New Roman', Times, serif; font-size: 10pt; color: #000; background: #fff; }
  .page { width: 210mm; min-height: 297mm; padding: 18mm 20mm 18mm 20mm; page-break-after: always; position: relative; }
  .page:last-child { page-break-after: auto; }

  /* Header */
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #e06c00; padding-bottom: 10px; margin-bottom: 18px; }
  .logo img { height: 36px; }
  .logo-text { font-family: Arial, sans-serif; font-size: 20pt; font-weight: 900; color: #e06c00; letter-spacing: 1px; }
  .contact { text-align: right; font-size: 8pt; color: #333; line-height: 1.6; }
  .contact span { color: #e06c00; font-weight: bold; }

  /* Cover letter body */
  .date { font-weight: bold; margin-bottom: 14px; font-size: 10pt; }
  .address { margin-bottom: 14px; line-height: 1.7; font-size: 10pt; }
  .subject { margin-bottom: 10px; font-size: 10pt; }
  .subject strong { font-weight: bold; }
  p.body { font-size: 10pt; line-height: 1.6; margin-bottom: 10px; text-align: justify; }
  .field-line { margin-bottom: 6px; font-size: 10pt; }
  .field-line strong { font-weight: bold; }
  ul.refer { margin: 8px 0 8px 22px; font-size: 10pt; }
  ul.refer li { margin-bottom: 2px; }

  /* Page 2 - general terms */
  h2.section { font-family: Arial, sans-serif; font-size: 10pt; font-weight: bold; text-transform: uppercase; margin: 14px 0 6px; letter-spacing: 0.5px; }
  h1.page-title { font-family: Arial, sans-serif; font-size: 12pt; font-weight: bold; text-align: center; margin-bottom: 16px; text-transform: uppercase; }

  /* Salary table */
  table.salary { width: 100%; border-collapse: collapse; font-size: 9pt; margin: 10px 0; }
  table.salary th, table.salary td { border: 1px solid #000; padding: 3px 5px; }
  table.salary th { background: #d9e1f2; font-weight: bold; text-align: center; }
  table.salary .label { background: #d9e1f2; font-weight: bold; }
  table.salary .subtotal { background: #f2f2f2; font-weight: bold; }
  table.salary .total { background: #bdd7ee; font-weight: bold; }
  table.salary .num { text-align: right; }
  table.salary .comment { font-size: 8pt; }
  .leaves-table { width: 100%; border-collapse: collapse; font-size: 9pt; margin: 8px 0; }
  .leaves-table th, .leaves-table td { border: 1px solid #000; padding: 3px 6px; }
  .leaves-table th { background: #d9e1f2; font-weight: bold; }

  /* Declaration */
  .declaration p { font-size: 10pt; line-height: 1.65; margin-bottom: 10px; text-align: justify; }
  .sign-line { margin-top: 24px; display: flex; gap: 60px; font-size: 10pt; }
  .sign-block { flex: 1; }
  .sign-block .label { font-weight: bold; margin-bottom: 2px; }
  .sign-block .line { border-bottom: 1px solid #000; height: 24px; }

  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>

<!-- PAGE 1: Cover Letter -->
<div class="page">
  <div class="header">
    <div class="logo">${logo ? `<img src="${logo}" alt="TapMind"/>` : '<div class="logo-text">TapMind</div>'}</div>
    <div class="contact">
      <div><span>📞</span> 080-45145425</div>
      <div><span>✉</span> hello@tapmind.com</div>
    </div>
  </div>

  <div class="date">${dateFormatted}</div>

  <div class="address">
    <strong>${candidateName},</strong><br/>
    ${relation} ${guardianName},<br/>
    ${addressLine1}${addressLine2 ? ',<br/>' + addressLine2 : ''}<br/>
    ${city}<br/>
    ${statePin ? statePin + '.' : ''}
  </div>

  <div class="subject"><strong>Subject: Offer of Employment</strong></div>

  <p class="body">Dear <strong>${candidateName}</strong>,</p>

  <p class="body">We are pleased to refer to your application for a position at TapMind Technologies Private Limited. We sincerely appreciate your interest in our organization and, following the discussions held with you, are delighted to extend a formal offer of employment.</p>

  <p class="body">Your employment with the Company will be governed by the Terms of Employment as detailed in this offer letter and the accompanying employment agreement.</p>

  <div class="field-line">Designation: <strong>${designation}</strong></div>
  <div class="field-line" style="margin-bottom:10px;">Work Location: <strong>${location}</strong></div>

  <p class="body">Your annual cost to company will be <strong>INR ${fmt(s.ctc)} (${toWords(s.ctc)})</strong> of which <strong>INR ${fmt(s.fixed)} (${toWords(s.fixed)})</strong> would be fixed salary, payable on a monthly basis, <strong>INR ${s.variable > 0 ? fmt(s.variable) + ' (' + toWords(s.variable) + ')' : '—'}</strong> would be variable salary payable annually in accordance with the Company's Variable Pay Policy. Applicable taxes and other deductions, if any, will be deducted from your monthly gross salary.</p>

  <p class="body">Your date of joining will be <strong>${joiningLong}</strong> at 10:30 AM at our Bangalore office.</p>

  <p class="body">Kindly refer to:</p>
  <ul class="refer">
    <li>Annexure 1 for Compensation and Benefits.</li>
    <li>Annexure 2 for Declaration.</li>
  </ul>
</div>

<!-- PAGE 2: General Terms -->
<div class="page">
  <div class="header">
    <div class="logo">${logo ? `<img src="${logo}" alt="TapMind"/>` : '<div class="logo-text">TapMind</div>'}</div>
    <div class="contact">
      <div><span>📞</span> 080-45145425</div>
      <div><span>✉</span> hello@tapmind.com</div>
    </div>
  </div>

  <h1 class="page-title">General Terms &amp; Conditions</h1>

  <h2 class="section">Offer Acceptance</h2>
  <p class="body">You are required to send an email to ta@tapmind.com acknowledging the receipt and acceptance of this offer letter within 48 hours of receiving this offer. Failure to do so will result in the cancellation of this offer.</p>

  <h2 class="section">Commencement</h2>
  <p class="body">Based on our discussions, you have confirmed that you will join us on <strong>${joiningShort}</strong>. By accepting this offer, you agree to join us on the date mentioned above. You must provide us with proof of the resignation acceptance email from your current organization within seven calendar days of accepting this offer. If there's a change in joining date after you accept this offer, you must inform us at least five calendar days before the above-mentioned joining date. It is the company's discretion whether to accept the new joining date or cancel the offer.</p>

  <h2 class="section">Background Verification</h2>
  <p class="body">TapMind follows a strict Background Verification process, which is further detailed in terms of Employment. This offer and your employment with the Company is subject to the satisfactory completion of background verification and reference checks, which may occur at any time before or after the effective start date of your employment. Hence, we request you to submit authentic documents at the time of joining. Any discrepancy in the authenticity of the documents will lead to immediate cancellation of the offer or termination of employment.</p>

  <h2 class="section">Probation</h2>
  <p class="body">You will be on probation for <strong>${probDays} days</strong> from the date of joining. On successfully completing probation, the employee's reporting manager will conduct a performance review and confirm the employment only if found to be performing at desired levels.</p>

  <h2 class="section">Termination</h2>
  <p class="body">The employee will have ${probDays} days probation period during which either party can terminate the contract with 7 calendar days of written notice. Upon confirmation after the probation period, either party may terminate this agreement at any time by giving ${noticeDays} calendar days written notice.</p>

  <p class="body" style="margin-top:14px;">Congratulations, and we eagerly look forward to having you onboard and being a part of an exciting digital marketing domain. Before joining, we strongly encourage you to visit our company's website https://tapmind.com and familiarize yourself with our history, culture, product, and service offerings.</p>
</div>

<!-- PAGE 3: Annexure 1 -->
<div class="page">
  <div class="header">
    <div class="logo">${logo ? `<img src="${logo}" alt="TapMind"/>` : '<div class="logo-text">TapMind</div>'}</div>
    <div class="contact">
      <div><span>📞</span> 080-45145425</div>
      <div><span>✉</span> hello@tapmind.com</div>
    </div>
  </div>

  <h1 class="page-title">Annexure 1 — Compensation &amp; Benefits</h1>
  <p class="body" style="margin-bottom:8px;">The annual compensation structure as per the Company guidelines is as below:</p>

  <table class="salary">
    <tbody>
      <tr><td colspan="4" class="label" style="text-align:center;font-size:10pt;padding:5px;">Annexure I – Annual Salary Computation</td></tr>
      <tr><td class="label">Name</td><td colspan="3">${candidateName}</td></tr>
      <tr><td class="label">Designation</td><td colspan="3">${designation}</td></tr>
      <tr><td class="label">Annual Gross Salary (INR)</td><td colspan="3">${fmt(s.ctc)}</td></tr>
      <tr class="label">
        <td style="width:5%">Sl No</td>
        <td style="width:35%">Components</td>
        <td class="num" style="width:15%">Monthly Payout INR</td>
        <td class="num" style="width:15%">Annual Payout INR</td>
        <td style="width:30%">Comments</td>
      </tr>
      <tr><td colspan="5" class="label">Base Pay</td></tr>
      <tr><td rowspan="7">A</td><td>Basic Salary</td><td class="num">${mo(s.basic)}</td><td class="num">${fmt(s.basic)}</td><td class="comment"></td></tr>
      <tr><td>House Rent Allowance</td><td class="num">${mo(s.hra)}</td><td class="num">${fmt(s.hra)}</td><td class="comment"></td></tr>
      <tr><td>Conveyance Allowance</td><td class="num">${mo(s.conveyance)}</td><td class="num">${fmt(s.conveyance)}</td><td class="comment"></td></tr>
      <tr><td>Internet Allowance</td><td class="num">${mo(s.internet)}</td><td class="num">${fmt(s.internet)}</td><td class="comment"></td></tr>
      <tr><td>Mobile Allowance</td><td class="num">${mo(s.mobile)}</td><td class="num">${fmt(s.mobile)}</td><td class="comment"></td></tr>
      <tr><td>Special Allowance</td><td class="num">${mo(s.specialAllowance)}</td><td class="num">${fmt(s.specialAllowance)}</td><td class="comment"></td></tr>
      <tr class="subtotal"><td>Total A</td><td class="num">${mo(s.totalA)}</td><td class="num">${fmt(s.totalA)}</td><td class="comment"></td></tr>
      <tr><td colspan="5" class="label">Company Contributions</td></tr>
      <tr><td rowspan="2">B</td><td>Provident Fund</td><td class="num">${mo(s.pfEmployer)}</td><td class="num">${fmt(s.pfEmployer)}</td><td class="comment">The company will contribute 12% within the wage ceiling of Rs.25,000 (Max Rs.3000) to your PF Account.</td></tr>
      <tr class="subtotal"><td>Total B</td><td class="num">${mo(s.pfEmployer)}</td><td class="num">${fmt(s.pfEmployer)}</td><td class="comment"></td></tr>
      <tr class="total"><td colspan="2">Total Fixed CTC (A+B)</td><td class="num">${mo(s.totalFixed)}</td><td class="num">${fmt(s.totalFixed)}</td><td class="comment"></td></tr>
      <tr><td colspan="5" class="label">Variable Pay</td></tr>
      <tr><td rowspan="2">C</td><td>Variable Pay</td><td class="num"></td><td class="num">${s.variable > 0 ? fmt(s.variable) : '—'}</td><td class="comment">Will be paid as per the agreement terms &amp; conditions</td></tr>
      <tr class="subtotal"><td>Total C</td><td class="num"></td><td class="num">${s.variable > 0 ? fmt(s.variable) : '—'}</td><td class="comment"></td></tr>
      <tr class="total"><td colspan="2">Gross Salary (A+B+C)</td><td class="num">${mo(s.gross)}</td><td class="num">${fmt(s.gross)}</td><td class="comment"></td></tr>
      <tr><td colspan="5" class="label">Additional Benefits</td></tr>
      <tr><td rowspan="5">D</td><td>Gratuity</td><td class="num">${mo(s.gratuity)}</td><td class="num">${fmt(s.gratuity)}</td><td class="comment">As per the Payment of Gratuity Act</td></tr>
      <tr><td>Health Insurance</td><td class="num">${mo(s.healthInsurance)}</td><td class="num">${fmt(s.healthInsurance)}</td><td class="comment">Rs.3 lakh Coverage for Self, Spouse, Parents, and Kids</td></tr>
      <tr><td>Personal Accident Insurance</td><td class="num">${mo(s.accidentInsurance)}</td><td class="num">${fmt(s.accidentInsurance)}</td><td class="comment">In case of death due to an accident, the policy pays out a lump sum amount of Rs. 10,00,000 to the nominee of the policyholder.</td></tr>
      <tr><td>Cafeteria facilities</td><td class="num">${mo(s.cafeteria)}</td><td class="num">${fmt(s.cafeteria)}</td><td class="comment"></td></tr>
      <tr class="subtotal"><td>Total D</td><td class="num">${mo(s.totalD)}</td><td class="num">${fmt(s.totalD)}</td><td class="comment"></td></tr>
      <tr class="total"><td colspan="2">Total Cost to Company</td><td class="num">${mo(s.totalCTC)}</td><td class="num">${fmt(s.totalCTC)}</td><td class="comment"></td></tr>
    </tbody>
  </table>

  <p class="body" style="margin-top:10px;">Please feel free to send in your queries to ta@tapmind.com for any further clarifications concerning compensation. The organization reserves the right to modify policies and the salary structure at its discretion.</p>
</div>

<!-- PAGE 4: Benefits & Leaves -->
<div class="page">
  <div class="header">
    <div class="logo">${logo ? `<img src="${logo}" alt="TapMind"/>` : '<div class="logo-text">TapMind</div>'}</div>
    <div class="contact">
      <div><span>📞</span> 080-45145425</div>
      <div><span>✉</span> hello@tapmind.com</div>
    </div>
  </div>

  <h2 class="section">Employee's Provident Fund Contribution</h2>
  <p class="body">Company will deduct a matching contribution of 12% of Basic Salary and Dearness Allowance from your monthly earnings towards the employee's PF contribution. It will be deposited into your PF Account as per statutory requirements along with the employer's contribution as mentioned above.</p>

  <h2 class="section">Employee's ESI Contribution</h2>
  <p class="body">A contribution of 1.75% of Gross Salary will be deducted from your gross earning per month towards your contribution to the ESI. It will be deposited into your ESI Account as per statutory requirements along with the employer's contribution as mentioned above. As announced by the Employees' State Insurance Corporation (ESIC) in September 2016, the monthly wage threshold for being part of the ESIC scheme is increased from INR 15,000 to INR 21,000. This means, any employee earning a monthly gross salary of up to INR 21,000 per annum must be enrolled in the ESI scheme. This enrollment is not optional for employees falling within this threshold salary.</p>

  <h2 class="section">Health Insurance</h2>
  <p class="body">All employees along with their immediate family (spouse, parents, and dependent children), are covered under the Group Medical Insurance scheme for an amount of INR 3,00,000 and Personal Accident coverage of INR 10,00,000 (protection against death or disability caused due to an accident.) The premium for Group Medical Insurance and Personal accident are borne by the company and is reflected under "cost to the company."</p>

  <h2 class="section">Deductions</h2>
  <p class="body">Per month from Gross Salary include Professional tax, PF, ESI and Income tax as per statutory requirements.</p>

  <h2 class="section">Leaves</h2>
  <table class="leaves-table">
    <tr><th>Type of Leave</th><th>Entitlement (Financial Year)</th><th>Eligibility to avail leave</th></tr>
    <tr><td>Earned Leave</td><td>13 days</td><td>As mentioned in the Company leave policy</td></tr>
    <tr><td>Sick Leave</td><td>12 days</td><td>As mentioned in the Company leave policy</td></tr>
    <tr><td>Maternity Leave</td><td>Up to 26 consecutive weeks</td><td>As mentioned in the Company leave policy</td></tr>
    <tr><td>Paternity Leave</td><td>5 business days</td><td>As mentioned in the Company leave policy</td></tr>
    <tr><td>Adoptive/Commissioning Leave</td><td>Up to 12 consecutive weeks</td><td>As mentioned in the Company leave policy</td></tr>
    <tr><td>Bereavement Leave</td><td>Five business days</td><td>As mentioned in the Company leave policy</td></tr>
  </table>

  <h2 class="section">Holidays</h2>
  <p class="body">The company will release a Holiday calendar with 12 days of holidays in a year, as per National and State holidays.</p>

  <h2 class="section">Additional Benefits</h2>
  <p class="body">The Company provides various perks for employees working from the office, like company-sponsored lunch, cafeteria facilities, and other events. All these perks add up to INR 90,000 per employee in a year.</p>

  <p class="body" style="margin-top:14px; font-style:italic; font-size:9pt;">NOTE: All the details mentioned in this offer letter are for the employee's reference. They are all governed by the underlying guidelines and policies issued by the company.</p>
</div>

<!-- PAGE 5: Declaration -->
<div class="page">
  <div class="header">
    <div class="logo">${logo ? `<img src="${logo}" alt="TapMind"/>` : '<div class="logo-text">TapMind</div>'}</div>
    <div class="contact">
      <div><span>📞</span> 080-45145425</div>
      <div><span>✉</span> hello@tapmind.com</div>
    </div>
  </div>

  <h1 class="page-title">Annexure 2 — Declaration</h1>

  <div class="declaration">
    <p>I hereby represent and warrant that as on my effective start date of employment with the Company, I will have: (a) terminated my employment with any current/previous employer or any other employment or contractor relationships, and (b) satisfactorily performed and completed all my obligations which apply/applied to me vis-à-vis any current/previous employer and any other employment or contractor relationships.</p>
    <p>As part of my association with the Company, I must fully understand this philosophy and its policies governing it. I shall maintain utmost discipline and good conduct in dealing with my colleagues, customers, etc. I will be required to comply with all such rules and regulations as the Company may frame from time to time.</p>
    <p>This Offer of Employment is being made to me by the Company based on the information and particulars furnished by me in my application (including resume) at the time of my interview and subsequent discussions. Suppose it transpires that I have made a false statement (or have not disclosed a material fact), the management may take such action as it deems fit in its sole discretion, including termination of my employment.</p>
    <p>We welcome you to the TapMind family and look forward to a fruitful collaboration.</p>
    <p>I, <strong>${candidateName}</strong>, have read, understood, and accept the terms and conditions of the offer of employment as set out above.</p>

    <div class="sign-line">
      <div class="sign-block">
        <div class="label">Date:</div>
        <div class="line"></div>
      </div>
      <div class="sign-block">
        <div class="label">Signature:</div>
        <div class="line"></div>
      </div>
    </div>
  </div>
</div>

</body>
</html>`
}

// ── PDF generation ─────────────────────────────────────────────────────────────

async function generatePdf(html: string): Promise<Buffer> {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  })
  try {
    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'load' })
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
    })
    return Buffer.from(pdf)
  } finally {
    await browser.close()
  }
}

// ── Route ─────────────────────────────────────────────────────────────────────

router.post('/generate', async (req: Request, res: Response) => {
  try {
    const {
      offerDate = '', candidateName = '', relation = 'D/O', guardianName = '',
      addressLine1 = '', addressLine2 = '', city = '', state = '', pincode = '',
      designation = '', location = '', annualCtc = '', variablePay = '',
      joining = '', probation = '120',
    } = req.body as Record<string, string>

    const ctcNum = Number(annualCtc)
    if (!annualCtc || isNaN(ctcNum) || ctcNum < 1) {
      res.status(400).json({ success: false, message: 'annualCtc must be a positive number.' })
      return
    }
    const varNum = Number(variablePay) || 0
    if (varNum < 0 || varNum >= ctcNum) {
      res.status(400).json({ success: false, message: 'variablePay must be 0 or more and less than annualCtc.' })
      return
    }

    const s = computeSalary(annualCtc, variablePay)
    const html = buildHtml({ offerDate, candidateName, relation, guardianName, addressLine1, addressLine2, city, state, pincode, designation, location, joining, probation, s })
    const buf = await generatePdf(html)

    const filename = `${(candidateName || 'Offer').replace(/\s+/g, '_')}_Offer_Letter_TapMind.pdf`
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.setHeader('Content-Type', 'application/pdf')
    res.send(buf)
  } catch (err: any) {
    console.error('[offerLetter] generate error:', err?.message ?? err)
    res.status(500).json({ success: false, message: 'Failed to generate offer letter.' })
  }
})

export { router as offerLetterRouter }
