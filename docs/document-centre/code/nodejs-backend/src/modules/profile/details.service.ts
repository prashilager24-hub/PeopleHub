/**
 * My Profile → the Employee Master Information Sheet (personal, address, family, accounts and statutory, education,
 * previous companies, nominees) and the person's mandatory documents from Document Centre.
 *
 * Stored on HrmsEmployee (one row per person, shared with Onboarding and the birthday feed). The employee edits their own
 * sheet, section by section; HR (Onboarding → update) and Access Management admins can edit anyone's. Company details
 * (employee id, designation, department, manager) come from Users and are not edited here.
 */
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';
import { can } from '../access/access.service';
import { notify } from '../hrms/hrms.common';

type Row = mysql.RowDataPacket;

/** HR (Onboarding → update) and Access Management admins: may edit anyone's sheet and open / lock editing for employees */
export async function isEditor(me: number) {
  return (await can(me, 'hub_hrms_onboarding', 'update')) || (await can(me, 'accessmgmt', 'update'));
}

/** Is editing open for this person (HR turned it on)? */
async function editOpen(id: number) {
  const [[r]] = await pool.query<Row[]>('SELECT ProfileEditOpen FROM HrmsEmployee WHERE UserID = ?', [id]);
  return !!r?.['ProfileEditOpen'];
}

/** May `me` change `id`'s sheet: HR / Access Management admins always; the employee only while HR has opened editing */
export async function canEdit(me: number, id: number) {
  if (await isEditor(me)) return true;
  return me === id && (await editOpen(id));
}

/** Who may do what on this sheet, for the screen */
export async function access(me: number, id: number) {
  const editor = await isEditor(me);
  const open = await editOpen(id);
  return { canEdit: editor || (me === id && open), editOpen: open, canManageEdit: editor && me !== id };
}

/** HR opens (or locks) editing of `id`'s sheet; the employee is told */
export async function setEditOpen(me: number, id: number, open: boolean) {
  if (!(await isEditor(me))) throw AppError.forbidden('Only HR can open or lock profile editing.');
  if (me === id) throw AppError.badRequest('You can always edit your own profile.');
  await pool.query('INSERT IGNORE INTO HrmsEmployee (UserID) VALUES (?)', [id]);
  await pool.execute('UPDATE HrmsEmployee SET ProfileEditOpen = ?, ProfileEditOpenedBy = ?, ProfileEditOpenedAt = NOW() WHERE UserID = ?', [open ? 1 : 0, me, id]);
  await notify([id], open ? 'You can now edit your profile' : 'Profile editing is closed',
    open ? 'The HR Team opened your profile for editing. Update your details and let HR know when you are done.' : 'The HR Team locked your profile. You can still view it and change your photo.',
    '/profile', me, open ? 'info' : 'success');
  return { editOpen: open };
}

const ymd = (d: unknown) => {
  if (!d) return '';
  if (d instanceof Date) return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return String(d).slice(0, 10);
};
const json = <T>(s: unknown, empty: T): T => { try { return s ? (JSON.parse(String(s)) as T) : empty; } catch { return empty; } };
const str = (v: unknown) => (v == null ? '' : String(v));

export interface Place { name: string; line: string; city: string; state: string; country: string; pincode: string }
export interface Study { from: string; to: string; institute: string; area: string }
export interface Company { company: string; joined: string; relieved: string }
export interface Nominee { relation: string; name: string; dob: string; percent: string }
const NO_PLACE: Place = { name: '', line: '', city: '', state: '', country: 'India', pincode: '' };
const NO_STUDY: Study = { from: '', to: '', institute: '', area: '' };

export async function getDetails(userId: number) {
  const [[u]] = await pool.query<Row[]>('SELECT UserID, DateOfJoining FROM Users WHERE UserID = ?', [userId]);
  if (!u) throw AppError.notFound('User not found');
  const [[e]] = await pool.query<Row[]>('SELECT * FROM HrmsEmployee WHERE UserID = ?', [userId]);
  const r = e ?? ({} as Row);
  const edu = json<{ ug?: Study; pg?: Study }>(r['Education'], {});
  const adr = json<{ present?: Place; permanent?: Place & { sameAsPresent?: boolean } }>(r['Addresses'], {});
  return {
    basic: { gender: str(r['Gender']), mobile: str(r['Phone']), personalEmail: str(r['PersonalEmail']) },
    personal: {
      dob: ymd(r['DateOfBirth']), birthday: ymd(r['Birthday']), bloodGroup: str(r['BloodGroup']), fatherName: str(r['FatherName']),
      maritalStatus: str(r['MaritalStatus']), spouseName: str(r['SpouseName']), marriageDate: ymd(r['MarriageDate']),
      nationality: str(r['Nationality']), residentialStatus: str(r['ResidentialStatus']), countryOfOrigin: str(r['CountryOfOrigin']),
      religion: str(r['Religion']), physicallyChallenged: r['PhysicallyChallenged'] == null ? '' : r['PhysicallyChallenged'] ? 'Yes' : 'No',
      height: str(r['HeightCm']), weight: str(r['WeightKg']),
    },
    identity: { aadhaar: str(r['AadhaarNumber']), pan: str(r['PanNumber']) },
    bank: { name: str(r['BankName']), ifsc: str(r['BankIfsc']), account: str(r['BankAccount']) },
    pf: { uan: str(r['UanNumber']), pfNumber: str(r['PfNumber']) },
    education: { ug: { ...NO_STUDY, ...edu.ug }, pg: { ...NO_STUDY, ...edu.pg } },
    address: { present: { ...NO_PLACE, ...adr.present }, permanent: { ...NO_PLACE, sameAsPresent: false, ...adr.permanent } },
    emergency: { name: str(r['EmergencyName']), relationship: str(r['EmergencyRelation']), mobile: str(r['EmergencyPhone']) },
    previous: json<Company[]>(r['PreviousCompanies'], []),
    nominees: json<Nominee[]>(r['Nominees'], []),
    job: { joinedOn: ymd(u['DateOfJoining']), employmentType: str(r['EmploymentType']), workLocation: str(r['WorkLocation']) },
    updatedAt: r['ProfileUpdatedAt'] ? new Date(r['ProfileUpdatedAt']).toISOString() : null,
  };
}

// ── checks (the screen checks the same; the server is the last word) ──
const bad = (m: string) => { throw AppError.badRequest(m); };
const clean = (v: unknown, max = 200) => { const s = String(v ?? '').trim(); if (s.length > max) bad(`Keep it under ${max} characters.`); return s; };
const opt = <T extends string>(v: unknown, list: readonly T[], label: string) => { const s = clean(v, 40); if (s && !list.includes(s as T)) bad(`Choose a valid ${label}.`); return s; };
const date = (v: unknown, label: string, past = false) => {
  const s = clean(v, 10); if (!s) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(+new Date(s))) bad(`${label}: enter a valid date.`);
  if (past && s > new Date().toISOString().slice(0, 10)) bad(`${label} cannot be in the future.`);
  return s;
};
const year = (v: unknown, label: string) => { const s = clean(v, 4); if (s && (!/^\d{4}$/.test(s) || +s < 1950 || +s > new Date().getFullYear() + 6)) bad(`${label}: enter a 4-digit year.`); return s; };
const re = (v: unknown, rx: RegExp, msg: string, upper = false) => { let s = clean(v, 40).replace(/\s+/g, ''); if (upper) s = s.toUpperCase(); if (s && !rx.test(s)) bad(msg); return s; };
const mobile = (v: unknown, label = 'Mobile number') => re(v, /^[6-9]\d{9}$/, `${label}: enter a 10-digit Indian mobile number.`);
const email = (v: unknown) => { const s = clean(v, 200); if (s && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) bad('Personal email: enter a valid email address.'); return s; };
const nz = (s: string) => (s === '' ? null : s);

export const GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say'] as const;
export const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export const MARITAL = ['Single', 'Married', 'Divorced', 'Widowed'] as const;
export const RESIDENTIAL = ['Resident', 'Non-resident'] as const;
export const RELATIONS = ['Father', 'Mother', 'Spouse', 'Son', 'Daughter', 'Brother', 'Sister', 'Other'] as const;

function place(p: Record<string, unknown> | undefined, label: string): Place {
  const x = {
    name: clean(p?.['name'], 120), line: clean(p?.['line'], 400), city: clean(p?.['city'], 80), state: clean(p?.['state'], 80),
    country: clean(p?.['country'], 60), pincode: re(p?.['pincode'], /^\d{6}$/, `${label} pincode: enter 6 digits.`),
  };
  return x;
}
function study(s: Record<string, unknown> | undefined, label: string): Study {
  const x = { from: year(s?.['from'], `${label} from`), to: year(s?.['to'], `${label} to`), institute: clean(s?.['institute'], 200), area: clean(s?.['area'], 120) };
  if (x.from && x.to && +x.to < +x.from) bad(`${label}: "To" must be the same year or after "From".`);
  return x;
}

/** Saves one section of the sheet; returns the whole sheet again */
export async function saveSection(userId: number, section: string, body: Record<string, any>, actor: number) {
  await pool.query('INSERT IGNORE INTO HrmsEmployee (UserID) VALUES (?)', [userId]);
  const sets: string[] = []; const vals: unknown[] = [];
  const set = (col: string, v: unknown) => { sets.push(`${col} = ?`); vals.push(v); };

  switch (section) {
    case 'basic': {
      set('Gender', nz(opt(body['gender'], GENDERS, 'gender')));
      set('Phone', nz(mobile(body['mobile'])));
      set('PersonalEmail', nz(email(body['personalEmail'])));
      break;
    }
    case 'personal': {
      const married = opt(body['maritalStatus'], MARITAL, 'marital status');
      const dob = date(body['dob'], 'Date of birth', true);
      if (dob && dob > new Date(Date.now() - 16 * 365.25 * 864e5).toISOString().slice(0, 10)) bad('Date of birth: check the year (at least 16 years ago).');
      const marriageDate = married === 'Married' ? date(body['marriageDate'], 'Marriage date', true) : '';
      if (marriageDate && dob && marriageDate < dob) bad('Marriage date must be after the date of birth.');
      const h = re(body['height'], /^\d{2,3}(\.\d)?$/, 'Height: enter centimetres, e.g. 170.');
      const w = re(body['weight'], /^\d{2,3}(\.\d)?$/, 'Weight: enter kilograms, e.g. 65.');
      const pc = clean(body['physicallyChallenged'], 3);
      set('DateOfBirth', nz(dob)); set('Birthday', nz(date(body['birthday'], 'Birthday')));
      set('BloodGroup', nz(opt(body['bloodGroup'], BLOOD, 'blood group'))); set('FatherName', nz(clean(body['fatherName'], 120)));
      set('MaritalStatus', nz(married)); set('SpouseName', nz(married === 'Married' ? clean(body['spouseName'], 120) : '')); set('MarriageDate', nz(marriageDate));
      set('Nationality', nz(clean(body['nationality'], 60))); set('ResidentialStatus', nz(opt(body['residentialStatus'], RESIDENTIAL, 'residential status')));
      set('CountryOfOrigin', nz(clean(body['countryOfOrigin'], 60))); set('Religion', nz(clean(body['religion'], 60)));
      set('PhysicallyChallenged', pc === 'Yes' ? 1 : pc === 'No' ? 0 : null); set('HeightCm', nz(h)); set('WeightKg', nz(w));
      break;
    }
    case 'identity': {
      set('AadhaarNumber', nz(re(body['aadhaar'], /^[2-9]\d{11}$/, 'Aadhaar number: enter the 12 digits (it does not start with 0 or 1).')));
      set('PanNumber', nz(re(body['pan'], /^[A-Z]{5}\d{4}[A-Z]$/, 'PAN: enter 10 characters like ABCDE1234F.', true)));
      break;
    }
    case 'bank': {
      const name = clean(body['name'], 120), ifsc = re(body['ifsc'], /^[A-Z]{4}0[A-Z0-9]{6}$/, 'IFSC: enter 11 characters like HDFC0001234.', true);
      const account = re(body['account'], /^\d{9,18}$/, 'Account number: enter 9 to 18 digits.');
      set('BankName', nz(name)); set('BankIfsc', nz(ifsc)); set('BankAccount', nz(account));
      break;
    }
    case 'pf': {
      set('UanNumber', nz(re(body['uan'], /^\d{12}$/, 'UAN: enter the 12 digits.')));
      set('PfNumber', nz(re(body['pfNumber'], /^[A-Z0-9/]{5,30}$/, 'PF number: letters, digits and / only, e.g. KN/BNG/1234567/000/0001234.', true)));
      break;
    }
    case 'education': {
      set('Education', JSON.stringify({ ug: study(body['ug'], 'UG'), pg: study(body['pg'], 'PG') }));
      break;
    }
    case 'address': {
      const present = place(body['present'], 'Present address');
      const same = !!body['permanent']?.['sameAsPresent'];
      const permanent = same ? { ...present, sameAsPresent: true } : { ...place(body['permanent'], 'Permanent address'), sameAsPresent: false };
      set('Addresses', JSON.stringify({ present, permanent }));
      set('Address', nz([present.line, present.city, present.state, present.pincode].filter(Boolean).join(', ').slice(0, 500)));
      break;
    }
    case 'emergency': {
      set('EmergencyName', nz(clean(body['name'], 120))); set('EmergencyRelation', nz(opt(body['relationship'], RELATIONS, 'relationship')));
      set('EmergencyPhone', nz(mobile(body['mobile'], 'Emergency mobile number')));
      break;
    }
    case 'previous': {
      const list = Array.isArray(body['list']) ? body['list'] : [];
      if (list.length > 15) bad('Add at most 15 previous companies.');
      const out = list.map((c: Record<string, unknown>, i: number) => {
        const x = { company: clean(c['company'], 200), joined: date(c['joined'], `Company ${i + 1} joining date`, true), relieved: date(c['relieved'], `Company ${i + 1} relieving date`, true) };
        if (!x.company) bad(`Company ${i + 1}: enter the company name.`);
        if (x.joined && x.relieved && x.relieved < x.joined) bad(`Company ${i + 1}: the relieving date must be after the joining date.`);
        return x;
      });
      set('PreviousCompanies', JSON.stringify(out));
      break;
    }
    case 'nominees': {
      const list = Array.isArray(body['list']) ? body['list'] : [];
      if (list.length > 10) bad('Add at most 10 nominees.');
      const out = list.map((n: Record<string, unknown>, i: number) => {
        const x = { relation: opt(n['relation'], RELATIONS, 'relation'), name: clean(n['name'], 120), dob: date(n['dob'], `Nominee ${i + 1} date of birth`, true), percent: clean(n['percent'], 6) };
        if (!x.name) bad(`Nominee ${i + 1}: enter the name.`);
        if (x.percent && (!/^\d{1,3}(\.\d{1,2})?$/.test(x.percent) || +x.percent <= 0 || +x.percent > 100)) bad(`Nominee ${i + 1}: the share must be between 1 and 100%.`);
        return x;
      });
      const total = out.reduce((s: number, n: Nominee) => s + (+n.percent || 0), 0);
      if (out.some((n: Nominee) => n.percent) && Math.abs(total - 100) > 0.01) bad(`Nominee shares must add up to 100% (now ${total}%).`);
      set('Nominees', JSON.stringify(out));
      break;
    }
    default: bad('Unknown section');
  }
  set('ProfileUpdatedAt', new Date()); set('ProfileUpdatedBy', actor);
  await pool.query(`UPDATE HrmsEmployee SET ${sets.join(', ')} WHERE UserID = ?`, [...vals, userId]);
  return getDetails(userId);
}

/** The mandatory documents of the sheet, in order, with the Document Centre category that holds each */
const MANDATORY = [
  { code: 'AADHAAR', name: 'Aadhaar Card' }, { code: 'PAN', name: 'PAN Card' }, { code: 'MARKS_10', name: '10th Marksheet' },
  { code: 'MARKS_12', name: '12th Marksheet' }, { code: 'MARKS_UG', name: 'UG Marksheet' }, { code: 'MARKS_PG', name: 'PG Marksheet' },
  { code: 'PREV_OFFER', name: 'Previous Company Offer Letter' }, { code: 'RELIEVING', name: 'Previous Company Relieving Letter' },
];

/**
 * Documents for the profile: each mandatory document with where it stands (verified with its file, waiting for HR,
 * sent back, requested, or not uploaded), and every other verified document of this person.
 */
export async function getDocuments(userId: number) {
  const [docs] = await pool.query<Row[]>(
    `SELECT d.DocumentID, d.Category, d.Title, d.Status, d.Remarks, d.FileID, d.UploadedAt, d.VerifiedAt, f.FileName, f.SizeBytes, c.Description AS CategoryLabel
     FROM HrmsDocument d JOIN HrmsFile f ON f.FileID = d.FileID LEFT JOIN HrmsDocCategory c ON c.Code = d.Category
     WHERE d.Scope = 'EMPLOYEE' AND d.UserID = ? AND d.IsDeleted = 0 AND d.IsPublished = 1 ORDER BY d.UploadedAt DESC, d.DocumentID DESC`, [userId]);
  const [reqs] = await pool.query<Row[]>("SELECT Category, DueDate FROM HrmsDocRequest WHERE UserID = ? AND Status = 'OPEN'", [userId]);
  const open = new Map(reqs.map((r) => [String(r['Category']), ymd(r['DueDate'])]));
  const file = (d: Row) => ({ id: Number(d['FileID']), name: String(d['FileName']), size: Number(d['SizeBytes']) });
  const when = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

  const mandatory = MANDATORY.map((m) => {
    const mine = docs.filter((d) => d['Category'] === m.code);
    const ok = mine.find((d) => d['Status'] === 'VERIFIED');
    const last = mine[0];
    if (ok) return { ...m, status: 'VERIFIED', file: file(ok), at: when(ok['VerifiedAt'] ?? ok['UploadedAt']), remarks: null };
    if (last?.['Status'] === 'SUBMITTED') return { ...m, status: 'SUBMITTED', file: null, at: when(last['UploadedAt']), remarks: null };
    if (open.has(m.code)) return { ...m, status: 'REQUESTED', file: null, at: open.get(m.code) || null, remarks: last?.['Status'] === 'REJECTED' ? str(last['Remarks']) || null : null };
    if (last?.['Status'] === 'REJECTED') return { ...m, status: 'REJECTED', file: null, at: when(last['UploadedAt']), remarks: str(last['Remarks']) || null };
    return { ...m, status: 'MISSING', file: null, at: null, remarks: null };
  });
  const codes = new Set(MANDATORY.map((m) => m.code));
  // a document the employee sent a signed copy for is final only once HR approved that copy; until then it stays out
  const ids = docs.map((d) => d['DocumentID']);
  const [replies] = ids.length ? await pool.query<Row[]>(
    'SELECT r.DocumentID, r.Status, r.VerifiedAt, f.FileID, f.FileName, f.SizeBytes FROM HrmsDocumentReply r JOIN HrmsFile f ON f.FileID = r.FileID WHERE r.DocumentID IN (?)', [ids]) : [[] as Row[]];
  const replyOf = new Map(replies.map((r) => [Number(r['DocumentID']), r]));
  const others = docs.filter((d) => d['Status'] === 'VERIFIED' && !codes.has(String(d['Category'])) && (replyOf.get(Number(d['DocumentID']))?.['Status'] ?? 'VERIFIED') === 'VERIFIED')
    .map((d) => {
      const r = replyOf.get(Number(d['DocumentID']));
      return { id: Number(d['DocumentID']), title: String(d['Title']), category: str(d['CategoryLabel']) || String(d['Category']), file: file(d), at: when(r?.['VerifiedAt'] ?? d['VerifiedAt'] ?? d['UploadedAt']), signed: r ? file(r) : null };
    });
  return { mandatory, others };
}
