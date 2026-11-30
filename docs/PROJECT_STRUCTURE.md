# Project structure

Where things live, and where new things go. Keep to it: one place per kind of file, and no copies or leftovers.

```
taskly/
├── docs/                      all documentation (CHANGELOG, API, architecture, this file, notes)
├── frontend/                  React 18 + Vite + HeroUI (TapMind theme), port 3030
└── nodejs-backend/            Express + TypeScript (tsx), port 8080
```

## Frontend (`frontend/src`)

```
main.tsx, App.tsx, provider.tsx   entry, routes, providers
pages/                 one file per Taskly route, camelCase (login.tsx, dailyLogs.tsx, entryApproval.tsx …)
components/
  ui/                  the HeroUI re-export with TapMind overrides: import UI from "@/components/ui"
  layout/              app frame: Layout, Sidebar, Topbar, Page (PageTitle, Panel …), ProtectedRoute, AccessDenied,
                       ThemeToggle, SwitchUserModal, SwitchedUserBanner
  common/              shared widgets: tables, date pickers, empty states, filter dropdown
  auth/                sign-in pieces: OtpInput, ForcePasswordChange
  dashboard/           Taskly dashboard: AdminAnalytics, ElDashboard, MonthlyAnalytics, WeeklyPulse
  worklog/             daily logging: DailyActivityLog, UpdateForm, EntryPreview, PastEntries, MissingLogsButton …
  pms/                 PMS: PmsDashboard, PmsReport, PmsCharts, Monthly / Quarterly review, QuarterNotes, GoalTargetDoc …
  access/ appraisal/ deptmgmt/ notifications/ overview/   one folder per feature
  hrFeedback/          HR Experience surveys (JavaScript): modules/, lib/, components/
peoplehub/             People Hub (/hub/*)
  nav.ts, routes.tsx, HubShell.tsx, ModulePage.tsx
  views/hrms/ views/pms/ views/talent/ views/variablePay/ views/assets/   real pages, by menu section
  modules/data/        sample-data module pages (config only)
  blocks/ lib/ mocks/  People Hub building blocks
lib/                   non-UI helpers: permissions, session, api auth, push, user switch, Excel
store/ styles/         state store; global CSS and Tailwind primitives
```

Rules:
- React component files are PascalCase and named after what they export. Helpers are camelCase.
- Import with `@/…` from TypeScript files. `.jsx` / `.js` files use relative paths, because the alias only covers TypeScript.
- Declare every package you import in `package.json`. HeroUI parts come through `@/components/ui`.

## Backend (`nodejs-backend/src`)

```
server.ts, app.ts      start-up and route mounting
config/                db.ts, env.ts, logger.ts only
database/
  migrate.ts           npm run db:migrate
  migrations/          NNN_name.sql, applied once each in name order (MariaDB 10.11 safe); down/ = undo scripts
  seeds/               npm run db:seed / db:seed:demo / db:seed:demo:pms
modules/<feature>/     <feature>.routes.ts (HTTP) + <feature>.service.ts (logic, SQL) + *.test.ts next to the code
                       e.g. hrms/, appraisal/, variablePay/, talent/ (open roles, applications, mail, CDN)
middlewares/           auth, permission (requireModule / requireAnyModule / requireByMethod), rate limits, validation
jobs/                  scheduled jobs (node-cron)
utils/ types/          shared helpers; type declarations for untyped packages
scripts/               developer tools (appraisal flow checks)
```

Rules:
- New tables and columns need a new migration. Never edit one that is already applied.
- `db:migrate` refuses to run if a `.sql` file is left in the old `src/config/migrations`.
- Every route checks access: `authenticate`, plus the page permission from Access Management.
