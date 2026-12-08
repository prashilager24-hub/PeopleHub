/** The sections of My Profile, each with its read-only view and its form (fields as in the Employee Master Information Sheet) */
import { BadgeIndianRupee, Briefcase, Building2, Contact, GraduationCap, HeartHandshake, Home, IdCard, Landmark, Plus, Trash2, User, Users } from "lucide-react";

import { Button, Checkbox } from "@/components/ui";
import {
    BLOOD, EMPLOYMENT, GENDERS, MARITAL, RELATIONS, RESIDENTIAL, YES_NO, check, day, mask,
    type Company, type Nominee, type Place, type SectionKey, type Sheet, type Study,
} from "./api";
import { DateField, Grid, Group, Pick, SectionCard, Secret, Txt, View } from "./ui";

type Save = (section: SectionKey, body: unknown) => Promise<unknown>;
interface Props { sheet: Sheet; save: Save; status: Record<string, { done: number; total: number }> }
const any = (...errs: string[]) => errs.some(Boolean);

// ── Contact (Employee information) ──
export function ContactCard({ sheet, save, name, email }: Props & { name: string; email: string }) {
    return (
        <SectionCard id="contact" icon={<Contact size={18} />} title="Employee information" sub="Name and company email come from the company record"
            value={sheet.basic} canEdit={sheet.canEdit} save={(d) => save("basic", d)}
            invalid={(d) => any(check.mobile(d.mobile), check.email(d.personalEmail))}
            view={(v) => (
                <Grid>
                    <View label="Name">{name}</View>
                    <View label="Company email">{email}</View>
                    <View label="Gender">{v.gender}</View>
                    <View label="Mobile number"><Secret value={v.mobile} masked={mask(v.mobile, 4)} /></View>
                    <View label="Personal email">{v.personalEmail}</View>
                </Grid>
            )}
            form={(d, set) => (
                <Grid>
                    <View label="Name">{name}</View>
                    <View label="Company email">{email}</View>
                    <Pick label="Gender" value={d.gender} options={GENDERS} onChange={(gender) => set({ ...d, gender })} />
                    <Txt label="Mobile number" value={d.mobile} max={10} placeholder="10 digits" onChange={(v) => set({ ...d, mobile: v.replace(/\D/g, "") })} err={check.mobile(d.mobile)} />
                    <Txt label="Personal email" type="email" value={d.personalEmail} onChange={(personalEmail) => set({ ...d, personalEmail })} err={check.email(d.personalEmail)} />
                </Grid>
            )} />
    );
}

// ── Personal information ──
export function PersonalCard({ sheet, save, status }: Props) {
    return (
        <SectionCard id="personal" icon={<User size={18} />} title="Personal information" value={sheet.personal} canEdit={sheet.canEdit} status={status.personal}
            save={(d) => save("personal", d)}
            invalid={(d) => any(check.past(d.dob), check.past(d.marriageDate), check.cm(d.height), check.kg(d.weight), d.marriageDate && d.dob && d.marriageDate < d.dob ? "x" : "")}
            view={(v) => (
                <Grid>
                    <View label="Date of birth">{day(v.dob)}</View>
                    <View label="Birthday (celebrated on)">{day(v.birthday)}</View>
                    <View label="Blood group">{v.bloodGroup}</View>
                    <View label="Father's name">{v.fatherName}</View>
                    <View label="Marital status">{v.maritalStatus}</View>
                    {v.maritalStatus === "Married" && <><View label="Spouse name">{v.spouseName}</View><View label="Marriage date">{day(v.marriageDate)}</View></>}
                    <View label="Nationality">{v.nationality}</View>
                    <View label="Residential status">{v.residentialStatus}</View>
                    <View label="Country of origin">{v.countryOfOrigin}</View>
                    <View label="Religion">{v.religion}</View>
                    <View label="Physically challenged">{v.physicallyChallenged}</View>
                    <View label="Height">{v.height && `${v.height} cm`}</View>
                    <View label="Weight">{v.weight && `${v.weight} kg`}</View>
                </Grid>
            )}
            form={(d, set) => {
                const married = d.maritalStatus === "Married";
                return (
                    <Grid>
                        <DateField label="Date of birth" value={d.dob} onChange={(dob) => set({ ...d, dob })} err={check.past(d.dob)} />
                        <DateField label="Birthday (celebrated on, if different)" value={d.birthday} future onChange={(birthday) => set({ ...d, birthday })} />
                        <Pick label="Blood group" value={d.bloodGroup} options={BLOOD} onChange={(bloodGroup) => set({ ...d, bloodGroup })} />
                        <Txt label="Father's name" value={d.fatherName} max={120} onChange={(fatherName) => set({ ...d, fatherName })} />
                        <Pick label="Marital status" value={d.maritalStatus} options={MARITAL} onChange={(maritalStatus) => set({ ...d, maritalStatus })} />
                        {married && <Txt label="Spouse name" value={d.spouseName} max={120} onChange={(spouseName) => set({ ...d, spouseName })} />}
                        {married && <DateField label="Marriage date" value={d.marriageDate} onChange={(marriageDate) => set({ ...d, marriageDate })} err={check.past(d.marriageDate) || (d.marriageDate && d.dob && d.marriageDate < d.dob ? "Must be after the date of birth" : "")} />}
                        <Txt label="Nationality" value={d.nationality} placeholder="e.g. Indian" max={60} onChange={(nationality) => set({ ...d, nationality })} />
                        <Pick label="Residential status" value={d.residentialStatus} options={RESIDENTIAL} onChange={(residentialStatus) => set({ ...d, residentialStatus })} />
                        <Txt label="Country of origin" value={d.countryOfOrigin} placeholder="e.g. India" max={60} onChange={(countryOfOrigin) => set({ ...d, countryOfOrigin })} />
                        <Txt label="Religion" value={d.religion} max={60} onChange={(religion) => set({ ...d, religion })} />
                        <Pick label="Physically challenged" value={d.physicallyChallenged} options={YES_NO} onChange={(physicallyChallenged) => set({ ...d, physicallyChallenged })} />
                        <Txt label="Height (cm)" value={d.height} max={5} placeholder="e.g. 170" onChange={(height) => set({ ...d, height })} err={check.cm(d.height)} />
                        <Txt label="Weight (kg)" value={d.weight} max={5} placeholder="e.g. 65" onChange={(weight) => set({ ...d, weight })} err={check.kg(d.weight)} />
                    </Grid>
                );
            }} />
    );
}

// ── Address ──
const placeView = (p: Place) => (
    <Grid cols={2}>
        <View label="Name" wide>{p.name}</View>
        <View label="Address" wide>{p.line}</View>
        <View label="City">{p.city}</View>
        <View label="State">{p.state}</View>
        <View label="Country">{p.country}</View>
        <View label="Pincode">{p.pincode}</View>
    </Grid>
);
const placeForm = (p: Place, set: (p: Place) => void) => (
    <Grid cols={2}>
        <div className="sm:col-span-2"><Txt label="Name (as on the address)" value={p.name} max={120} onChange={(name) => set({ ...p, name })} /></div>
        <div className="sm:col-span-2"><Txt label="Address" placeholder="House / flat, street, area" value={p.line} max={400} onChange={(line) => set({ ...p, line })} /></div>
        <Txt label="City" value={p.city} max={80} onChange={(city) => set({ ...p, city })} />
        <Txt label="State" value={p.state} max={80} onChange={(state) => set({ ...p, state })} />
        <Txt label="Country" value={p.country} max={60} onChange={(country) => set({ ...p, country })} />
        <Txt label="Pincode" value={p.pincode} max={6} placeholder="6 digits" onChange={(v) => set({ ...p, pincode: v.replace(/\D/g, "") })} err={check.pincode(p.pincode)} />
    </Grid>
);
export function AddressCard({ sheet, save, status }: Props) {
    return (
        <SectionCard id="address" icon={<Home size={18} />} title="Address" value={sheet.address} canEdit={sheet.canEdit} status={status.address}
            save={(d) => save("address", d)}
            invalid={(d) => any(check.pincode(d.present.pincode), d.permanent.sameAsPresent ? "" : check.pincode(d.permanent.pincode))}
            view={(v) => (
                <div className="grid gap-6 lg:grid-cols-2">
                    <Group title="Present address">{placeView(v.present)}</Group>
                    <Group title="Permanent address" right={v.permanent.sameAsPresent ? <span className="text-[11px] font-semibold text-ink-500">Same as present</span> : undefined}>{placeView(v.permanent)}</Group>
                </div>
            )}
            form={(d, set) => (
                <div className="grid gap-6 lg:grid-cols-2">
                    <Group title="Present address">{placeForm(d.present, (present) => set({ ...d, present, permanent: d.permanent.sameAsPresent ? { ...present, sameAsPresent: true } : d.permanent }))}</Group>
                    <Group title="Permanent address" right={<Checkbox size="sm" isSelected={!!d.permanent.sameAsPresent} onValueChange={(on) => set({ ...d, permanent: on ? { ...d.present, sameAsPresent: true } : { ...d.permanent, sameAsPresent: false } })}>Same as present</Checkbox>}>
                        {d.permanent.sameAsPresent ? <p className="text-sm text-ink-500">The permanent address is the same as the present address.</p> : placeForm(d.permanent, (permanent) => set({ ...d, permanent }))}
                    </Group>
                </div>
            )} />
    );
}

// ── Family: emergency contact and nominees ──
export function EmergencyCard({ sheet, save }: Props) {
    return (
        <SectionCard id="emergency" icon={<HeartHandshake size={18} />} title="Emergency contact" sub="Who we call if something happens at work" value={sheet.emergency} canEdit={sheet.canEdit}
            save={(d) => save("emergency", d)} invalid={(d) => any(check.mobile(d.mobile))}
            view={(v) => (<Grid><View label="Name">{v.name}</View><View label="Relationship">{v.relationship}</View><View label="Mobile number">{v.mobile}</View></Grid>)}
            form={(d, set) => (
                <Grid>
                    <Txt label="Name" value={d.name} max={120} onChange={(name) => set({ ...d, name })} />
                    <Pick label="Relationship" value={d.relationship} options={RELATIONS} onChange={(relationship) => set({ ...d, relationship })} />
                    <Txt label="Mobile number" value={d.mobile} max={10} placeholder="10 digits" onChange={(v) => set({ ...d, mobile: v.replace(/\D/g, "") })} err={check.mobile(d.mobile)} />
                </Grid>
            )} />
    );
}

const total = (l: Nominee[]) => l.reduce((s, n) => s + (Number(n.percent) || 0), 0);
export function NomineesCard({ sheet, save }: Props) {
    // a new list starts with the family from Personal information
    const starter = (): Nominee[] => {
        const p = sheet.personal;
        const l: Nominee[] = [{ relation: "Father", name: p.fatherName, dob: "", percent: "" }, { relation: "Mother", name: "", dob: "", percent: "" }];
        if (p.maritalStatus === "Married") l.push({ relation: "Spouse", name: p.spouseName, dob: "", percent: "" });
        return l;
    };
    return (
        <SectionCard id="nominees" icon={<Users size={18} />} title="Nominee details" sub="Family members and each one's share (shares add up to 100%)"
            value={sheet.nominees.length ? sheet.nominees : []} canEdit={sheet.canEdit} save={(d) => save("nominees", { list: d.filter((n) => n.name.trim()) })}
            invalid={(d) => { const l = d.filter((n) => n.name.trim()); return any(...l.map((n) => check.past(n.dob))) || (l.some((n) => n.percent) && Math.abs(total(l) - 100) > 0.01); }}
            view={(v) => v.length ? (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead><tr className="border-b border-ink-100 text-left dark:border-white/10">{["Relation", "Name", "Date of birth", "Share"].map((h) => <th key={h} className="px-2 py-2">{h}</th>)}</tr></thead>
                        <tbody>{v.map((n, i) => (
                            <tr key={i} className="border-b border-ink-50 last:border-0 dark:border-white/5">
                                <td className="px-2 py-2.5 text-ink-600 dark:text-ink-300">{n.relation}</td><td className="px-2 py-2.5 font-semibold">{n.name}</td>
                                <td className="px-2 py-2.5">{day(n.dob) || "—"}</td><td className="px-2 py-2.5 font-semibold">{n.percent ? `${n.percent}%` : "—"}</td>
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            ) : <p className="text-sm text-ink-500">No nominees added yet.</p>}
            start={(v) => (v.length ? v : starter())}
            form={(d, set) => {
                const sum = total(d.filter((n) => n.name.trim()));
                const upd = (i: number, n: Partial<Nominee>) => set(d.map((x, k) => (k === i ? { ...x, ...n } : x)));
                return (
                    <div className="flex flex-col gap-3">
                        {d.map((n, i) => (
                            <div key={i} className="grid items-start gap-3 border border-ink-100 p-3 dark:border-white/10 sm:grid-cols-[150px_1fr_170px_110px_auto]">
                                <Pick label="Relation" value={n.relation} options={RELATIONS} onChange={(relation) => upd(i, { relation })} />
                                <Txt label="Name" value={n.name} max={120} onChange={(name) => upd(i, { name })} />
                                <DateField label="Date of birth" value={n.dob} onChange={(dob) => upd(i, { dob })} err={check.past(n.dob)} />
                                <Txt label="Share %" value={n.percent} max={6} placeholder="e.g. 50" onChange={(v) => upd(i, { percent: v.replace(/[^\d.]/g, "") })} />
                                <button type="button" onClick={() => set(d.filter((_, k) => k !== i))} aria-label="Remove nominee" className="mt-6 flex h-8 w-8 items-center justify-center text-ink-400 hover:bg-rose-50 hover:text-rose-600 focus-ring"><Trash2 size={15} /></button>
                            </div>
                        ))}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <Button size="sm" variant="light" startContent={<Plus size={14} />} isDisabled={d.length >= 10} onPress={() => set([...d, { relation: "", name: "", dob: "", percent: "" }])}>Add nominee</Button>
                            <span className={`text-sm font-semibold ${sum === 0 || Math.abs(sum - 100) < 0.01 ? "text-emerald-600" : "text-rose-600"}`}>Total share: {sum}%{sum !== 0 && Math.abs(sum - 100) >= 0.01 && " (must be 100%)"}</span>
                        </div>
                    </div>
                );
            }} />
    );
}

// ── Accounts & statutory ──
export function IdentityCard({ sheet, save }: Props) {
    return (
        <SectionCard id="identity" icon={<IdCard size={18} />} title="Aadhaar & PAN" value={sheet.identity} canEdit={sheet.canEdit} save={(d) => save("identity", d)}
            invalid={(d) => any(check.aadhaar(d.aadhaar), check.pan(d.pan))}
            view={(v) => (<Grid><View label="Aadhaar number"><Secret value={v.aadhaar.replace(/(\d{4})(?=\d)/g, "$1 ")} masked={mask(v.aadhaar, 4, 4)} /></View><View label="PAN number"><Secret value={v.pan} masked={mask(v.pan, 2)} /></View></Grid>)}
            form={(d, set) => (
                <Grid>
                    <Txt label="Aadhaar number" value={d.aadhaar} max={12} placeholder="12 digits" onChange={(v) => set({ ...d, aadhaar: v.replace(/\D/g, "") })} err={check.aadhaar(d.aadhaar)} />
                    <Txt label="PAN number" value={d.pan} max={10} upper placeholder="ABCDE1234F" onChange={(pan) => set({ ...d, pan: pan.replace(/\s/g, "") })} err={check.pan(d.pan)} />
                </Grid>
            )} />
    );
}
export function BankCard({ sheet, save }: Props) {
    return (
        <SectionCard id="bank" icon={<Landmark size={18} />} title="Bank details" sub="The salary account" value={sheet.bank} canEdit={sheet.canEdit} save={(d) => save("bank", d)}
            invalid={(d) => any(check.ifsc(d.ifsc), check.account(d.account))}
            view={(v) => (<Grid><View label="Bank name">{v.name}</View><View label="IFSC code">{v.ifsc}</View><View label="Account number"><Secret value={v.account} masked={mask(v.account, 4)} /></View></Grid>)}
            form={(d, set) => (
                <Grid>
                    <Txt label="Bank name" value={d.name} max={120} placeholder="e.g. HDFC Bank" onChange={(name) => set({ ...d, name })} />
                    <Txt label="IFSC code" value={d.ifsc} max={11} upper placeholder="HDFC0001234" onChange={(ifsc) => set({ ...d, ifsc: ifsc.replace(/\s/g, "") })} err={check.ifsc(d.ifsc)} />
                    <Txt label="Account number" value={d.account} max={18} onChange={(v) => set({ ...d, account: v.replace(/\D/g, "") })} err={check.account(d.account)} />
                </Grid>
            )} />
    );
}
export function PfCard({ sheet, save }: Props) {
    return (
        <SectionCard id="pf" icon={<BadgeIndianRupee size={18} />} title="PF & UAN" value={sheet.pf} canEdit={sheet.canEdit} save={(d) => save("pf", d)}
            invalid={(d) => any(check.uan(d.uan), check.pf(d.pfNumber))}
            view={(v) => (<Grid><View label="UAN number">{v.uan}</View><View label="PF number">{v.pfNumber}</View></Grid>)}
            form={(d, set) => (
                <Grid>
                    <Txt label="UAN number" value={d.uan} max={12} placeholder="12 digits" onChange={(v) => set({ ...d, uan: v.replace(/\D/g, "") })} err={check.uan(d.uan)} />
                    <Txt label="PF number" value={d.pfNumber} max={30} upper placeholder="e.g. KN/BNG/1234567/000/0001234" onChange={(pfNumber) => set({ ...d, pfNumber })} err={check.pf(d.pfNumber)} />
                </Grid>
            )} />
    );
}

// ── Education & experience ──
const studyView = (s: Study) => (
    <Grid cols={2}>
        <View label="Institute" wide>{s.institute}</View>
        <View label="Qualification area">{s.area}</View>
        <View label="Duration">{s.from || s.to ? `${s.from || "?"} – ${s.to || "?"}` : ""}</View>
    </Grid>
);
const studyForm = (s: Study, set: (s: Study) => void) => {
    const order = s.from && s.to && +s.to < +s.from ? "Must be after From" : "";
    return (
        <Grid cols={2}>
            <div className="sm:col-span-2"><Txt label="Institute" value={s.institute} max={200} onChange={(institute) => set({ ...s, institute })} /></div>
            <div className="sm:col-span-2"><Txt label="Qualification area" placeholder="e.g. B.E. Computer Science" value={s.area} max={120} onChange={(area) => set({ ...s, area })} /></div>
            <Txt label="From (year)" value={s.from} max={4} placeholder="YYYY" onChange={(v) => set({ ...s, from: v.replace(/\D/g, "") })} err={check.year(s.from)} />
            <Txt label="To (year)" value={s.to} max={4} placeholder="YYYY" onChange={(v) => set({ ...s, to: v.replace(/\D/g, "") })} err={check.year(s.to) || order} />
        </Grid>
    );
};
const studyBad = (s: Study) => any(check.year(s.from), check.year(s.to), s.from && s.to && +s.to < +s.from ? "x" : "");
export function EducationCard({ sheet, save, status }: Props) {
    return (
        <SectionCard id="education" icon={<GraduationCap size={18} />} title="Education" value={sheet.education} canEdit={sheet.canEdit} status={status.education}
            save={(d) => save("education", d)} invalid={(d) => studyBad(d.ug) || studyBad(d.pg)}
            view={(v) => (<div className="grid gap-6 lg:grid-cols-2"><Group title="Undergraduate (UG)">{studyView(v.ug)}</Group><Group title="Postgraduate (PG)">{studyView(v.pg)}</Group></div>)}
            form={(d, set) => (
                <div className="grid gap-6 lg:grid-cols-2">
                    <Group title="Undergraduate (UG)">{studyForm(d.ug, (ug) => set({ ...d, ug }))}</Group>
                    <Group title="Postgraduate (PG)" right={<span className="text-[11px] text-ink-400">If any</span>}>{studyForm(d.pg, (pg) => set({ ...d, pg }))}</Group>
                </div>
            )} />
    );
}
export function PreviousCard({ sheet, save }: Props) {
    const blank: Company = { company: "", joined: "", relieved: "" };
    return (
        <SectionCard id="previous" icon={<Building2 size={18} />} title="Previous companies" sub="Newest first" value={sheet.previous} canEdit={sheet.canEdit}
            save={(d) => save("previous", { list: d.filter((c) => c.company.trim() || c.joined || c.relieved) })}
            invalid={(d) => d.some((c) => (c.joined || c.relieved) && !c.company.trim()) || d.some((c) => any(check.past(c.joined), check.past(c.relieved), c.joined && c.relieved && c.relieved < c.joined ? "x" : ""))}
            view={(v) => v.length ? (
                <ol className="relative flex flex-col gap-4 border-l-2 border-ink-100 pl-5 dark:border-white/10">
                    {v.map((c, i) => (
                        <li key={i} className="relative">
                            <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white bg-brand-500 dark:border-ink-900" aria-hidden />
                            <p className="text-sm font-bold text-ink-900 dark:text-white">{c.company}</p>
                            <p className="text-xs text-ink-500">{day(c.joined) || "?"} – {day(c.relieved) || "?"}</p>
                        </li>
                    ))}
                </ol>
            ) : <p className="text-sm text-ink-500">No previous companies added. Leave this empty if TapMind is your first job.</p>}
            start={(v) => (v.length ? v : [blank])}
            form={(list, set) => {
                const upd = (i: number, c: Partial<Company>) => set(list.map((x, k) => (k === i ? { ...x, ...c } : x)));
                return (
                    <div className="flex flex-col gap-3">
                        {list.map((c, i) => (
                            <div key={i} className="grid items-start gap-3 border border-ink-100 p-3 dark:border-white/10 sm:grid-cols-[1fr_170px_170px_auto]">
                                <Txt label="Name of the company" value={c.company} max={200} onChange={(company) => upd(i, { company })} err={(c.joined || c.relieved) && !c.company.trim() ? "Enter the company name" : ""} />
                                <DateField label="Date of joining" value={c.joined} onChange={(joined) => upd(i, { joined })} err={check.past(c.joined)} />
                                <DateField label="Date of relieving" value={c.relieved} onChange={(relieved) => upd(i, { relieved })} err={check.past(c.relieved) || (c.joined && c.relieved && c.relieved < c.joined ? "Must be after joining" : "")} />
                                <button type="button" onClick={() => set(list.filter((_, k) => k !== i))} aria-label="Remove company" className="mt-6 flex h-8 w-8 items-center justify-center text-ink-400 hover:bg-rose-50 hover:text-rose-600 focus-ring"><Trash2 size={15} /></button>
                            </div>
                        ))}
                        <Button size="sm" variant="light" className="self-start" startContent={<Plus size={14} />} isDisabled={list.length >= 15} onPress={() => set([...list, blank])}>Add company</Button>
                    </div>
                );
            }} />
    );
}

// ── Employment & job (from the company record) ──
export interface Company0 { employeeId: string | null; designation: string | null; jobLevel: string | null; band: string | null; departments: { name: string; primaryDepartment: string | null }[]; reportingManager: { name: string; designation: string | null } | null; executiveLeader: { name: string; designation: string | null } | null; appraisalCycle: string | null; email: string }
export function JobCard({ c, sheet, role }: { c: Company0; sheet: Sheet; role: string }) {
    const person = (p: Company0["reportingManager"]) => (p ? <>{p.name}{p.designation && <span className="text-ink-500"> · {p.designation}</span>}</> : null);
    return (
        <SectionCard id="job" icon={<Briefcase size={18} />} title="Employment & job" locked="Managed by HR" value={c}
            view={(v) => (
                <Grid>
                    <View label="Employee ID">{v.employeeId}</View>
                    <View label="Designation">{v.designation}</View>
                    <View label="Department">{v.departments.map((d) => (d.primaryDepartment ? `${d.primaryDepartment} · ${d.name}` : d.name)).join(", ")}</View>
                    <View label="Level / Band">{[v.jobLevel && `Level ${v.jobLevel}`, v.band && `Band ${v.band}`].filter(Boolean).join(" · ")}</View>
                    <View label="Role">{role}</View>
                    <View label="Employment type">{EMPLOYMENT[sheet.job.employmentType] ?? sheet.job.employmentType}</View>
                    <View label="Date of joining">{day(sheet.job.joinedOn)}</View>
                    <View label="Work location">{sheet.job.workLocation}</View>
                    <View label="Company email">{v.email}</View>
                    <View label="Reporting manager">{person(v.reportingManager)}</View>
                    <View label="Executive Leader (EL)">{person(v.executiveLeader)}</View>
                    <View label="Appraisal cycle">{v.appraisalCycle?.replace(/_/g, " ").toLowerCase().replace(/^./, (x) => x.toUpperCase())}</View>
                </Grid>
            )} />
    );
}

