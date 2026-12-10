/** People Hub modules (from the PeopleHub blueprint). All links live under /hub. */
import {
  BadgeIndianRupee,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  GraduationCap,
  LayoutDashboard,
  Lightbulb,
  Laptop,
  House,
  ListTodo,
  Megaphone,
  Palette,
  PartyPopper,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react"

import type { Role } from "@/peoplehub/lib/role"
export type { Role }

export type NavLeaf = {
  title: string
  href: string
  /** Who can see this item. Mirrors the "Role" column of the PeopleHub module sheet. */
  roles: Role[]
  /** Feature parked by the business (shown greyed out). */
  hold?: boolean
  /** Not in the menu for anyone, Super Admin included; the page itself still works by its link */
  hidden?: boolean
  /** A small heading in its section the page sits under, e.g. Marketing & Events → CSR → Mixers */
  group?: string
}

export type NavModule = {
  title: string
  icon: LucideIcon
  /** Single-page modules link directly; others expand into children. */
  href?: string
  roles: Role[]
  children?: NavLeaf[]
}

const both: Role[] = ["admin", "employee"]
const admin: Role[] = ["admin"]

export const NAV: NavModule[] = [
  // The home page every person lands on: only their own details, leave and calendar
  { title: "My Space", icon: House, href: "/hub/home", roles: both },
  {
    title: "Dashboard",
    icon: LayoutDashboard,
    roles: both,
    children: [
      { title: "HRMS Dashboard", href: "/hub/dashboard/hrms", roles: both },
      { title: "PMS Dashboard", href: "/hub/dashboard/pms", roles: both },
    ],
  },
  {
    title: "PMS",
    icon: ListTodo,
    roles: both,
    children: [
      { title: "Daily Tasks", href: "/hub/taskly/daily-tasks", roles: both, hidden: true },
      { title: "Worklog", href: "/hub/taskly/worklog", roles: both, hold: true, hidden: true },
      { title: "Target & Goals", href: "/hub/taskly/goals", roles: both },
      { title: "PMS Weightage", href: "/hub/taskly/weightage", roles: both },
      { title: "EPA Review", href: "/hub/taskly/epa-review", roles: both },
    ],
  },
  // Sidebar order: PMS → Appraisal (Taskly's, placed by components/layout/Sidebar.tsx) → Variable Pay → Growth & Rewards
  {
    title: "Variable Pay",
    icon: Wallet,
    roles: both,
    children: [
      { title: "My Variable Pay", href: "/hub/variable-pay/my", roles: both },
      { title: "Team Variable Pay", href: "/hub/variable-pay/team", roles: both },
      { title: "Variable Pay Overview", href: "/hub/variable-pay/finance", roles: admin },
      { title: "Eligibility", href: "/hub/variable-pay/eligibility", roles: admin },
    ],
  },
  {
    title: "Growth & Rewards",
    icon: ChartNoAxesCombined,
    roles: both,
    children: [
      { title: "Performance Bonus", href: "/hub/pms/performance-bonus", roles: both },
      { title: "R&R", href: "/hub/pms/rnr", roles: both },
    ],
  },
  {
    title: "HRMS",
    icon: UsersRound,
    roles: both,
    children: [
      { title: "Onboarding", href: "/hub/hrms/onboarding", roles: admin },
      { title: "Probation", href: "/hub/hrms/probation", roles: both },
      { title: "Exit (F&F)", href: "/hub/hrms/exit", roles: both },
      { title: "Leave", href: "/hub/hrms/leave", roles: both },
      { title: "Attendance", href: "/hub/hrms/attendance", roles: both },
      { title: "Team Change Request", href: "/hub/hrms/team-change", roles: both },
      { title: "Company Documents", href: "/hub/hrms/documents/company", roles: both, group: "Document Centre" },
      { title: "Employee Documents", href: "/hub/hrms/documents/employee", roles: both, group: "Document Centre" },
      { title: "My Documents", href: "/hub/hrms/documents/mine", roles: both, group: "Document Centre" },
      { title: "Org Chart", href: "/hub/hrms/org-chart", roles: both },
      { title: "Reports", href: "/hub/hrms/reports", roles: admin },
      { title: "Payroll", href: "/hub/hrms/payroll", roles: admin },
      { title: "Salary Slips", href: "/hub/hrms/salary-slips", roles: both },
      { title: "Loans & Salary Advance", href: "/hub/hrms/loans", roles: both },
      { title: "Reimbursements", href: "/hub/hrms/reimbursements", roles: both },
      { title: "IT Declaration", href: "/hub/hrms/it-declaration", roles: both },
    ],
  },
  {
    title: "L&D",
    icon: GraduationCap,
    roles: both,
    children: [
      { title: "Training Modules", href: "/hub/ld/training", roles: both },
      { title: "Trainee List", href: "/hub/ld/trainees", roles: both },
      { title: "Employee Feedback (30/60/90)", href: "/hub/ld/feedback", roles: both },
      { title: "Candidate Feedback", href: "/hub/ld/candidate-feedback", roles: both },
      { title: "Confirmation Report", href: "/hub/ld/confirmation", roles: both },
      { title: "PIP", href: "/hub/ld/pip", roles: both },
      { title: "Settings", href: "/hub/ld/settings", roles: both },
    ],
  },
  {
    title: "Marketing & Events",
    icon: Megaphone,
    roles: both,
    children: [
      { title: "Events", href: "/hub/marketing", roles: both },
      { title: "Mixers", href: "/hub/marketing/csr/mixers", roles: both, group: "CSR" },
      { title: "Webinars", href: "/hub/marketing/csr/webinars", roles: both, group: "CSR" },
      { title: "Podcasts", href: "/hub/marketing/csr/podcasts", roles: both, group: "CSR" },
    ],
  },
  {
    title: "Talent Acquisition",
    icon: BriefcaseBusiness,
    roles: both,
    children: [
      { title: "Open Roles", href: "/hub/talent/open-roles", roles: both },
      { title: "Applicants", href: "/hub/talent/interview-tracker", roles: admin },
      { title: "Interview Tracker", href: "/hub/talent/interview-stages", roles: admin },
      { title: "Applicants Database", href: "/hub/talent/employee-database", roles: admin },
      { title: "Offer Letter Generation", href: "/hub/talent/offer-letter", roles: admin },
      { title: "New Hire Notification", href: "/hub/talent/new-hire", roles: admin },
    ],
  },
  {
    title: "Assets & IT",
    icon: Laptop,
    roles: both,
    children: [
      { title: "Asset Issuance", href: "/hub/assets/issuance", roles: both },
      { title: "Insurance", href: "/hub/assets/insurance", roles: both },
      { title: "IT Troubleshooting", href: "/hub/assets/it-support", roles: both },
      { title: "Override Options", href: "/hub/assets/overrides", roles: admin },
      { title: "ID Card Generation & QR", href: "/hub/assets/id-card", roles: both },
    ],
  },
  {
    title: "Finance",
    icon: BadgeIndianRupee,
    roles: admin,
    children: [
      { title: "Payroll", href: "/hub/finance/payroll", roles: admin },
      { title: "Payslips", href: "/hub/finance/payslips", roles: admin },
      { title: "IT Declaration", href: "/hub/finance/it-declaration", roles: admin },
      { title: "Loans & Salary Advance", href: "/hub/finance/loans", roles: admin },
      { title: "Reimbursements", href: "/hub/finance/reimbursements", roles: admin },
      { title: "Salary Revisions", href: "/hub/finance/salary-revisions", roles: admin },
    ],
  },
  { title: "Quarterly Outing / Team Budget", icon: PartyPopper, href: "/hub/outings", roles: both },
  {
    title: "Idea Box",
    icon: Lightbulb,
    roles: both,
    children: [
      { title: "My Ideas", href: "/hub/ideabox/my", roles: both },
      { title: "All Ideas", href: "/hub/ideabox/all", roles: both },
    ],
  },
  { title: "Brand Kit", icon: Palette, href: "/hub/brand-kit", roles: both },
]

/**
 * Access Management ids for People Hub (the server's access catalog lists the same ids, see
 * nodejs-backend/src/modules/access/catalog.ts): a page is "hub_" + its path, a group "hubg_" + its title.
 */
export const hubPageAccess = (href: string) => "hub_" + href.replace(/^\/hub\//, "").replace(/[^a-z0-9]+/gi, "_").toLowerCase()
export const hubGroupAccess = (title: string) => "hubg_" + title.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")

export type FlatNavItem = NavLeaf & { module: string; moduleHref?: string; icon: LucideIcon }

/** Every page in a flat list: used by search, breadcrumbs and access checks. */
export const FLAT_NAV: FlatNavItem[] = NAV.flatMap((m) =>
  m.children
    ? m.children.map((c) => ({ ...c, module: m.title, icon: m.icon }))
    : [{ title: m.title, href: m.href!, roles: m.roles, module: m.title, icon: m.icon }]
)

/** The page for an address: the exact one, else the longest page it sits under (/hub/marketing/csr/mixers is not "Events") */
export function findNav(pathname: string) {
  return FLAT_NAV.filter((i) => pathname === i.href || pathname.startsWith(i.href + "/")).sort((a, b) => b.href.length - a.href.length)[0]
}

export function visibleNav(role: Role): NavModule[] {
  return NAV.filter((m) => m.roles.includes(role))
    .map((m) => (m.children ? { ...m, children: m.children.filter((c) => c.roles.includes(role)) } : m))
    .filter((m) => !m.children || m.children.length > 0)
}
