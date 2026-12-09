import { hasModuleAccess, seesEverything } from "@/lib/permissions";

/** The Idea Box pages: menu links and their Access Management ids (server catalog: hubg_idea_box, hub_ideabox_my, hub_ideabox_all) */
export const IDEA_BOX_GROUP = "Idea Box";
export const MY_IDEAS_PAGE = { title: "My Ideas", href: "/hub/ideabox/my", access: "hub_ideabox_my" } as const;
export const ALL_IDEAS_PAGE = { title: "All Ideas", href: "/hub/ideabox/all", access: "hub_ideabox_all" } as const;

/** TapMind dark button with the orange hover (same as the PMS pages) */
export const DARK_BTN = "!bg-ink-900 !text-white !border-ink-900 data-[hover=true]:!bg-brand-500 data-[hover=true]:!border-brand-500 dark:!bg-white/10 dark:!border-white/20";

const userType = (): string => {
  try { return String(JSON.parse(localStorage.getItem("authUserLD") || "{}").userType ?? ""); } catch { return ""; }
};

/** All Ideas: the Super Admin, HR Operations and Executive Leaders (through Access Management); never the Admin user type */
export function canSeeAllIdeas(): boolean {
  const t = userType();
  if (t === "ADMIN") return false;
  if (t === "SUPER_ADMIN") return true;
  return hasModuleAccess(ALL_IDEAS_PAGE.access) || seesEverything();
}

/** Moving an idea to In review / Implemented / Rejected: Executive Leaders and the Super Admin (the update action of All Ideas) */
export function canReviewIdeas(): boolean {
  const t = userType();
  if (t === "ADMIN") return false;
  return t === "SUPER_ADMIN" || hasModuleAccess(ALL_IDEAS_PAGE.access, "update");
}


/** The idea activity log (every step of an idea): the Super Admin only */
export function isIdeaSuperAdmin(): boolean {
  return userType() === "SUPER_ADMIN";
}
