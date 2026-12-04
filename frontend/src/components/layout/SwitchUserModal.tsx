import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Users } from "lucide-react";

import {
    Button,
    Drawer,
    DrawerBody,
    DrawerContent,
    DrawerFooter,
    DrawerHeader,
    Input,
    addToast,
    useDisclosure,
} from "@/components/ui";
import { getCurrentUser, getOriginalUser, switchToUser } from "../../lib/userSwitch";
import { homePath } from "@/lib/permissions";

// Topbar "Switch User" (requirements ADM-01–ADM-03): pick a user type, then a person of that type (by sub department),
// and open the app as that person. The "Viewing as … / Return" banner comes from SwitchedUserBanner.

type UserType = "SUPER_ADMIN" | "ADMIN" | "FINANCE" | "HR" | "EL" | "FL" | "MANAGER" | "LEAD" | "EMPLOYEE" | "INTERN";
interface Person { id: number; name: string; email: string; role: string; subDepartment: string; financeHead: boolean; types: UserType[] }
const TYPES: [UserType, string][] = [
    ["SUPER_ADMIN", "Super Admin"], ["ADMIN", "Admin"], ["FINANCE", "Finance"], ["HR", "HR"], ["EL", "EL"], ["FL", "FL"],
    ["MANAGER", "Manager"], ["LEAD", "Lead"], ["EMPLOYEE", "Employee"], ["INTERN", "Intern"],
];
const LAST = "switch-user-type";

const API = "/t2.0/authentificationUtilization";

/** The real signed-in admin — while switched, the active session belongs to the target user */
const adminUser = () => getOriginalUser() ?? getCurrentUser();

export function canSwitchUser() {
    // Only the Super Admin user type (the Admin role does not get it); the server checks it too. userType comes with the sign-in.
    return (adminUser() as { userType?: string } | null)?.userType === "SUPER_ADMIN";
}

export default function SwitchUserModal() {
    const { isOpen, onOpen, onOpenChange, onClose } = useDisclosure();
    const navigate = useNavigate();

    const [people, setPeople] = useState<Person[] | null>(null);
    const [type, setType] = useState<UserType | "">(() => { try { return (localStorage.getItem(LAST) as UserType) || ""; } catch { return ""; } });
    const [search, setSearch] = useState("");
    const [userId, setUserId] = useState<string>("");
    const [switching, setSwitching] = useState(false);

    // loaded each time the drawer opens, so new people and role changes show
    useEffect(() => {
        if (!isOpen) return;
        axios.get(`${API}/user/switch-options`, { headers: { Authorization: `Bearer ${adminUser()?.token ?? ""}` } })
            .then((res) => setPeople(res.data?.response ?? []))
            .catch((e) => { setPeople([]); addToast({ title: "Could not load the users", description: e?.response?.data?.message, color: "danger" }); });
    }, [isOpen]);

    const pickType = (t: UserType) => { setType(t); setUserId(""); setSearch(""); try { localStorage.setItem(LAST, t); } catch { /* private window */ } };
    const reset = () => { setUserId(""); setSearch(""); };
    const q = search.trim().toLowerCase();
    // the people of the chosen type, under their sub department
    const groups = useMemo(() => {
        const m = new Map<string, Person[]>();
        for (const p of people ?? []) {
            if (!type || !p.types.includes(type) || (q && !`${p.name} ${p.email} ${p.subDepartment}`.toLowerCase().includes(q))) continue;
            const k = p.subDepartment || "No sub department";
            m.set(k, [...(m.get(k) ?? []), p]);
        }
        return [...m.entries()].sort((a, b) => Number(a[0] === "No sub department") - Number(b[0] === "No sub department") || a[0].localeCompare(b[0]));
    }, [people, type, q]);
    const count = (t: UserType) => (people ?? []).filter((p) => p.types.includes(t)).length;

    const handleSwitch = async () => {
        if (!userId) return;
        setSwitching(true);
        try {
            await switchToUser(Number(userId), adminUser()?.token ?? "");
            const name = people?.find((u) => String(u.id) === userId)?.name ?? "the selected user";
            addToast({ title: "Switched user", description: `You are now viewing Taskly as ${name}.`, color: "success" });
            reset();
            onClose();
            navigate(homePath());
            // Every page reads the active user from storage on mount — reload so they all pick it up
            window.location.reload();
        } catch (err: any) {
            addToast({
                title: "Switch failed",
                description: err?.response?.data?.message || "Could not switch to that user.",
                color: "danger",
            });
        } finally {
            setSwitching(false);
        }
    };

    if (!canSwitchUser()) return null;

    const row = (active: boolean) =>
        `flex w-full items-center justify-between border px-3 py-2.5 text-left text-sm transition-colors focus-ring ${
            active
                ? "border-brand-600 bg-brand-50 font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                : "border-ink-200 text-ink-800 hover:border-brand-500 dark:border-white/10 dark:text-ink-100"
        }`;

    // Plain lists inside the canvas (no pop-up menus), so picking a type never dismisses it
    return (
        <>
            <Button size="sm" variant="bordered" startContent={<Users size={14} />} onPress={onOpen}>
                Switch User
            </Button>

            <Drawer isOpen={isOpen} onOpenChange={(open) => { if (!open) reset(); onOpenChange(); }} size="md">
                <DrawerContent>
                    <DrawerHeader className="flex flex-col gap-1">
                        <span className="eyebrow">Admin</span>
                        <span>Switch user</span>
                    </DrawerHeader>
                    <DrawerBody className="gap-6">
                        <section className="flex flex-col gap-2">
                            <p className="eyebrow">1 · User type</p>
                            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="User type">
                                {TYPES.map(([key, label]) => (
                                    <button key={key} type="button" role="radio" aria-checked={type === key} className={row(type === key)} onClick={() => pickType(key)}>
                                        <span>{label}</span>
                                        <span className="text-xs font-normal tabular-nums text-ink-500 dark:text-ink-400">{people ? count(key) : "…"}</span>
                                    </button>
                                ))}
                            </div>
                        </section>

                        <section className="flex min-h-0 flex-1 flex-col gap-2">
                            <p className="eyebrow">2 · User</p>
                            <Input size="sm" placeholder="Search name, email or sub department" value={search} onValueChange={setSearch} isDisabled={!type} />
                            <div className="flex flex-col gap-4 overflow-y-auto">
                                {type && groups.map(([sub, list]) => (
                                    <div key={sub} className="flex flex-col gap-1.5">
                                        <p className="text-xs font-semibold text-ink-500 dark:text-ink-400">{sub}</p>
                                        {list.map((u) => (
                                            <button key={u.id} type="button" aria-pressed={String(u.id) === userId} className={row(String(u.id) === userId)} onClick={() => setUserId(String(u.id))}>
                                                <span className="min-w-0"><span className="block truncate">{u.name}</span><span className="block truncate text-xs font-normal text-ink-500 dark:text-ink-400">{u.email}</span></span>
                                                <span className="ml-3 shrink-0 text-xs font-normal text-ink-500 dark:text-ink-400">{type === "FINANCE" && u.financeHead ? "Finance Head" : u.types.filter((t) => t !== type).map((t) => TYPES.find(([k]) => k === t)![1]).join(", ")}</span>
                                            </button>
                                        ))}
                                    </div>
                                ))}
                                {!type && <p className="text-xs text-ink-500 dark:text-ink-400">Choose a user type first.</p>}
                                {type && !people && <p className="text-xs text-ink-500 dark:text-ink-400">Loading users…</p>}
                                {type && people && !groups.length && <p className="text-xs text-ink-500 dark:text-ink-400">{q ? "No matching user." : "No active users of this type."}</p>}
                            </div>
                        </section>
                    </DrawerBody>
                    <DrawerFooter>
                        <Button variant="bordered" onPress={() => { reset(); onClose(); }}>Cancel</Button>
                        <Button color="primary" isDisabled={!userId} isLoading={switching} onPress={handleSwitch}>
                            Switch
                        </Button>
                    </DrawerFooter>
                </DrawerContent>
            </Drawer>
        </>
    );
}
