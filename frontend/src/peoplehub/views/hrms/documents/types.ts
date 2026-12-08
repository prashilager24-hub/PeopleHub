/** Document Centre: shared types, constants and the small server actions. */
import axios from "axios";
import { BASE, fail, ok } from "../common";

export interface Doc {
  id: number; scope: string; userId: number | null; owner: string | null; department: string; category: string; categoryLabel: string; title: string; description: string;
  file: { id: number; name: string; size: number }; status: string; remarks: string; uploadedBy: string; uploadedAt: string; verifiedBy: string | null;
  published: boolean; publishedAt: string | null; ackRequired: boolean; instruction: string; acknowledgedAt: string | null; ackCount: number | null; employeeTypes: string[];
  uploadedById: number; reply: { file: { id: number; name: string; size: number }; note: string; at: string; status: string; remarks: string } | null;
}
export interface Cat { key: string; label: string; employeeUpload?: boolean }
export interface Req {
  id: number; userId: number; employee: string; department: string; category: string; categoryLabel: string; title: string; note: string; dueDate: string | null; overdue: boolean;
  requestedBy: string; requestedAt: string; status: string; documentId: number | null; fulfilledAt: string | null;
}
export interface Page {
  hr: boolean; company: Doc[]; person: { userId: number; name: string; department: string }; documents: Doc[];
  companyCategories: string[]; categories: Cat[]; requests: Req[];
  employeeTypes: Cat[];
}
export interface Audience {
  departments: { id: number; name: string }[]; subDepartments: { id: number; name: string; departmentId: number | null }[];
  people: { userId: number; name: string; employeeId: string | null; subDepartmentId: number | null }[];
}

export const COMPANY_FILES = ".pdf,.doc,.docx";
export const COMPANY_HINT = "PDF or Word (pdf, doc, docx) · up to 5 MB";
export const ANY_FILES = ".pdf,.xls,.xlsx,.doc,.docx,.txt,.ppt,.pptx,.gif,.jpg,.jpeg,.png";
export const ANY_HINT = "Only PDF, XLS, XLSX, DOC, DOCX, TXT, PPT, PPTX, GIF, JPG, PNG files are accepted · up to 5 MB";
export const isDocFile = (name: string) => /\.(pdf|docx?)$/i.test(name);
export const PAGE = 15;
export const ALL = "ALL";

export const typeText = (d: Doc, all: Cat[]) => (d.employeeTypes.length ? d.employeeTypes.map((k) => all.find((t) => t.key === k)?.label ?? k).join(", ") : "Everyone");
export const HEAD = "font-secondary text-[10.5px] font-medium uppercase tracking-label text-ink-500 dark:text-ink-400";

export const remove = (x: Doc, done: () => void) => { if (window.confirm(`Remove ${x.title}?`)) axios.delete(`${BASE}/documents/${x.id}`).then(() => { ok("Removed"); done(); }).catch(fail("Could not remove")); };
export const publish = (x: Doc, done: () => void) => axios.post(`${BASE}/documents/${x.id}/publish`).then(() => { ok(`${x.title} is now in ${x.owner ? `${x.owner}'s` : "their"} My Documents`, "They were told in the application and by email."); done(); }).catch(fail("Could not publish"));
export const verify = (x: Doc, good: boolean, remarks: string, done: () => void) =>
  axios.post(`${BASE}/documents/${x.id}/verify`, { ok: good, remarks }).then(() => { ok(good ? "Verified" : "Sent back", good ? undefined : "The employee was told why."); done(); }).catch(fail("Could not save"));
export const verifyReply = (x: Doc, good: boolean, remarks: string, done: () => void) =>
  axios.post(`${BASE}/documents/${x.id}/reply/verify`, { ok: good, remarks }).then(() => { ok(good ? "Signed copy approved" : "Sent back", good ? "It is final and now shows in the employee's profile." : "The employee was told why."); done(); }).catch(fail("Could not save"));
/** Waiting for HR: an upload to verify, or a signed copy to approve */
export const waitsForHr = (x: Doc) => (x.published && x.status === "SUBMITTED") || x.reply?.status === "SUBMITTED";
