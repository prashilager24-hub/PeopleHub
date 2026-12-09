/** Document Centre: shared types, page links, constants and the small server actions. */
import axios from "axios";
import { BASE, fail, ok } from "../common";

export interface FileRef { id: number; name: string; size: number }
export interface Doc {
  id: number; scope: string; userId: number | null; owner: string | null; category: string; categoryLabel: string; title: string; description: string;
  file: FileRef; files: FileRef[]; status: string; remarks: string; uploadedById: number; uploadedBy: string; byEmployee: boolean; uploadedAt: string;
  verifiedBy: string | null; verifiedAt: string | null; published: boolean; publishedAt: string | null;
  signedCopyRequired?: boolean;
  ackRequired: boolean; instruction: string; ackDeadline: string | null; acknowledgedAt: string | null; ackCount: number | null; ackTotal: number | null;
  requestNote?: string;
  reply: { file: FileRef | null; note: string; at: string; status: string; published?: boolean; verifiedAt?: string | null; remarks: string } | null;
}
export interface Cat { key: string; label: string; employeeUpload?: boolean }
export interface Req {
  id: number; userId: number; employee: string; category: string; categoryLabel: string; title: string; note: string; dueDate: string | null; overdue: boolean;
  publish: boolean; requestedBy: string; requestedAt: string; status: string; documentId: number | null; fulfilledAt: string | null;
}
export interface Person { userId: number; name: string; employeeId: string | null; department: string; designation: string | null; joinedOn: string | null }
export interface CompanyPage { manage: boolean; rows: Doc[]; categories: string[] }
export interface PersonPage { person: Person; rows: Doc[]; requests: Req[]; categories: Cat[] }
export interface Audience {
  departments: { id: number; name: string }[]; subDepartments: { id: number; name: string; departmentId: number | null }[];
  people: { userId: number; name: string; employeeId: string | null; joinedOn: string | null; subDepartmentIds: number[] }[];
}
export interface AckList { title: string; deadline: string | null; acknowledged: AckPerson[]; pending: AckPerson[] }
export interface AckPerson { userId: number; name: string; employeeId: string | null; department: string; at: string | null }

/** The three pages (menu: HRMS → Document Centre); each is its own Access Management id */
export const DOC_PAGES = {
  company: { title: "Company Documents", href: "/hub/hrms/documents/company" },
  employee: { title: "Employee Documents", href: "/hub/hrms/documents/employee" },
  mine: { title: "My Documents", href: "/hub/hrms/documents/mine" },
} as const;

export const COMPANY_FILES = ".pdf,.doc,.docx";
export const COMPANY_HINT = "PDF or Word (pdf, doc, docx) · up to 5 MB";
export const ANY_FILES = ".pdf,.xls,.xlsx,.doc,.docx,.txt,.ppt,.pptx,.gif,.jpg,.jpeg,.png";
export const ANY_HINT = "PDF, XLS, XLSX, DOC, DOCX, TXT, PPT, PPTX, GIF, JPG, PNG · up to 5 MB each";
export const isDocFile = (name: string) => /\.(pdf|docx?)$/i.test(name);
export const PAGE = 15;
export const ALL = "ALL";
export const HEAD = "font-secondary text-[10.5px] font-medium uppercase tracking-label text-ink-500 dark:text-ink-400";
export const quarterOf = (iso: string) => Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1;
/** Local YYYY-MM-DD of an ISO time (for date filters) */
export const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** Delete with the reason (asked in DeleteForm); the server keeps it and the Master Log shows it */
export const remove = (x: Doc, reason: string, done: () => void) =>
  axios.delete(`${BASE}/documents/${x.id}`, { data: { reason } }).then(() => { ok("Deleted", `${x.title} was removed.`); done(); }).catch(fail("Could not delete"));
export const publish = (x: Doc, done: () => void) => axios.post(`${BASE}/documents/${x.id}/publish`).then(() => { ok("Published to the employee portal", `${x.owner ?? "The employee"} was told in the application and by email.`); done(); }).catch(fail("Could not publish"));
export const approve = (x: Doc, publishIt: boolean, done: () => void) =>
  axios.post(`${BASE}/documents/${x.id}/verify`, { ok: true, remarks: "", publish: publishIt }).then(() => { ok("Approved", publishIt ? "It is on the employee portal and they were told." : "Kept with the HR Team only. The employee was told it is approved."); done(); }).catch(fail("Could not approve"));
export const sendBack = (x: Doc, remarks: string, done: () => void) =>
  axios.post(`${BASE}/documents/${x.id}/verify`, { ok: false, remarks }).then(() => { ok("Sent back", "The old upload was removed and the employee was asked to upload it again."); done(); }).catch(fail("Could not send back"));
export const verifyReply = (x: Doc, good: boolean, remarks: string, done: () => void, publishIt = false) =>
  axios.post(`${BASE}/documents/${x.id}/reply/verify`, { ok: good, remarks, publish: publishIt }).then(() => {
    ok(good ? "Signed copy approved" : "Signed copy sent back", good ? (publishIt ? "It is on the employee portal and they were told." : "Kept with the HR Team only. The document no longer shows on the employee's portal.") : "The old copy was removed and the employee was told why.");
    done();
  }).catch(fail("Could not save"));
export const publishReply = (x: Doc, done: () => void) =>
  axios.post(`${BASE}/documents/${x.id}/reply/publish`).then(() => { ok("Signed copy published", "The document and the signed copy now show in the employee's My Documents."); done(); }).catch(fail("Could not publish"));
export const unpublish = (x: Doc, done: () => void) =>
  axios.post(`${BASE}/documents/${x.id}/unpublish`).then(() => { ok("Unpublished", `${x.title} no longer shows in ${x.owner ?? "the employee"}'s My Documents. You can publish it again any time.`); done(); }).catch(fail("Could not unpublish"));
/** Waiting for the HR Team: an employee's upload to verify, or a signed copy to approve */
/**
 * Signed copies (HR asks for one on upload, the employee sends it back, HR approves it): switched OFF for now at the
 * user's request (2026-12-09). Set true here and SIGNED_COPY in nodejs-backend/src/modules/hrms/documents.service.ts
 * to bring the whole feature back; every piece of it checks this flag.
 */
export const SIGNED_COPY = false;
export const waitsForHr = (x: Doc) => (x.byEmployee && x.status === "SUBMITTED") || (SIGNED_COPY && x.reply?.status === "SUBMITTED");
