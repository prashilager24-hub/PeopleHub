/** My Profile: the Employee Master Information Sheet (types, options, masks and the checks the server also makes) */
import axios from "axios";

export const API = "/t2.0/authentificationUtilization/profile";
export const base = (userId?: string) => (userId ? `${API}/${userId}` : API);

export interface Place { name: string; line: string; city: string; state: string; country: string; pincode: string; sameAsPresent?: boolean }
export interface Study { from: string; to: string; institute: string; area: string }
export interface Company { company: string; joined: string; relieved: string }
export interface Nominee { relation: string; name: string; dob: string; percent: string }
export interface Sheet {
    basic: { gender: string; mobile: string; personalEmail: string };
    personal: {
        dob: string; birthday: string; bloodGroup: string; fatherName: string; maritalStatus: string; spouseName: string; marriageDate: string;
        nationality: string; residentialStatus: string; countryOfOrigin: string; religion: string; physicallyChallenged: string; height: string; weight: string;
    };
    identity: { aadhaar: string; pan: string };
    bank: { name: string; ifsc: string; account: string };
    pf: { uan: string; pfNumber: string };
    education: { ug: Study; pg: Study };
    address: { present: Place; permanent: Place };
    emergency: { name: string; relationship: string; mobile: string };
    previous: Company[];
    nominees: Nominee[];
    job: { joinedOn: string; employmentType: string; workLocation: string };
    updatedAt: string | null;
    /** may this viewer edit (HR always; the employee only while HR has opened editing) */
    canEdit: boolean;
    /** HR has opened editing for this person */
    editOpen: boolean;
    /** this viewer is HR looking at someone else: may open / lock editing */
    canManageEdit: boolean;
}
export type SectionKey = "basic" | "personal" | "identity" | "bank" | "pf" | "education" | "address" | "emergency" | "previous" | "nominees";

export interface DocFile { id: number; name: string; size: number }
export interface Mandatory { code: string; name: string; status: "VERIFIED" | "SUBMITTED" | "REQUESTED" | "REJECTED" | "MISSING"; file: DocFile | null; at: string | null; remarks: string | null }
export interface Docs { mandatory: Mandatory[]; others: { id: number; title: string; category: string; file: DocFile; at: string | null; signed: DocFile | null }[] }

export const loadSheet = (userId?: string) => axios.get<Sheet>(`${base(userId)}/details`).then((r) => r.data);
export const saveSheet = (userId: string | undefined, section: SectionKey, body: unknown) => axios.put<Sheet>(`${base(userId)}/details/${section}`, body).then((r) => r.data);
export const setEditAccess = (userId: string, open: boolean) => axios.put<{ editOpen: boolean }>(`${API}/${userId}/edit-access`, { open }).then((r) => r.data);
export const loadDocs = (userId?: string) => axios.get<Docs>(`${base(userId)}/documents`).then((r) => r.data);

export const GENDERS = ["Male", "Female", "Other", "Prefer not to say"];
export const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
export const MARITAL = ["Single", "Married", "Divorced", "Widowed"];
export const RESIDENTIAL = ["Resident", "Non-resident"];
export const RELATIONS = ["Father", "Mother", "Spouse", "Son", "Daughter", "Brother", "Sister", "Other"];
export const YES_NO = ["No", "Yes"];
export const EMPLOYMENT: Record<string, string> = { INTERN: "Intern", FT_PERMANENT: "Full-time, permanent", FT_CONTRACT: "Full-time, contract", FT_CONSULTANT: "Full-time consultant", PT_CONSULTANT: "Part-time consultant" };

/** Show the last few characters only, e.g. XXXX XXXX 1234 */
export const mask = (v: string, keep = 4, group = 0) => {
    if (!v) return "";
    const hidden = "X".repeat(Math.max(0, v.length - keep)) + v.slice(-keep);
    return group ? hidden.replace(new RegExp(`(.{${group}})`, "g"), "$1 ").trim() : hidden;
};

export const day = (s: string) => {
    if (!s) return "";
    const d = new Date(`${s}T00:00:00`);
    return isNaN(+d) ? s : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// ── field checks: return the message, or "" when fine (same rules as the server) ──
const has = (v: string) => v.trim() !== "";
export const check = {
    mobile: (v: string) => (has(v) && !/^[6-9]\d{9}$/.test(v.replace(/\s/g, "")) ? "Enter a 10-digit mobile number" : ""),
    email: (v: string) => (has(v) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? "Enter a valid email" : ""),
    aadhaar: (v: string) => (has(v) && !/^[2-9]\d{11}$/.test(v.replace(/\s/g, "")) ? "12 digits, not starting with 0 or 1" : ""),
    pan: (v: string) => (has(v) && !/^[A-Z]{5}\d{4}[A-Z]$/.test(v.trim().toUpperCase()) ? "10 characters like ABCDE1234F" : ""),
    ifsc: (v: string) => (has(v) && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v.trim().toUpperCase()) ? "11 characters like HDFC0001234" : ""),
    account: (v: string) => (has(v) && !/^\d{9,18}$/.test(v.replace(/\s/g, "")) ? "9 to 18 digits" : ""),
    uan: (v: string) => (has(v) && !/^\d{12}$/.test(v.replace(/\s/g, "")) ? "12 digits" : ""),
    pf: (v: string) => (has(v) && !/^[A-Z0-9/]{5,30}$/.test(v.replace(/\s/g, "").toUpperCase()) ? "Letters, digits and / only" : ""),
    pincode: (v: string) => (has(v) && !/^\d{6}$/.test(v.trim()) ? "6 digits" : ""),
    year: (v: string) => (has(v) && (!/^\d{4}$/.test(v.trim()) || +v < 1950 || +v > new Date().getFullYear() + 6) ? "A 4-digit year" : ""),
    cm: (v: string) => (has(v) && !/^\d{2,3}(\.\d)?$/.test(v.trim()) ? "Centimetres, e.g. 170" : ""),
    kg: (v: string) => (has(v) && !/^\d{2,3}(\.\d)?$/.test(v.trim()) ? "Kilograms, e.g. 65" : ""),
    past: (v: string) => (has(v) && v > today() ? "Cannot be in the future" : ""),
};

/** How much of the sheet is filled in, for the completeness ring and the section ticks */
export function filled(s: Sheet) {
    const p = s.personal, married = p.maritalStatus === "Married";
    const parts: Record<string, string[]> = {
        personal: [s.basic.gender, s.basic.mobile, s.basic.personalEmail, p.dob, p.bloodGroup, p.fatherName, p.maritalStatus, ...(married ? [p.spouseName, p.marriageDate] : []), p.nationality, p.residentialStatus, p.countryOfOrigin, p.physicallyChallenged],
        address: [s.address.present.line, s.address.present.city, s.address.present.state, s.address.present.pincode, s.address.permanent.line, s.address.permanent.pincode],
        family: [s.emergency.name, s.emergency.relationship, s.emergency.mobile, s.nominees.length ? "y" : ""],
        accounts: [s.identity.aadhaar, s.identity.pan, s.bank.name, s.bank.ifsc, s.bank.account, s.pf.uan],
        education: [s.education.ug.institute, s.education.ug.from, s.education.ug.to, s.education.ug.area],
    };
    const by = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, { done: v.filter(Boolean).length, total: v.length }]));
    const all = Object.values(parts).flat();
    return { by, percent: Math.round((all.filter(Boolean).length / all.length) * 100) };
}
