import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { KeyRound, Mail, Pencil, Plus, Power, Search, Send } from "lucide-react";

import { Segmented } from "@/components/layout/Page";
import {
    Button, Checkbox, Chip, Drawer, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem, addToast,
} from "@/components/ui";
import { UserAccessMatrix } from "./PermissionMatrix";
import { UserPhoto } from "@/components/common/UserPhoto";
import { accessApi, errorText, type InviteResult, type ModuleDef, type Privileges, type RoleRow, type UserExplain, type UserRow, type DepartmentRow } from "./api";
import { USER_ROLES, USER_TYPES, userRoleLabel, userTypeLabel } from "./userTypes";

const API = "/t2.0/authentificationUtilization";

// ── Access canvas: where a person's access comes from, their own exceptions, and two-factor ──────

function AccessCanvas({ user, catalog, onClose, onChanged }: { user: UserRow | null; catalog: ModuleDef[]; onClose: () => void; onChanged: () => void }) {
    const [explain, setExplain] = useState<UserExplain | null>(null);
    const [grants, setGrants] = useState<Privileges>({});
    const [denies, setDenies] = useState<Privileges>({});
    const [twoFactor, setTwoFactor] = useState<UserRow["twoFactor"]>("default");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!user) return;
        setExplain(null);
        setTwoFactor(user.twoFactor);
        accessApi.explain(user.userId).then((e) => { setExplain(e); setGrants(e.grants); setDenies(e.denies); }).catch((e) => addToast({ title: "Could not load access", description: errorText(e), color: "danger" }));
    }, [user]);

    const dirty = useMemo(() => !!explain && (JSON.stringify(grants) !== JSON.stringify(explain.grants) || JSON.stringify(denies) !== JSON.stringify(explain.denies)), [explain, grants, denies]);

    const save = async () => {
        if (!user) return;
        setSaving(true);
        try {
            const next = await accessApi.saveUserAccess(user.userId, grants, denies);
            setExplain(next); setGrants(next.grants); setDenies(next.denies);
            addToast({ title: "Access saved", description: `${user.name}'s access was updated.`, color: "success" });
            onChanged();
        } catch (e) { addToast({ title: "Could not save", description: errorText(e), color: "danger" }); } finally { setSaving(false); }
    };

    const changeTwoFactor = async (value: UserRow["twoFactor"]) => {
        if (!user) return;
        setTwoFactor(value);
        try {
            await accessApi.setTwoFactor([user.userId], value);
            addToast({ title: "Sign-in security updated", description: value === "default" ? "Follows the organisation setting." : `Two-factor is ${value} for ${user.name}.`, color: "success" });
            onChanged();
        } catch (e) { setTwoFactor(user.twoFactor); addToast({ title: "Could not update", description: errorText(e), color: "danger" }); }
    };

    const openCount = explain ? Object.keys(explain.effective).length : 0;

    return (
        <Drawer isOpen={!!user} onOpenChange={(o) => { if (!o) onClose(); }} size="3xl">
            <DrawerContent>
                <DrawerHeader className="flex flex-col gap-1">
                    <span className="eyebrow">Access</span>
                    <span>{user?.name}</span>
                    <span className="text-xs font-normal normal-case tracking-normal text-ink-500">{user?.email}</span>
                </DrawerHeader>
                <DrawerBody className="gap-6">
                    {!explain ? <p className="text-sm text-ink-500">Loading…</p> : (
                        <>
                            <dl className="grid grid-cols-1 gap-px border border-ink-200 bg-ink-200 dark:border-white/10 dark:bg-white/10 sm:grid-cols-3">
                                {[["Role", explain.roleNames.join(" + ") || "None"], ["Departments", explain.departments.map((d) => d.name).join(", ") || "None"], ["Can open", `${openCount} modules`]].map(([k, v]) => (
                                    <div key={k} className="bg-white px-4 py-3 dark:bg-ink-900"><dt className="eyebrow">{k}</dt><dd className="mt-1 text-sm font-semibold text-ink-900 dark:text-white">{v}</dd></div>
                                ))}
                            </dl>

                            <section className="flex flex-col gap-2">
                                <h3 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">Sign-in security</h3>
                                <p className="text-xs text-ink-500 dark:text-ink-400">Whether {user?.name.split(" ")[0]} must enter an emailed code after the password.</p>
                                <Segmented label="Two-factor" value={twoFactor} onChange={changeTwoFactor}
                                    options={[{ key: "default", label: "Follow default" }, { key: "on", label: "Always on" }, { key: "off", label: "Off" }]} />
                            </section>

                            <section className="flex flex-col gap-2">
                                <h3 className="text-sm font-bold uppercase tracking-wide text-ink-900 dark:text-white">Module access</h3>
                                {explain.isSuperAdmin ? (
                                    <p className="border border-ink-200 bg-ink-50 p-3 text-sm text-ink-600 dark:border-white/10 dark:bg-white/5 dark:text-ink-300">Super Admin always has full access, so it cannot be changed here.</p>
                                ) : (
                                    <>
                                        <p className="text-xs text-ink-500 dark:text-ink-400">Grey ticks come from the role and departments. Click one to take it away from this person, or click an empty box to add it just for them.</p>
                                        <UserAccessMatrix catalog={catalog} explain={explain.modules} grants={grants} denies={denies} onChange={(g, d) => { setGrants(g); setDenies(d); }} />
                                    </>
                                )}
                            </section>
                        </>
                    )}
                </DrawerBody>
                <DrawerFooter>
                    <Button variant="bordered" onPress={onClose}>Close</Button>
                    {!explain?.isSuperAdmin && <Button color="primary" isDisabled={!dirty} isLoading={saving} onPress={save}>Save access</Button>}
                </DrawerFooter>
            </DrawerContent>
        </Drawer>
    );
}

// ── Add / edit user ──────────────────────────────────────────────────────────────────────────────

interface FullUser { userID: number; userName: string; userEmail: string; employeeID: string | null; roleID: number; secondaryRoleID: number | null; departments: { departmentID: number }[]; reportingManagerId: number | null; elManagerId: number | null; appraisalCycle: string | null; variableCycle?: string | null; dateOfJoining?: string | null; userRole?: string | null; feedbackresolverteam: string | null; designation: string | null; jobLevel: string | null; band: string | null; isNewJoiner?: boolean; joiningCycle?: string | null }
// April–September joiners belong to the April intake, the rest to October
const thisCycle = () => { const m = new Date().getMonth() + 1; return m >= 4 && m <= 9 ? "APRIL" : "OCTOBER"; };
/** The appraisal cycle a joining date gives (same rule as the appraisal): December–May → April, June–November → October */
const appraisalCycleOf = (joined: string) => { const m = Number(joined.slice(5, 7)); return m >= 6 && m <= 11 ? "OCTOBER" : "APRIL"; };
const BLANK = { queryTeam: "", newJoiner: "yes", joiningCycle: thisCycle(), designation: "", jobLevel: "", band: "", employeeID: "", name: "", email: "", password: "", userType: "", roleID: "", userRole: "", departmentID: "", reportingManagerId: "", elManagerId: "", dateOfJoining: "", appraisalCycle: "", variableCycle: "HALF_YEARLY" };

function UserCanvas({ open, editing, roles, departments, people, onClose, onSaved }: { open: boolean; editing: FullUser | null; roles: RoleRow[]; departments: DepartmentRow[]; people: UserRow[]; onClose: () => void; onSaved: () => void }) {
    const [f, setF] = useState(BLANK);
    const [saving, setSaving] = useState(false);
    // the photo to upload with this user (optional: without one the person gets a placeholder photo)
    const [photo, setPhoto] = useState<File | null>(null);
    const [preview, setPreview] = useState("");
    useEffect(() => { if (!open) { setPhoto(null); setPreview(""); } }, [open]);
    useEffect(() => { if (!photo) { setPreview(""); return; } const u = URL.createObjectURL(photo); setPreview(u); return () => URL.revokeObjectURL(u); }, [photo]);
    const set = (k: keyof typeof BLANK) => (v: string) => setF((p) => ({ ...p, [k]: v }));
    // the joining date fills in the appraisal cycle; it can still be changed by hand
    const setJoined = (v: string) => setF((p) => ({ ...p, dateOfJoining: v, appraisalCycle: v ? appraisalCycleOf(v) : p.appraisalCycle }));
    // the roles of a user type (the old roles stay, grouped under their type); "" holds roles that have no type yet
    const rolesOf = (type: string) => roles.filter((r) => (r.active || String(r.roleId) === f.roleID) && (r.userType ?? "") === type).sort((a, b) => a.roleId - b.roleId);
    const untyped = rolesOf("");
    const typeRoles = rolesOf(f.userType);
    // choosing a user type gives the person that type's main role; a type with several roles lets you pick one
    const pickType = (type: string) => setF((p) => p.userType === type ? p : { ...p, userType: type, roleID: String(roles.filter((r) => r.active && (r.userType ?? "") === type).sort((a, b) => a.roleId - b.roleId)[0]?.roleId ?? "") });

    useEffect(() => {
        if (!open) return;
        setF(editing ? {
            employeeID: editing.employeeID ?? "", name: editing.userName, email: editing.userEmail, password: "", roleID: String(editing.roleID),
            userType: roles.find((r) => r.roleId === editing.roleID)?.userType ?? "", userRole: editing.userRole ?? "",
            departmentID: editing.departments?.[0] ? String(editing.departments[0].departmentID) : "",
            reportingManagerId: editing.reportingManagerId ? String(editing.reportingManagerId) : "", elManagerId: editing.elManagerId ? String(editing.elManagerId) : "",
            dateOfJoining: editing.dateOfJoining ?? "", appraisalCycle: editing.appraisalCycle === "APRIL" || editing.appraisalCycle === "OCTOBER" ? editing.appraisalCycle : editing.dateOfJoining ? appraisalCycleOf(editing.dateOfJoining) : "",
            variableCycle: editing.variableCycle || "HALF_YEARLY",
            designation: editing.designation ?? "", jobLevel: editing.jobLevel ?? "", band: editing.band ?? "",
            newJoiner: editing.isNewJoiner ? "yes" : "no", joiningCycle: editing.joiningCycle || thisCycle(),
            queryTeam: editing.feedbackresolverteam === "HR" || editing.feedbackresolverteam === "L_D" ? editing.feedbackresolverteam : "",
        } : { ...BLANK, joiningCycle: thisCycle() });
    }, [open, editing, roles]);

    const valid = f.name.trim().length >= 2 && /\S+@\S+\.\S+/.test(f.email) && !!f.roleID && !!f.designation.trim() && !!f.jobLevel.trim() && !!f.band.trim() && (editing || f.password.length >= 6);

    const save = async () => {
        setSaving(true);
        const payload: Record<string, unknown> = {
            employeeID: f.employeeID || null, userName: f.name.trim(), userEmail: f.email.trim(), roleID: Number(f.roleID), userRole: f.userRole || null,
            departmentID: f.departmentID ? Number(f.departmentID) : null,
            reportingManagerId: f.reportingManagerId ? Number(f.reportingManagerId) : null, elManagerId: f.elManagerId ? Number(f.elManagerId) : null,
            dateOfJoining: f.dateOfJoining || null, appraisalCycle: f.appraisalCycle || null, variableCycle: f.variableCycle || null,
            designation: f.designation.trim(), jobLevel: f.jobLevel.trim(), band: f.band.trim(),
            isNewJoiner: f.newJoiner === "yes", ...(f.newJoiner === "yes" ? { joiningCycle: f.joiningCycle } : {}),
            feedbackresolverteam: f.queryTeam || null,
        };
        try {
            let id = editing?.userID;
            if (editing) await axios.put(`${API}/User/update`, { ...payload, userID: editing.userID });
            else id = Number((await axios.post(`${API}/User/create`, { ...payload, password: f.password })).data?.response?.userID);
            if (photo && id) {
                try { await axios.post(`${API}/profile/${id}/photo`, photo, { headers: { "Content-Type": photo.type } }); }
                catch (e) { addToast({ title: "The user was saved, but not the photo", description: errorText(e), color: "warning" }); }
            }
            addToast({ title: editing ? "User updated" : "User created", description: f.name, color: "success" });
            onSaved(); onClose();
        } catch (e) { addToast({ title: "Could not save user", description: errorText(e), color: "danger" }); } finally { setSaving(false); }
    };

    const pick = (label: string, value: string, onChange: (v: string) => void, items: { key: string; label: string }[], optional = false) => (
        <Select label={label} labelPlacement="outside" placeholder={optional ? "None" : "Select"} selectedKeys={value ? new Set([value]) : new Set()} onSelectionChange={(k) => onChange(Array.from(k)[0] ? String(Array.from(k)[0]) : "")}>
            {items.map((i) => <SelectItem key={i.key}>{i.label}</SelectItem>)}
        </Select>
    );

    return (
        <Drawer isOpen={open} onOpenChange={(o) => { if (!o) onClose(); }} size="xl">
            <DrawerContent>
                <DrawerHeader className="flex flex-col gap-1"><span className="eyebrow">Users</span><span>{editing ? "Edit user" : "Add user"}</span></DrawerHeader>
                <DrawerBody className="gap-5">
                    <div className="flex items-center gap-4">
                        {preview ? <img src={preview} alt="" className="h-16 w-16 rounded-full object-cover" /> : <UserPhoto userId={editing?.userID ?? 0} name={f.name || "New user"} size={64} />}
                        <div className="flex flex-col gap-1">
                            <label className="text-sm font-semibold text-ink-900 dark:text-white" htmlFor="user-photo">Photo</label>
                            <input id="user-photo" type="file" accept="image/jpeg,image/png,image/webp" className="text-xs text-ink-600 file:mr-3 file:border file:border-ink-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold dark:text-ink-300"
                                onChange={(e) => { const x = e.target.files?.[0] ?? null; if (x && (!/^image\/(jpeg|png|webp)$/.test(x.type) || x.size > 3 * 1024 * 1024)) { addToast({ title: "Use a JPEG, PNG or WebP picture up to 3 MB", color: "warning" }); e.target.value = ""; return; } setPhoto(x); }} />
                            <span className="text-[11px] text-ink-500">Optional. Without one, the person gets a placeholder photo until they add theirs.</span>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                        <Input label="Full name" labelPlacement="outside" placeholder="Name" value={f.name} onValueChange={set("name")} isRequired />
                        <Input label="Employee ID" labelPlacement="outside" placeholder="EMP001" value={f.employeeID} onValueChange={set("employeeID")} />
                        <Input label="Email" labelPlacement="outside" type="email" placeholder="name@company.com" value={f.email} onValueChange={set("email")} isRequired className="sm:col-span-2" />
                        {!editing && <Input label="Temporary password" labelPlacement="outside" type="password" placeholder="At least 6 characters" value={f.password} onValueChange={set("password")} isRequired className="sm:col-span-2" />}
                    </div>
                    <p className="eyebrow">Position</p>
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                        <Input label="Designation" labelPlacement="outside" placeholder="Senior Engineer" value={f.designation} onValueChange={set("designation")} isRequired className="sm:col-span-3" />
                        <Input label="Level" labelPlacement="outside" placeholder="L4" value={f.jobLevel} onValueChange={set("jobLevel")} isRequired />
                        <Input label="Band" labelPlacement="outside" placeholder="B2" value={f.band} onValueChange={set("band")} isRequired />
                    </div>
                    <p className="eyebrow">Onboarding</p>
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                        {pick("New joiner", f.newJoiner, set("newJoiner"), [{ key: "yes", label: "Yes — show Onboarding Experience until they submit it" }, { key: "no", label: "No" }])}
                        {f.newJoiner === "yes" && pick("Joining cycle", f.joiningCycle, set("joiningCycle"), [{ key: "APRIL", label: "April cycle" }, { key: "OCTOBER", label: "October cycle" }])}
                    </div>
                    <p className="eyebrow">HR Support</p>
                    <div className="flex flex-col gap-1.5">
                        <span className="text-small font-medium text-foreground">Receives queries for</span>
                        <div><Segmented label="Receives queries for" size="sm" value={f.queryTeam} onChange={set("queryTeam")} options={[{ key: "", label: "None" }, { key: "HR", label: "HR" }, { key: "L_D", label: "L&D" }]} /></div>
                        <p className="text-xs text-ink-500">Employees raise queries to HR or L&D in Support. This person sees and answers the queue of the team picked here. They need to sign in again to see the change.</p>
                    </div>
                    <p className="eyebrow">User type</p>
                    <div role="radiogroup" aria-label="User type" className="-mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {[...USER_TYPES.map((t) => ({ key: t.key as string, label: t.label, hint: t.hint })), ...(untyped.length ? [{ key: "", label: "Other role", hint: "Roles without a user type" }] : [])].map((t) => {
                            const on = f.userType === t.key && (t.key !== "" || !!f.roleID);
                            const none = !rolesOf(t.key).length;
                            return (
                                <button key={t.key || "other"} type="button" role="radio" aria-checked={on} disabled={none} onClick={() => pickType(t.key)}
                                    className={`flex flex-col items-start gap-0.5 border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${on ? "border-brand-500 bg-brand-50 shadow-[inset_3px_0_0_#ff6a1f] dark:bg-brand-500/10" : "border-ink-200 bg-white hover:border-ink-400 dark:border-white/10 dark:bg-ink-900 dark:hover:border-white/30"}`}>
                                    <span className={`text-[13px] font-semibold ${on ? "text-brand-700 dark:text-brand-300" : "text-ink-900 dark:text-white"}`}>{t.label}</span>
                                    <span className="text-[11px] text-ink-500 dark:text-ink-400">{t.hint}</span>
                                </button>
                            );
                        })}
                    </div>
                    {typeRoles.length > 1 && (
                        <div className="flex flex-col gap-1.5">
                            {pick("Access from role", f.roleID, set("roleID"), typeRoles.map((r) => ({ key: String(r.roleId), label: r.roleName })))}
                            <p className="text-xs text-ink-500">{userTypeLabel(f.userType || null)} has more than one role. The role decides which modules they can open.</p>
                        </div>
                    )}
                    <div className="flex flex-col gap-1.5">
                        <span className="text-small font-medium text-foreground">User role <span className="font-normal text-ink-500">(optional)</span></span>
                        <div><Segmented label="User role" size="sm" value={f.userRole} onChange={set("userRole")} options={[{ key: "", label: "None" }, ...USER_ROLES.map((r) => ({ key: r.key as string, label: r.label }))]} /></div>
                    </div>
                    <p className="eyebrow">Department and reporting</p>
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                        {pick("Department", f.departmentID, set("departmentID"), departments.map((d) => ({ key: String(d.departmentId), label: d.name })), true)}
                        {pick("Reporting manager", f.reportingManagerId, set("reportingManagerId"), people.filter((p) => p.userId !== editing?.userID).map((p) => ({ key: String(p.userId), label: p.name })), true)}
                        {pick("Executive Leader", f.elManagerId, set("elManagerId"), people.filter((p) => p.userId !== editing?.userID).map((p) => ({ key: String(p.userId), label: p.name })), true)}
                    </div>
                    <p className="eyebrow">Joining and cycles</p>
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                        <Input label="Joining date" labelPlacement="outside" type="date" value={f.dateOfJoining} onValueChange={setJoined} />
                        {pick("Appraisal cycle", f.appraisalCycle, set("appraisalCycle"), [{ key: "APRIL", label: "April" }, { key: "OCTOBER", label: "October" }])}
                        {pick("Variable cycle", f.variableCycle, set("variableCycle"), [{ key: "QUARTERLY", label: "Quarterly" }, { key: "HALF_YEARLY", label: "Half yearly" }, { key: "ANNUAL", label: "Annual" }])}
                    </div>
                    <p className="-mt-2 text-xs text-ink-500">The joining date fills in the appraisal cycle: joined December–May → April, June–November → October. Variable cycle is how often variable pay is paid out.</p>
                </DrawerBody>
                <DrawerFooter>
                    <Button variant="bordered" onPress={onClose}>Cancel</Button>
                    <Button color="primary" isDisabled={!valid} isLoading={saving} onPress={save}>{editing ? "Save changes" : "Create user"}</Button>
                </DrawerFooter>
            </DrawerContent>
        </Drawer>
    );
}

// ── The tab ──────────────────────────────────────────────────────────────────────────────────────

export default function UsersTab({ catalog, roles, departments, onChanged }: { catalog: ModuleDef[]; roles: RoleRow[]; departments: DepartmentRow[]; onChanged: () => void }) {
    const [users, setUsers] = useState<UserRow[]>([]);
    const [full, setFull] = useState<FullUser[]>([]);
    // "April" / "October" for a user still flagged as a new joiner
    const newOf = (id: number) => { const f = full.find((x) => x.userID === id); return f?.isNewJoiner ? (f.joiningCycle === "APRIL" ? "Apr" : f.joiningCycle === "OCTOBER" ? "Oct" : "") || "New" : ""; };
    const [loading, setLoading] = useState(true);
    const [q, setQ] = useState("");
    const [type, setType] = useState("all");
    const [status, setStatus] = useState<"active" | "inactive" | "all">("active");
    const [accessFor, setAccessFor] = useState<UserRow | null>(null);
    const [form, setForm] = useState<{ open: boolean; editing: FullUser | null }>({ open: false, editing: null });
    // People Hub invitations: pick people (active only, never yourself), confirm, then see who got the email
    const [picked, setPicked] = useState<Set<number>>(new Set());
    const [inviteOpen, setInviteOpen] = useState(false);
    const [inviting, setInviting] = useState(false);
    const [inviteResults, setInviteResults] = useState<InviteResult[] | null>(null);
    const me = useMemo(() => { try { return Number(JSON.parse(localStorage.getItem("authUserLD") || "{}").userID); } catch { return 0; } }, []);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setUsers(await accessApi.users());
            const r = await axios.post(`${API}/users/read?page=0&size=0`, { filter: "", searchText: "", departmentID: null });
            setFull(r.data?.response?.users ?? []);
        } catch (e) { addToast({ title: "Could not load users", description: errorText(e), color: "danger" }); } finally { setLoading(false); }
    }, []);
    useEffect(() => { load(); }, [load]);

    const shown = users.filter((u) =>
        (status === "all" || (status === "active") === u.active) &&
        (type === "all" || u.userType === type || roles.find((r) => r.roleId === u.secondaryRoleId)?.userType === type) &&
        (!q || `${u.name} ${u.email} ${u.employeeId ?? ""}`.toLowerCase().includes(q.toLowerCase())));

    const pickable = (u: UserRow) => u.active && u.userId !== me;
    const shownPickable = shown.filter(pickable);
    const allPicked = shownPickable.length > 0 && shownPickable.every((u) => picked.has(u.userId));
    const togglePick = (id: number) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const toggleAll = () => setPicked((s) => { const n = new Set(s); for (const u of shownPickable) { if (allPicked) n.delete(u.userId); else n.add(u.userId); } return n; });
    const pickedUsers = users.filter((u) => picked.has(u.userId));
    const sendInvites = async () => {
        setInviting(true);
        try {
            const r = await accessApi.invite([...picked]);
            setInviteResults(r.results);
            addToast({ title: r.sent ? `Invitation sent to ${r.sent} ${r.sent === 1 ? "person" : "people"}` : "No invitations sent", description: r.failed ? `${r.failed} could not be sent; see the list.` : undefined, color: r.failed ? (r.sent ? "warning" : "danger") : "success" });
            setPicked(new Set());
            load();
        } catch (e) { addToast({ title: "Could not send invitations", description: errorText(e), color: "danger" }); } finally { setInviting(false); }
    };
    const fmtDay = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

    const toggleStatus = async (u: UserRow) => {
        try {
            await axios.post(`${API}/updateUserStatus`, { userStatus: u.active ? 0 : 1, userIdList: [u.userId] });
            addToast({ title: u.active ? "User deactivated" : "User activated", description: u.name, color: "success" });
            load();
        } catch (e) { addToast({ title: "Could not change status", description: errorText(e), color: "danger" }); }
    };

    const refresh = () => { load(); onChanged(); };
    // the role's own name, when it is not the main role of its user type (e.g. Finance and HR under Admin)
    // a secondary role is shown only when it adds another user type
    const secondType = (u: UserRow) => { const t = u.secondaryRoleName ? userTypeLabel(null, u.secondaryRoleName) : null; return t && t !== userTypeLabel(u.userType, u.roleName) ? t : null; };
    const otherRole = (u: UserRow) => !!u.userType && roles.filter((r) => r.userType === u.userType).sort((a, b) => a.roleId - b.roleId)[0]?.roleId !== u.roleId;

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap items-end gap-3">
                    <Input aria-label="Search users" className="w-64" placeholder="Search name, email, employee ID" startContent={<Search size={14} className="text-ink-400" />} value={q} onValueChange={setQ} isClearable />
                    <Select aria-label="User type" className="w-48" selectedKeys={new Set([type])} onSelectionChange={(k) => setType(String(Array.from(k)[0] ?? "all"))}>
                        {[<SelectItem key="all">All user types</SelectItem>, ...USER_TYPES.map((t) => <SelectItem key={t.key}>{t.label}</SelectItem>)]}
                    </Select>
                    <Segmented label="Status" size="sm" value={status} onChange={setStatus} options={[{ key: "active", label: "Active" }, { key: "inactive", label: "Inactive" }, { key: "all", label: "All" }]} />
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button variant="bordered" startContent={<Send size={14} />} isDisabled={!picked.size} onPress={() => { setInviteResults(null); setInviteOpen(true); }}>
                        Send invitation{picked.size ? ` (${picked.size})` : ""}
                    </Button>
                    <Button color="primary" startContent={<Plus size={14} />} onPress={() => setForm({ open: true, editing: null })}>Add user</Button>
                </div>
            </div>
            {picked.size > 0 && (
                <div className="flex flex-wrap items-center gap-3 border border-brand-200 bg-brand-50/60 px-4 py-2 text-sm dark:border-brand-500/30 dark:bg-brand-500/10">
                    <Mail size={15} className="text-brand-600" />
                    <span><b>{picked.size}</b> selected for a People Hub invitation</span>
                    <button type="button" className="text-xs font-semibold text-brand-600 hover:underline focus-ring" onClick={() => setPicked(new Set())}>Clear</button>
                </div>
            )}

            <div className="overflow-x-auto border border-ink-200 bg-white dark:border-white/10 dark:bg-ink-900">
                <table className="w-full text-sm">
                    <thead><tr className="border-b border-ink-200 bg-ink-50 dark:border-white/10 dark:bg-white/5">
                        <th className="w-10 px-4 py-3 text-left"><Checkbox size="sm" aria-label="Select all shown users" isSelected={allPicked} isIndeterminate={!allPicked && shownPickable.some((u) => picked.has(u.userId))} isDisabled={!shownPickable.length} onValueChange={toggleAll} /></th>
                        {["User", "User type", "Departments", "Access", "Two-factor", "Status", ""].map((h) => <th key={h} className="px-4 py-3 text-left">{h}</th>)}
                    </tr></thead>
                    <tbody>
                        {shown.map((u) => (
                            <tr key={u.userId} className={`border-b border-ink-100 last:border-0 hover:bg-ink-50/60 dark:border-white/5 dark:hover:bg-white/5 ${picked.has(u.userId) ? "bg-brand-50/40 dark:bg-brand-500/5" : ""}`}>
                                <td className="px-4 py-3"><Checkbox size="sm" aria-label={`Select ${u.name}`} isSelected={picked.has(u.userId)} isDisabled={!pickable(u)} onValueChange={() => togglePick(u.userId)} /></td>
                                <td className="px-4 py-3"><Link to={`/profile/${u.userId}`} className="font-semibold text-ink-900 hover:text-brand-600 hover:underline dark:text-white">{u.name}</Link>{newOf(u.userId) && <span className="ml-2 bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">New · {newOf(u.userId)}</span>}<p className="text-xs text-ink-500 dark:text-ink-400">{u.email}</p>
                                    {(u.invitedAt || u.mustChangePassword) && (
                                        <p className="mt-0.5 text-[11px] text-ink-500">
                                            {u.invitedAt ? `Invited ${fmtDay(u.invitedAt)}` : ""}{u.invitedAt ? " · " : ""}
                                            {u.mustChangePassword ? <span className="font-semibold text-amber-600 dark:text-amber-400">Has not set own password yet</span> : "signed in"}
                                        </p>
                                    )}
                                </td>
                                <td className="px-4 py-3">
                                    <p className="flex flex-wrap items-center gap-1.5">
                                        <span>{userTypeLabel(u.userType, u.roleName)}</span>
                                        {u.userRole && <span className="bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">{userRoleLabel(u.userRole)}</span>}
                                    </p>
                                    {(otherRole(u) || secondType(u)) && <p className="text-xs text-ink-500 dark:text-ink-400">{[otherRole(u) && `${u.roleName} role`, secondType(u) && `+ ${secondType(u)}`].filter(Boolean).join(" ")}</p>}
                                </td>
                                <td className="px-4 py-3 text-ink-700 dark:text-ink-200">{u.departments.join(", ") || "—"}</td>
                                <td className="px-4 py-3">{u.hasOverrides ? <Chip size="sm" color="warning" variant="flat">Custom</Chip> : <span className="text-xs text-ink-500">As role</span>}</td>
                                <td className="px-4 py-3">
                                    <Chip size="sm" color={u.twoFactorEffective ? "success" : "default"} variant="flat">{u.twoFactorEffective ? "On" : "Off"}</Chip>
                                    {u.twoFactor !== "default" && <span className="ml-1.5 text-[11px] text-ink-500">set for this user</span>}
                                </td>
                                <td className="px-4 py-3"><Chip size="sm" color={u.active ? "success" : "danger"} variant="dot">{u.active ? "Active" : "Inactive"}</Chip></td>
                                <td className="px-4 py-3">
                                    <div className="flex justify-end gap-1.5">
                                        <Button size="sm" variant="bordered" startContent={<KeyRound size={13} />} onPress={() => setAccessFor(u)}>Access</Button>
                                        <Button size="sm" variant="bordered" isIconOnly aria-label={`Edit ${u.name}`} onPress={() => setForm({ open: true, editing: full.find((f) => f.userID === u.userId) ?? null })}><Pencil size={13} /></Button>
                                        <Button size="sm" variant="bordered" isIconOnly aria-label={u.active ? `Deactivate ${u.name}` : `Activate ${u.name}`} isDisabled={u.roleId === 1 && u.active && users.filter((x) => x.roleId === 1 && x.active).length <= 1} onPress={() => toggleStatus(u)}><Power size={13} /></Button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {!shown.length && <tr><td colSpan={8} className="px-4 py-12 text-center text-ink-500">{loading ? "Loading users…" : "No users match."}</td></tr>}
                    </tbody>
                </table>
            </div>
            <p className="text-xs text-ink-500 dark:text-ink-400">{shown.length} of {users.length} users</p>

            <Modal isOpen={inviteOpen} onOpenChange={(o) => { if (!o && !inviting) setInviteOpen(false); }} size="lg" scrollBehavior="inside">
                <ModalContent>
                    <ModalHeader className="flex flex-col gap-1">
                        <span className="flex items-center gap-2"><Send size={17} className="text-brand-600" />{inviteResults ? "Invitations" : "Send People Hub invitation"}</span>
                        {!inviteResults && <span className="text-xs font-normal text-ink-500">Each person gets an email with a new temporary password and a button to the People Hub sign-in page. Their current password stops working. At first sign-in they must set their own; two-factor sign-in applies after that.</span>}
                    </ModalHeader>
                    <ModalBody>
                        {inviteResults ? (
                            <ul className="divide-y divide-ink-100 text-sm dark:divide-white/5">
                                {inviteResults.map((r) => (
                                    <li key={r.userId} className="flex items-center justify-between gap-3 py-2">
                                        <span><b>{r.name}</b> <span className="text-xs text-ink-500">{r.email}</span></span>
                                        {r.sent ? <Chip size="sm" color="success" variant="flat">Sent</Chip> : <span className="text-xs font-semibold text-rose-600">{r.reason ?? "Not sent"}</span>}
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <ul className="max-h-72 divide-y divide-ink-100 overflow-auto text-sm dark:divide-white/5">
                                {pickedUsers.map((u) => <li key={u.userId} className="py-2"><b>{u.name}</b> <span className="text-xs text-ink-500">{u.email}</span></li>)}
                            </ul>
                        )}
                    </ModalBody>
                    <ModalFooter>
                        {inviteResults ? <Button color="primary" onPress={() => setInviteOpen(false)}>Done</Button> : (
                            <>
                                <Button variant="light" isDisabled={inviting} onPress={() => setInviteOpen(false)}>Cancel</Button>
                                <Button color="primary" startContent={<Send size={14} />} isLoading={inviting} isDisabled={!picked.size} onPress={sendInvites}>Send to {picked.size} {picked.size === 1 ? "person" : "people"}</Button>
                            </>
                        )}
                    </ModalFooter>
                </ModalContent>
            </Modal>

            <AccessCanvas user={accessFor} catalog={catalog} onClose={() => setAccessFor(null)} onChanged={refresh} />
            <UserCanvas open={form.open} editing={form.editing} roles={roles} departments={departments} people={users} onClose={() => setForm({ open: false, editing: null })} onSaved={refresh} />
        </div>
    );
}
