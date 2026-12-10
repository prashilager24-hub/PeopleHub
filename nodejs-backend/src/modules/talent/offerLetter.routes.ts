import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import { execSync } from 'child_process';
import { Router, Request, Response } from 'express';
import multer from 'multer';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import { uploadToCDN, cdnConfigured } from './cdn.service';
import * as svc from './jobApplications.service';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

const OFFER_LETTERS_DIR = path.join(__dirname, '..', '..', '..', 'uploads', 'offer-letters');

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

// ── Shared helpers ────────────────────────────────────────────────────────────

function buildLetterData(body: Record<string, string>): Record<string, string> {
  const {
    offerDate = '', candidateName = '', relation = 'D/O', guardianName = '',
    addressLine1 = '', addressLine2 = '', city = '', state = '', pincode = '',
    designation = '', location = 'Bengaluru',
    annualCtc = '0', variablePay = '0', joining = '', probation = '120',
  } = body;

  const ctc = Number(annualCtc) || 0;
  const variable = Number(variablePay) || 0;
  const salary = computeSalary(ctc, variable);
  const fixedCtc = ctc - variable;

  return {
    _rawCtc:            String(ctc),
    _rawVariable:       String(variable),
    offerDate:          formatDate(offerDate),
    candidateName,
    relation,
    guardianName,
    addressLine1,
    addressLine2:       addressLine2.trim(),
    addressFull:        [addressLine1, addressLine2.trim(), city].filter(Boolean).join(' '),
    city,
    state,
    pincode,
    designation,
    location,
    manager: '',
    probation,
    annualCtcFormatted: ctc ? `INR ${fmt(ctc)} (${toWords(ctc)} Only)` : '',
    fixedCtcNum:        fixedCtc ? `INR ${fmt(fixedCtc)}` : '',
    fixedCtcWords:      fixedCtc ? `(${toWords(fixedCtc)})` : '',
    variableFormatted:  variable ? `INR ${fmt(variable)} (${toWords(variable)})` : 'Nil',
    joiningDateLong:    formatDateLong(joining),
    joiningDateShort:   formatDate(joining),
    annualCtcNum:       fmt(ctc),
    variableAnnual:     fmt(variable),
    grossAnnual:        fmt(ctc),
    fixedCtcMonthly:    fmt(salary.fixedCtcMonthly),
    fixedCtcAnnual:     fmt(salary.fixedCtcAnnual),
    basicMonthly:       fmt(salary.basicMonthly),
    basicAnnual:        fmt(salary.basicAnnual),
    hraMonthly:         fmt(salary.hraMonthly),
    hraAnnual:          fmt(salary.hraAnnual),
    conveyanceMonthly:  fmt(salary.conveyanceMonthly),
    conveyanceAnnual:   fmt(salary.conveyanceAnnual),
    internetMonthly:    fmt(salary.internetMonthly),
    internetAnnual:     fmt(salary.internetAnnual),
    specialMonthly:     fmt(salary.specialMonthly),
    specialAnnual:      fmt(salary.specialAnnual),
    totalAMonthly:      fmt(salary.totalAMonthly),
    totalAAnnual:       fmt(salary.totalAAnnual),
    pfMonthlyAmt:       fmt(salary.pfMonthlyAmt),
    pfAnnual:           fmt(salary.pfAnnual),
    gratuityMonthly:    fmt(salary.gratuityMonthly),
    gratuityAnnual:     fmt(salary.gratuityAnnual),
    healthMonthly:      fmt(salary.healthMonthly),
    healthInsurance:    fmt(salary.healthInsurance),
    accidentMonthly:    fmt(salary.accidentMonthly),
    accidentAnnual:     fmt(salary.accidentAnnual),
    cafeteriaMonthly:   fmt(salary.cafeteriaMonthly),
    cafeteriaAnnual:    fmt(salary.cafeteriaAnnual),
    totalDMonthly:      fmt(salary.totalDMonthly),
    totalDAnnual:       fmt(salary.totalDAnnual),
    totalCtcMonthly:    fmt(salary.totalCtcMonthly),
    totalCtcAnnual:     fmt(salary.totalCtcAnnual),
  };
}

function renderTemplate(data: Record<string, string>): Buffer {
  // Strip meta-only keys (prefixed _) that are not template placeholders
  const tplData = Object.fromEntries(Object.entries(data).filter(([k]) => !k.startsWith('_')));
  const content = fs.readFileSync(TEMPLATE_PATH);
  const zip = new PizZip(content);
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: '{', end: '}' },
  });
  doc.render(tplData);
  return doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

// ── Routes ────────────────────────────────────────────────────────────────────

router.post('/generate', async (req: Request, res: Response): Promise<void> => {
  try {
    const { candidateName, designation, annualCtc, joining, applicationId } =
      req.body as Record<string, string>;

    if (!candidateName || !designation || !annualCtc || !joining) {
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }

    const ctc = Number(annualCtc);
    if (!isFinite(ctc) || ctc < 1) {
      res.status(400).json({ error: 'annualCtc must be a positive number' });
      return;
    }

    const variable = Number(req.body.variablePay) || 0;
    if (variable > ctc) {
      res.status(400).json({ error: 'variablePay cannot exceed annualCtc' });
      return;
    }

    const data = buildLetterData(req.body as Record<string, string>);
    const buf  = renderTemplate(data);

    const filename = `${(candidateName || 'Offer').replace(/\s+/g, '_')}_Offer_Letter_TapMind.docx`;

    // Store the generated offer letter and link it to the application
    let storedPath: string | null = null;
    if (applicationId) {
      try {
        let usedCdn = false;
        if (cdnConfigured()) {
          try {
            const { cdnUrl } = await uploadToCDN(buf, filename, 'offer-letters',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
            storedPath = cdnUrl;
            usedCdn = true;
          } catch (cdnErr) {
            console.warn('[offer-letter] CDN failed, falling back to local storage:', (cdnErr as Error).message);
          }
        }
        if (!usedCdn) {
          if (!fs.existsSync(OFFER_LETTERS_DIR)) fs.mkdirSync(OFFER_LETTERS_DIR, { recursive: true });
          const localName = `offer-${crypto.randomBytes(16).toString('hex')}.docx`;
          fs.writeFileSync(path.join(OFFER_LETTERS_DIR, localName), buf);
          storedPath = `/uploads/offer-letters/${localName}`;
        }
        if (storedPath) await svc.updateApplication(Number(applicationId), {
          offerLetterPath: storedPath,
          offerLetterData: JSON.stringify(data),
        });
      } catch (uploadErr) {
        console.error('[offer-letter] Storage failed (letter still sent to client):', (uploadErr as Error).message);
      }
    }

    res.setHeader('Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    if (storedPath) res.setHeader('X-Offer-Letter-Path', storedPath);
    res.send(buf);
  } catch (err) {
    console.error('Offer letter generation error:', err);
    res.status(500).json({ error: 'Failed to generate offer letter' });
  }
});

router.post('/generate-pdf', async (req: Request, res: Response): Promise<void> => {
  try {
    const { candidateName, designation, annualCtc, joining, applicationId } =
      req.body as Record<string, string>;

    if (!candidateName || !designation || !annualCtc || !joining) {
      res.status(400).json({ error: 'Missing required fields' }); return;
    }
    const ctc = Number(annualCtc);
    if (!isFinite(ctc) || ctc < 1) {
      res.status(400).json({ error: 'annualCtc must be a positive number' }); return;
    }
    const variable = Number(req.body.variablePay) || 0;
    if (variable > ctc) {
      res.status(400).json({ error: 'variablePay cannot exceed annualCtc' }); return;
    }

    const data = buildLetterData(req.body as Record<string, string>);
    const docxBuf = renderTemplate(data);

    const uid = crypto.randomBytes(8).toString('hex');
    const tmpDocx = path.join(os.tmpdir(), `offer_${uid}.docx`);
    const tmpPdf  = path.join(os.tmpdir(), `offer_${uid}.pdf`);
    const tmpPs   = path.join(os.tmpdir(), `offer_${uid}.ps1`);

    fs.writeFileSync(tmpDocx, docxBuf);

    // Use Word COM via PowerShell to convert DOCX → PDF
    const psScript = [
      `$w = New-Object -ComObject Word.Application`,
      `$w.Visible = $false`,
      `try {`,
      `  $d = $w.Documents.Open(${JSON.stringify(tmpDocx)})`,
      `  $d.SaveAs2(${JSON.stringify(tmpPdf)}, 17)`,
      `  $d.Close($false)`,
      `} finally {`,
      `  $w.Quit()`,
      `  [System.Runtime.InteropServices.Marshal]::ReleaseComObject($w) | Out-Null`,
      `}`,
    ].join('\r\n');

    fs.writeFileSync(tmpPs, psScript, 'utf8');

    try {
      execSync(`powershell -ExecutionPolicy Bypass -NonInteractive -File "${tmpPs}"`, {
        timeout: 60000,
        stdio: 'pipe',
      });
    } catch (convErr) {
      console.error('[offer-pdf] Word conversion failed:', (convErr as Error).message);
      res.status(500).json({ error: 'PDF conversion failed. Ensure Microsoft Word is installed.' });
      return;
    } finally {
      if (fs.existsSync(tmpPs)) fs.unlinkSync(tmpPs);
      if (fs.existsSync(tmpDocx)) fs.unlinkSync(tmpDocx);
    }

    if (!fs.existsSync(tmpPdf)) {
      res.status(500).json({ error: 'PDF was not created.' }); return;
    }

    const pdfBuf = fs.readFileSync(tmpPdf);
    fs.unlinkSync(tmpPdf);

    const filename = `${(candidateName || 'Offer').replace(/\s+/g, '_')}_Offer_Letter_TapMind.pdf`;

    // Optionally store and link to applicant record
    if (applicationId) {
      try {
        let storedPath: string | null = null;
        if (cdnConfigured()) {
          try {
            const { cdnUrl } = await uploadToCDN(pdfBuf, filename, 'offer-letters', 'application/pdf');
            storedPath = cdnUrl;
          } catch { /* fall through */ }
        }
        if (!storedPath) {
          if (!fs.existsSync(OFFER_LETTERS_DIR)) fs.mkdirSync(OFFER_LETTERS_DIR, { recursive: true });
          const localName = `offer-${crypto.randomBytes(16).toString('hex')}.pdf`;
          fs.writeFileSync(path.join(OFFER_LETTERS_DIR, localName), pdfBuf);
          storedPath = `/uploads/offer-letters/${localName}`;
        }
        await svc.updateApplication(Number(applicationId), {
          offerLetterPath: storedPath,
          offerLetterData: JSON.stringify(data),
        });
        res.setHeader('X-Offer-Letter-Path', storedPath);
      } catch (uploadErr) {
        console.error('[offer-pdf] Storage failed:', (uploadErr as Error).message);
      }
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(pdfBuf);
  } catch (err) {
    console.error('Offer PDF generation error:', err);
    res.status(500).json({ error: 'Failed to generate PDF' });
  }
});

// ── Template management ───────────────────────────────────────────────────────

router.get('/template-preview', (_req: Request, res: Response): void => {
  if (!fs.existsSync(TEMPLATE_PATH)) {
    res.status(404).json({ error: 'Template file not found' }); return;
  }
  const buf = fs.readFileSync(TEMPLATE_PATH);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  res.setHeader('Content-Disposition', 'inline; filename="offer_letter_template.docx"');
  res.send(buf);
});

router.post('/template', (req: Request, res: Response): void => {
  upload.single('file')(req, res, async (multerErr) => {
    if (multerErr) { res.status(400).json({ error: (multerErr as Error).message }); return; }
    if (!req.file) { res.status(400).json({ error: 'No file uploaded' }); return; }
    const ext = path.extname(req.file.originalname).toLowerCase();
    if (ext !== '.docx') { res.status(400).json({ error: 'Only DOCX files are accepted' }); return; }
    // Keep a backup of the previous template
    if (fs.existsSync(TEMPLATE_PATH)) {
      fs.copyFileSync(TEMPLATE_PATH, TEMPLATE_PATH + '.bak');
    }
    fs.writeFileSync(TEMPLATE_PATH, req.file.buffer);
    res.json({ success: true });
  });
});

export const offerLetterRouter = router;
