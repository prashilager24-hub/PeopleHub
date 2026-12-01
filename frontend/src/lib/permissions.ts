// Reads the signed-in user's role privileges (stored at login as `roles`).
// One place for UI permission checks; the backend still enforces access on every API.

import { showOnboarding } from "@/lib/onboarding";
import { NAV, hubPageAccess } from "@/peoplehub/nav";

export type Action = "read" | "create" | "update" | "delete";

function privileges(): Record<string, string[]> {
    try {
        const role = JSON.parse(localStorage.getItem("roles") || "{}");
        return JSON.parse(role.rolePrivileges || "{}");
    } catch {
        return {};
    }
}

export function hasModuleAccess(module: string, action: Action = "read"): boolean {
    return privileges()[module]?.includes(action) ?? false;
}

/** Whether the module appears in this session's privileges at all (a session from before the module existed lacks it) */
export function hasModuleKey(module: string): boolean {
    return module in privileges();
}

/** Admin / Super Admin (role 1), from the signed-in user saved at login */
export function isAdminUser(): boolean {
    try {
        return Number(JSON.parse(localStorage.getItem("authUserLD") || "{}").userRole) === 1;
    } catch {
        return false;
    }
}

/** Admin or Super Administrator: every module shows, and pages list everyone's data (from /access/me isSuperAdmin) */
export function seesEverything(): boolean {
    if (isAdminUser()) return true;
    try {
        return JSON.parse(localStorage.getItem("roles") || "{}").isSuperAdmin === true;
    } catch {
        return false;
    }
}

/** The signed-in user's id */
export function myUserId(): number {
    try {
        const u = JSON.parse(localStorage.getItem("authUserLD") || "{}");
        return Number(u.userID ?? u.userId) || 0;
    } catch {
        return 0;
    }
}

/** Menu pages outside People Hub, in the sidebar's order (Appraisal sits right below PMS, the rest at the end) */
const APPRAISAL_HOME: [string, string][] = [["/appraisal", "appr_my"]];
const END_HOME: [string, string][] = [
    ["/access-management", "accessmgmt"], ["/departments", "deptmgmt"], ["/notifications", "notifications"], ["/user-locations", "userLocations"],
    ["/support/onboarding", "hr_onboarding"], ["/support/engagement", "hr_engagement"], ["/support/query", "hr_query"],
];
/** Needs a team by the Hierarchy, which only the server knows: never a landing page */
const TEAM_PAGES = ["/hub/variable-pay/team"];

/**
 * Where the app opens after sign-in and user switch (and the logo goes): the PMS Dashboard, or, for anyone without
 * it, the first page of their own menu. The profile page, open to everyone, when they have no page at all.
 */
export function homePath(): string {
    if (hasModuleAccess("hub_dashboard_pms")) return "/hub/dashboard/pms";
    const me = JSON.parse(localStorage.getItem("authUserLD") || "null");
    const hub = NAV.flatMap((m) => [
        ...(m.children ?? [{ title: m.title, href: m.href!, roles: m.roles }])
            .filter((p) => !("hidden" in p && p.hidden) && !("hold" in p && p.hold) && !TEAM_PAGES.includes(p.href))
            .map((p): [string, string] => [p.href, hubPageAccess(p.href)]),
        ...(m.title === "PMS" ? APPRAISAL_HOME : []),
    ]);
    const first = [...hub, ...END_HOME].find(([path, module]) => hasModuleAccess(module) && (path !== "/support/onboarding" || showOnboarding(me)));
    return first ? first[0] : "/profile";
}
