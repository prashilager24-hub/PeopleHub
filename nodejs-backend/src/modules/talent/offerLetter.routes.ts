import path from 'path';
import fs from 'fs';
import { Router, Request, Response } from 'express';
import { PDFDocument, StandardFonts, rgb, PDFPage, PDFFont, PDFName } from 'pdf-lib';

const router = Router();

const TEMPLATE_PDF = path.join(__dirname, 'templates', 'offer_letter_base.pdf');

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

function parseDateParts(dateStr: string): { day: number; ord: string; monthName: string; year: number; dayName: string } {
  const d = new Date(dateStr + 'T00:00:00')
  const day = d.getDate()
  const ord = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th'
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  return { day, ord, monthName: months[d.getMonth()], year: d.getFullYear(), dayName: days[d.getDay()] }
}

// ── Salary computation ────────────────────────────────────────────────────────

interface SalaryData {
  ctc: number; variable: number; fixed: number
  basic: number; hra: number; conveyance: number; internet: number; mobile: number
  specialAllowance: number; totalA: number
  pfEmployer: number; totalB: number
  totalFixed: number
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
  // PF: 12% of monthly basic, capped at ₹3,000/month (wage ceiling ₹25,000) → max ₹36,000/year
  const pfEmployer = Math.min(Math.round(basic * 0.12), 36000)
  const specialAllowance = Math.max(0, fixed - basic - hra - conveyance - internet - mobile - pfEmployer)
  const totalA = basic + hra + conveyance + internet + mobile + specialAllowance
  const totalB = pfEmployer
  const totalFixed = totalA + totalB
  const gross = totalFixed + variable
  // gratuity = monthly_basic × 15/26 (annual provision)
  const gratuity = Math.round(basic / 12 * 15 / 26)
  const healthInsurance = 35000
  const accidentInsurance = 1800
  const cafeteria = 40000
  const totalD = gratuity + healthInsurance + accidentInsurance + cafeteria
  const totalCTC = gross + totalD
  return { ctc, variable, fixed, basic, hra, conveyance, internet, mobile, specialAllowance, totalA, pfEmployer, totalB, totalFixed, gross, gratuity, healthInsurance, accidentInsurance, cafeteria, totalD, totalCTC }
}

// ── PDF overlay helpers ───────────────────────────────────────────────────────

// White-out a rectangle then draw text at (x, y) in PDF coords (origin = bottom-left)
function ov(
  page: PDFPage, font: PDFFont, text: string,
  x: number, y: number, size: number, clearW: number, clearH = size + 4
) {
  page.drawRectangle({ x: x - 1, y: y - 2, width: clearW + 2, height: clearH, color: rgb(1, 1, 1) })
  page.drawText(text, { x, y, size, font, color: rgb(0, 0, 0) })
}

// White-out an empty placeholder area (plain white — no dashed border)
function ovEmpty(page: PDFPage, x: number, y: number, w: number, h: number) {
  page.drawRectangle({ x, y, width: w, height: h, color: rgb(1, 1, 1) })
}

// Draw superscript (e.g. "th") elevated above baseline
function ovSup(page: PDFPage, font: PDFFont, sup: string, x: number, baseY: number, baseSize: number) {
  page.drawText(sup, { x, y: baseY + baseSize * 0.4, size: baseSize * 0.65, font, color: rgb(0, 0, 0) })
}

// ── PDF generation ────────────────────────────────────────────────────────────

async function generatePdf(params: {
  offerDate: string; candidateName: string; relation: string; guardianName: string
  addressLine1: string; addressLine2: string; city: string; state: string; pincode: string
  designation: string; location: string; joining: string
  s: SalaryData
}): Promise<Buffer> {
  const { offerDate, candidateName, relation, guardianName, addressLine1, addressLine2, city, state, pincode, designation, location, joining, s } = params

  const name = candidateName || ''
  const desig = designation || ''
  const loc = location || ''

  const pdfBytes = fs.readFileSync(TEMPLATE_PDF)
  const pdfDoc = await PDFDocument.load(pdfBytes)

  // Remove PDF form fields (yellow fill, dotted widget borders)
  try { pdfDoc.getForm().flatten() } catch {}

  // Remove all page annotations (highlight annotations causing yellow tint)
  for (const page of pdfDoc.getPages()) {
    try { page.node.delete(PDFName.of('Annots')) } catch {}
  }

  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)

  const pages = pdfDoc.getPages()
  const p1 = pages[0]  // cover letter
  const p2 = pages[1]  // general terms (COMMENCEMENT joining date)
  const p3 = pages[2]  // annexure 1 salary table
  const p5 = pages[4]  // declaration

  const SZ = 10.1   // body font size matching original
  const SZS = 9.1   // table font size

  // monthly helper: round annual to monthly for table display
  const mo = (annual: number) => fmt(Math.round(annual / 12))

  // ── PAGE 1: Cover letter ──────────────────────────────────────────────────

  // Offer date — "27th November 2025" at x=29.5, y=685.4
  if (offerDate) {
    const dp = parseDateParts(offerDate)
    // White out original date area (wide enough for any date string)
    p1.drawRectangle({ x: 28, y: 681, width: 160, height: 14, color: rgb(1, 1, 1) })
    // Write day number
    const dayStr = String(dp.day)
    bold.widthOfTextAtSize(dayStr, SZ)
    p1.drawText(dayStr, { x: 29.5, y: 685.4, size: SZ, font: bold, color: rgb(0, 0, 0) })
    // Superscript ordinal
    const dayW = bold.widthOfTextAtSize(dayStr, SZ)
    ovSup(p1, bold, dp.ord, 29.5 + dayW, 685.4, SZ)
    // Month year
    const supW = bold.widthOfTextAtSize(dp.ord, SZ * 0.65)
    p1.drawText(` ${dp.monthName} ${dp.year}`, { x: 29.5 + dayW + supW + 1, y: 685.4, size: SZ, font: bold, color: rgb(0, 0, 0) })
  } else {
    ovEmpty(p1, 28, 681, 160, 14)
  }

  // Candidate name line — "Sneha S," at x=29.5, y=659.5
  if (name) {
    ov(p1, bold, `${name},`, 29.5, 659.5, SZ, 160)
  } else {
    ovEmpty(p1, 28.5, 657.5, 162, 14)
  }

  // Guardian line — "D/O R Santhosh," at x=29.5, y=645.5
  if (relation && guardianName) {
    ov(p1, regular, `${relation} ${guardianName},`, 29.5, 645.5, SZ, 180)
  } else {
    ovEmpty(p1, 28, 641, 180, 14)
  }

  // Address line 1 — "Flat no 11, Eshanya Apartment" at x=29.5, y=631.6
  if (addressLine1) {
    ov(p1, regular, addressLine1, 29.5, 631.6, SZ, 200)
  } else {
    ovEmpty(p1, 28, 627, 200, 14)
  }

  // Address line 2 — "Shettigere Village Road," at x=29.5, y=617.7
  if (addressLine2) {
    ov(p1, regular, `${addressLine2},`, 29.5, 617.7, SZ, 200)
  } else {
    ovEmpty(p1, 28, 613, 200, 14)
  }

  // City — "Bengaluru" at x=29.5, y=603.8
  if (city) {
    ov(p1, regular, city, 29.5, 603.8, SZ, 150)
  } else {
    ovEmpty(p1, 28, 599, 150, 14)
  }

  // State - Pincode — "Karnataka - 562157." at x=29.5, y=589.9
  const statePinStr = [state, pincode].filter(Boolean).join(' - ')
  if (statePinStr) {
    ov(p1, regular, `${statePinStr}.`, 29.5, 589.9, SZ, 160)
  } else {
    ovEmpty(p1, 28, 585, 160, 14)
  }

  // "Dear Sneha S," — name starts at x=57.1, y=542.6
  if (name) {
    ov(p1, bold, `${name},`, 57.1, 542.6, SZ, 160)
  } else {
    ovEmpty(p1, 56.1, 540.6, 162, 14)
  }

  // Designation — "Business Development Representative" at x=97.0, y=436.7
  if (desig) {
    ov(p1, bold, desig, 97.0, 436.7, SZ, 260)
  } else {
    ovEmpty(p1, 96, 434.7, 262, 14)
  }

  // Location — "Bangalore" at x=109.5, y=415.6
  if (loc) {
    ov(p1, bold, loc, 109.5, 415.6, SZ, 160)
  } else {
    ovEmpty(p1, 108.5, 413.6, 162, 14)
  }

  // CTC paragraph — inline bold values overlaid on template text
  // Line 1 (y=394.4): "...will be [CTC AMOUNT] of which [FIXED AMOUNT]"
  // Line 2 (y=381.2): "[(FIXED WORDS)] would be fixed salary... [VARIABLE AMOUNT] be variable"
  if (s.ctc > 0) {
    // White out entire line 1 from "INR X" to end of line (single strip, no gap for yellow to bleed through)
    p1.drawRectangle({ x: 210, y: 390, width: 355, height: 14, color: rgb(1, 1, 1) })

    // Segment A: "INR X (Words)" for total CTC
    const ctcText = `INR ${fmt(s.ctc)} (${toWords(s.ctc)})`
    p1.drawText(ctcText, { x: 211.3, y: 394.4, size: SZ, font: bold, color: rgb(0, 0, 0) })

    // Redraw " of which " in regular weight so template text isn't needed
    const ctcW = bold.widthOfTextAtSize(ctcText, SZ)
    p1.drawText(' of which ', { x: 211.3 + ctcW, y: 394.4, size: SZ, font: regular, color: rgb(0, 0, 0) })
    const ofWhichW = regular.widthOfTextAtSize(' of which ', SZ)

    // Segment B: "INR X" for fixed CTC — right after "of which"
    const fixedNumText = `INR ${fmt(s.fixed)}`
    p1.drawText(fixedNumText, { x: 211.3 + ctcW + ofWhichW, y: 394.4, size: SZ, font: bold, color: rgb(0, 0, 0) })

    // White out line 2 segments
    p1.drawRectangle({ x: 28, y: 377, width: 155, height: 14, color: rgb(1, 1, 1) })
    // Segment C: "(FIXED WORDS)" at start of line 2
    const fixedWordsText = `(${toWords(s.fixed)})`
    p1.drawText(fixedWordsText, { x: 29.5, y: 381.2, size: SZ, font: bold, color: rgb(0, 0, 0) })

    // Segment D: "INR X (Words)" for variable pay
    if (s.variable > 0) {
      const varText = `INR ${fmt(s.variable)} (${toWords(s.variable)})`
      p1.drawRectangle({ x: 346, y: 377, width: 190, height: 14, color: rgb(1, 1, 1) })
      p1.drawText(varText, { x: 347.9, y: 381.2, size: SZ, font: bold, color: rgb(0, 0, 0) })
    } else {
      p1.drawRectangle({ x: 346, y: 377, width: 190, height: 14, color: rgb(1, 1, 1) })
    }
  } else {
    p1.drawRectangle({ x: 210, y: 390, width: 355, height: 14, color: rgb(1, 1, 1) })
    p1.drawRectangle({ x: 28, y: 377, width: 155, height: 14, color: rgb(1, 1, 1) })
    p1.drawRectangle({ x: 346, y: 377, width: 190, height: 14, color: rgb(1, 1, 1) })
  }

  // Joining date in cover letter — "Monday, 4th January 2026" at x=167.8, y=333.9
  if (joining) {
    const dp = parseDateParts(joining)
    const prefix = `${dp.dayName}, `
    const dayStr = String(dp.day)
    const suffix = ` ${dp.monthName} ${dp.year}`
    // White out original joining date area
    p1.drawRectangle({ x: 166, y: 329, width: 165, height: 15, color: rgb(1, 1, 1) })
    let curX = 167.8
    p1.drawText(prefix, { x: curX, y: 333.9, size: SZ, font: bold, color: rgb(0, 0, 0) })
    curX += bold.widthOfTextAtSize(prefix, SZ)
    p1.drawText(dayStr, { x: curX, y: 333.9, size: SZ, font: bold, color: rgb(0, 0, 0) })
    const dayW = bold.widthOfTextAtSize(dayStr, SZ)
    ovSup(p1, bold, dp.ord, curX + dayW, 333.9, SZ)
    const supW = bold.widthOfTextAtSize(dp.ord, SZ * 0.65)
    p1.drawText(suffix, { x: curX + dayW + supW, y: 333.9, size: SZ, font: bold, color: rgb(0, 0, 0) })
  } else {
    ovEmpty(p1, 166, 329, 165, 15)
  }

  // ── PAGE 2: Joining date in COMMENCEMENT section ──────────────────────────
  // "4th January 2026" at x=392.3, y=614.1
  if (joining) {
    const dp = parseDateParts(joining)
    const dayStr = String(dp.day)
    const suffix = ` ${dp.monthName} ${dp.year}`
    // White out original date area (from x=390 to x=530)
    p2.drawRectangle({ x: 390, y: 610, width: 145, height: 14, color: rgb(1, 1, 1) })
    let curX = 392.3
    p2.drawText(dayStr, { x: curX, y: 614.1, size: SZ, font: bold, color: rgb(0, 0, 0) })
    const dayW = bold.widthOfTextAtSize(dayStr, SZ)
    ovSup(p2, bold, dp.ord, curX + dayW, 614.1, SZ)
    const supW = bold.widthOfTextAtSize(dp.ord, SZ * 0.65)
    p2.drawText(suffix, { x: curX + dayW + supW, y: 614.1, size: SZ, font: bold, color: rgb(0, 0, 0) })
  } else {
    ovEmpty(p2, 390, 610, 145, 14)
  }

  // ── PAGE 3: Annexure 1 salary table ──────────────────────────────────────
  // Meta table values (name, designation, annual gross)
  if (name) {
    ov(p3, bold, name, 231.5, 610.3, SZS, 200)
  } else {
    ovEmpty(p3, 230.5, 608.3, 202, 13)
  }
  if (desig) {
    ov(p3, bold, desig, 231.5, 598.8, SZS, 230)
  } else {
    ovEmpty(p3, 230.5, 596.8, 232, 13)
  }
  if (s.ctc > 0) {
    ov(p3, bold, fmt(s.ctc), 231.5, 583.9, SZS, 90)
  } else {
    ovEmpty(p3, 230.5, 581.9, 92, 13)
  }

  // Salary rows — Monthly at x=231.5, Annual at x=283.1
  // Basic Salary — y=534.9
  ov(p3, regular, mo(s.basic), 231.5, 534.9, SZS, 55)
  ov(p3, regular, fmt(s.basic), 283.1, 534.9, SZS, 70)

  // HRA — y=521.7
  ov(p3, regular, mo(s.hra), 231.5, 521.7, SZS, 55)
  ov(p3, regular, fmt(s.hra), 283.1, 521.7, SZS, 70)

  // Conveyance — y=508.5
  ov(p3, regular, mo(s.conveyance), 231.5, 508.5, SZS, 55)
  ov(p3, regular, fmt(s.conveyance), 283.1, 508.5, SZS, 70)

  // Internet — y=495.0
  ov(p3, regular, mo(s.internet), 231.5, 495.0, SZS, 55)
  ov(p3, regular, fmt(s.internet), 283.1, 495.0, SZS, 70)

  // Mobile — y=481.8
  ov(p3, regular, mo(s.mobile), 231.5, 481.8, SZS, 55)
  ov(p3, regular, fmt(s.mobile), 283.1, 481.8, SZS, 70)

  // Special Allowance — y=468.6
  ov(p3, regular, mo(s.specialAllowance), 231.5, 468.6, SZS, 55)
  ov(p3, regular, fmt(s.specialAllowance), 283.1, 468.6, SZS, 70)

  // Total A — y=455.4
  ov(p3, bold, mo(s.totalA), 231.5, 455.4, SZS, 55)
  ov(p3, bold, fmt(s.totalA), 283.1, 455.4, SZS, 70)

  // PF Employer (Total B) — y=430.7 for PF row; total B at same y typically
  ov(p3, regular, mo(s.pfEmployer), 231.5, 430.7, SZS, 55)
  ov(p3, regular, fmt(s.pfEmployer), 283.1, 430.7, SZS, 70)

  // Total B — y=395.6 (PF section total)
  ov(p3, bold, mo(s.pfEmployer), 231.5, 395.6, SZS, 55)
  ov(p3, bold, fmt(s.pfEmployer), 283.1, 395.6, SZS, 70)

  // Total Fixed CTC (A+B) — y=382.2
  ov(p3, bold, mo(s.totalFixed), 231.5, 382.2, SZS, 55)
  ov(p3, bold, fmt(s.totalFixed), 283.1, 382.2, SZS, 70)

  // Variable Pay — y=346.7 (annual only, monthly blank)
  if (s.variable > 0) {
    ov(p3, regular, fmt(s.variable), 283.1, 346.7, SZS, 70)
  } else {
    ovEmpty(p3, 282, 342, 72, 13)
  }

  // Total C — y=333.5
  if (s.variable > 0) {
    ov(p3, bold, fmt(s.variable), 283.1, 333.5, SZS, 70)
  } else {
    ovEmpty(p3, 282, 329, 72, 13)
  }

  // Gross Salary (A+B+C) — y=320.3
  ov(p3, bold, mo(s.gross), 231.5, 320.3, SZS, 55)
  ov(p3, bold, fmt(s.gross), 283.1, 320.3, SZS, 70)

  // Gratuity — y=293.6
  ov(p3, regular, mo(s.gratuity), 231.5, 293.6, SZS, 55)
  ov(p3, regular, fmt(s.gratuity), 283.1, 293.6, SZS, 70)

  // Health Insurance — y=271.3
  ov(p3, regular, mo(s.healthInsurance), 231.5, 271.3, SZS, 55)
  ov(p3, regular, fmt(s.healthInsurance), 283.1, 271.3, SZS, 70)

  // Personal Accident — y=248.9
  ov(p3, regular, mo(s.accidentInsurance), 231.5, 248.9, SZS, 55)
  ov(p3, regular, fmt(s.accidentInsurance), 283.1, 248.9, SZS, 70)

  // Cafeteria — y=224.7
  ov(p3, regular, mo(s.cafeteria), 231.5, 224.7, SZS, 55)
  ov(p3, regular, fmt(s.cafeteria), 283.1, 224.7, SZS, 70)

  // Total D — y=211.5
  ov(p3, bold, mo(s.totalD), 231.5, 211.5, SZS, 55)
  ov(p3, bold, fmt(s.totalD), 283.1, 211.5, SZS, 70)

  // Total CTC — y=198.1
  ov(p3, bold, mo(s.totalCTC), 231.5, 198.1, SZS, 55)
  ov(p3, bold, fmt(s.totalCTC), 283.1, 198.1, SZS, 70)

  // ── PAGE 5: Declaration ───────────────────────────────────────────────────
  // "I, Sneha S, have read..." — name at x=40.8, y=401.9
  if (name && p5) {
    ov(p5, bold, name, 40.8, 401.9, SZ, 160)
  } else if (p5) {
    ovEmpty(p5, 39.8, 399.9, 162, 14)
  }

  const outBytes = await pdfDoc.save()
  return Buffer.from(outBytes)
}

// ── Route ─────────────────────────────────────────────────────────────────────

router.post('/generate', async (req: Request, res: Response) => {
  try {
    const {
      offerDate = '', candidateName = '', relation = 'D/O', guardianName = '',
      addressLine1 = '', addressLine2 = '', city = '', state = '', pincode = '',
      designation = '', location = '', annualCtc = '', variablePay = '',
      joining = '',
    } = req.body as Record<string, string>

    // BUG-003 & BUG-004: validate CTC before generating PDF
    const ctcNum = Number(annualCtc);
    if (!annualCtc || isNaN(ctcNum) || ctcNum < 1) {
      res.status(400).json({ success: false, message: 'annualCtc must be a positive number (minimum 1).' });
      return;
    }
    const varNum = Number(variablePay) || 0;
    if (varNum < 0) {
      res.status(400).json({ success: false, message: 'variablePay cannot be negative.' });
      return;
    }
    if (varNum >= ctcNum) {
      res.status(400).json({ success: false, message: 'variablePay must be less than annualCtc.' });
      return;
    }

    const s = computeSalary(annualCtc, variablePay)

    const buf = await generatePdf({
      offerDate, candidateName, relation, guardianName,
      addressLine1, addressLine2, city, state, pincode,
      designation, location, joining, s,
    })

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
