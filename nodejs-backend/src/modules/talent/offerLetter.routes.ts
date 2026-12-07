import path from 'path';
import fs from 'fs';
import { Router, Request, Response } from 'express';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';

const router = Router();

const TEMPLATE_PATH = path.join(__dirname, 'templates', 'offer_letter_template.docx');

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(n: number): string {
  return n.toLocaleString('en-IN');
}

function toWords(n: number): string {
  if (!n) return 'Zero';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function below100(x: number) { return x < 20 ? ones[x] : tens[Math.floor(x / 10)] + (x % 10 ? ' ' + ones[x % 10] : ''); }
  function below1000(x: number) { return x < 100 ? below100(x) : ones[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' + below100(x % 100) : ''); }
  let m = n;
  const crore = Math.floor(m / 10000000); m %= 10000000;
  const lakh = Math.floor(m / 100000); m %= 100000;
  const thousand = Math.floor(m / 1000); m %= 1000;
  const parts: string[] = [];
  if (crore) parts.push(below100(crore) + ' Crore');
  if (lakh) parts.push(below100(lakh) + ' Lakh');
  if (thousand) parts.push(below1000(thousand) + ' Thousand');
  if (m) parts.push(below1000(m));
  return parts.join(' ');
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  const months = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  return `${ordinal(d.getDate())} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function formatDateLong(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return `${days[d.getDay()]}, ${formatDate(dateStr)}`;
}

// ── Salary computation ────────────────────────────────────────────────────────

function computeSalary(annualCtc: number, variablePay: number) {
  const fixedCtc = annualCtc - variablePay;

  const basicAnnual    = Math.round(fixedCtc * 0.5);
  const basicMonthly   = Math.round(basicAnnual / 12);
  const hraAnnual      = Math.round(basicAnnual * 0.5);
  const hraMonthly     = Math.round(hraAnnual / 12);
  const conveyanceAnnual  = Math.round(basicAnnual * 0.15);
  const conveyanceMonthly = Math.round(conveyanceAnnual / 12);
  const internetAnnual = 12000;
  const internetMonthly = 1000;
  const pfAnnual       = Math.min(Math.round(basicAnnual * 0.12), 36000);
  const pfMonthlyAmt   = Math.round(pfAnnual / 12);

  // special = whatever remains after all other fixed components
  const specialAnnual  = fixedCtc - basicAnnual - hraAnnual - conveyanceAnnual
                         - internetAnnual - internetAnnual /* mobile same as internet */ - pfAnnual;
  const specialMonthly = Math.round(specialAnnual / 12);

  const totalAAnnual   = basicAnnual + hraAnnual + conveyanceAnnual + internetAnnual + internetAnnual + specialAnnual;
  const totalAMonthly  = Math.round(totalAAnnual / 12);

  const fixedCtcMonthly = Math.round(fixedCtc / 12);

  const gratuityAnnual  = Math.round(basicAnnual * 15 / 312);
  const gratuityMonthly = Math.round(gratuityAnnual / 12);

  const healthInsurance  = 35000;
  const healthMonthly    = Math.round(healthInsurance / 12);
  const accidentAnnual   = 1800;
  const accidentMonthly  = Math.round(accidentAnnual / 12);
  const cafeteriaAnnual  = 39785;
  const cafeteriaMonthly = Math.round(cafeteriaAnnual / 12);

  const totalDAnnual   = gratuityAnnual + healthInsurance + accidentAnnual + cafeteriaAnnual;
  const totalDMonthly  = Math.round(totalDAnnual / 12);
  const totalCtcAnnual = fixedCtc + variablePay + totalDAnnual;
  const totalCtcMonthly = Math.round(totalCtcAnnual / 12);

  return {
    basicMonthly, basicAnnual,
    hraMonthly, hraAnnual,
    conveyanceMonthly, conveyanceAnnual,
    internetMonthly, internetAnnual,
    specialMonthly, specialAnnual,
    totalAMonthly, totalAAnnual,
    pfMonthlyAmt, pfAnnual,
    fixedCtcMonthly, fixedCtcAnnual: fixedCtc,
    variableAnnual: variablePay,
    grossAnnual: annualCtc,
    gratuityMonthly, gratuityAnnual,
    healthMonthly, healthInsurance,
    accidentMonthly, accidentAnnual,
    cafeteriaMonthly, cafeteriaAnnual,
    totalDMonthly, totalDAnnual,
    totalCtcMonthly, totalCtcAnnual,
  };
}

// ── Route ─────────────────────────────────────────────────────────────────────

router.post('/generate', async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      offerDate, candidateName, relation, guardianName,
      addressLine1, addressLine2 = '', city, state, pincode,
      designation, location, annualCtc, variablePay = '0', joining,
    } = req.body as Record<string, string>;

    if (!candidateName || !designation || !annualCtc || !joining) {
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }

    const ctc      = Number(annualCtc) || 0;
    const variable = Number(variablePay) || 0;
    const salary   = computeSalary(ctc, variable);

    const fixedCtc = ctc - variable;

    // Build the template data object (keys match {placeholder} names in template)
    const data: Record<string, string> = {
      // Address block (page 1)
      offerDate:          formatDate(offerDate),
      candidateName,
      relation:           relation || 'D/O',
      guardianName:       guardianName || '',
      addressLine1:       addressLine1 || '',
      addressLine2:       addressLine2.trim() ? addressLine2.trim() : '',
      city:               city || '',
      state:              state || '',
      pincode:            pincode || '',

      // Cover letter body
      designation,
      location:           location || 'Bengaluru',
      annualCtcFormatted: `INR ${fmt(ctc)} (${toWords(ctc)} Only)`,
      fixedCtcNum:        `INR ${fmt(fixedCtc)}`,
      fixedCtcWords:      fixedCtc ? `(${toWords(fixedCtc)})` : '',
      variableFormatted:  variable ? `INR ${fmt(variable)} (${toWords(variable)})` : 'Nil',
      joiningDateLong:    formatDateLong(joining),
      joiningDateShort:   formatDate(joining),

      // Annexure I salary table
      annualCtcNum:        fmt(ctc),
      variableAnnual:      fmt(variable),
      grossAnnual:         fmt(ctc),
      fixedCtcMonthly:     fmt(salary.fixedCtcMonthly),
      fixedCtcAnnual:      fmt(salary.fixedCtcAnnual),

      basicMonthly:        fmt(salary.basicMonthly),
      basicAnnual:         fmt(salary.basicAnnual),
      hraMonthly:          fmt(salary.hraMonthly),
      hraAnnual:           fmt(salary.hraAnnual),
      conveyanceMonthly:   fmt(salary.conveyanceMonthly),
      conveyanceAnnual:    fmt(salary.conveyanceAnnual),
      internetMonthly:     fmt(salary.internetMonthly),
      internetAnnual:      fmt(salary.internetAnnual),
      specialMonthly:      fmt(salary.specialMonthly),
      specialAnnual:       fmt(salary.specialAnnual),
      totalAMonthly:       fmt(salary.totalAMonthly),
      totalAAnnual:        fmt(salary.totalAAnnual),

      pfMonthlyAmt:        fmt(salary.pfMonthlyAmt),
      pfAnnual:            fmt(salary.pfAnnual),

      gratuityMonthly:     fmt(salary.gratuityMonthly),
      gratuityAnnual:      fmt(salary.gratuityAnnual),
      healthMonthly:       fmt(salary.healthMonthly),
      healthInsurance:     fmt(salary.healthInsurance),
      accidentMonthly:     fmt(salary.accidentMonthly),
      accidentAnnual:      fmt(salary.accidentAnnual),
      cafeteriaMonthly:    fmt(salary.cafeteriaMonthly),
      cafeteriaAnnual:     fmt(salary.cafeteriaAnnual),
      totalDMonthly:       fmt(salary.totalDMonthly),
      totalDAnnual:        fmt(salary.totalDAnnual),
      totalCtcMonthly:     fmt(salary.totalCtcMonthly),
      totalCtcAnnual:      fmt(salary.totalCtcAnnual),
    };

    const content = fs.readFileSync(TEMPLATE_PATH);
    const zip = new PizZip(content);
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      delimiters: { start: '{', end: '}' },
    });

    doc.render(data);

    const buf = doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' });

    const filename = `${(candidateName || 'Offer').replace(/\s+/g, '_')}_Offer_Letter_TapMind.docx`;

    res.setHeader('Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buf);
  } catch (err) {
    console.error('Offer letter generation error:', err);
    res.status(500).json({ error: 'Failed to generate offer letter' });
  }
});

export const offerLetterRouter = router;
