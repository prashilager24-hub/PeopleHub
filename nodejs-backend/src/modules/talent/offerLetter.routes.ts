import path from 'path';
import fs from 'fs';
import { Router, Request, Response } from 'express';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';

const router = Router();

const TEMPLATE_PATH = path.join(__dirname, 'templates', 'offer_letter_template.docx');

function fmt(n: number): string {
  return n.toLocaleString('en-IN');
}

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

function ordinalDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  const day = d.getDate()
  const ord = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th'
  const months = ['January','February','March','April','May','June','July','August','September','October','November','December']
  return `${day}${ord} ${months[d.getMonth()]} ${d.getFullYear()}`
}

function fullDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
  return `${days[d.getDay()]}, ${ordinalDate(dateStr)}`
}

router.post('/generate', async (req: Request, res: Response) => {
  try {
    const {
      offerDate, candidateName, relation, guardianName,
      addressLine1, addressLine2, city, state, pincode,
      designation, location, annualCtc, variablePay, joining,
    } = req.body as Record<string, string>

    const ctc = Number(annualCtc) || 0
    const variable = Number(variablePay) || 0
    const fixed = ctc - variable
    const basic = Math.round(fixed * 0.5)
    const hra = Math.round(fixed * 0.25)
    const conveyance = 30000
    const internet = 12000
    const mobile = 12000
    const pfEmployer = Math.min(Math.round(basic * 0.12), 36000)
    const specialAllowance = Math.max(0, fixed - basic - hra - conveyance - internet - mobile - pfEmployer)
    const totalA = basic + hra + conveyance + internet + mobile + specialAllowance
    const totalFixed = totalA + pfEmployer
    const gross = totalFixed + variable
    const gratuity = Math.round((basic / 26) * 15)
    const healthInsurance = 35000
    const accidentInsurance = 1800
    const cafeteria = 39785
    const totalD = gratuity + healthInsurance + accidentInsurance + cafeteria
    const _totalCtc = gross + totalD; void _totalCtc

    const data: Record<string, string> = {
      offerDate: offerDate ? ordinalDate(offerDate) : '',
      candidateName: candidateName || '',
      relation: relation || 'D/O',
      guardianName: guardianName || '',
      addressLine1: addressLine1 || '',
      addressLine2: addressLine2 || '',
      addressCity: city || '',
      statePincode: state && pincode ? `${state} - ${pincode}` : state || pincode || '',
      designation: designation || '',
      location: location || '',
      annualCtcText: ctc ? `INR ${fmt(ctc)} (${toWords(ctc)})` : '',
      fixedCtcText: fixed ? `INR ${fmt(fixed)} (${toWords(fixed)})` : '',
      variablePayText: variable ? `INR ${fmt(variable)} (${toWords(variable)})` : '',
      joiningDate: joining ? fullDate(joining) : '',
      joiningDateShort: joining ? ordinalDate(joining) : '',
      annualCtcNum: fmt(ctc),
      variablePayNum: fmt(variable),
    }

    const content = fs.readFileSync(TEMPLATE_PATH)
    const zip = new PizZip(content)
    const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true })
    doc.render(data)

    const buf = doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' })
    const filename = `${(candidateName || 'Offer').replace(/\s+/g, '_')}_Offer_Letter_TapMind.docx`

    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
    res.send(buf)
  } catch (err: any) {
    console.error('[offerLetter] generate error:', err?.message ?? err)
    res.status(500).json({ success: false, message: 'Failed to generate offer letter.' })
  }
})

export { router as offerLetterRouter }
