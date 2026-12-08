/**
 * My Profile: the Employee Master Information Sheet. A header (photo, name, company details, how complete the sheet is,
 * Active logs), a section list on the left that follows the scroll, and the sections: company details (read-only, from HR),
 * the employee's own details (edited section by section) and their documents from Document Centre.
 * /profile is your own; /profile/:userId opens someone else's (HR and Access Management admins).
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { Activity, BadgeCheck, Briefcase, Camera, CheckCircle2, FileCheck2, GraduationCap, Home, IdCard, Lock, LockOpen, Mail, Phone, Trash2, User, Users } from "lucide-react";
import { cn } from "@heroui/theme";

import { addToast, BackButton, Button } from "@/components/ui";
import { UserPhoto } from "@/components/common/UserPhoto";
import { hasModuleAccess } from "@/lib/permissions";
import { errorText } from "@/components/access/api";
import { userRoleLabel, userTypeLabel } from "@/components/access/userTypes";
import { ActiveLogs } from "@/components/profile/ActiveLogs";
import { DocumentsCard } from "@/components/profile/DocumentsCard";
import { base as baseOf, filled, loadDocs, loadSheet, mask, saveSheet, setEditAccess, type Docs, type SectionKey, type Sheet } from "@/components/profile/api";
import {
    AddressCard, BankCard, ContactCard, EducationCard, EmergencyCard, IdentityCard, JobCard, NomineesCard, PersonalCard, PfCard, PreviousCard,
} from "@/components/profile/Sections";

interface Person { userId: number; name: string; designation: string | null }
interface Profile {
    userId: number; name: string; email: string; photo?: string | null; employeeId: string | null;
    designation: string | null; jobLevel: string | null; band: string | null;
    role: { id: number; name: string | null }; userType: string | null; userRole: string | null; secondaryRole: { id: number; name: string | null } | null;
    active: boolean; appraisalCycle: string | null; addedOn: string | null;
    reportingManager: Person | null; executiveLeader: Person | null;
    departments: { id: number; name: string; primaryDepartment: string | null }[];
    leads: { id: number; name: string; as: string }[];
}

/** The left list: groups of sections, each a jump link */
const NAV: { key: string; label: string; icon: ReactNode; ids: string[]; part?: string }[] = [
    { key: "job", label: "Employment & job", icon: <Briefcase size={16} />, ids: ["job"] },
    { key: "personal", label: "Personal", icon: <User size={16} />, ids: ["contact", "personal"], part: "personal" },
    { key: "address", label: "Address", icon: <Home size={16} />, ids: ["address"], part: "address" },
    { key: "family", label: "Family", icon: <Users size={16} />, ids: ["emergency", "nominees"], part: "family" },
    { key: "accounts", label: "Accounts & statutory", icon: <IdCard size={16} />, ids: ["identity", "bank", "pf"], part: "accounts" },
    { key: "education", label: "Education & experience", icon: <GraduationCap size={16} />, ids: ["education", "previous"], part: "education" },
    { key: "documents", label: "Documents", icon: <FileCheck2 size={16} />, ids: ["documents"] },
];

/** The completeness ring */
function Ring({ percent }: { percent: number }) {
    const r = 26, c = 2 * Math.PI * r;
    const tone = percent >= 100 ? "#10b981" : percent >= 60 ? "#ff6a1f" : "#f59e0b";
    return (
        <div className="relative h-16 w-16 shrink-0">
            <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden>
                <circle cx="32" cy="32" r={r} fill="none" stroke="currentColor" strokeWidth="6" className="text-white/15" />
                <circle cx="32" cy="32" r={r} fill="none" stroke={tone} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - percent / 100)} style={{ transition: "stroke-dashoffset .6s ease" }} />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-sm font-extrabold text-white">{percent}%</span>
        </div>
    );
}

export default function ProfilePage() {
    const { userId } = useParams();
    const navigate = useNavigate();
    const base = baseOf(userId);
    const own = !userId;
    const [profile, setProfile] = useState<Profile | null>(null);
    const [sheet, setSheet] = useState<Sheet | null>(null);
    const [docs, setDocs] = useState<Docs | null>(null);
    const [failed, setFailed] = useState("");
    const [logs, setLogs] = useState(false);
    const [active, setActive] = useState("job");
    const fileInput = useRef<HTMLInputElement>(null);
    const [savingPhoto, setSavingPhoto] = useState(false);
    const canPhoto = own || hasModuleAccess("accessmgmt", "update");

    useEffect(() => {
        setProfile(null); setSheet(null); setDocs(null); setFailed("");
        axios.get<Profile>(base).then((r) => setProfile(r.data)).catch((e) => setFailed(errorText(e)));
        loadSheet(userId).then(setSheet).catch((e) => setFailed(errorText(e)));
        loadDocs(userId).then(setDocs).catch(() => setDocs({ mandatory: [], others: [] }));
    }, [base, userId]);

    const [switching, setSwitching] = useState(false);
    const toggleEdit = async () => {
        if (!sheet || !userId) return;
        setSwitching(true);
        try {
            const r = await setEditAccess(userId, !sheet.editOpen);
            setSheet((x) => (x ? { ...x, editOpen: r.editOpen } : x));
            addToast({ title: r.editOpen ? "Editing allowed" : "Editing locked", description: r.editOpen ? "The employee can now update their details." : "The profile is view only again.", color: "success" });
        } catch (e) { addToast({ title: "Could not change editing", description: errorText(e), color: "danger" }); } finally { setSwitching(false); }
    };
    const save = useCallback(async (section: SectionKey, body: unknown) => { setSheet(await saveSheet(userId, section, body)); }, [userId]);

    // the left list follows the section in view
    useEffect(() => {
        if (!sheet || !profile) return;
        const ids = NAV.flatMap((n) => n.ids);
        const io = new IntersectionObserver((es) => {
            const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
            if (vis) setActive(NAV.find((n) => n.ids.includes(vis.target.id))?.key ?? "job");
        }, { rootMargin: "-80px 0px -55% 0px" });
        ids.forEach((id) => { const el = document.getElementById(id); if (el) io.observe(el); });
        return () => io.disconnect();
    }, [sheet, profile]);

    const changePhoto = async (file: File | undefined) => {
        if (fileInput.current) fileInput.current.value = "";
        if (!file) return;
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { addToast({ title: "Use a JPEG, PNG or WebP picture", color: "warning" }); return; }
        if (file.size > 3 * 1024 * 1024) { addToast({ title: "The picture is over 3 MB", description: "Choose a smaller one.", color: "warning" }); return; }
        setSavingPhoto(true);
        try {
            const r = await axios.post(`${base}/photo`, file, { headers: { "Content-Type": file.type } });
            setProfile((p) => (p ? { ...p, photo: r.data?.response?.photo ?? null } : p));
            addToast({ title: "Photo updated", color: "success" });
        } catch (e) { addToast({ title: "Could not save the photo", description: errorText(e), color: "danger" }); } finally { setSavingPhoto(false); }
    };
    const removePhoto = async () => {
        setSavingPhoto(true);
        try { await axios.delete(`${base}/photo`); setProfile((p) => (p ? { ...p, photo: null } : p)); } catch (e) { addToast({ title: "Could not remove the photo", description: errorText(e), color: "danger" }); } finally { setSavingPhoto(false); }
    };

    if (failed) return <p className="border border-dashed border-ink-300 py-16 text-center text-sm text-ink-500 dark:border-white/20">{failed}</p>;
    if (!profile || !sheet) return <p className="py-16 text-center text-sm text-ink-500">Loading profile…</p>;

    const fill = filled(sheet);
    const role = [userTypeLabel(profile.userType, profile.role.name), profile.userRole && userRoleLabel(profile.userRole)].filter(Boolean).join(" · ");
    const dept = profile.departments.map((d) => d.name).join(", ");
    const props = { sheet, save, status: fill.by };
    const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

    return (
        <div className="flex flex-col gap-5">
            {userId && <div><BackButton onPress={() => navigate(-1)}>Back</BackButton></div>}

            {/* ── header ── */}
            <section className="relative overflow-hidden bg-ink-900 text-white">
                <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_92%_0%,rgba(255,106,31,0.4),transparent_45%),radial-gradient(circle_at_0%_100%,rgba(255,106,31,0.18),transparent_45%)]" />
                <img src="/Tapmind.ico" alt="" aria-hidden className="pointer-events-none absolute -bottom-14 right-40 h-[200px] w-[200px] rotate-[-12deg] select-none opacity-[0.07]" />
                <div className="relative flex flex-wrap items-center gap-5 p-5 sm:p-6">
                    <div className="relative shrink-0">
                        <div className="rounded-full ring-4 ring-white/15"><UserPhoto userId={profile.userId} name={profile.name} photo={profile.photo} size={92} /></div>
                        {canPhoto && (
                            <>
                                <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => changePhoto(e.target.files?.[0])} />
                                <button type="button" disabled={savingPhoto} onClick={() => fileInput.current?.click()} aria-label={profile.photo ? "Change photo" : "Add photo"} title={profile.photo ? "Change photo" : "Add photo"}
                                    className="absolute -bottom-0.5 -right-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-brand-500 text-white ring-4 ring-ink-900 hover:bg-brand-600 focus-ring disabled:opacity-60"><Camera size={15} /></button>
                            </>
                        )}
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="truncate text-2xl font-extrabold tracking-tight">{profile.name}</h1>
                            <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold", profile.active ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-white/60")}><BadgeCheck size={12} />{profile.active ? "Active" : "Inactive"}</span>
                        </div>
                        <p className="mt-0.5 truncate text-sm text-white/70">{[profile.designation, dept].filter(Boolean).join(" · ") || "Designation not set"}</p>
                        <div className="mt-3 flex flex-wrap gap-2 text-xs">
                            {profile.employeeId && <span className="inline-flex items-center gap-1.5 bg-white/10 px-2.5 py-1 font-semibold ring-1 ring-white/15"><IdCard size={13} className="text-brand-400" />{profile.employeeId}</span>}
                            <span className="inline-flex items-center gap-1.5 bg-white/10 px-2.5 py-1 font-semibold ring-1 ring-white/15"><Mail size={13} className="text-brand-400" />{profile.email}</span>
                            {sheet.basic.mobile && <span className="inline-flex items-center gap-1.5 bg-white/10 px-2.5 py-1 font-semibold ring-1 ring-white/15"><Phone size={13} className="text-brand-400" />{mask(sheet.basic.mobile, 4)}</span>}
                            {profile.photo && canPhoto && <button type="button" disabled={savingPhoto} onClick={removePhoto} className="inline-flex items-center gap-1.5 px-2 py-1 text-white/50 hover:text-white focus-ring"><Trash2 size={12} />Remove photo</button>}
                        </div>
                    </div>
                    <div className="flex w-full items-center gap-4 border-t border-white/10 pt-4 sm:w-auto sm:border-0 sm:pt-0">
                        <div className="flex items-center gap-3">
                            <Ring percent={fill.percent} />
                            <div>
                                <p className="text-sm font-bold">{fill.percent >= 100 ? "Profile complete" : "Profile completeness"}</p>
                                <p className="text-xs text-white/60">{fill.percent >= 100 ? "Thank you!" : own ? "Fill in the missing details" : "Details still missing"}</p>
                            </div>
                        </div>
                        <Button size="sm" className="ml-auto bg-white font-bold text-ink-900 hover:bg-brand-500 hover:text-white sm:ml-2" startContent={<Activity size={15} />} onPress={() => setLogs(true)}>Active logs</Button>
                    </div>
                </div>
            </section>

            {/* ── left list + sections ── */}
            <div className="grid items-start gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
                <nav aria-label="Profile sections" className="sticky top-4 z-10 -mx-1 flex gap-1 overflow-x-auto bg-ink-50/90 px-1 py-1 backdrop-blur dark:bg-ink-950/80 lg:mx-0 lg:flex-col lg:overflow-visible lg:border lg:border-ink-200 lg:bg-white lg:p-2 lg:dark:border-white/10 lg:dark:bg-ink-900">
                    {NAV.map((n) => {
                        const st = n.part ? fill.by[n.part] : undefined, done = st && st.done === st.total, on = active === n.key;
                        return (
                            <button key={n.key} type="button" onClick={() => jump(n.ids[0]!)} aria-current={on ? "true" : undefined}
                                className={cn("flex shrink-0 items-center gap-2.5 whitespace-nowrap px-3 py-2 text-left text-[13px] font-semibold transition-colors focus-ring lg:w-full",
                                    on ? "bg-brand-500 text-white" : "text-ink-600 hover:bg-ink-100 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-white/10 dark:hover:text-white")}>
                                <span className="shrink-0">{n.icon}</span><span className="flex-1 truncate">{n.label}</span>
                                {st && (done ? <CheckCircle2 size={14} className={on ? "text-white" : "text-emerald-500"} /> : <span className={cn("text-[10px] font-bold", on ? "text-white/80" : "text-amber-600")}>{st.done}/{st.total}</span>)}
                            </button>
                        );
                    })}
                    {sheet.updatedAt && <p className="hidden px-3 pt-3 text-[11px] text-ink-400 lg:block">Last updated {new Date(sheet.updatedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</p>}
                </nav>

                <div className="flex min-w-0 flex-col gap-5">
                    {own && sheet.editOpen && (
                        <div className="flex items-start gap-3 border-l-4 border-emerald-500 bg-emerald-50 px-4 py-3 text-sm dark:bg-emerald-500/10" data-testid="profile-open">
                            <LockOpen size={18} className="mt-0.5 shrink-0 text-emerald-600" />
                            <p className="text-ink-700 dark:text-ink-200"><b className="text-ink-900 dark:text-white">The HR Team opened your profile for editing.</b> Use <b>Edit</b> on each section. HR locks it again when you are done.</p>
                        </div>
                    )}
                    {sheet.canManageEdit && userId && (
                        <div className={`flex flex-wrap items-center gap-3 border-l-4 px-4 py-3 text-sm ${sheet.editOpen ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10" : "border-ink-400 bg-ink-50 dark:bg-white/5"}`} data-testid="profile-edit-access">
                            {sheet.editOpen ? <LockOpen size={18} className="shrink-0 text-emerald-600" /> : <Lock size={18} className="shrink-0 text-ink-500" />}
                            <p className="min-w-0 flex-1 text-ink-700 dark:text-ink-200">
                                <b className="text-ink-900 dark:text-white">{sheet.editOpen ? `${profile.name} can edit their profile.` : `${profile.name}'s profile is view only.`}</b>{" "}
                                {sheet.editOpen ? "Lock it again once the details are updated." : "Allow editing when their details need to change. They are notified."}
                            </p>
                            <Button size="sm" color={sheet.editOpen ? "default" : "primary"} variant={sheet.editOpen ? "bordered" : "solid"} isLoading={switching}
                                startContent={switching ? null : sheet.editOpen ? <Lock size={14} /> : <LockOpen size={14} />} onPress={() => void toggleEdit()}>
                                {sheet.editOpen ? "Lock editing" : "Allow editing"}
                            </Button>
                        </div>
                    )}
                    {own && sheet.canEdit && fill.percent < 100 && (
                        <div className="flex items-start gap-3 border-l-4 border-brand-500 bg-brand-50 px-4 py-3 text-sm dark:bg-brand-500/10">
                            <User size={18} className="mt-0.5 shrink-0 text-brand-600" />
                            <p className="text-ink-700 dark:text-ink-200"><b className="text-ink-900 dark:text-white">Keep your details up to date.</b> Company details come from HR. Fill in your personal, address, family, bank and education details with <b>Edit</b> on each section.</p>
                        </div>
                    )}
                    <JobCard c={{ ...profile, email: profile.email }} sheet={sheet} role={role} />
                    <ContactCard {...props} name={profile.name} email={profile.email} />
                    <PersonalCard {...props} />
                    <AddressCard {...props} />
                    <EmergencyCard {...props} />
                    <NomineesCard {...props} />
                    <IdentityCard {...props} />
                    <BankCard {...props} />
                    <PfCard {...props} />
                    <EducationCard {...props} />
                    <PreviousCard {...props} />
                    <DocumentsCard docs={docs} own={own} />
                </div>
            </div>

            {logs && <ActiveLogs base={base} own={own} onClose={() => setLogs(false)} />}
        </div>
    );
}
