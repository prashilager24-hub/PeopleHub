/**
 * Reads an EPA (Employee Performance Assessment) Excel file. Each quarter is its own tab named like Q4-OND-2025 or
 * Q1-JFM-2026 (the EPA year runs Oct–Sep); other tabs ("Example for 1 quarter" …) are ignored.
 *
 * Sheet layout (columns A–L): A Section / Sub-section · B Category · C KRA · D Milestones · E Weightage · F Progress ·
 * G Self rating · H Self comments · I Assessor 1 rating · J A1 comments · K Assessor 2 rating · L A2 comments.
 *   Section 1: Core Responsibilities (E = 90%)
 *     Sub-Section: Individual Deliverables (E = 100%, or 80% for team leads) → KRA rows (C + E), milestone rows (D)
 *     Sub-Section: Team Outcomes (E = 0%, or 20% for team leads) → 4 rows (B outcome, C "KRA n", D what the team delivered)
 *   Section 2: Organizational Contributions (E = 10%) → 6 question rows (B name, C question)
 *   Final Rating = Section 1 % × Core + Section 2 % × Section 2. Ratings are 0–10.
 * Scores: the file's own calculated value when it has one (what the person saw in their sheet), else calculated here.
 */
import ExcelJS from 'exceljs';

export type Who = 'self' | 'a1' | 'a2';
export const WHO: Who[] = ['self', 'a1', 'a2'];
type Trio = Record<Who, number | null>;
type Notes = Record<Who, string>;

export interface Milestone { title: string; detail: string }
export interface Kra { category: string; title: string; weight: number; progress: number | null; ratings: Trio; comments: Notes; milestones: Milestone[] }
export interface TeamOutcome { name: string; label: string; delivered: string; weight: number | null; ratings: Trio }
export interface OrgQuestion { name: string; question: string; weight: number | null; progress: number | null; ratings: Trio; comments: Notes }
export interface QuarterData {
  weights: { section1: number; individual: number; team: number; section2: number };
  kras: Kra[]; team: TeamOutcome[]; teamComments: Notes; org: OrgQuestion[];
  scores: { individual: Trio; team: Trio; core: Trio; section2: Trio; final: Trio };
}
export interface ParsedQuarter {
  sheet: string; key: string; label: string; months: string; cycle: string;
  template: 'INDIVIDUAL' | 'TEAM'; individualPct: number; teamPct: number;
  final: Trio; kraCount: number; warnings: string[]; errors: string[]; data: QuarterData | null;
}
export interface ParsedFile { quarters: ParsedQuarter[]; ignored: string[] }

const QUARTERS: Record<string, { q: number; months: string }> = {
  JFM: { q: 1, months: 'Jan, Feb, Mar' }, AMJ: { q: 2, months: 'Apr, May, Jun' }, JAS: { q: 3, months: 'Jul, Aug, Sep' }, OND: { q: 4, months: 'Oct, Nov, Dec' },
};
const TAB = /^\s*Q\s*([1-4])\s*[-_ ]\s*(JFM|AMJ|JAS|OND)\s*[-_ ]\s*(\d{4})\s*$/i;

const empty = (): Trio => ({ self: null, a1: null, a2: null });
const noNotes = (): Notes => ({ self: '', a1: '', a2: '' });
const round2 = (n: number) => Math.round(n * 100) / 100;

/** The plain value of a cell: formula result, rich text joined, hyperlink text */
function val(cell: ExcelJS.Cell | undefined): unknown {
  const v = cell?.value as unknown;
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('result' in o) return o['result'] ?? null;
    if ('formula' in o || 'sharedFormula' in o) return null;
    if (Array.isArray(o['richText'])) return (o['richText'] as { text: string }[]).map((t) => t.text).join('');
    if ('text' in o) return o['text'];
    if ('error' in o) return null;
  }
  return v;
}
const text = (c: ExcelJS.Cell | undefined) => { const v = val(c); return v == null ? '' : String(v).replace(/\r\n/g, '\n').trim(); };
const num = (c: ExcelJS.Cell | undefined): number | null => {
  const v = val(c);
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace('%', '').trim());
  return Number.isFinite(n) ? n : null;
};
/** A weight / progress as a fraction: 20 or "20%" → 0.2, 0.2 → 0.2 */
const frac = (c: ExcelJS.Cell | undefined) => { const n = num(c); return n == null ? null : n > 1.5 ? n / 100 : n; };
/** A 0–10 rating */
const rating = (c: ExcelJS.Cell | undefined) => { const n = num(c); return n == null || n < 0 || n > 10 ? null : n; };

const COL = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, I: 9, J: 10, K: 11, L: 12 };
const NOTE: Record<Who, number> = { self: COL.H, a1: COL.J, a2: COL.L };

const sumProduct = (rows: { weight: number | null; ratings: Trio }[], who: Who, averageWhenNoWeights: boolean) => {
  const rated = rows.filter((r) => r.ratings[who] != null);
  if (!rated.length) return null;
  const weighted = rated.filter((r) => (r.weight ?? 0) > 0);
  if (!weighted.length) return averageWhenNoWeights ? rated.reduce((s, r) => s + r.ratings[who]!, 0) / rated.length : null;
  return weighted.reduce((s, r) => s + (r.weight ?? 0) * r.ratings[who]!, 0);
};

function parseSheet(ws: ExcelJS.Worksheet, sheet: string, key: string, label: string, months: string, cycle: string): ParsedQuarter {
  const warnings: string[] = [], errors: string[] = [];
  const out: ParsedQuarter = { sheet, key, label, months, cycle, template: 'INDIVIDUAL', individualPct: 100, teamPct: 0, final: empty(), kraCount: 0, warnings, errors, data: null };
  const cell = (r: number, c: number) => ws.getRow(r).getCell(c);
  const cached = (r: number): Trio => ({ self: rating(cell(r, COL.G)), a1: rating(cell(r, COL.I)), a2: rating(cell(r, COL.K)) });

  // find the section rows by their names in column A
  const last = Math.min(ws.rowCount, 400);
  const find = (re: RegExp, from = 1) => { for (let r = from; r <= last; r++) if (re.test(text(cell(r, COL.A)))) return r; return -1; };
  const s1 = find(/^section\s*1\b/i), ind = find(/^sub-?\s*section\s*:?\s*individual/i), team = find(/^sub-?\s*section\s*:?\s*team/i);
  const s2 = find(/^section\s*2\b/i), fin = find(/^final\s*rating/i);
  if (ind < 0 || s2 < 0) { errors.push('This tab does not look like the EPA template (no "Individual Deliverables" or "Section 2" row).'); return out; }

  const weights = {
    section1: s1 > 0 ? frac(cell(s1, COL.E)) ?? 0.9 : 0.9,
    individual: frac(cell(ind, COL.E)) ?? 1,
    team: team > 0 ? frac(cell(team, COL.E)) ?? 0 : 0,
    section2: frac(cell(s2, COL.E)) ?? 0.1,
  };

  // Section 1 → KRAs and their milestones; comments may sit on the KRA row or any of its milestone rows
  const kras: Kra[] = [];
  const kraEnd = team > 0 ? team : s2;
  for (let r = ind + 1; r < kraEnd; r++) {
    const title = text(cell(r, COL.C)), weight = frac(cell(r, COL.E)), milestone = text(cell(r, COL.D));
    if (title && weight != null) {
      kras.push({
        category: text(cell(r, COL.B)), title, weight, progress: frac(cell(r, COL.F)),
        ratings: { self: rating(cell(r, COL.G)), a1: rating(cell(r, COL.I)), a2: rating(cell(r, COL.K)) }, comments: noNotes(), milestones: [],
      });
    }
    const k = kras[kras.length - 1];
    if (!k) continue;
    if (milestone) { const [first, ...rest] = milestone.split('\n'); k.milestones.push({ title: (first ?? '').trim(), detail: rest.join('\n').trim() }); }
    for (const w of WHO) { const n = text(cell(r, NOTE[w])); if (n && !k.comments[w].includes(n)) k.comments[w] = k.comments[w] ? `${k.comments[w]}\n\n${n}` : n; }
  }

  // Team Outcomes (team leads): 4 fixed outcomes; one comment merged across the rows
  const outcomes: TeamOutcome[] = [];
  const teamComments = noNotes();
  if (team > 0) {
    for (let r = team + 1; r < s2; r++) {
      const name = text(cell(r, COL.B));
      if (!name) continue;
      outcomes.push({ name, label: text(cell(r, COL.C)), delivered: text(cell(r, COL.D)), weight: frac(cell(r, COL.E)), ratings: { self: rating(cell(r, COL.G)), a1: rating(cell(r, COL.I)), a2: rating(cell(r, COL.K)) } });
      for (const w of WHO) { const n = text(cell(r, NOTE[w])); if (n && !teamComments[w].includes(n)) teamComments[w] = teamComments[w] ? `${teamComments[w]}\n\n${n}` : n; }
    }
  }

  // Section 2 → organisational questions
  const org: OrgQuestion[] = [];
  for (let r = s2 + 1; r < (fin > 0 ? fin : last + 1); r++) {
    const name = text(cell(r, COL.B));
    if (!name) continue;
    const comments = noNotes();
    for (const w of WHO) comments[w] = text(cell(r, NOTE[w]));
    org.push({ name, question: text(cell(r, COL.C)), weight: frac(cell(r, COL.E)), progress: frac(cell(r, COL.F)), ratings: { self: rating(cell(r, COL.G)), a1: rating(cell(r, COL.I)), a2: rating(cell(r, COL.K)) }, comments });
  }

  if (!kras.length) { errors.push('No KRAs found in Section 1: this quarter looks empty.'); return out; }

  // scores: calculated here; the file's own value wins when it has one
  const calc = { individual: empty(), team: empty(), core: empty(), section2: empty(), final: empty() };
  for (const w of WHO) {
    const i = sumProduct(kras, w, false);
    const t = weights.team > 0 ? sumProduct(outcomes, w, true) : null;
    const core = i == null ? null : weights.individual * i + weights.team * (t ?? 0);
    const s = sumProduct(org, w, true);
    calc.individual[w] = i == null ? null : round2(i);
    calc.team[w] = t == null ? null : round2(t);
    calc.core[w] = core == null ? null : round2(core);
    calc.section2[w] = s == null ? null : round2(s);
    calc.final[w] = core == null ? null : round2(weights.section1 * core + weights.section2 * (s ?? 0));
  }
  const fromFile = { individual: cached(ind), team: team > 0 ? cached(team) : empty(), core: s1 > 0 ? cached(s1) : empty(), section2: cached(s2), final: fin > 0 ? cached(fin) : empty() };
  const scores = { individual: empty(), team: empty(), core: empty(), section2: empty(), final: empty() };
  for (const part of Object.keys(scores) as (keyof typeof scores)[]) {
    for (const w of WHO) {
      const f = fromFile[part][w], c = calc[part][w];
      // a cached 0 with nothing rated is just an empty formula
      scores[part][w] = f != null && !(f === 0 && c == null) ? round2(f) : c;
    }
  }

  const kraTotal = round2(kras.reduce((s, k) => s + k.weight, 0) * 100);
  if (Math.abs(kraTotal - 100) > 0.5) warnings.push(`KRA weightages add up to ${kraTotal}% (expected 100%). Scores follow the sheet as it is.`);
  if (scores.final.self == null) warnings.push('Self rating is missing.');
  if (scores.final.a1 == null) warnings.push('Assessor 1 has not rated yet.');
  if (scores.final.a2 == null) warnings.push('Assessor 2 has not rated yet.');
  if (!org.length) warnings.push('Section 2 (Organizational Contributions) has no questions.');

  out.template = weights.team > 0 ? 'TEAM' : 'INDIVIDUAL';
  out.individualPct = round2(weights.individual * 100);
  out.teamPct = round2(weights.team * 100);
  out.final = scores.final;
  out.kraCount = kras.length;
  out.data = { weights, kras, team: outcomes, teamComments, org, scores };
  return out;
}

export async function parseEpa(buffer: Buffer): Promise<ParsedFile> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new Error('This is not a readable Excel (.xlsx) file. In Google Sheets use File → Download → Microsoft Excel (.xlsx).');
  }
  const quarters: ParsedQuarter[] = [], ignored: string[] = [];
  for (const ws of wb.worksheets) {
    const m = TAB.exec(ws.name);
    if (!m) { ignored.push(ws.name); continue; }
    const qn = Number(m[1]), code = m[2]!.toUpperCase(), year = Number(m[3]);
    const def = QUARTERS[code]!;
    const key = `${year}-Q${qn}`;
    const cycle = qn === 4 ? `${year}-${String((year + 1) % 100).padStart(2, '0')}` : `${year - 1}-${String(year % 100).padStart(2, '0')}`;
    const label = `Q${qn} ${code} ${year}`;
    if (def.q !== qn) {
      quarters.push({ sheet: ws.name, key, label, months: def.months, cycle, template: 'INDIVIDUAL', individualPct: 100, teamPct: 0, final: empty(), kraCount: 0, warnings: [], errors: [`Q${qn} does not match ${code} (${def.months} is Q${def.q}). Rename the tab.`], data: null });
      continue;
    }
    if (quarters.some((q) => q.key === key)) { ignored.push(`${ws.name} (same quarter twice)`); continue; }
    quarters.push(parseSheet(ws, ws.name, key, label, def.months, cycle));
  }
  quarters.sort((a, b) => a.key.localeCompare(b.key));
  return { quarters, ignored };
}
