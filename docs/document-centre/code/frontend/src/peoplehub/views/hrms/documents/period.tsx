/** Document Centre: the year / quarter / date-range filter every table shares, and the test that goes with it. */
import { Select, SelectItem } from "@/components/ui";
import DateRangeField from "@/components/common/DateRangeField";
import { ALL, localDay, quarterOf } from "./types";

export interface Period { year: string; quarter: string; from: string; to: string }
export const NO_PERIOD: Period = { year: ALL, quarter: ALL, from: "", to: "" };
export const periodSet = (p: Period) => p.year !== ALL || p.quarter !== ALL || !!p.from || !!p.to;

/** Whether an ISO time falls in the chosen year, quarter and date range */
export function inPeriod(iso: string, p: Period) {
  const d = localDay(iso);
  if (p.year !== ALL && d.slice(0, 4) !== p.year) return false;
  if (p.quarter !== ALL && quarterOf(d) !== Number(p.quarter)) return false;
  if (p.from && d < p.from) return false;
  if (p.to && d > p.to) return false;
  return true;
}

export function PeriodFields({ value, onChange, years }: { value: Period; onChange: (p: Period) => void; years: string[] }) {
  return (
    <>
      <Select aria-label="Year" label="Year" size="sm" selectedKeys={[value.year]} onSelectionChange={(k) => onChange({ ...value, year: String([...k][0] ?? ALL) })}>
        {[<SelectItem key={ALL}>All years</SelectItem>, ...years.map((y) => <SelectItem key={y}>{y}</SelectItem>)]}
      </Select>
      <Select aria-label="Quarter" label="Quarter" size="sm" selectedKeys={[value.quarter]} onSelectionChange={(k) => onChange({ ...value, quarter: String([...k][0] ?? ALL) })}>
        {[<SelectItem key={ALL}>All quarters</SelectItem>, ...[1, 2, 3, 4].map((q) => <SelectItem key={String(q)}>{`Q${q} (${["Jan–Mar", "Apr–Jun", "Jul–Sep", "Oct–Dec"][q - 1]})`}</SelectItem>)]}
      </Select>
      <DateRangeField fieldLabel="Date range" value={{ start: value.from, end: value.to }} onChange={(r) => onChange({ ...value, from: r.start, to: r.end })} />
    </>
  );
}

/** Years to offer: this year back to the oldest one in the list */
export function yearsOf(isos: string[]) {
  const now = new Date().getFullYear();
  const oldest = isos.reduce((m, s) => Math.min(m, Number(s.slice(0, 4)) || now), now);
  return Array.from({ length: now - oldest + 1 }, (_, i) => String(now - i));
}
