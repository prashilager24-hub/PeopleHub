# Changelog

Context for contributors: **what changed in the frontend, the backend and the database, and what to do after pulling.**
Every push adds an entry at the top. Newest first. A section with nothing to report says "none".

Entry template:

```
## YYYY-MM-DD — short title  (commits: abc1234, …)
Summary: one or two lines on what and why.
### Frontend    – files and behaviour
### Backend     – files and behaviour
### Database    – migrations / schema / data (and the command to run)
### Env / config – new or changed values
### Notes       – caveats, parity with the Java backend, follow-ups
```

---

## ▶ PRODUCTION: what to do after `git pull` (read this first)

**Covers** every change on `main` after **b1703bd** (2026-11-27, MariaDB server fixes), up to the latest entry below:
- Talent Acquisition
- HRMS module
- security fixes
- EPA Review module
- Admin sees everything in Appraisal
- clean-up and new folder structure

Every step is safe to run again: if the server already has some of this, the same steps still work.

**1. Back up the database first.** The migrations add tables and columns, and drop the two unused `Epa*` tables.
```bash
mysqldump -u <user> -p utilization > ~/backup-utilization-$(date +%F).sql
```

**2. Pull.** The server must have no local edits. Before, server-only fixes were lost on every pull.
```bash
cd <repo>
git status                 # must be clean; if not: git stash (and tell the team what was there)
git pull origin main
```

**3. Backend: install packages, migrate, restart**
```bash
cd nodejs-backend
npm install                # new: multer, googleapis, pdf-parse, pdfjs-dist, tesseract.js, @napi-rs/canvas
                           # removed: ioredis, rate-limit-redis, supertest
npm run db:migrate         # migrate.ts now lives in src/database/ (the npm script already points there)
```

`db:migrate` should list some or all of the files below, then say `Migrations applied.` (or `Database is up to date.` on a re-run):

| Migration | Purpose |
|---|---|
| `030_open_roles` … `037_application_interview_stage` | Talent Acquisition |
| `037a_application_source_notes` | adds `JobApplications.source` / `internal_notes` only if missing; this is what makes 038 work |
| `038_application_sourced_fields` … `044_backfill_round_statuses` | Talent Acquisition |
| `045_hrms` | 13 `Hrms*` tables, leave types, HRMS settings, HRMS page access for roles |
| `047_epa_review_module` | EPA Review page access; drops `EpaQuarter` / `EpaUpload` if they exist |
| `048_pms_entry_documents` | Target & Goals supporting documents (`PmsEntryDocument`) |
| `049_epa_review` | EPA Review comments and feedback per quarter (`EpaReview`) |
| `050_variable_pay_top_slab_100` | Variable Pay policy: a PMS score of 100% or more pays 100% (was "at the score, up to 120%") |
| `051_geo_location` | Geo location: location / device time / clock drift columns on `AuthEvent` and `UserSession` |
| `052_geo_place_names` | Place names for locations ("Bengaluru, KA, India"): `GeoPlace` cache, `PlaceName` columns |
| `053_ip_places` | IP address locations ("Bengaluru, KA, India · ACT Fibernet"): `IpPlace` cache |
| `053_application_preferred_location_github` | Talent: preferred location and GitHub link on applications |
| `054_real_network` | "Connected from" behind a VPN: browser network IP (`NetworkIP`), IP time zone (`IpPlace.TimeZone`) |
| `045_fix_round_status_enum`, `048_open_roles_revoke_softdelete` | Talent; 045 moved here from `src/config/migrations`, 048 now runs on MySQL 8 and MariaDB |
| `055_manager_lead_change_requests` | Appraisal → Change Requests for Managers and Leads (they already allocate) |
| `056_daily_tasks` | PMS → Daily Tasks page access for every non-admin role |
| `057_entry_period` | Target & Goals: `EntryPeriod` (Daily … Annually) on `UserWorkData` and `UserGoalData` |
| `058_pms_quarter_weight` | PMS weightage per person and quarter (`PmsQuarterWeight`, standard 60 / 40) |
| `059_variable_pay_slabs` | Variable Pay slabs: below 40% pays 0, then 40, 50 … 90, and 100% from 100 up |
| `060_performance_bonus_access` | Every role opens Growth & Rewards → Performance Bonus |
| `061_my_space_access` | Every role except Admin gets My Space (`hub_home`) |
| `062_profile_photo` | `Users.ProfilePhoto` for profile photos |
| `063_weightage_access` | Every role except Admin gets PMS → Weightage (`hub_taskly_weightage`) |
| `064_earned_leave` | Adds the Earned Leave type (EL, 15 a year) and orders the leave types Earned, Casual, Sick, WFH, Comp-off |
| `065_pms_weightage_el_only` | PMS Weightage: only EL roles keep it (read + update); other roles lose it |
| `066_christmas_holiday` | Christmas (25 Dec 2026 and 2027) as a company holiday |

**nginx must pass the visitor's IP** (for IP addresses and IP locations): in the API `location` block keep `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` and `proxy_set_header X-Real-IP $remote_addr;`. Without them every sign-in shows the proxy's internal address (10.x / 172.x / 192.168.x) and no IP location.

**Geo location needs HTTPS:** browsers give the location only on `https://` pages (and `localhost`). Signing in is not possible without it, so the site must be served over HTTPS before this goes live.

**nginx upload size (needed for Target & Goals documents, up to 50 MB each):** in the nginx server block that proxies the API, set `client_max_body_size 60m;` and run `sudo nginx -t && sudo systemctl reload nginx`. The backend saves the files in `nodejs-backend/uploads/pms-docs`; keep `uploads/` in backups.

- If it stops with **"Move these to src/database/migrations"**, someone added a `.sql` file in the old `src/config/migrations`. Move it, then run again.
- Everything is MariaDB 10.11 safe (no MySQL-only SQL, exact table-name case).

Then **restart the backend** (however it runs on the server: pm2 / systemd / `npm run dev`). This is required, because new packages and moved files need a fresh start.

**4. Frontend: install packages, restart**
```bash
cd ../frontend
npm install                # added: @internationalized/date; removed: unused @heroui/* parts, clsx, line-clamp
```
Then **restart the frontend** (`npm run dev` behind nginx, or `npm run build` if it serves `dist/`). This is required: many files moved, and a running Vite keeps the old paths.

**5. nginx: only if nginx serves the built frontend (`dist/`) instead of the Vite dev server.** Add a pass-through for uploaded resumes / JDs:
```nginx
location /uploads/ { proxy_pass http://127.0.0.1:8080; }
```
With the Vite dev server, nothing is needed: `vite.config.ts` already proxies `/uploads`.

**6. Env (`nodejs-backend/.env`):** nothing new is required.
- Optional, for e-mails:
  - `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: HRMS welcome / resignation mails, careers mails
  - `TA_EMAIL`: Talent team inbox
- Optional: `CDN_USERNAME` / `CDN_API_KEY` (resume storage) and `GOOGLE_*` (Meet links). Without them, resumes are stored on the server's disk.
- `REDIS_URL` is no longer read; leaving it there is harmless.
- **The sign-in code `000000` no longer works**: that backdoor is removed. Use the real code from the e-mail (or the dev log, if SMTP is not set).

**7. Check that it works**
- `curl http://localhost:8080/health` returns `{"status":"ok"…}`.
- Sign in, then check:
  - People Hub → HRMS → Leave and Attendance open with data.
  - People Hub → PMS shows Worklog, Target & Goals and EPA Review.
- Sign in as Admin. The menu shows every module, and Appraisal → My Appraisal shows **Everyone's appraisals**.
- Sign in as Super Admin. Talent Acquisition → Applicants opens; a normal employee gets "no access" there.
- Run `npm run db:migrate` again. It says `Database is up to date.`

**First-day set-up for HR (in the app, not the server)**
- Leave → Leave Admin → Holidays: add this year's holidays. The list starts empty, and leave counts skip holidays.
- The probation feedback questions are a default set, until HR's own template is shared.

**Rollback**
```bash
git checkout b1703bd
cd nodejs-backend && npm install
cd ../frontend && npm install
```
Restart both. Then, only if needed, restore the backup from step 1. HRMS has an undo script: `nodejs-backend/src/database/migrations/down/045_hrms.down.sql`.

---

## 2026-12-09 — Module briefs and code copies: Idea Box and Document Centre  (commits: see the merge "module-briefs")
Summary: each module has its own folder under `docs/` with its module brief (for rebuilding it in another codebase),
a README and a read-only copy of its code.
### Frontend    – none
### Backend     – none
### Database    – none
### Env / config – none
### Notes       – `docs/idea-box/` and `docs/document-centre/`: `*-brief.md`, `README.md`, `code/` (same paths as in the
repo, copied 9 Dec 2026 from main de1ca7e). The copies are not built or run; the live code is unchanged and the copies
do not update with it.

---

## 2026-12-09 — Admin → Master Log, delete reasons, signed copies switched off, no notes in the document tables  (commits: not yet)
Summary: a new Admin page logs every change anyone makes. Deleting a document now needs a reason. The whole signed copy feature is switched off for now (it can be switched back on). Employee document tables no longer show notes, and the Document log button is gone. Uploading and requesting documents work as before. The Idea Box table headers are white again.
### Frontend
- `pages/masterLog.tsx` (new) is Admin → Master Log (`/master-log`, Sidebar Admin group, `ProtectedRoute module="masterLog"`).
  - Today's numbers: actions, people, sign-ins, deletes and failures.
  - Filters: from / to, person, module, Done / Failed, and a search.
  - Table: when, who, module, what they did (with the note) and outcome. "From" shows the IP and the device.
  - Each row opens to show what was sent, with passwords and codes hidden.
  - 50 rows per page. Excel exports up to 5000 rows.
- Document Centre:
  - Signed copies are switched off with `SIGNED_COPY = false` in `documents/types.ts`. Every piece checks the flag, and nothing is deleted:
    - the "Signed copy required" tick on upload;
    - the signed copy status pills;
    - the signed copy line and the approve / send back buttons for a signed copy (Employee Documents);
    - "Send signed copy" and the employee's own copy in place of the original (My Documents);
    - signed copies in "To verify".
  - The Document column shows only the name and category. Company Documents still shows its "About:" line.
  - Built for signed copies and also switched off: once approved, the copy replaces the HR Team's file in Employee Documents. Both come back when the flag is on again.
  - The Log button and `DocLog.tsx` are removed from Employee Documents and My Documents.
  - Delete (Employee Documents and Company Documents) opens `DeleteForm`, which needs a reason. The form says whether the employee will be told.
- `DocAckGate` sends `X-Auto: 1` when it loads its file, so the sign-in popup does not fill the Master Log.
- Idea Box: the All Ideas and My Ideas table headers are white on the dark bar. Before, the global `th` style turned them grey.
- Upload document form: the Signed copy box is hidden along with its tick, so no empty box is left.
### Backend
- `middlewares/masterLog.ts` (new, mounted in `app.ts` before the routes) writes a row when each response finishes.
  - Logged: every POST / PUT / PATCH / DELETE, and file opens (GET `/hrms/files/:id`).
  - Not logged: reads, read-only POSTs (lists, dashboards, reports) and the location ping.
  - A sign-in is tied to the email typed, or to the user in the new token.
  - `masterNote(res, …)` lets a route add a plain note.
- `modules/masterlog/` (new):
  - `describe()` turns an address into a module and an action ("Approved a signed copy", "Deleted a document" …), with a generic fallback.
  - `cleanBody()` hides secrets and shortens long values.
  - Routes: `GET /master-log` and `GET /master-log/filters` need `requireModule('masterLog')`.
- Access catalog: new `masterLog` under Admin. Super Admin and Admin hold every id, so there is no grant migration; anyone else gets it from Access Management.
- Documents:
  - `DELETE /hrms/documents/:id` needs `{ reason }` (3–500 characters). The reason, who deleted and when are saved.
  - The employee gets a notification with the reason, but only if they could see the document or uploaded it.
  - The Master Log note reads "‹title› of ‹employee› · Reason: …".
  - `GET /documents/:id/log` and `documentLog()` are removed. The steps are still written to `HrmsDocumentEvent`, which now also records DELETED.
- Signed copies are switched off with `SIGNED_COPY = false` in `documents.service.ts`:
  - an upload never sets `SignedCopyRequired`;
  - `POST /documents/:id/reply` is refused.
  - Turning the feature back on needs both flags (frontend and backend) set to true.
- `hrms.common.wrap` also passes `res` to the handler.
- CORS allows the `X-Auto` header.
### Database
- `081_doc_delete_reason.sql`: adds `HrmsDocument.DeleteReason`, `DeletedBy` and `DeletedAt`.
- `082_master_log.sql`: adds the `MasterLog` table, indexed by time, user and module.
- Down scripts are in `migrations/down/`. Run `npm run db:migrate`.
### Env / config
none
### Notes
- Restart the backend after pulling: there is a new middleware and new routes.
- Times are stored in UTC like the other tables. The page sends its local day boundaries, so the date filters and "today" counts follow Indian time.

---

## 2026-12-09 — Document Centre split into three pages (tables), acknowledgement deadlines, one-step acknowledge, unread-only notifications, Idea Box titles and activity log  (commits: not yet)
Summary: Document Centre is now three pages under HRMS, each with its own Access Management entry: Company Documents, Employee Documents and My Documents. All three are tables; there are no folders. Company documents can carry an acknowledgement deadline, with email and notification when published and daily until done. Only the Super Admin manages Employee Documents, and it is shown to employees as "HR Team". Employees upload several files per request. Acknowledging at sign-in is one step. The bell lists only unread notifications. Ideas have a required title and a description over 75 characters, review buttons go once an idea is final, and the Super Admin gets an Idea activity log.
### Frontend
- **Routes / menu (`peoplehub/routes.tsx`, `nav.ts`):**
  - `/hub/hrms/documents/company`, `/employee` and `/mine` sit under a "Document Centre" group in HRMS.
  - The old `/hub/hrms/documents` redirects: `?tab=company|employee`, otherwise My Documents.
  - `Sidebar.tsx` hides Employee Documents from the ADMIN user type.
  - In the menu, "Document Centre" is a dropdown inside HRMS (`MENU_SUBS` in `Sidebar.tsx`). It opens to show its three pages, and opens by itself when one of them is the current page.
- **`views/hrms/documents/CompanyDocs.tsx` (new):**
  - Table of document, files, upload date and time, and acknowledgement.
  - Filters: search, type, acknowledgement, year, quarter and date range.
  - For ack documents: a progress bar and the deadline. "Who acknowledged" opens a list of acknowledged and not-acknowledged people, with department and time, and a search. "Export to Excel" downloads both lists as two sheets.
  - Super Admin: Add documents (with "Acknowledge by" date) and Delete.
- **`views/hrms/documents/EmployeeDocs.tsx` (new):**
  - Filters first: department, sub department, employee (all employees), year, quarter, date range and status.
  - Nothing is shown until an employee is picked.
  - The person card has Request document and Upload document for that employee only. With no documents it shows "No documents uploaded for this employee" plus both buttons.
  - Documents table: files with View / Download, upload time and who uploaded, status and portal state, acknowledgement. Actions are Approve (asks whether to publish to the employee portal), Send back, Publish and Delete.
  - Requests table: only requests still in progress, meaning waiting for upload, or uploaded and waiting for approval (with Approve / Send back there). Approved or cancelled requests leave the tab.
- **`views/hrms/documents/MyDocs.tsx` (new):**
  - Open requests from the HR Team are highlighted at the top, each with Upload (several files at once).
  - Two tabs, Documents and Requests, one table at a time. Documents has filters and upload time.
  - The Requests tab lists only requests not uploaded yet, newest first. An uploaded or cancelled request leaves the tab.
  - A document whose signed copy was approved but kept with the HR Team no longer shows here.
  - "Waiting for HR" was removed.
- **`documents/forms.tsx`, `parts.tsx`, `period.tsx`, `types.ts`:**
  - Shared table parts, status pills, multi-file picker and the acknowledgement fields.
  - Request form gets "Publish to employee portal"; there are also Approve / Send back forms.
  - Year / quarter / date-range filters. The date range has a "Date range" label and the same 48px height as the other filters.
  - Table look:
    - Bold dark header row, as on All Ideas. Every cell has a visible border, so rows and columns are clearly divided. The same applies to All Ideas, My Ideas, the acknowledgement list and the category list.
    - Status pills wrap inside their cell instead of running over the border. "Uploaded by HR Team" (orange, upload icon), "Approved" (green, tick) and "Approval pending" (amber, clock) are distinct states. A signed copy waiting for the HR Team says "Signed copy: approval pending" for both the employee and the HR Team.
    - The document name has its type in orange under it and the full description, which wraps.
    - The signed copy's label shows when it was sent ("Signed copy · sent 08 Dec 2026, 12:03 am"). The Status column shows when it was approved.
    - Employee view, once a signed copy is sent: only that signed copy shows (file, "sent … by you", "Approval pending"), not the HR Team's original. Approved: the signed copy with "Approved". Sent back: the original comes back with the reason, to sign again.
    - The employee sees the document and their signed copy while the copy waits for approval. If the HR Team approves it and publishes it, both stay in My Documents. If it is kept with the HR Team, the whole document leaves the employee's My Documents and the sign-in acknowledgement window, until it is published.
    - Approving a signed copy asks "Publish to employee portal" or "Keep with the HR Team only". The Status column shows which one applies. "Publish signed copy" in Actions publishes it later.
    - Document column: the name and its category as a small grey tag (folder icon). Company Documents also shows its description on one line ("About:"). Notes are no longer in the table: they are in the Document log.
    - Document log (new, `DocLog.tsx`): a "Log" button in Actions (My Documents and Employee Documents) opens a chat of everything that happened to the document, oldest first, with day separators and times. The HR Team's request or document, every upload and signed copy with its note and files (View / Download in the chat; a file removed after a send back keeps its name, struck through), approvals, send-backs with the reason, publish / unpublish and the acknowledgement. The reader's own messages are on the right (employee: theirs, HR Team: the HR Team's); status-only steps are a centred line. The employee sees "HR Team"; the HR Team sees who did it. A re-upload after a send back keeps the earlier steps (same request).
    - Actions are named buttons in one row (Log, Approve, Send back, Publish / Unpublish, Delete, Send signed copy, Upload, Cancel request). Actions has a fixed width (400px from 1680px screens, 230px below, where buttons wrap); Files takes the remaining width; Document is narrower. Checked with no sideways scroll at 1366, 1440, 1536, 1700 and 1920px.
    - Employee Documents: the employee's signed copy is its own line under the document's files ("SIGNED COPY" + file), with its upload time and "by employee" beside it in the Uploaded column. Document, Status, Acknowledgement and Actions span both lines.
    - Upload document (Super Admin) has "Signed copy required". Only then does the employee get "Send signed copy" and a "Signed copy needed" status (HR Team: "Waiting for signed copy"), followed by approve / send back. Without it the document is just shared with the employee or kept with the HR Team.
    - Employee Documents, Status column: the old "On portal" / "HR Team only" / "Hidden from employee" pills are replaced by one pill that says what the employee actually sees: "Published to employee" (green) or "Not published to employee" (amber). One switch in Actions changes it: "Unpublish: hide from employee" (asks to confirm) or "Publish to employee". It does not show while an upload or signed copy waits for approval, because the approval decides that. The status filter option is renamed "Not published to employee", and the Requests tab column is now "On upload" ("Publish to employee" / "HR Team only").
    - The signed copy is one more file under the document's own files, after a dashed line, instead of a box. Its state ("Signed copy sent / to verify / approved / sent back") is in the Status column. For the HR Team its Approve / Send back buttons are in Actions.
- **`components/layout/DocAckGate.tsx`:**
  - One step: the document shows right away, with no View step and no tick box.
  - A one-line note sits at the end ("By pressing I acknowledge, you confirm that you have read, understood and will follow <document>."). The "I acknowledge" button lights up once the reader reaches it.
  - The deadline is shown in the header.
  - After acknowledging, a once-per-session reminder of open document requests appears, with Upload now / Later.
- **`components/notifications/NotificationBell.tsx`:** clicking View or "Mark all read" removes the items; the list shows unread only.
- **`components/profile/DocumentsCard.tsx`:** link goes to My Documents.
- **Idea Box (`views/ideabox/*`):**
  - The headings sit outside the box and the "Help TapMind grow…" line is removed.
  - The box and the form have a fixed height, so nothing jumps while typing. On wide screens that height comes from the window (`useFitHeight`): the box and the form fill the space under the heading, so Submit is visible without scrolling at any window height, with or without the "switched user" banner. Three sizes:
    - Roomy (600px or more): everything shows.
    - Mid: the recognition card is hidden and the files hint is shorter.
    - Tight (under 470px): smaller heading (no tagline below 800px window height), "Share your idea" header with "5 of 5 left this month", title without the outside label, 14px text, a smaller Submit button and one-line file chips.
    - Tested at 1280×560 to 1920×1080, with and without the banner, also with a long idea and 3 files: the description keeps at least 119px.
    - Under 1024px wide the box and form stack and the page scrolls as before.
  - Title is required. The description is required and must be more than 75 characters (counter "n/76 min").
  - My Ideas table shows the title only.
  - The Idea Box picture is larger: an inner 340px cap was removed, and it now grows with the board (up to 540px).
  - All Ideas shows the title only, on one line (full title on hover). Activity and View are two equal buttons side by side.
  - Titles can have at most 80 characters (front end and back end).
  - The "Idea received" message after submitting no longer has the Open this idea / View my ideas / Share another idea buttons. It returns to the form by itself.
  - The modal shows the title. After Implemented / Rejected the review buttons are gone, and the reviewer sees an animated confirmation and a toast.
  - Super Admin: an "Activity log" button on All Ideas opens a timeline (`IdeaActivity.tsx`) showing each step, who, role, reason and time between steps.
### Backend
- **`access/catalog.ts`, `access.service.ts`:** `hub_hrms_documents` is replaced by `hub_hrms_documents_company`, `hub_hrms_documents_employee` and `hub_hrms_documents_mine`. HR department defaults: company read, mine read and create.
- **`hrms/documents.service.ts` (rewritten):**
  - Super Admin check: the ADMIN user type is excluded even though it has RoleID 1.
  - Several files per document (`fileIds`, up to 20).
  - Document names must be unique per place, case-insensitive: company-wide, or per employee.
  - An employee upload must answer a request. It takes the request's name and type, and is published only if the request said so.
  - Send back deletes the uploaded document and files and reopens the request. Approve can publish.
  - Company ack documents are announced to every active user with the deadline. `remindAcks()` reminds the people still pending every day ("Reminder…" / "Overdue…").
  - New: company acknowledgement list, per-employee page, the caller's open requests, and publish.
- **`hrms/hrms.routes.ts`:**
  - New: `GET /documents/company`, `/company/:id/acks`, `/mine`, `/my-requests`, `/employee/:userId`.
  - New: `POST /documents/:id/publish` and `POST /documents/:id/reply/publish`. `reply/verify` accepts `publish`.
  - New: `POST /documents/:id/unpublish` takes a document off the employee's My Documents again (an approved signed copy is unpublished, which hides the whole document). Refused while an upload or signed copy waits for approval.
  - Document lists carry `requestNote`: the HR Team's note from the request an employee's upload answered.
  - Document log: every Document Centre step is saved (`logStep`): request, cancel, HR upload, employee upload, approve, send back, signed copy sent / approved / sent back, publish, unpublish, acknowledge. New `GET /documents/:id/log`: the HR Team sees any employee document's log; the employee only for documents in their My Documents.
  - Upload takes `signedCopy`; documents carry `signedCopyRequired`. Sending a signed copy is refused unless the HR Team asked for one.
  - Every route checks the matching new access id.
- **`jobs/hrmsJobs.ts`:** daily 09:30 (Asia/Kolkata) acknowledgement reminders.
- **`notifications/notifications.service.ts`:** the bell list returns unread only.
- **`hrms/onboarding.service.ts`:** links point to My Documents.
- **`ideabox/*`:**
  - Title is 3–150 characters; the idea text needs at least 76.
  - Each status change is recorded. Final ideas cannot be changed again.
  - `GET /ideabox/:id/activity` is for the Super Admin only.
### Database
- **`076_document_centre_v3.sql`:**
  - `HrmsDocument.AckDeadline` and `AckRemindedOn`.
  - `HrmsDocRequest.Publish` (default 1).
  - New `HrmsDocumentFile` (several files per document), filled from existing documents.
  - Default grants for the three new access ids; the old id is removed from roles and departments.
  - Down script: `down/076_document_centre_v3.down.sql`.
- **`078_doc_reply_publish.sql`:** `HrmsDocumentReply.IsPublished` (default 0). Signed copies approved earlier stay with the HR Team until published. Down script: `down/078_doc_reply_publish.down.sql`.
- **`079_document_log.sql`:** new table `HrmsDocumentEvent` (one row per step: document or request, kind, who, note, files as JSON, detail, time), filled from what is stored today (requests, uploads, approvals, signed copies, acknowledgements). Down script: `down/079_document_log.down.sql`.
- **`080_doc_signed_copy_required.sql`:** `HrmsDocument.SignedCopyRequired` (default 0); set to 1 for documents that already have a signed copy. Down script: `down/080_doc_signed_copy_required.down.sql`.
- **`077_ideabox_title_activity.sql`:**
  - `IdeaBoxIdea.Title`, filled from each idea's first line.
  - New `IdeaBoxEvent` (status history), filled with each idea's submission and its current status.
  - Down script: `down/077_ideabox_title_activity.down.sql`.
- Run: `cd nodejs-backend && npm run db:migrate`, then restart the backend.
### Env / config
none (email goes out only where SMTP is configured)
### Notes
- Users must sign in again to get the new access ids in their menu.
- Sindooja (HR) now sees Company Documents and My Documents only, like an employee. Onboarding HR can still verify joining documents.
- Tested locally: an API run (50 checks) and a browser walkthrough as Super Admin, HR and employee. The test data was removed afterwards.

## 2026-12-08 — Read-to-acknowledge, clearer document cards, damaged-file check, profile locked until HR opens it  (commits: not yet)
Summary: a document that needs acknowledging now opens inside the sign-in window, and the tick and "I acknowledge" sit after its last page. They unlock only when the reader gets there. Document cards have one clear View / Download pair, and the signed copy is a separate section. The viewer says when a file is damaged. Employees can only view their profile until HR opens it for editing. The photo can always be changed.
### Frontend
- **`components/layout/DocAckGate.tsx`:**
  - Step 1 is the document card with "View document" and Download.
  - Step 2 is reading mode, with Back and Download. The document is shown full length, followed by "End of document", the tick and "I acknowledge".
  - The tick unlocks when the end scrolls into view. A "Scroll to the end to acknowledge" hint shows until then.
- **`components/files/FileViewer.tsx`:**
  - `BlobPreview` gained `flow`: no inner scrolling, so the document is shown at full height.
  - New PDF reader built on pdf.js. Pages are drawn as white sheets on a soft grey background, only when they come near the screen. A dark toolbar has previous/next, a page box with "of N", zoom out/in (50–200%) and Fit width. A PDF pdf.js cannot read shows the "damaged" message. If pdf.js itself cannot load, the browser's own viewer is used. In flow mode the pages are shown with no toolbar.
  - Word view: the page is white again; the CSS had made the page transparent so the grey background showed through. Pages keep their real width.
  - `BlobPreview` gained `onReady`: PDF, Word and images report when they are laid out. The acknowledgement tick waits for it, so it cannot unlock while the document is still loading.
  - Word files that are not real .docx, and broken PDFs, now say "This file is damaged or incomplete… Ask the HR Team to upload it again" and offer Download.
- **`documents/parts.tsx`:**
  - `DocTile`: keeps its original footer View / Download. On the employee's own card that has a signed copy, the document's View / Download move to the top right as square icon buttons, next to the title, and the footer has none. The signed copy keeps its own buttons inside its box.
  - `ReplyBox`: a titled "Your signed copy" / "Signed copy from employee" section with its status, and two square icon buttons (View in solid orange, Download outlined, with tooltips). Send back and Approve sit in its own footer.
- **`pages/profile.tsx`, `components/profile/api.ts`:**
  - Employees see no Edit buttons until HR opens editing (no "view only" message). Once it is open they see "The HR Team opened your profile for editing".
- **`components/profile/ActiveLogs.tsx`:** the close button is now a bordered X in the top-right corner, apart from the filters.
  - HR viewing `/profile/:id` gets an "Allow editing" / "Lock editing" bar.
  - `Sheet` gained `editOpen` and `canManageEdit`, and `setEditAccess` was added.
### Backend
- **`profile/details.service.ts`:**
  - `isEditor` covers Onboarding update and Access Management update.
  - `canEdit`: an editor always; the employee only while `ProfileEditOpen = 1`.
  - New `access` (`canEdit`, `editOpen`, `canManageEdit`) and `setEditOpen`. HR only; it notifies the employee and links to `/profile`.
- **`profile.routes.ts`:**
  - The details GET and PUT return `access`.
  - PUT while locked returns 403 "Your profile is locked. Ask the HR Team to open it for editing."
  - New `PUT /profile/:userId/edit-access {open}`.
### Backend (PDF reader)
- **`app.ts`:** `GET /t2.0/authentificationUtilization/vendor/pdfjs/:file` serves only `pdf.min.mjs` and `pdf.worker.min.mjs` from the backend's existing `pdfjs-dist`, as JavaScript, cached for a day. No new package.
### Database
- **`075_profile_edit_access.sql`:** HrmsEmployee gets `ProfileEditOpen` (default 0), `ProfileEditOpenedBy` and `ProfileEditOpenedAt`. Down script: `down/075_profile_edit_access.down.sql`.
- **Local data only:** the dev database's Leave Policy, IT Security Policy, Handbook, payslip and similar files were 19-byte placeholders (`%PDF-1.4 test file`), which is why they would not open. They were rewritten as real PDF / DOCX files. The server may hold the same placeholders; upload real files there.

## 2026-12-08 — View for every document, signed copies approved by HR, "HR Team", notifications for everyone  (commits: not yet)
Summary: every document can be viewed in place (PDF, Word .docx, images, Excel, text) as well as downloaded. Document Centre never names the HR person. What an employee sends cannot be replaced. A signed copy is final only after HR approves it, and only final documents show in the profile. Everyone sees notifications on My Space, each with a View button.
### Frontend
- **New `components/files/FileViewer.tsx`:** one viewer for the whole app. `viewFile({ name, load })` opens it, and `FileViewerHost` is mounted in `Layout.tsx`. Idea Box now uses it too, so its own copy of the preview code was removed.
- **View option added:**
  - `hrms/common.tsx`: new `viewHrFile`. `FileLink` opens View on click and has a Download icon, which covers Onboarding and Exit.
  - Document Centre cards and rows.
  - Profile documents. Approved signed copies are shown there, and the heading is now "Other approved documents".
  - The sign-in acknowledgement window: View marks the document as opened.
  - PMS entry documents.
  - Talent offer letter: View before download.
- **Document Centre:**
  - Upload forms say Upload or Send, never Save.
  - Employees cannot remove their uploads.
  - "Send the signed copy" appears only when there is no reply yet, or HR sent the last one back. A warning says the file cannot be replaced.
  - HR sees the signed copy under the document with Approve and Send back. Waiting for verification includes signed copies.
  - `?folder=` opens a folder directly.
- **Notifications:**
  - My Space shows the moving notifications list under HR Activity for every employee, not only HR.
  - Each notification has a View button that opens the page where to act.
  - The bell's "Open" is renamed to "View".
### Backend
- **`hrms/documents.service.ts`:**
  - The uploader, verifier and requester are shown as "HR Team" (the employee's own name only on their own uploads).
  - A reply cannot be replaced unless HR sent it back.
  - New `verifyReply` and route `POST /hrms/documents/:id/reply/verify`.
  - Employees cannot remove documents.
  - "Please verify" notifications link to `?tab=employee&folder=s:verify`.
- **`profile/details.service.ts`:** a document with a signed copy shows in the profile only after HR approved the copy, and the approved copy is returned as `signed`.
### Database
- Migration `074_reply_verification.sql` adds Status, Remarks, VerifiedBy and VerifiedAt to `HrmsDocumentReply`.
- Run `npm run db:migrate`.
- Existing replies start as SUBMITTED, so HR must approve them.
### Env / config
none
### Notes
- Old binary Word files (.doc) and slides cannot be shown in the browser. The viewer says so and offers Download.

## 2026-12-08 — Document Centre redesigned as a folder explorer  (commits: not yet)
Summary: the three modules (Company, Employee, My Documents) were hard to read. They are now a file explorer with folders, a path, search and document cards. Same data and the same actions.
### Frontend
- `peoplehub/views/hrms/Documents.tsx` rewritten:
  - Module tiles on top. My Documents shows how many requests are waiting.
  - Each module has a path, search and actions.
  - **Company:** a folder per document type, plus Recently added.
  - **Employee Documents (HR):** Needs attention folders (Waiting for verification, Not published, Waiting for acknowledgement, Requests), then folders by category and by employee. Lists are clean rows with Publish / Verify / Send back / Download / Remove.
  - **My Documents:** Requested from you (with Upload) at the top, then folders (each category from HR, My uploads, Requests) and Recently from HR.
- Files are split into `hrms/documents/`:
  - `types.ts`: types and actions.
  - `parts.tsx`: file badge coloured by type, folder tile, document card and row, request row, path.
  - `forms.tsx`: the existing forms moved unchanged, plus a new Send back window that replaces the browser prompt.
- The `?tab=company|employee|mine` deep links still work.
### Backend
none
### Database
none
### Env / config
none
### Notes
- Document Centre has no API changes.

## 2026-12-08 — My Profile rebuilt as the Employee Master sheet  (commits: not yet)
Summary: /profile is now the employee's full master record (as in EmpProfileKit). Company details come from the system; the employee fills in the rest; finalised documents come from Document Centre.
### Frontend
- `pages/profile.tsx` rewritten. It has:
  - a header with photo, status and completeness ring
  - a left section nav with scroll-spy and filled counts
  - an "Active logs" button that opens the old activity view in a modal (`components/profile/ActiveLogs.tsx`)
- New `components/profile/` holds `api.ts`, `ui.tsx` (SectionCard, masked values with an eye toggle), `Sections.tsx` and `DocumentsCard.tsx`.
- The page has these sections:
  - Employment & job (read-only, managed by HR)
  - Employee info
  - Personal
  - Present and permanent address (with Same as present)
  - Emergency contact
  - Nominees (shares must total 100%)
  - Aadhaar & PAN
  - Bank
  - PF & UAN
  - Education (UG/PG)
  - Previous companies
  - Documents: a checklist of the 8 mandatory documents, plus other verified documents
- `/profile/:userId` lets HR or Admin view and edit an employee's sheet, with a Back button.
- The breadcrumb shows People Hub / My Profile (`Sidebar.tsx`).
### Backend
- New `modules/profile/details.service.ts`: section-wise read and save, with validation (Aadhaar, PAN, IFSC, account, UAN, mobile, pincode, dates, nominee total), and a documents summary from HrmsDocument and HrmsDocRequest.
- Routes added in `profile.routes.ts`:
  - `GET /profile[/:userId]/details`
  - `PUT /profile[/:userId]/details/:section`
  - `GET /profile[/:userId]/documents`
- Who can use them:
  - View: yourself, accessmgmt read, userLocations read, or hub_hrms_onboarding read (`profile.service.ts`).
  - Edit: yourself, hub_hrms_onboarding update, or accessmgmt update.
### Database
- Migration `073_employee_profile.sql`:
  - adds the master-sheet columns to `HrmsEmployee`, with JSON for education, addresses, previous companies and nominees
  - adds the document categories MARKS_10, MARKS_12, MARKS_UG, MARKS_PG and PREV_OFFER
- Run `npm run db:migrate`. The down script is in `migrations/down/`.
### Env / config
none
### Notes
- Document Centre changes for profile documents come next.

## 2026-12-07 — Idea Box: bigger box, one-line intro, "How to share a great idea" window  (commits: not yet)
Summary: the Idea Box board gives the box most of the space; the guidance moved into a window.
### Frontend
- `views/ideabox/MyIdeas.tsx`: the intro is one line ("Help TapMind grow, save costs, earn more or work smarter. Share your idea!"), the box is larger, and the bottom of the board has the "You've shared N great ideas!" counter and a "How to share a great idea" button. The two lists left the board.
- `views/ideabox/IdeaGuide.tsx` (new): the window opened by that button: Ideas that make a difference, Let's keep ideas business-focused (+ personal concern note), "Write it in five parts" (title, problem today, your idea, impact, what it needs), a worked example, and tips (one idea per submission, small ideas count, attach examples, write for someone outside your team). "Write my idea" closes it and puts the cursor in the idea box.
### Backend
none
### Database
none

## 2026-12-07 — Idea Box: new motivating content on My Ideas  (commits: not yet)
Summary: My Ideas reads like an innovation and recognition programme rather than a feedback form.
### Frontend
- `views/ideabox/MyIdeas.tsx`: heading "Big ideas start with you. Make an impact!" with the new intro and "Your ideas. Our growth. Shared success."; counter "You've shared N great ideas!" ("Share your first idea!" at 0); "Ideas that make a difference" (6 points) and "Let's keep ideas business-focused" (4 points + "Have a personal concern? ..."); form heading "Your idea can make a difference", quota "N of 5 ideas remaining this month", example idea (Automate Monthly Reporting) as the placeholder, attachment hint, and a "Great ideas deserve recognition!" card under the form (Kudos points; small ideas count too). "dropped" wording changed to "shared".
- `views/ideabox/SubmitButton.tsx`: "Submit my idea", kept on one line.
- Responsive layout (same design as before: the Idea Box in the centre of the dark panel, recognition card under the form): smaller heading and text on laptop screens, the box sized to the free space, both columns end level, phones stack with no sideways scroll. Checked at 1350×650, 1350×1000, 1920×950 and 400 px wide.
### Backend
none
### Database
none

## 2026-12-07 — Notifications: Open goes to the right tab, correct times, HR My Space card  (commits: not yet)
Summary: Open on a Document Centre notification now lands on the right tab; new notifications no longer show "in about 5 hours"; HR sees their notifications on My Space.
### Frontend
- `components/notifications/NotificationsPanel.tsx` (new): HR's notifications as a small moving list in the lower half of the HR Activity card on My Space (`peoplehub/views/home/MySpace.tsx`), shown to people with update access to Document Centre or Leave (the HR view). Each row is a dot, the title and the time; it moves up like the HR Activity list, pauses on hover, stands still for 3 or fewer; a click opens the page and marks it read. HR Activity keeps the top half.
- `views/hrms/Documents.tsx`: reads `?tab=company|employee|mine` and reloads when a notification link is opened while already on the page.
### Backend
- `modules/hrms/documents.service.ts`: Document Centre notifications link to `/hub/hrms/documents?tab=mine` (employee) or `?tab=employee` (HR: upload for a request, reply, acknowledgement).
- `hrms.common.ts`, `ideabox.service.ts`, `variablePay.service.ts`: the notification time is written from the app (`new Date()`) instead of the database `NOW()`; the DB clock is IST while the app pool reads UTC, so times showed 5½ h ahead.
### Database
none. Locally, 2 old Document Centre notifications were relinked and 2 notifications dated in the future were moved back 5½ h. Older notifications that already look past still carry the 5½ h shift.

## 2026-12-07 — Document Centre: uploads only on HR requests, Admin reads only, walkthrough fixes  (commits: not yet)
Summary: employees upload a document only when HR asks for it; company documents are for everyone; the Admin user type reads only; fixes found in the full walkthrough.
### Frontend
- `views/hrms/Documents.tsx`: My Documents has no "Upload my document" any more; the employee uploads with Upload on a request under "Requested from you". Category list no longer has "Employees can upload". Add company documents has no Employee type choice and the table no "For" column. Long text in the document tables wraps inside its column (request Note such as "Sent back: …", document description, reply note, Department) instead of running over the next column. My Documents refreshes as soon as a document is acknowledged in the sign-in window (event `doc-acknowledged` from `components/layout/DocAckGate.tsx`), so it no longer says Pending.
### Backend
- `modules/hrms/documents.service.ts`: an employee's own upload without a request is refused (403). HR "Send back" on an upload made for a request opens the request again with "Sent back: reason" and tells the employee (bell + email); removing such an upload also reopens it. Cancelling a request tells the employee ("No longer needed") and the employee still sees it as Cancelled. Company documents ignore employee types. In the Document Centre the Admin user type is no longer HR (only HR and the Super Admin add company documents, see everyone's documents, request and verify). Department column shows "department · sub department".
### Database
none

## 2026-12-07 — Employee picker layout, document filters, Switch User shows names only  (commits: not yet)
Summary: the "choose employees" block in Document Centre forms now has three matching fields, and Switch User lists people by name only.
### Frontend
- Document Centre (`views/hrms/Documents.tsx`, `PeopleList`): Employees is a closed field like Department and Sub department (shows "Any" or the chosen names); clicking it opens a search + check list under it, clicking again closes it. Department and Sub department sit side by side, Employees full width below.
- Document Centre → Employee Documents filters: the Department filter lists every department (not only those that already have documents) and filters by the employee's department; the "Uploaded by" filter was removed; the search box has a label so it lines up with the dropdowns.
- Switch User (`components/layout/SwitchUserModal.tsx`): after choosing a user type the list shows only each person's name, A–Z, with no email, sub department headings or other user types; search is by name.
### Backend
none
### Database
none

## 2026-12-06 — Idea Box review + limits, Document Centre upgrade  (commits: not yet)
Summary: My Ideas is 60/40 (box + challenge | idea form) with a table; ideas have a status (Submitted, In review, Implemented, Rejected, with reasons) set by Executive Leaders; max ideas per person per month is a setting; EL and HR are notified by bell and email. The Document Centre gets Company / Employee / My Documents tabs, publish-to-employee, and acknowledgement at sign-in.
### Frontend
- Idea Box (frontend/src/peoplehub/views/ideabox): `MyIdeas.tsx` rebuilt 60/40 (the Idea Box art + "Bring us / Not for the box" on the left, the form on the right); How it works, Tips and sample starters removed; thank-you card goes away after 10 s (countdown bar). `MyIdeasTable.tsx` (table, replaces the cards; `IdeaCard.tsx` removed). `AllIdeas.tsx`: Submit button removed; filters From / To date, Quarter (calendar Q1 = Jan–Mar), Year, Department, Status; status column. `IdeaModal.tsx`: status + reason, and the decision panel for Executive Leaders. `status.tsx`, `IdeaSettings.tsx` (new Settings page, menu Idea Box → Settings).
- Document Centre, document requests and replies (migration 072, run `npm run db:migrate`): HR can request a document from one or more employees (Employee Documents → Requests → Request a document: employees, category, note, needed-by date). The employee is told by bell and email, sees it under "Requested from you" in My Documents, uploads it back (the request is marked Fulfilled and HR is told), and HR tracks Waiting / Uploaded / Cancelled. HR-published documents can be answered with an attached file ("Reply with file", for acknowledgement copies); HR sees the reply and can Verify or Send back. HR decides which categories employees may upload themselves (checkbox "Employees can upload" in the category list); the joining documents (photo, PAN, Aadhaar, address proof, education, relieving letter, pay slips, bank) are opened by default, Pay Slip / letters are not. The old joining checklist block was removed from My Documents. New tables HrmsDocRequest and HrmsDocumentReply, column HrmsDocCategory.EmployeeUpload; down script included.
- Document Centre fixes: choosing an option in any dropdown no longer closes the modal (all Document Centre modals are `isDismissable={false}`); the Employees picker is now a searchable checkbox list with an "N selected" count; sending to more than one employee asks for confirmation first.
- Document Centre (`views/hrms/Documents.tsx` rebuilt): Company Documents can be added several at a time ("Company document 1, 2 ..." blocks, each with Name, Type, File, Acknowledgement, Instructions for Employees, Employee type). Employee Documents (HR) is now a table of every employee's documents (uploaded by them or HR) with search and Category / Department / Status / Uploaded-by filters, Verify / Send back, Publish, plus the upload form: employees chosen as All, by Department, by Sub department or by name (multi-select), Document Name, Category (pencil opens the category list HR can add to / remove from), Description, Upload File, Acknowledgement required + Instructions, "Publish to Employee Portal" (unticked = stored for HR and the Super Admin only), Cancel / Save and Add More / Save. My Documents shows a table of everything the employee has (HR-published and their own uploads) with Upload my document; employee files may be pdf, xls(x), doc(x), txt, ppt(x), gif, jpg, png.
- Document Centre → Company Documents: the Add form is Name, Type, Choose file, "Acknowledgement required" and "Instructions for Employees" (then Employee type). A company document that needs acknowledgement stops every employee it is meant for at sign-in (the existing modal) until they open it and acknowledge; HR sees how many have acknowledged. Only HR and the Super Admin add; others read. Backend: `documents.service.ts` (`add`, `pendingAcks`, `acknowledge`, `ackCount`); no migration (HrmsDocumentAck already keyed by document + user).
- All Ideas: the Department filter lists every active department (new `GET /ideabox/departments`), not only those that already have an idea.
- Idea Box → Settings page removed (menu entry, route, screen, access id `hub_ideabox_settings`, `GET/PUT /ideabox/settings`). The monthly limit stays at 5 (AppSetting `ideabox.monthlyLimit`).
- All Ideas: the Date range picker now has the same label and height as the other filters (`DateRangeField` `matchSelect`).
- Idea Box copy (`MyIdeas.tsx`) now states the purpose: business ideas that cut cost, save money or earn money, with Kudos points when an idea is implemented; the challenge cards, tagline, placeholder and thank-you were reworded (no "problem and fix" wording).
- Idea Box copy (`MyIdeas.tsx`) now states the purpose: business ideas that cut cost, save money or earn money, with Kudos points when an idea is implemented; the challenge cards, tagline, placeholder and thank-you were reworded (no "problem and fix" wording).
- All Ideas filters: the two From / To date inputs are replaced by one Date range picker (`DateRangeField`: presets plus a calendar).
- Animation: the "reduce motion" switch-offs in `ideabox.css` / `EnvelopeFlight.tsx` were removed, so the box animation runs on every PC (it looked broken where Windows has animations off).
- Document Centre (`views/hrms/Documents.tsx`): tabs Company Documents, Employee Documents (HR), My Documents. Name required, PDF or Word only, four types (Policy and Process, HandBook, Holiday Calendars, Others), Employee type (who sees a company document), "Acknowledgement required" + instruction when HR uploads for an employee, Publish to employee. `components/layout/DocAckGate.tsx` (mounted in `Layout.tsx`): window shown at sign-in until each document is read and acknowledged.
### Backend
- `documents.service.ts` + `hrms.routes.ts`: `POST /hrms/documents/many` (one document for many employees; `publish`, `ackRequired`, `instruction`), `GET /hrms/documents/employees` (HR: all employee documents), `GET /hrms/documents/audience` (departments, sub departments, people), `POST/DELETE /hrms/documents/categories`. Publishing a document tells each employee in the application and by email.
- Idea Box team scope (`ideabox.service.ts`): an Executive Leader now reads and reviews only their own team's ideas (people below them in the reporting line, their EL-managed people, and the departments they lead; the attached files follow the same rule). The Super Admin and HR see all; Admin none. A new idea notifies HR and only the author's own ELs (bell + email); Implemented notifies HR; every status action notifies the author (bell + email).
- `modules/ideabox`: status workflow (`PATCH /ideabox/:id/status`, update on hub_ideabox_all: Executive Leaders and the Super Admin; the Admin user type is refused), monthly limit (`GET/PUT /ideabox/settings`, setting `ideabox.monthlyLimit`, default 5; `GET /ideabox/mine` now returns `{ ideas, quota }`), notifications (bell + email): new idea → all ELs and HR; status change → the author; implemented → HR too.
- `modules/hrms/documents.service.ts` + routes: company types and employee-type visibility, drafts until `POST /hrms/documents/:id/publish`, `GET /hrms/documents/pending-ack`, `POST /hrms/documents/:id/acknowledge` (the person's own only), file read only after publish.
- Access: new id `hub_ideabox_settings` (Super Admin + HR Operations); EL roles get `hub_ideabox_all` read + update.
### Database
- `071_employee_document_categories.sql`: table HrmsDocCategory (Pay Slip, Offer / Appointment / Confirmation / Hike / Variable Pay / Appraisal / Relieving letters, Background Verification, Previous Employment, Qualification, Registration Detail, TapMind Documents, Vaccination Certificate, Other) and HrmsDocument.Description. Run `npm run db:migrate` (down: `down/071_...`).
- `069_idea_box_review.sql`: IdeaBoxIdea Status / StatusReason / StatusBy / StatusAt, setting `ideabox.monthlyLimit`, EL role grants.
- `070_document_centre_upgrade.sql`: HrmsDocument IsPublished / PublishedAt / AckRequired / Instruction / EmployeeTypes, table HrmsDocumentAck, old company categories mapped to the four types.
- Run `npm run db:migrate` (down scripts: `down/069_…`, `down/070_…`).
### Env / config
- none (email goes out only where SMTP is configured, as for other notifications).
### Notes
- All existing documents stay published. Documents HR uploads for an employee are not visible to them until Publish; joining-document uploads stay live.
- Not built from the notes yet: Talent Acquisition dashboard, user-type MySpace, Kudos link for implemented ideas (the status and reason are saved for it).

## 2026-12-06 — Idea Box: attachments, idea window, All Ideas table  (commits: not yet)
Summary: ideas can carry supporting files; any idea opens in a window that lays the text out (title, sections, points) and shows its files in place; All Ideas is now a table.
### Frontend
- `views/ideabox/files.tsx` (new): "Attach files" picker + drag-and-drop on the idea box (PDF, Word, Excel/CSV, PowerPoint, text, images, videos; up to 5, 25 MB each), type badges, and the file viewer: images, PDF, video, .docx, Excel/CSV (sheet tabs, first 200 rows) and text are shown in place; slides and .doc download.
- `views/ideabox/IdeaText.tsx` (new): reads the plain text for structure: first short line = title, "Heading:" lines, "Label: text", "- " points, "1." steps, "> " quotes, **bold**, links.
- `views/ideabox/IdeaModal.tsx` (new): TapMind header (person, date, time, words, files), the laid-out idea, supporting documents; previous / next and ← → keys.
- My Ideas: cards are clickable and open the window; the success card has "Open this idea" and shows the file count; two new tips.
- All Ideas: table (#, submitted by + department, idea headline, files, submitted on, View), header stats, "With files" filter, search covers file names, 15 per page.
### Backend
- `modules/ideabox`: POST `/ideabox` accepts multipart (`idea` + `files`); JSON still works. Ideas carry `files`. New GET `/ideabox/files/:id` streams a file to its author or to whoever may read All Ideas (never the Admin user type). Files are kept in `uploads/ideabox` (not served statically).
### Database
- `068_idea_box_attachments.sql`: table `IdeaBoxAttachment`. Run `npm run db:migrate`. Down: `down/068_idea_box_attachments.down.sql`.
### Env / config
none
### Notes
- The server needs `nodejs-backend/uploads/ideabox` writable (created on first upload).

## 2026-12-05 — Idea Box: My Ideas and All Ideas  (commits: not yet)
Summary: the sample Ideabox page is now a real module. Everyone drops ideas into a wooden Idea Box on a TapMind board
(the envelope flies in like a jet, then a green celebration); My Ideas shows only their own. All Ideas (everyone's) is
read by the Super Admin and the HR Operations department only. Name always shown; no review steps yet.
### Frontend
- New folder `frontend/src/peoplehub/views/ideabox/` holds the whole module (api, IdeaBoxArt, EnvelopeFlight, SubmitButton,
  IdeaCard, MyIdeas, AllIdeas, pages, ideabox.css).
- Menu: **Idea Box › My Ideas** (`/hub/ideabox/my`) and **All Ideas** (`/hub/ideabox/all`, hidden unless allowed; hidden for
  the Admin user type like PMS Weightage); the old `/hub/ideabox` link opens My Ideas.
- My Ideas: dark TapMind board (orange glow, logo watermarks) with a pine Idea Box drawn in SVG (hinged lid, slot, keyhole,
  TapMind plate, side pocket); starter chips; one text box (10–2000 characters, Ctrl + Enter); animated Submit button
  (glow + sheen when ready, spinner while sending). On Submit the envelope takes off from the button, climbs with a
  contrail, loops, swings above the slot and slides in (about 4 s, Web Animations API); then green glow, ring, "+1 idea",
  confetti and a green "Idea received!" card with the idea. Beside the board: their own numbers, How it works, tips.
- All Ideas: search (text or name), department filter, newest / oldest; "You" on their own ideas.
- Animations are CSS / Web Animations (HeroUI's `disableAnimation` switches framer-motion off app-wide); "reduce motion" is respected.
- Removed the Ideabox sample config from `peoplehub/modules/data/engagement.ts`.
### Backend
- New `nodejs-backend/src/modules/ideabox/` (routes + service), mounted at `/ideabox`:
  `GET /mine` (hub_ideabox_my), `POST /` (hub_ideabox_my create, body `{ idea }`), `GET /all` (hub_ideabox_all, and never the Admin user type).
- The same idea sent twice within a minute is refused ("You just submitted this idea.").
- Access catalog: `hubg_idea_box` with `hub_ideabox_my` and `hub_ideabox_all` (replaces `hub_ideabox`).
- `access.service.ts`: HR Operations' department defaults include `hub_ideabox_all`.
### Database
- `067_idea_box.sql`: table `IdeaBoxIdea`; every role gets Idea Box and My Ideas (read, create); no role gets All Ideas.
  Undo: `migrations/down/067_idea_box.down.sql` (drops the ideas). Run `npm run db:migrate`.
### Env / config
none
### Notes
- No statuses, votes or anonymous ideas yet (agreed: view only for now).

## 2026-12-02 — Variable Pay: eligible by PMS score, amount set up separately
Summary: a person is eligible for variable pay when the PMS score reaches the first paying slab (40%); a missing CTC no longer makes them "Not set up / not eligible".
### Frontend
- Variable Pay Overview (Everyone): **Eligible** (with "Amount not set: HR adds the CTC before it can be appealed" where there is no CTC) or **Not eligible** with the reason; the "Not eligible" count and filter no longer skip people without a CTC. My Variable Pay: an eligible person without an amount sees the Apply button disabled with the reason
### Backend
- `eligibilityOf`: `eligible` depends on entries and the PMS score only; new `setUp` says whether an amount exists. Appealing without an amount is refused with a clear message (400)
### Database – none
### Notes       – nobody can appeal for ₹0: HR or an Admin adds CTC in Appraisal Setup (or an amount in Variable Pay → Eligibility)

---

## 2026-12-02 — Admin Team = company, Action columns, dropdowns for Budget Split and Team Allocation, HR Interaction, Appraisal Setup without joining date
Summary: an Admin's "Team" shows the company (their own team only when they really lead people); disabled buttons say why; Appraisal pages use dropdowns; HR pages are grouped; Appraisal Setup asks for level, CTC and cycle.
### Frontend
- EPA Review (My and Team tables): "Waiting for figures / self review" is replaced by an **Action** column (pinned to the right edge) with the button disabled and the reason under it
- Budget Split and Team Allocation: the row of department buttons is gone; **Appraisal cycle**, **Department** (and **Leader** for an Admin) dropdowns (`RoundPicker.tsx`). Team Allocation lists leaders whose team is still appealing in the same dropdowns instead of one panel each; for an Admin every department of the cycle is in the Department dropdown (a department with no Functional Leader team shows "Nothing to allocate here yet" with its status, appeals and EL)
- Target & Goals, Add target / Add goal: the top tabs are **One entry**, **Bulk upload (Excel)** and, last, **Download template**; Bulk upload is a drag and drop zone plus Choose file. Same for targets and goals (`BulkEntryUpload.tsx`)
- Weightage: no cards and no dropdowns; My Weightage is one table with a row per quarter. Team and Company Weightage are a plain list (one row per person with the weights of each quarter) and an **Update Weightage** button that opens a popup listing the person's quarters with the Goal weight and Target weight as inputs (either one can be edited, the other follows), then the PMS Score, which shows the newly calculated score while editing; the list's PMS Score is the average of the quarters; no reason is asked. The Goal weight can move at most 5 points either side of 60 (55–65), the rest goes to Target; a quarter can be changed until 5 days after it ends, then it is locked (shown in the popup)
- One PMS calculation everywhere: a total over several quarters is one PMS Score worked out from the whole period's Goal % and Target % (the PMS Dashboard method), never an average of the quarters' scores. Weightage list column is now "PMS Score (all quarters)" (new `POST /target-goals/weightage/year`), My Weightage and the Goals-and-targets tables of Appraisal, Person view and Variable Pay end with a "Total" row (`epaTotal` in `epa.service.ts`). Ananthakrishna C N: Dashboard 89.17% = Weightage 89.17% (was 94.05% as an average).
- My Space rebuilt to the whiteboard sketch (FE/BE/DB): dark hero with the TapMind mark, My Token card (employee id, logged in at, photo, check out), Add target / Add goal / Apply leave buttons, the Fair & Transparent strip, a month calendar with holidays where a clicked date asks to apply leave (opens Leave with that date, `?date=`), HR Activity (birthdays and work anniversaries, next 30 days, from `/hrms/home` `hr`), Team on leave (photo, type, dates; scrolls) and Leave Balance (Earned, Sick, WFH, Comp-off). Migration 064.
- My Space follow-up (FE/BE): no Check out button, the TapMind logo as a large watermark in the greeting card, a Coming up card (holidays, your approved leave) beside Team on leave and Leave Balance, and HR Activity split into Birthdays and Work anniversaries (today and the next 60 days, everyone in the office).
- My Space top (FE): big greeting on the page background at left; only the right half is the dark panel, with the orange quick buttons and My Tokens (dummy 500 with a small celebration coin, Employee ID, logged-in time) and the photo. Logo above the greeting removed.
- My Space top, second pass (FE): much bigger greeting and name; the dark panel has an orange glow and the TapMind logo back as a large tilted watermark. PMS Weightage: a Year filter (2025 to next year); a quarter that has not started shows NA, and in a year with none started (2027) every weight and score is NA and Update is disabled ("Not open yet").
- My Space greeting (FE): now a compact, content-rich block: date and live time, "GOOD MORNING, NAME", designation · department, who they report to, and an In / place / worked-so-far status line.
- My Space (FE): the Fair & Transparent strip is one rounded card with a soft orange wash and rounded orange icon tiles; HR Activity is a single feed (birthdays, work anniversaries and company events in one list); HR Activity, Team on leave and Coming up are filled with sample entries until real ones exist (HR Activity marks them "sample entries").
- Switch User (FE/BE): only the Super Admin user type gets it (the Admin role no longer does); the server checks the user type on /user/switch-options and /user/switch, and the sign-in now returns `userType`. Sign in again after this change for the button to show.
- My Space My Tokens card redesigned (big glowing coin, 500 tokens, ID and sign-in chips, photo with an online dot); PMS Dashboard: the Working hours button and section are removed.
- My Space HR Activity is a live ticker: the entries scroll up continuously, pause on hover and stand still (scrollable) when the device asks for reduced motion.
- My Space sample entries (HR Activity, Team on leave) now use real people from the database (`/hrms/home` `sample`: names and photos); Christmas on 25 December is a company holiday and shows on the calendar (migration 066).
- Fix: the menu hid PMS Weightage from the Super Admin too (a Super Admin signs in as role 1, like the Admin role); it now hides it only for the Admin user type.
- EPA Review Summary (FE): every quarter of the chosen year is listed in order Q1 to Q4; View shows only when Goal %, Target % and PMS Score are all filled, otherwise the empty ones show NA and there is no View (2027 is all NA).
- Validation messages (FE/BE): a refused form now says what is wrong ("Achieved must be 0 or more.", "Period has a value that is not allowed.") instead of "Validation failed"; the Add target / goal and Multiple forms mark a wrong Expected or Achieved under the field while typing.
- My Space (FE/BE): a failed load now has a Retry button; a kept-signed-in session from an earlier day shows "Active today · place" instead of "Not signed in yet today". PMS Dashboard: the "Why your score is what it is" card is now "How is My Score Calculated".
- PMS Dashboard (FE): cards and charts read "Goal %" and "Target %" (no Avg), the "View calculation" toggles are gone, no "All quarters" tab (with several quarters you get one quarter tab at a time, the last by default), and the three quarter charts now sit above "Why your score is what it is".
- My PMS Dashboard (FE): the three charts sit below the cards and above the Q1–Q4 tabs, and follow the filters (period, dates), not the tab; the tabs only switch the "Why your score" section and the entries.
- PMS Dashboard (FE): its buttons (How the score is calculated, Reset, Working hours, Download Excel) are dark with an orange hover.
- PMS Dashboard (FE): the "What would raise it most" list is removed from the Why-your-score card.
- One calculation on every entry (BE, supersedes the earlier "one score from the period's averages"): an entry's % → its month's average (entries added ÷ their number) → a quarter is (month 1 + month 2 + month 3) ÷ 3, a month with no entries counting as 0 (only months that have started count) → half year / year is the average of its quarters (Q1+Q2)/2, (Q1..Q4)/4, for Goal %, Target % and the PMS Score. The weightage is applied per quarter: each quarter's score = Goal^w × Target^(1−w) with that quarter's weights, and a longer period's score is the average of its quarters' scores. Same engine for the PMS Dashboard, Target & Goals, PMS Weightage, Appraisal and Variable Pay. PMS Dashboard: the Q1–Q4 tabs sit above the three charts.
- PMS Weightage (FE/BE/DB, renamed): one page, no tabs; only for Executive Leaders (their own row first, then their team; they can change their own too), a Super Admin views, an Admin has no access (server check `weightScope` + menu). "Update Weightage" opens that person's quarters in the row (accordion) instead of a popup. Migration 065.
- Target & Goals add forms (FE/BE): new "Multiple targets / goals" tab (build a list, preview, save together); the Excel template uses Emp ID, Sub Department and the target / goal name instead of IDs; bulk and multiple saves are checked for the person's own Emp ID and for an Expected value equal to the one stored in Department Management (nothing is saved if a row is wrong).
- Appraisal menu: **HR Postponements** and **Appraisal Setup** sit under a small **HR Interaction** heading
- Appraisal Setup: no joining date. Level, Current CTC and Appraisal cycle (April / October) are inputs (one by one and in the Excel template); the Appraisal column shows what is missing or where the appraisal stands
### Backend
- `access/hierarchy.ts` `teamOrCompany()`: for an Admin / Super Admin the Team view of Target & Goals, the PMS Dashboard, Weightage and the Performance Report is the whole company unless people report to them. Team Variable Pay (already everyone for an Admin) now shows every person's PMS score for the last finished period, appealed or not
- Appraisal Setup: `PUT /appraisal/people/:id` and `/people/bulk` take `level`, `currentAnnualCtc` and `appraisalCycle` (no `dateOfJoining`); the cycle starts from `Users.AppraisalCycle` (else from a joining date, as before). Admins can now edit Appraisal Setup (`FULL_ACCESS` no longer limits `appr_setup` to read)
### Database – none
### Env / config – none
### Notes       – Weightage: the server refuses a Goal weight outside 55–65 and a locked quarter (400); a reason is no longer required. People who had a cycle only through their joining date keep it (the cycle month is still worked out from it until one is chosen). Restart the backend and the frontend after pulling

---

## 2026-12-02 — My Space with photos, Team today and a week calendar; Weightage is its own page
Summary: My Space gets profile photos (dummy ones until a person has theirs), a hero with check out and "Log today's activity", Team today for leaders, notifications and a week calendar. Weightage moves out of Target & Goals into its own PMS page and Access Management module.
### Frontend
- `MySpace.tsx` rebuilt: orange hero with the photo, "Check out · hh:mm" (time since the first sign-in today; it signs you out), "Log today's activity" (opens Add target in Target & Goals) and "Checked in 09:12 · Bengaluru" (first sign-in of the day and where from); beside it **Team today** (in / on leave / not in, who is where; a leader's team, for everyone else the colleagues under the same manager (the **Today** card only when there is nobody); leave balances and a **Leave taken** card (the cards, buttons and chips use the app's square style; only photos and dots are round); the person's role and department sit in the hero; a **week calendar** with Month view (company holidays, own leave, the team's leave, own birthday); **For you** (notifications, mark read); Coming up; My leave. No PMS figures
- `components/common/UserPhoto.tsx` and `public/avatars/dummy-1…9.jpg`: a person without a photo gets one of the nine dummy photos, always the same one. **Profile** has Add / Change / Remove photo (yours, or anyone's with Access Management → update); **Access Management → Add user** has an optional photo field
- **PMS → Weightage** is its own page (`/hub/taskly/weightage`): My Weightage, Team Weightage, Company Weightage. The Weightage tab is gone from Target & Goals. `/hub/taskly/goals?add=target` opens the Add form
### Backend
- `GET /hrms/home` also returns the photo, `checkIn` (first session today, with its place), and `team` (in / leave / not in, places) and `teamLeave`: a leader's team, an Admin with no team everyone, else the person's colleagues (same reporting manager and the manager, else their department); people who are in come first
- `POST /profile/photo`, `POST /profile/:userId/photo`, `DELETE …/photo` (raw JPEG, PNG or WebP up to 3 MB, checked by content); files in `uploads/avatars`, served at `/uploads/avatars`. Profile returns `photo`
- Weightage endpoints use their own module `hub_taskly_weightage` (and `GET /target-goals/weightage/context`); Access Management catalog lists it under PMS
### Database
- `062_profile_photo.sql` (`Users.ProfilePhoto`) and `063_weightage_access.sql` (every role except Admin gets Weightage, read). Run `npm run db:migrate`
### Env / config
- nginx: `/uploads/` must already reach the API (see the Talent step); `nodejs-backend/uploads/` stays in backups: it now holds the profile photos too
### Notes       – Check out signs the person out (there is no separate punch). "Not in" means no sign-in today. Restart the backend and the frontend after pulling

---

## 2026-12-02 — CSR under Marketing & Events, Variable Pay Overview columns, My Space in Access Management, test data removed
Summary: Marketing & Events is now a section with Events and a CSR group (Mixers, Webinars, Podcasts); Variable Pay Overview loses its Target and Expected columns; My Space becomes a normal Access Management page; the appraisal test people are removed.
### Frontend
- `nav.ts`: **Marketing & Events** is a section: Events (`/hub/marketing`, unchanged) and, under a **CSR** heading, Mixers, Webinars and Podcasts (`/hub/marketing/csr/…`). A page can now carry a `group` heading; the breadcrumb reads "Marketing & Events / CSR / Mixers"; `findNav` picks the longest matching page. The three CSR pages use sample data like the other Marketing pages (`modules/data/operations.ts`)
- Variable Pay Overview: the **Target** column (both tables) and the **Expected** column are gone. The policy text now says the Goal weight is 60% unless a manager set another
- `permissions.ts`: My Space is gated by `hub_home` like any page (no hidden "always open" list)
### Backend
- `access/catalog.ts`: new `hub_home` (My Space), and `hubg_marketing_events` with `hub_marketing` (Events), `hub_marketing_csr_mixers`, `hub_marketing_csr_webinars`, `hub_marketing_csr_podcasts`
### Database
- `061_my_space_access.sql`: every role except Admin gets My Space. The CSR pages are given to nobody by default (Admins only, like the other sample pages): grant them in Access Management
- Dev database only: `appraisalTest.ts remove` and a clean-up deleted the "Appraisal Cycle Test" people, department and roles and the three "QA Test" users. Nothing to do on the server
### Env / config – none
### Notes       – Restart the backend and the frontend after pulling and run `npm run db:migrate`

---

## 2026-12-02 — Appeals open as pages, breadcrumbs, totals, override for ELs, new payout slabs
Summary: Appraisal and Variable Pay appeals open as their own page with breadcrumbs (no more "Hide" button); breadcrumbs follow the same pattern across the main modules; quarter tables show the months and an average row; only an EL or an Admin can set a custom variable pay; the Finance Head opens a department only when every appeal is in; Variable Pay pays by the new slabs and thanks the person after appealing.
### Frontend
- New `components/layout/crumbs.tsx` (`useCrumbs`) and `Topbar.tsx`: "Section / Page / step / step", each step but the last links back. Used by My Appraisal and My Variable Pay ("Appeal …"), Department Budgets (department), Employee appraisal (person), EPA Review (tab, person, quarter), Target & Goals (tab, Weightage) and the PMS Dashboard
- `MyAppraisal.tsx`, `VariablePay.tsx` (My Variable Pay): the appeal is `?open=1`, a page of its own; the Hide buttons are gone; the browser Back button returns to the card
- `EpaQuarterTable.tsx`: months under each quarter (Jan – Mar …); a read-only table (Appraisal, Variable Pay) ends with an **Average of the quarters** row for Goal %, Target % and PMS Score. The Variable Pay calculation table shows the months too
- Variable Pay: after appealing, a message ("Congratulations! You have appealed … you are getting 100% …"; between 40% and 99% an encouraging one). Above 120% it also offers Apply for Performance Bonus
- `Departments.tsx`: a department shows Open / Set budget only when every appeal is in; before that "Waiting for N appeals"
- "Variable pay override" (appraisal hike fields) shows only for an EL or an Admin (`useCanOverride`)
- Each Appraisal and Variable Pay page shows **For: who** under its title (`PageTitle who`)
- Appraisal → **Overview** is removed (menu, route redirects to Department Budgets, component deleted): Department Budgets already shows every department. PMS → Worklog (parked) is hidden
### Backend
- `appraisal.routes.ts`: a hike or allocation with a custom variable pay is refused (403) unless the person is an EL or an Admin; `GET /appraisal/availability` returns `canOverride`
- `variablePay.service.ts`: default slabs below 40% pay 0, 40–50 pay 40, 50–60 pay 50 … 90–100 pay 90, 100% and above pay 100 (also above 120%); `AppSetting.SettingValue` widened to hold 8 slabs
### Database
- `059_variable_pay_slabs.sql` (replaces the saved slabs, so a slab edited in the Policy window is reset; undo in `down/`) and `060_performance_bonus_access.sql` (every role except Admin gets Growth & Rewards → Performance Bonus, read and create). Run `npm run db:migrate`
### Env / config – none
### Notes       – Variable pay already appealed or approved keeps its saved amount. Restart the backend and the frontend after pulling

---

## 2026-12-02 — Weightage tab (60 / 40 per quarter) and Performance Report
Summary: the PMS score now uses a Goal / Target weightage of 60 / 40 by default, which a leader can change per teammate and per quarter in Target & Goals → Weightage. "Performance Overview" is now **Performance Report** with My / My Team / Company tabs, like the PMS Dashboard.
### Frontend
- New tab **Weightage** in Target & Goals (`Weightage.tsx`): the PMS Dashboard cards (Avg Goal %, Avg Target %, PMS Score, People) for the chosen year and quarter, then one row per teammate: figures, Goal weight %, Target weight % (always 100 together), a reason, the score the new weights would give, Save / Reset. Employees see their own weightage read only
- `performanceReport.tsx`: renamed **Performance Report**; tabs My Performance Report, My Team Performance Report (leaders and Admins) and Company Performance Report (Admins); the department / sub department / associate filters are hidden in "My"; the page opens for anyone with Access Management → Performance Report (before: Admins only in the code; every role has it by default, so everyone now sees My Performance Report); its own combined-score calculator now starts at 60 / 40. The headline cards are now the PMS Dashboard's three (Avg Goal %, Avg Target %, PMS Score, with the working behind "View calculation") instead of the four weighted and average cards; the same figures from the same server worker. Menu, Access Management label and titles renamed
- `ScoreGuide.tsx` and the "why this score" working use 60 / 40 (examples recalculated); `EpaQuarterTable` unchanged
### Backend
- `pmsScore.ts`: `goalWeight` input (a fixed Goal weight replaces the Model X 70 / 50 weights and the ±5% shift); the reason text now says "set the weights to X% Goal and Y% Target". `performanceReport.service.ts` reads `PmsQuarterWeight` (per quarter; over several quarters the average of those quarters' weights; none set = 60 / 40). Everything that shows a PMS score (PMS Dashboard, EPA Review, Appraisal, Variable Pay) follows
- `POST /target-goals/weightage` and `PUT /target-goals/weightage/:userId/:year/:quarter` (an Admin anyone, a leader their team by the Hierarchy, never yourself; a reason is required for anything but 60 / 40; the quarter must have started). The old `PUT /shift/:userId` (±5% a year) is removed
- `GET /performance-report/context`; `POST /performance-report` and `/options` take `view` (mine, team, company) and use the Hierarchy; Company is Admins only
### Database
- `058_pms_quarter_weight.sql`: table `PmsQuarterWeight` (undo: `down/058_pms_quarter_weight.down.sql`). `PmsWeightage` (the old yearly shift) is no longer read. Run `npm run db:migrate`
### Env / config – none
### Notes       – **PMS scores change for everyone**: the base weights are 60 / 40 instead of 70 / 30 (Goal ahead) or 50 / 50, so every score, Variable Pay slab and appraisal figure is worked out again with the new weights. Restart the backend and the frontend after pulling

---

## 2026-12-02 — EPA Review: Summary tab, Update button, Team table with statuses
Summary: EPA Review has three tabs. Summary shows only the quarter figures; My EPA Review is the full table with an Update button once the figures are there; Team EPA Review is one table of the team with Self review / Manager feedback / HR feedback marked Completed or Pending.
### Frontend
- `EpaReview.tsx`: new first tab **Summary** (Avg % Goals, Avg % Targets, PMS Score per quarter; **View** shows the comments and feedback, read only). **My EPA Review**: "Edit" is now **Update**, shown only when Goal %, Target % and PMS Score are all there (otherwise "Waiting for figures"). **Team EPA Review**: year and quarter filter, each person's figures, self comments, biggest achievement, biggest failure, then three Completed / Pending statuses; the feedback button opens once the self review is complete (all three self fields written). Clicking a name still opens that person's quarters
- `EpaQuarterTable.tsx`: `canOpen` and `notReady` props (Appraisal and Variable Pay use it read only, unchanged)
### Backend
- `GET /epa/team/:year/:quarter` (one report for the whole team, not one per person); `PUT .../self` is refused (400) while the quarter's Goal %, Target % or PMS Score is missing
### Database – none
### Env / config – none
### Notes       – the default tab is Summary. Self review counts as Completed when self comments, biggest achievement and biggest failure are all written. Restart the backend and the frontend after pulling

---

## 2026-12-02 — My Space home page; Target & Goals period; Admin gets My / Team / Company
Summary: every person lands on My Space (own details, leave, calendar only). Target & Goals entries carry a period instead of a typed date, targets and goals share one form for everyone, and an Admin sees three views.
### Frontend
- New `peoplehub/views/home/MySpace.tsx` at `/hub/home`, first item of the menu; `homePath()` (sign-in, Switch User, logo, No access) returns it (Profile for a role without it). Greeting, birthday / work-anniversary / next-holiday note, profile card, leave balances, month calendar (holidays, own leave), coming up, own leave requests. No PMS or work figures
- `TargetGoals.tsx` / `BulkEntryUpload.tsx`: Add target and Add goal are the same form (Target or Goal, Period, Expected, Achieved, Remarks / Comment, documents); no date picker; Expected is filled from the target value in Department Management when one is picked; Associate field and "Admins only" wording removed; bulk Excel has Period instead of Date (and no Associate for goals); "Sub departments" card removed; new Period column in the tables
- Admin / Super Admin: My, Team (the people under them by the Hierarchy) and Company tabs in Target & Goals and in the PMS Dashboard
### Backend
- `GET /hrms/home` (own details, balances, leave requests, holidays; no module needed)
- `/target-goals`: `POST /target` and `POST /goal` take `period` (DAILY, WEEKLY, MONTHLY, QUARTERLY, ANNUALLY), are dated the day they are saved and are always the signed-in person's own; `/goal` and `/goal/bulk` no longer Admin only; `/add-options` lists the person's own targets and goals; `/context` and `/report` accept `scope=team` (Admin only, ignored for others) and `viewer.admin`; rows carry `entryPeriod`
- `access/hierarchy.ts`: `teamOfPerson()`; goals saved again with the same period on the same day replace the value (`form.service.ts`)
### Database
- `057_entry_period.sql`: `EntryPeriod` on `UserWorkData` and `UserGoalData` (undo: `down/057_entry_period.down.sql`). Run `npm run db:migrate`
### Env / config – none
### Notes       – old entries show Period "Daily". Restart the backend and the frontend after pulling

---

## 2026-12-01 — Landing page follows access; Open Roles buttons follow access
Summary: people without the PMS Dashboard land on the first page of their own menu; Create Open Role was only shown to role 1.
### Frontend    – `lib/permissions.ts` `homePath()`: PMS Dashboard, else the first menu page the person may open, else Profile (sign-in, Switch User, logo, No access page, unknown /hub links). `OpenRoles.tsx`: create → Create / deleted roles, update → Edit tab and JD upload, delete → Delete
### Backend     – none
### Database    – none
### Env / config – none
### Notes       – Open Roles create / update / delete are set in Access Management

---

## 2026-12-01 — Daily Tasks and the old Taskly menu hidden for everyone
Summary: both are out of the sidebar for every user, Super Admin included.
### Frontend    – `nav.ts`: `hidden` flag on a page (Daily Tasks); `Sidebar.tsx`: `SHOW_TASKLY = false` hides the Taskly group. Appraisal, Performance Overview, Admin, HR Experience and Support stay in the main menu
### Backend     – none
### Database    – none
### Env / config – none
### Notes       – only hidden: pages, data and access rights are unchanged. To show again: remove `hidden` / set `SHOW_TASKLY` to true

---

## 2026-12-01 — EPA Review lists active people only; Target & Goals wording
Summary: found in the Target & Goals / EPA Review walkthroughs.
### Frontend    – Target & Goals cards: "1 target" / "1 goal"
### Backend     – `/epa/team` leaves out people whose account is switched off
### Database    – none
### Env / config – none
### Notes       – restart the backend

---

## 2026-12-01 — module audit in all five roles: access and data fixes
Summary: PMS Dashboard, PMS, Appraisal, Variable Pay, Access Management and Tasks / Targets / Goals checked as Employee, Manager, HR, Finance Head and Admin; what was broken is fixed.
### Frontend
- PMS Dashboard, every view: All / Goals / Targets tabs sit above the Target & Goal entries (not at the top); Docs column, "Show only" and Manager shift (column, Adjust weighting, score guide line) removed. The server still has the shift API; nothing uses it.
- PMS Dashboard: a person opened from an overview shows All quarters / Q1–Q4 tabs, and "Back to Team scores" returns to that table. Shared `BackButton` (components/ui) used in EPA Review, Exit, Document Centre, Appraisal, Department Management and Profile.
- New page PMS → **Daily Tasks** (`views/pms/DailyTasks.tsx`): every active task of every sub department the person is in, on one form; leave, Excel import / export, My entries with status and edit, Team / Everyone. Same `UserWorkData` rows as Daily Activity.
- Variable Pay Overview: Send back sits under the status, short half-year label; the policy no longer mentions the manager shift.
- Switch User: pick a user type first (Super Admin, Admin, Finance, HR, EL, FL, Manager, Lead, Employee, Intern), then the person; grouped by sub department, with search. Server: `GET /user/switch-options` (admins only).
### Backend
- `/daily-tasks` (modules/tasks/dailyTasks.*), page access `hub_taskly_daily_tasks`.
- Daily log (`/form/bulkCreate`, `bulkWork`, `bulkUpdate`, `goal/update`): a person writes only their own entries, a leader also their team's, an Admin anyone's. Before, anyone signed in could change anyone's entries (they feed the PMS score).
- `/form/revised-target` and `/userGoalData/revised-goal`: only the person's leaders or an Admin. Revised goal saving failed every time (the server expected other field names); it now saves, with enter / approve / reject stamped.
- `/departmentGoals/approve` takes the approver from the sign-in, not from the request.
- Editing a target or goal no longer switches it off when the form does not send `isActive`; task create / update return the real error status.
- Target & Goals: goals cannot have a future date (single and bulk); "today" is the server's local date.
- EPA Review: HR Operations can open everyone's EPA and write the HR feedback.
- Variable Pay: bulk approve / paid checks every row before changing any.
- Figures refresh after every saved entry, also when two people save at the same moment (`refreshDailyEfficiency`).
- Removed unused, unguarded endpoints: `/departmentTasks/work/*`, `/departmentTasks/leave/*`, `/departmentGoals/data/*`, `/departmentGoals/pms*`.
### Database    – `npm run db:migrate` (055, 056; the two Talent migrations above)
### Env / config – `npm install` in both folders (Talent: `mammoth` for DOCX preview)
### Notes       – restart backend and frontend. Includes the Talent commits of 2026-12-01 (apply form fields, DOC/DOCX preview). `src/scripts/appraisalFlowCheck.ts` brought up to date with per-page access.

---

## 2026-11-30 — Geo location: "Connected from" shows where people really are, even with a VPN  (branch HRMS-Module-Update)
Summary: Admin → User Locations and My profile → Active logs now show **Connected from**, the real place, instead of the VPN's city. A website cannot read the real IP through a full VPN, so it is worked out from every clue, in this order:
1. **Real internet connection:** the browser reports its own public IP through WebRTC (a STUN request, like a video call). Many VPN extensions and proxies do not route it, so when it differs from the IP the server sees, that is the real connection and its city is shown.
2. **Device location** (GPS / Wi-Fi), unless it does not fit the device's own time zone. Example: "New York ±10 m" on a computer set to India time is faked by a VPN extension.
3. **IP location**, unless its time zone does not fit the device's (then it is a VPN / proxy).
4. **Device time zone only** (e.g. "India"), when a full VPN hides everything else: a VPN cannot change the computer's clock setting.

A VPN is marked "VPN on · shows New York City, NY, United States · M247 …" under the place, and next to the IP. Nothing is blocked. Private request IPs (office network, localhost, internal proxy) are not counted as a VPN.

### Frontend
- `lib/geo.ts`: `findNetworkIp()` (WebRTC) and `getLocationWithNetwork()`, used at sign-in (`pages/login.tsx`) and by `LocationGuard`.
- `components/common/GeoCells.tsx`: `ConnectedCell`; `IpCell` shows the VPN badge and the real IP.
- `pages/userLocations.tsx`, `pages/profile.tsx`: "Connected from" column (search and Excel too: Connected from, Found from, VPN, Real network IP).
### Backend
- `modules/auth/realLocation.ts` (new): `connectedFrom()` rules, time zone offsets, time zone → country.
- `geo.ts`: optional `networkIp` in the location. `session.service.ts` / activity ping store it. `ipPlace.ts` keeps each IP's time zone.
- `activity.service.ts` (`withConnected`), `profile.service.ts`: return `connected` (and `lastConnected` for an open session).
### Database
- `054_real_network.sql` (undo: `down/054_real_network.down.sql`). It also marks cached IP lookups as old, so they are looked up again with their time zone.
### Env / config
- none. The browser contacts the public STUN servers `stun.l.google.com` / `stun.cloudflare.com` to learn its own IP.
### Notes
- Checked:
  - Rules: local ::1 + browser public IP → Bengaluru, not a VPN. VPN + faked New York, no WebRTC IP → "India" (time zone), VPN. VPN + faked New York + WebRTC home IP → Bengaluru (real network), VPN. VPN app + real Wi-Fi location → Bengaluru (device), VPN. No VPN → Bengaluru. VPN server in India → Bengaluru, not flagged.
  - The same four sign-in cases through the real API.
  - User Locations in a browser: Super Admin Two now shows "India · device time zone only · VPN on · shows New York City".
  - Frontend builds; backend tsc clean.
- **Limit:** a full VPN app that also blocks WebRTC hides the real IP completely; then only the country (from the time zone) or the device's GPS / Wi-Fi location is known.
- Production: `npm run db:migrate` (applies 054), restart both.

## 2026-11-30 — Geo location: real public IP and IP location  (branch HRMS-Module-Update)
Summary:
- **Real IP:** the IP address recorded is now the person's public internet address, read from the proxy headers (X-Forwarded-For from the right, X-Real-IP, CF-Connecting-IP), not the internal address of the proxy, load balancer or tunnel in front of the app (e.g. 10.199.10.133).
- **IP location:** each IP now shows where it is and whose network it is, e.g. "Bengaluru, KA, India · ACT Fibernet", next to the device location in My profile → Active logs and Admin → User Locations (search and Excel too). Internal addresses show "Private network".
- **VPN:** with a VPN on, the IP is the VPN server's, so the IP location is the VPN's city too. Showing the device location and the IP location side by side makes a mismatch visible. Nothing is blocked (user's decision).

### Frontend
- `components/common/GeoCells.tsx`: `IpCell` (IP, IP location, network).
- `pages/profile.tsx`, `pages/userLocations.tsx`: "Device location" and "IP address & IP location" columns.
### Backend
- `utils/clientIp.ts` (new): public client IP from the proxy headers. Used for sign-in events, sessions and the location check.
- `modules/auth/ipPlace.ts` (new): IP lookup, cached 30 days per IP in `IpPlace`, 1 a second, after the response.
- `activity.service.ts`, `profile.service.ts`: return `ipInfo`.
### Database
- `053_ip_places.sql` (undo: `down/053_ip_places.down.sql`).
### Env / config
- Optional: `IPGEO_ENABLED` (default `true`), `IPGEO_URL` (default `https://ipapi.co/{ip}/json/`, free tier 1,000 lookups a day; each IP is looked up once a month).
- The server needs outgoing HTTPS to `ipapi.co`.
- nginx must pass X-Forwarded-For / X-Real-IP (see the PRODUCTION note above).
### Notes
- Checked:
  - IP reading: nginx one hop, two proxies with a 10.x hop, a spoofed left-most value, IPv6-mapped IPv4 → the public IP each time; with no headers, the private address is kept.
  - Live lookups: 8.8.8.8 → "Mountain View, CA, United States · Google LLC"; 1.1.1.1 → "Sydney, NSW, Australia · Cloudflare, Inc."; 10.199.10.133 → Private network.
  - A sign-in through a proxy header stored the public IP with its location on the session and the event.
  - Frontend builds; backend tsc clean.
- Production: `npm run db:migrate` (applies 053), check the nginx headers, restart both.

## 2026-11-30 — Geo location: place names ("Bengaluru, KA, India")  (branch HRMS-Module-Update)
Summary: every location in My profile → Active logs and Admin → User Locations now shows the place name ("Bengaluru, KA, India") above the coordinates. Search and Excel include it. Device time on an open session falls back to the latest reading (it showed "—" for sessions started before geo location).
How: reverse geocoding on the server with OpenStreetMap Nominatim.
- Coordinates are rounded to ~100 m before they are sent, and each ~100 m square is looked up once and cached in `GeoPlace`.
- At most one lookup a second. Lookups run after the response, so they never slow or block signing in.
- A new place appears a few seconds later. Older rows get names when they are first shown.
- If the service cannot be reached, only the coordinates show.

### Frontend
- `components/common/GeoCells.tsx`: place name in `LocationCell`. `pages/profile.tsx`: device time fallback. `pages/userLocations.tsx`: place in search and Excel.
### Backend
- `modules/auth/geocode.ts` (new): lookup, cache, throttle, fill. Used by `session.service.ts` (sign-in events), `activity.service.ts` (ping, User Locations) and `profile.service.ts` (Active logs).
### Database
- `052_geo_place_names.sql` (undo: `down/052_geo_place_names.down.sql`).
### Env / config
- Optional: `GEOCODE_ENABLED` (default `true`), `GEOCODE_URL` (default Nominatim), `GEOCODE_USER_AGENT` (default `geo-lookup/1.0`; Nominatim asks apps to identify themselves, so set your app name / contact).
- The server needs outgoing HTTPS to `nominatim.openstreetmap.org`.
### Notes
- Checked: live lookups gave "Bengaluru, KA, India", "Mysuru, KA, India", "New Delhi, DL, India"; a sign-in at Hyderabad showed "Hyderabad, TS, India" on the session and the event a few seconds later; frontend builds; backend tsc clean.
- Production: `npm run db:migrate` (applies 052), restart both.

## 2026-11-30 — Geo location: required to sign in, Active logs, Admin → User Locations  (branch HRMS-Module-Update)
Summary:
- **Sign-in needs location.** The browser asks for it when you click Sign in. If it is blocked or the device's location service is off, sign-in is not possible: the page says exactly what is wrong and gives the steps for this browser and system (Chrome / Edge / Firefox / Safari; Windows / macOS / Android / iOS), with Try again. The server refuses a sign-in without a location too (password step and code step).
- **Recorded:** with every sign-in event and session: IP, latitude / longitude with accuracy, the device's own time and time zone, and how far the device clock is from the server's.
- **While signed in:** the app reports the location every 5 minutes and when the tab comes back into view. If location is turned off or blocked, Taskly is covered by a "Turn on your location" screen (steps, Try again, Sign out) until it is back. Logged as events: Location turned off, Location turned on, and Location or network changed (moved more than 1 km, or a new IP).
- **My profile → Active logs** (was "Activity log"): sessions and events now show Location (coordinates, accuracy, map link), IP, Device and Device time (warns when the device clock is more than 5 minutes off), plus "now" location / IP for the open session.
- **Admin → User Locations** (new Access Management module `userLocations`; Admin / Super Admin have it):
  - Cards: online now, signed in, location off, signed in today, IP addresses today, failed sign-ins today.
  - **Users:** status (Online / Signed in · idle / Offline, plus Location off), last seen, location, IP, device, device time, and Active logs per person. Filters, search, refresh every minute, Excel.
  - **Recent activity:** everyone's sign-in and location events (24 h / 7 days / 30 days; sign-ins / failed / location).
- No outside service is used: places are shown as coordinates with an OpenStreetMap link (no city names).

### Frontend
- `lib/geo.ts` (new): location reading, permission watch, browser / system detection.
- `components/auth/LocationHelp.tsx` (new): turn-on-location help and status line.
- `components/layout/LocationGuard.tsx` (new, in `Layout`): reporting and the blocking screen.
- `components/common/GeoCells.tsx` (new): location / device time cells.
- `pages/login.tsx`: location step. `pages/profile.tsx`: Active logs. `pages/userLocations.tsx` (new), route `/user-locations`, Admin menu "User Locations".
### Backend
- `modules/auth/geo.ts` (new): `GeoSchema`, clock drift, distance.
- `auth.schema.ts`: `location` required on `/authenticate` and `/authenticate/verify-otp`. `session.service.ts`: stores it on `AuthEvent` / `UserSession`.
- `modules/activity` (new, `/activity`): `POST /ping`; `GET /users` and `GET /events` (module `userLocations`).
- `profile.service.ts`: Active logs data; a `userLocations` admin can open anyone's profile activity. `access/catalog.ts`: `userLocations` module.
### Database
- `051_geo_location.sql` (undo: `down/051_geo_location.down.sql`). Run `npm run db:migrate`.
### Env / config
- **HTTPS is required** for the browser to give the location (see the PRODUCTION note above).
### Notes
- Checked (local, appraisal.emp2):
  - Sign-in without a location or with bad coordinates is refused ("Allow location access to sign in"), on both steps. With a location it works, and the session and events store the location, IP, device time and time zone.
  - Ping: a 120 km move logs one Location changed; off logged once, then on; the last location is updated.
  - An employee gets 403 on User Locations; no sign-in gives 401.
  - The User Locations queries run (status, cards, events).
  - Frontend builds; backend tsc clean; unit tests 37/37.
- **Breaking for other clients:** any script or app that calls `/authenticate` must now send `location`.
- Production: `npm run db:migrate` (applies 051), restart both. HTTPS must be on. Give the `User Locations` module to anyone besides Admins who should see it (Access Management).

## 2026-11-30 — Variable Pay: 100% at a score of 100% or more; above 120% apply for Performance Bonus  (branch HRMS-Module-Update)
Summary:
- **Policy change (user's decision):** a PMS score of 100% or more now pays exactly **100%** variable pay. Before, it paid at the score, up to 120%. Variable pay already appealed or approved keeps its saved amount.
- **My Variable Pay:** a score of 100% or more shows "Your PMS score is …: you are getting 100% Variable Pay." Above 120% it also offers **Apply for Performance Bonus**, which goes to Growth & Rewards → Performance Bonus with the apply form already open and the half year and score filled in.
- **Performance Bonus:** an "Apply for Performance Bonus" action for employees (half year, PMS score, basis, what you delivered). The table shows PMS Score instead of a star rating. The page is still sample data: applications stay in the browser until Performance Bonus gets a backend.

### Frontend
- `peoplehub/views/variablePay/VariablePay.tsx`: `TopScore` message and bonus button (shown only with access to Performance Bonus).
- `peoplehub/ModulePage.tsx` + `modules/types.ts`: an action can be opened from a link (`?action=<key>`, other `?<field>=` values fill the form).
- `peoplehub/modules/data/performance.ts`: Performance Bonus apply action, PMS Score column.
### Backend
- `modules/variablePay/variablePay.service.ts`: default top slab `{ from: 100, payout: 100 }`.
### Database
- `050_variable_pay_top_slab_100.sql`: changes the saved policy's top slab from "at the score, cap 120%" to 100%.
### Env / config
- none
### Notes
- Checked: policy payouts 95 / 100 / 110 / 120 / 135% → 100%; frontend builds; backend tsc clean.
- Production: `npm run db:migrate` (applies 050). If HR changed the slabs in Policy & Slabs to something other than the old default top slab, check them there afterwards.

## 2026-11-30 — Appraisal and Variable Pay show the EPA quarter table; People Hub preview bar removed  (branch HRMS-Module-Update)
Summary:
- **No ratings.** "Goals and targets by quarter" in My Appraisal, in the assessor's appraisal view and in My Variable Pay now shows the same table as EPA Review: Quarter | Avg % Goals | Avg % Targets | PMS Score | Self comments | Biggest achievement | Biggest failure | Manager feedback | HR feedback. It covers the quarters of that appraisal (the 4 before the cycle) or that half year, and is read-only there (comments are written in EPA Review).
- The old rating tables (Utilization, Efficiency, System grade, Manager rating, Final rating, and the PMS Quarterly Review comments grid) are removed.
- **People Hub preview bar removed:** the "People Hub preview: sample data only … View as Admin / Employee" bar is gone. Sample-data People Hub pages now show the Admin view to Admins / Super Admins and the employee view to everyone else.

### Frontend
- `components/pms/EpaQuarterTable.tsx` (new): the shared EPA quarter table (EPA Review adds an Edit button per quarter).
- `components/appraisal/MyAppraisal.tsx`, `PersonView.tsx`, `peoplehub/views/variablePay/VariablePay.tsx`: use it. `components/appraisal/PmsTable.tsx` and `QuarterGrid.tsx` deleted.
- `peoplehub/HubShell.tsx`: preview bar removed. `peoplehub/lib/role.tsx`: the role follows the signed-in user (no "View as" switch, no localStorage).
### Backend
- `modules/epa/epa.service.ts`: `epaRows(userId, quarters)` shared by EPA Review, Appraisal and Variable Pay.
- Appraisal employee and person views, and `GET /variable-pay/me/period/:key`, return `epa` (each keeps its own access rules).
### Database
- none
### Env / config
- none
### Notes
- Checked: My Appraisal returns the 4 appraisal quarters and Variable Pay the half year's quarters with the EPA rows, including saved comments and manager feedback; EPA Review e2e 14/14 after the shared function; backend tsc clean, unit tests 37/37; frontend builds.
- Production: nothing extra; pull and restart (049 from the EPA Review entry is still needed).

## 2026-11-30 — EPA Review: real quarter-wise page  (branch HRMS-Module-Update)
Summary: EPA Review (PMS) is no longer sample data.
- **My EPA Review:** one row per quarter (newest first, quarters that have started): Quarter | Avg % Goals | Avg % Targets | PMS Score | Self comments | Biggest achievement | Biggest failure | Manager feedback | HR feedback. Goal %, Target % and Score come from Target & Goals, worked out like the PMS Dashboard's quarter figures. "Edit" opens that quarter alone, where the employee writes self comments, biggest achievement and biggest failure.
- **Team EPA Review** (leaders, by Access Management → Hierarchy): the list of their employees. Click an employee to see their quarter-wise profile, then open a quarter: only the Manager feedback can be added there.
- **HR feedback:** written by Admin / Super Admin, or any role given "update" on EPA Review in Access Management (they see everyone in Team EPA Review).

### Frontend
- `peoplehub/views/pms/EpaReview.tsx` (new), route `taskly/epa-review` in `peoplehub/routes.tsx`; the sample config removed from `peoplehub/modules/data/performance.ts`.
### Backend
- `modules/epa/epa.routes.ts` + `epa.service.ts` (new), mounted at `/epa`: `GET /context`, `GET /team`, `GET /:userId/:year`, `PUT /:userId/:year/:quarter/self`, `PUT /:userId/:year/:quarter/manager`, `PUT /:userId/:year/:quarter/hr`. Every route needs the EPA Review page (`hub_taskly_epa_review`).
### Database
- `049_epa_review.sql`: new table `EpaReview` (undo: `down/049_epa_review.down.sql`). Run `npm run db:migrate`.
### Env / config
- none
### Notes
- Checked (local; test users appraisal.emp2 / emp3 / el): own quarters 2026 listed Q4 → Q1, no quarters for 2027; saving own comments works, future quarter refused; an employee cannot write manager or HR feedback; another employee gets 403 on view and write; the leader sees the team list, opens the employee, saves manager feedback, cannot write the employee's comments; the employee then sees the manager feedback. Test row removed. HR feedback as an Admin was not run (no Admin test login locally). Frontend builds; backend tsc clean.
- Production: `npm run db:migrate` (applies 049), restart backend and frontend. To let HR write HR feedback, give their role "update" on PMS → EPA Review in Access Management.

## 2026-11-30 — Target & Goals: bulk upload (Excel template) and supporting documents  (branch HRMS-Module-Update)
Summary: Add target and Add goal now have two tabs: "One entry" (as before, plus attaching documents) and "Bulk upload (Excel)". Bulk upload means: download the template (it lists your targets, or for an Admin the associates and goals, with their IDs), fill one row per entry, upload it, and check the preview. Every row is checked; if any row is wrong, nothing is saved and the wrong rows are shown. Every target and goal entry can carry supporting documents (PDF, Word, Excel / CSV, images, videos; up to 10 files, 50 MB each) through the new "Docs" paperclip column in the entries tables (Target & Goals and PMS Dashboard).
Who: an employee adds and attaches to their own entries; a leader can attach to their team's entries; goals stay Admin-only. Documents are seen by the entry's owner, their leaders (Hierarchy) and Admins. The uploader or an Admin can remove one.

### Frontend
- `peoplehub/views/pms/BulkEntryUpload.tsx` (new): template download, Excel reading, row checks, preview, save.
- `peoplehub/views/pms/EntryDocuments.tsx` (new): attach field, Docs column cell, documents window (download / remove / add).
- `peoplehub/views/pms/TargetGoals.tsx`: One entry / Bulk upload tabs in the Add window, attachments on save, Docs column on the entries tables.
### Backend
- `modules/reports/targetGoals.routes.ts`: `POST /target-goals/target/bulk` and `/goal/bulk` (max 1000 rows, all-or-nothing); `GET/POST /target-goals/documents`, `GET /target-goals/documents/:id/file`, `DELETE /target-goals/documents/:id`; `/report` returns `docs` counts; `/target` and `/goal` return the new entry `id`.
- `modules/reports/entryDocuments.ts` (new): storage in `nodejs-backend/uploads/pms-docs` (random names, not served publicly; downloads go through the API with access checks).
### Database
- `048_pms_entry_documents.sql`: new table `PmsEntryDocument`. Run `npm run db:migrate`.
### Env / config
- none
### Notes
- Production:
  1. `cd nodejs-backend && npm run db:migrate` (applies 048), then restart the backend and frontend.
  2. nginx: allow uploads up to 50 MB on the API, e.g. `client_max_body_size 60m;` in the server block (the default 1 MB blocks most documents).
  3. `nodejs-backend/uploads/` must be writable by the backend and included in backups (it now also holds `pms-docs`).
- Checked (local, test user appraisal.emp2): bulk with a wrong row → 400 and nothing saved; future date rejected; goal bulk blocked for non-admins; 2 bulk rows + 1 single entry saved and shown in the report; PDF + PNG attached, `.exe` rejected, list / count / download work; no login → 401; another associate → 403 on list and download; remove works. Test entries and files cleaned up. Goal bulk as an Admin was not run (no Admin test login locally). Frontend builds; backend tsc clean.

## 2026-11-30 — PMS Dashboard: quarter tabs on My PMS Dashboard  (branch HRMS-Module-Update)
Summary: on My PMS Dashboard (a user's own view), the filters and the Avg Goal % / Avg Target % / PMS Score cards stay as they were and follow the filters. The All / Goals / Targets tabs above the cards are removed. Below the cards are new quarter tabs: the picked quarters together (e.g. "Q1 + Q2"), then each quarter on its own. Each tab shows "Why your score is what it is" with its quarters named (e.g. "Q1 + Q2 2026"), the Goal / Target / Score charts, and the entries with All / Goals / Targets tabs. Working hours are removed from this view. Team PMS Overview and PMS Overview are unchanged.

### Frontend
- `peoplehub/views/pms/TargetGoals.tsx` (`PmsDashboardView`): quarter tabs, a per-quarter load of `/target-goals/report` (own figures, one quarter), All / Goals / Targets moved onto the entries table, working hours hidden for the own view.
### Backend
- none (uses the existing `/target-goals/report` with `quarters: [n]`)
### Database
- none
### Env / config
- none
### Notes
- Checked: frontend builds.
- Production: nothing extra; pull and restart the frontend.

## 2026-11-30 — My Appraisal: "Everyone's appraisals" list removed for Admins  (branch HRMS-Module-Update)
Summary: the Admin's list of every appraisal on My Appraisal repeated what Overview and Department Budgets already show, so it is removed. Admins still have their own My Appraisal (any time), and still see every department in Budget Split and every FL in Team Allocation.

### Frontend
- Removed `components/appraisal/EveryoneAppraisals.tsx`, its use in `pages/appraisalPages.tsx`, and `appraisalApi.all` / `CycleListItem` in `components/appraisal/api.ts`.
### Backend
- Removed `GET /appraisal/all` (`appraisal.routes.ts`) and `allCycles()` (`appraisal.service.ts`).
### Database
- none
### Env / config
- none
### Notes
- Checked:
  - backend tsc clean; frontend builds
  - Admin: `/appraisal/my` 200, `/appraisal/overview` 200, `/appraisal/all` 404
- Production: nothing extra. The steps above are unchanged; restart the frontend and backend after pulling as usual.

## 2026-11-30 — Folder and file structure arranged  (branch HRMS-Module-Update)
Summary: files moved into one clear place each, with consistent names. Only file locations, names and import paths changed; no behaviour changed. The layout and its rules are in **`docs/PROJECT_STRUCTURE.md`**.

### Frontend
- The flat `components/` (43 files) is split by purpose. File names follow their exports (PascalCase):
  - `components/layout/`: Layout, Sidebar, Topbar, Page, ProtectedRoute, AccessDenied, ThemeToggle, SwitchUserModal, SwitchedUserBanner
  - `components/common/`: EmptyContainer, EmptyState, FilterDropdown, CustomDatePicker, CustomDateRangePicker, DateRangeField, plus two renames:
    - `table` → `ReusableTable`
    - `table2` → `EfficiencyTable`
  - `components/auth/`: OtpInput, ForcePasswordChange
  - `components/dashboard/`: AdminAnalytics, ElDashboard, MonthlyAnalytics, WeeklyPulse
  - `components/pms/`: PmsDashboard, PmsReport, PmsCharts, PmsCoverage, MonthlyReview, QuarterlyReview, ReviewStatus, QuarterNotes, GoalTargetDoc, plus one rename: `pmsdashboardapi` → `DashboardFilters`
  - `components/worklog/`: DailyActivityLog, DailyLogsFilterDropdown, EntryPreview, PastEntries, UpdateForm, MissingLogsButton
  - also moved:
    - `DepartmentSplit` → `components/deptmgmt/`
    - `userSwitch` (helpers) → `lib/`
    - `primitives.ts` → `styles/`
  - The barrel `components/index.ts` was removed; its 3 users import directly.
- `pages/`: one naming style (camelCase). Renames:
  - `index` → `login`
  - `EntryApproval` → `entryApproval`
  - `History` → `history`
  - `QueryReport` → `queryReport`
  - `TaskManagement` → `taskManagement`
  - `access-management` → `accessManagement`
  - `activity-log` → `activityLog`
- `peoplehub/views/` grouped by menu section:
  - `talent/`: InterviewStages, InterviewTracker, OfferLetter, OpenRoles, UploadApplicants
  - `pms/`: TargetGoals, ScoreGuide, Worklog
  - `variablePay/`, `assets/` (IdCard), `hrms/`
- 59 files moved; imports rewritten in 68 files by a resolver-based tool (every import resolved, only real references changed).
### Backend
- New `src/database/`:
  - `migrate.ts`
  - `migrations/` (all files and `down/`)
  - `seeds/`: `seed.ts`, `seedDemo.ts`, `seedDemoPms.ts`

  `config/` now holds only `db.ts`, `env.ts` and `logger.ts`. The npm scripts point to the new paths.
- **Talent is one module:** `modules/openRoles/*` and `modules/jobApplications/*` → `modules/talent/` (with mail, CDN, logs, uploads).
- `modules/users/users.routes.ts` → `meta.routes.ts` (it serves `/api/meta`).
- `db:migrate` stops with a clear message if a `.sql` file is still added to the old `src/config/migrations`, so a migration from an older branch can't be silently skipped.
### Database
- none: the same migration files, in a new folder; SchemaMigration names are unchanged.
### Env / config
- none
### Notes
- Anyone with an open branch:
  - put new migrations in `src/database/migrations`
  - import moved components from their new paths (git follows the renames when merging)
- Tested:
  - frontend: builds; no broken imports
  - backend: tsc clean, unit tests 37/37, `db:migrate` up to date from its new place
  - HRMS 82/82
  - Talent security 20/20
  - Admin appraisal 24/25 (the known test-only false alarm)
  - the dev server serves the moved modules

---

## 2026-11-30 — Project clean-up: unused code, files and packages removed; HR modules moved  (branch HRMS-Module-Update)
Summary: a pass over the whole repository. Everything removed was checked first: nothing imports or references it, and builds and tests pass after. Behaviour is unchanged.

### Frontend
- **Removed source nothing imports** (traced from `main.tsx`; no string or dynamic references):
  - `bg.tsx`, `Aurora.css`
  - `components/ActivityCard`, `DailyBars`, `HistoryCard`, `SwitchUserFilter`, `search`, and the whole `components/Hierarchy/` folder (6 files)
  - `pages/department.tsx`, `pages/PrimaryDepartment.tsx`, `pages/salesForward.tsx` (not routed)
  - `peoplehub/blocks/ideology.tsx`
  - template leftovers: `layouts/default.tsx`, `config/site.ts`, `types/index.ts`
  - `src/generate_docs.py`
- **HR Experience surveys moved** from `src/HR - Modules Taskly/taskly-hr-modules/taskly-hr/src/` to **`src/components/hrFeedback/`**.
  - Same files and the same code; only import paths changed (verified line by line). `pages/hrFeedback.tsx` imports from the new place.
  - New `TasklyHRModules.d.ts` types the JS module for TypeScript.
  - Dropped from that folder: unused copies (`questions.js`, `ui.jsx`, `lib/sampleData.js`) and its two READMEs.
  - The survey wording moved to `docs/hr-survey-questions.md`.
- **Removed files:**
  - an empty `DOCUMENTATION.doc`
  - two READMEs that only said "initial commit"
  - a second `favicon.ico` nothing links
  - `public/week.html`, `public/vite.svg`
  - the old Oct 2026 Java-migration frontend audit (`frontend/docs/`: 26 pages, a PDF, a docsify shell, a use-flow page naming files that no longer exist)
- `newenterpriseleveltaskly.md` moved to `docs/enterprise-revamp-notes.md`, so all docs live in `/docs`.
- **Packages:**
  - Removed, never imported: `@heroui/button`, `code`, `dropdown`, `input`, `kbd`, `navbar`, `snippet`, `switch`, `use-theme`, `@react-aria/visually-hidden`, `@tailwindcss/line-clamp`, `clsx`, and `taskly-monorepo` (an accidental `file:..` dependency on the whole repo).
  - Imports of packages that were used but never declared are fixed:
    - `Divider` now comes from `@/components/ui`
    - the forgot-password eye icons are now lucide `Eye` / `EyeOff`, like the login page
    - `@internationalized/date` (used by the date pickers) is now declared
- `package.json` name `vite-template` → `taskly-frontend`.
### Backend
- Removed `modules/sprints/` (never mounted; `sprintEntry` serves those URLs).
- **Packages removed** (never imported): `ioredis`, `rate-limit-redis`, `taskly-monorepo`, `supertest`, `@types/supertest`.
- Redis removed everywhere (nothing used it): `REDIS_URL` in `env.ts` / `.env.example`, and the redis service in `docker-compose.yml`.
- `modules/pms/pmsScore.test.ts` was a plain script, so vitest failed on it ("No test suite found"). It is now a real test, and the values it used to print are checked.
### Database
- none
### Env / config
- `REDIS_URL` is no longer read (safe to leave in an existing `.env`).
- After pulling, run `npm install` in `frontend` and `nodejs-backend`.
### Notes
- Kept for the team to decide:
  - `frontend/.gitlab-ci.yml`: a GitLab deploy job for a `main-dev` branch to an Akamai server; this repo is on GitHub
  - `frontend/vercel.json`
  - `frontend/LICENSE`: the NextUI template's MIT licence
- Tested:
  - backend: tsc clean, unit tests 37/37 (5 files)
  - frontend: builds
  - HRMS 82/82
  - Talent security 20/20
  - Admin appraisal 24/25 (the known test-only false alarm)

---

## 2026-11-30 — Appraisal: Admin / Super Admin see everything, with no cycle dates  (branch HRMS-Module-Update → main)
Summary: in the Appraisal pages an Admin saw almost nothing. Each page loads the signed-in person's own part (their cycle, the departments they lead as EL, their team as FL), and Admins had no cycle. Now Admin and Super Administrator get both:
- their own appraisal at any time, with no April / October dates
- everyone's data on every page

### Frontend
- My Appraisal: Admins get **Everyone's appraisals** above their own (`components/appraisal/EveryoneAppraisals.tsx`):
  - every person's appraisal in every cycle
  - filter by cycle, search, status
  - open anyone's appraisal page
- Budget Split:
  - Admins see every department that has appraisals, with its EL's name
  - departments they don't lead show "Admin view: only its EL can change them"
- Team Allocation: Admins see every FL's team budget and every FL still waiting, labelled with the FL's name.
- `lib/permissions.ts`: `seesEverything()` (Admin or Super Administrator) and `myUserId()`. The sidebar uses `seesEverything()`.
### Backend
- `appraisal.service.ts`:
  - **Admin's own appraisal:**
    - `myCycle` starts one for Admin / Super Administrator at any time (even with date windows on), level Head / EL when none is set
    - they can appeal any time (`employeeView` / `saveSelfReview` skip the date window for them)
    - `departmentOf` returns no department for them, so their own appraisal never joins, or holds up, a department's budget round
  - New `allCycles()`.
- `appraisal.flow.ts`, with `all` = Admin / Super Administrator:
  - `elRounds`: every department with appraisals
  - `flShares`: every FL's share, with salaries visible to the Admin
  - `flWaiting`: every waiting FL, with the FL's name
- `appraisal.routes.ts`:
  - new `GET /appraisal/all`, for Admin / Super Admin only
  - the split / allocation loaders pass `all` for them
  - the six Budget Split write routes refuse an Admin on a department they don't lead (`elOnly`): Admins view other departments; the EL changes them
- Change Requests and HR Postponements already listed everyone's for Admins (unchanged).
### Database
- none
### Env / config
- none
### Notes
- Tested: new Admin appraisal checks 24/25. The one "failure" was the test itself: Admin is the EL of four departments, so the name shows as EL in the Overview. Their own appraisals are confirmed outside every round. Also:
  - test appraisals removed
  - HRMS 82/82
  - backend tsc clean, frontend builds
- An Admin's own appeal has no department, so nobody budgets it. It is there so Admins can see and try every My Appraisal feature.
- On local data, Budget Split / Team Allocation have little to show until a department has finished appealing and the Finance Head has set its budget.

---

## 2026-11-30 — EPA Review back to a plain module page (Excel upload removed)  (branch HRMS-Module-Update → main)
Summary: EPA Review was meant to be a module like the other People Hub pages, not an EPA Excel upload. The upload, the Excel reader, the `/epa` API and the EPA tables are removed. EPA Review stays in People Hub → PMS, below Target & Goals, as a module page with sample data. The Admin / Super Admin "see every module" change from the previous entry stays.

### Frontend
- Removed `peoplehub/views/EpaReview.tsx` and its route.
- `peoplehub/modules/data/performance.ts`: new module config `taskly/epa-review` (EPA Review), drawn by `ModulePage` like Performance Bonus and R&R:
  - stats
  - reviews table: employee, quarter, Self / Assessor 1 / Assessor 2, status
  - Admin action "Start EPA review"
- The menu entry is unchanged: PMS → EPA Review after Target & Goals.
### Backend
- Removed `modules/epa/` (parser, service, routes) and the `/epa` mount in `app.ts`.
- Removed EPA Review from the HR Operations defaults.
- Catalog: `hub_taskly_epa_review` stays, as "People Hub page (sample data for now)".
### Database
- `046_epa.sql` and its down script are removed.
- New **`047_epa_review_module.sql`**:
  - drops `EpaQuarter` / `EpaUpload` if a database already created them
  - gives every non-admin role read on `hub_taskly_epa_review`
- Run `npm run db:migrate`.
### Env / config
- none (no package was added for the removed feature; `exceljs` was already used by Reports)
### Notes
- HRMS 82/82 and Talent security 20/20 still pass.
- Backend tsc is clean; the frontend builds.

---

## 2026-11-30 — PMS → EPA Review; Admin / Super Admin see every module  (branch HRMS-Module-Update → main)
Summary: new page **EPA Review** in People Hub → PMS, below Target & Goals. It is built to the EPA preview approved on 16 Nov: each person uploads their EPA Excel, and the page shows every quarter's Self / Assessor 1 / Assessor 2 rating and details. Admin and Super Admin now see every module in the menu and hold every permission, including My Appraisal, Budget Split, Team Allocation and Change Requests, which they did not have before.

### Frontend
- `peoplehub/views/EpaReview.tsx` (new), at `/hub/taskly/epa-review`, in the menu under PMS after Target & Goals (`nav.ts`, `routes.tsx`, `HubShell.tsx`).
  - **My EPA:**
    - Upload: Excel .xlsx, one tab per quarter named like `Q4-OND-2025` / `Q1-JFM-2026`.
    - Upload check before saving: each quarter's template (Individual only / With team outcomes 80/20), Self / A1 / A2 finals, KRA count, warnings and errors, "Replaces the one uploaded".
    - EPA year summary (Oct–Sep): quarters uploaded and average Self / A1 / A2.
    - One table of quarters with **View data**: how the rating is calculated, KRAs with milestones and comments, team outcomes, Section 2 questions.
    - Download the original Excel; remove a quarter.
  - **Team EPA** (Accessor 1 / 2 and above, by the Hierarchy) / **Everyone's EPA** (HR, Admin): list with the latest quarter's ratings; open anyone.
- `components/sidebar.tsx`: Admin / Super Admin see every menu item, even pages with nothing for them (My Appraisal, Team Variable Pay, Onboarding Experience …).
### Backend
- `modules/epa/` (new), at `${BASE}/epa`, with page permission `hub_taskly_epa_review`:
  - `GET /` and `GET /?userId=`: one person's EPA
  - `GET /people`: the team list
  - `POST /upload?userId=&dryRun=1`: raw .xlsx body plus `X-File-Name`, at most 5 MB
  - `DELETE /:userId/:quarterKey`
  - `GET /file/:uploadId`
- **Parser** (`epa.parser.ts`, exceljs), reading the EPA template:
  - Section 1 KRAs and milestones, Team Outcomes, Section 2, Final Rating
  - auto-detects the team-lead template (Team Outcomes weight > 0)
  - the Oct–Sep EPA year
  - uses the sheet's own calculated scores when present, otherwise calculates them (90% core + 10% Section 2; core = Individual % + Team %)
  - warns when KRA weights don't add up to 100% or an assessor has not rated yet
- **Access:**
  - Viewing: the person; their team by the Hierarchy; HR (update on the page) and Admins see everyone.
  - Uploading: the person, their Accessor 1 / 2, HR or an Admin.
  - Removing a quarter: the person or HR.
  - Assessors get a notification when someone uploads; the person gets one when someone uploads for them.
- Access:
  - `catalog.ts`: `FULL_ACCESS` now includes every module (the Admin exclusions for `appr_my`, `appr_split`, `appr_allocation` and `appr_requests` are removed); Appraisal Setup stays view-only for Admins.
  - EPA Review added under People Hub: PMS.
  - HR Operations defaults include EPA Review.
  - `GET /access/me` also returns `isSuperAdmin`.
- `appraisal.service.ts` `availability`: for Admin / Super Administrator every Appraisal page shows.
### Database
- **`046_epa.sql`**: `EpaUpload` (the original file, MEDIUMBLOB) and `EpaQuarter` (one row per person and quarter, final scores, details as JSON). Every non-admin role gets `hub_taskly_epa_review` read + create; the HR role gets all. Undo: `down/046_epa.down.sql`.
- Run `npm run db:migrate`.
### Env / config
- none
### Notes
- Tested:
  - EPA end-to-end: 29/29 (upload check, save, re-upload replacing, team-lead template, Q4 OND 2025 = 8.41 / 5.78 / 6.28 as in the sheet, accessor / HR / admin view, 403 for others, file download, cleanup)
  - every Appraisal + EPA page loads for Admin and Super Administrator
  - HRMS 82/82
  - Talent security 20/20
- EPA data comes only from the upload, as approved: no editing in the app.
- Section 2 in the sheet averages the assessor ratings but weights the self rating. The app shows the sheet's own numbers when the file has them.
- Not done (as in the approved preview): showing EPA inside My Appraisal → "Goals and targets by quarter". Ask if that is still wanted.

---

## 2026-11-30 — Security fixes after merging Talent Acquisition  (branch HRMS-Module-Update → main)
Summary: a review after the merge found security gaps and a broken migration in the Talent Acquisition code. They are fixed here. Talent pages work as before for people who have access to them.

### Frontend
- Talent pages (`OpenRoles.tsx`, `InterviewTracker.tsx`, `InterviewStages.tsx`): resume / JD links no longer point at `http://localhost:8080`, which did not work on the server. They now use the same site: `/uploads/...`.
- `vite.config.ts`: `/uploads` is proxied to the backend, like `/api`.
- `HubShell.tsx`: Open Roles, Applicants, Upload Applicants and Interview Tracker are real pages, so the "sample data" bar is gone from them.
### Backend
- **Removed a sign-in backdoor** (`auth/session.service.ts`): with `NODE_ENV=development` (as on the dev server), the one-time code `000000` was always accepted, skipping the second sign-in step.
- **Talent APIs now check Access Management**; before, any signed-in employee could read every applicant's personal data and change or delete roles.
  - `/open-roles`: listing needs read on any Talent page. Create / update / delete need that action on Open Roles.
  - `/applications`: by method (read / create / update) on the applicant pages: Applicants, Upload Applicants, Interview Tracker, Applicants Database.
  - `/talent-logs`: read on any Talent page.
  - New helpers `requireAnyModule` and `requireByMethod` in `middlewares/permission.ts`.
- **Public careers form** (`POST /api/apply`):
  - rate limit: 10 per hour per IP in production (`publicFormLimiter`)
  - length limits on every field
  - LinkedIn / portfolio links must be `http(s)`
  - the service keeps only `http(s)` links for staff edits too
- **Emails** (`talent/mail.service.ts`):
  - every value is HTML-escaped (applicants could put HTML or links into the emails sent to the talent team)
  - links only if `http(s)`
  - the resume is attached only from our CDN or our uploads folder
- **Uploaded resumes / JDs**:
  - random 128-bit file names, locally (`talent/localUpload.ts`) and on the CDN; they were timestamps, so anyone could guess them
  - only `/uploads/resumes` and `/uploads/jd` are served, with no folder listing
  - no more `Access-Control-Allow-Origin: *` or removed frame protection
  - CDN content type set from the file extension
- Resume parsing no longer prints resume text (personal data) to the server log.
- **OCR for scanned resumes**: pdfjs-dist v6 has no `legacy/build/pdf.js`, so OCR always failed. It now loads `pdf.mjs`, which was tested rendering a PDF.
- `npm run build` (tsc) is clean again: types for `pdf-parse` (`src/types/pdf-parse.d.ts`) and the pdfjs render call.
- Access catalog: new `hub_talent_upload_applicants` page permission. Talent labels match the menu: Applicants, Interview Tracker, Applicants Database.
### Database
- New **`037a_application_source_notes.sql`**: adds `JobApplications.source` and `internal_notes`. The code uses them, but no migration created them, so `038` failed on any fresh database. Each column is added only when missing, so it is a no-op where they already exist.
- `config/migrate.ts` runs every file on one connection, so a migration can use session variables / PREPARE.
- Run `npm run db:migrate`.
### Env / config
- `.gitignore`: `nodejs-backend/uploads/` (applicant resumes must never be committed).
- On the server, if nginx serves the frontend build instead of Vite, it must also proxy `/uploads/` to the backend.
### Notes
- Resumes already uploaded keep their old (timestamp) names.
- Tested:
  - HRMS end-to-end: 82/82
  - new Talent security checks: 20/20 (employee 403, super admin 200, public form limits, random names, no listing, no CORS *)
- `frontend/.../InterviewStages.tsx` has an unused `quickMove` function (unfinished drag-to-move); left for its author.

---

## 2026-11-30 — HRMS module, sidebar order, old Java backend removed  (branch HRMS-Module-Update → main)
Summary: HRMS in People Hub is now real (it was sample data), built from the HRMS sheet of PeopleHub.xlsx. It covers leave, attendance, probation, exit (F&F), onboarding, documents, team change, org chart, reports and the HRMS dashboard. The sidebar order is now PMS → Appraisal → Variable Pay → Growth & Rewards. The unused Java `backend/` folder is deleted. Includes main's Talent Acquisition work (merged in).

### Frontend
- New pages in `peoplehub/views/hrms/`; they replace the old sample `views/HrmsDashboard.tsx` and `views/HrmsReports.tsx`:
  - **Leave:** Apply on a calendar (full or half day). Tabs: Pending, History, Balance (monthly chart), Team on Leave, Approvals. HR's **Leave Admin** tab: anyone's ledger, apply on behalf, leave transactions (e.g. comp-off), leave types, holidays.
  - **Attendance:** monthly calendar from the Taskly worklog. Absent days can be regularized and the manager approves. Also a team view and approvals.
  - **Probation:** day 30 / 60 / 90 feedback from the manager and the employee. HR confirms, extends or rejects. The employee can appeal; HR can move the dates.
  - **Exit (F&F):** resign (Apply / Pending / History). Manager: Add Details, Accept / Revoke. HR: F&F checklist, Complete, involuntary exit.
  - **Onboarding (HR):** Employee Bio with employment type, joining documents checklist, background verification, welcome email (preview, schedule, send now).
  - **Document Centre:** company documents (HR uploads) and each person's own documents and letters.
  - **Team Change Request**, **Org Chart** (from reporting managers), **Reports (HR)** (attendance, leaves, working hours, overtime; Excel download), real **HRMS Dashboard**.
- HRMS menu (`peoplehub/nav.ts`):
  - Leave and Attendance are separate pages.
  - Internal Movements is replaced by Team Change Request.
  - Org Chart is new.
  - Payroll, Salary Slips, Loans, Reimbursements and IT Declaration are still sample pages.
- **Sidebar order** (`peoplehub/nav.ts`, `components/sidebar.tsx`): PMS → Appraisal → Variable Pay → Growth & Rewards. Appraisal now sits right after PMS (it was after Growth & Rewards).
### Backend
- `modules/hrms/*`, mounted at `${BASE}/hrms` (`app.ts`): leave, attendance, probation, exit, documents, onboarding, people (team change, org chart), reports and dashboard.
  - Uploaded files go in the database (`HrmsFile`, up to 5 MB). Uploads are a raw body with an `X-File-Name` header, now in CORS `allowedHeaders`.
- **Approvals:**
  - Accessor 1 approves leave, regularization and resignation; HR completes the exit.
  - The new team's EL approves a team change.
  - Bell notifications use Source `HRMS`.
- `jobs/hrmsJobs.ts` (started in `server.ts`):
  - Due welcome emails go out every 5 minutes.
  - Daily at 01:00 IST, accounts are switched off 60 days after the last working day.
- Access:
  - `catalog.ts` has new page ids `hub_hrms_leave`, `hub_hrms_attendance`, `hub_hrms_team_change` and `hub_hrms_org_chart`.
  - `hub_hrms_leave_attendance` and `hub_hrms_internal_movements` are removed.
  - The Access Management groups follow the new sidebar order.
  - In `access.service.ts`, HR Operations defaults include all HRMS pages. Once an exit is completed, the person keeps only Leave, Attendance and Salary Slips (read only).
### Database
- **`045_hrms.sql`** adds:
  - 13 new `Hrms*` tables
  - the 6 leave types: CL 12/yr monthly, SL 6, RH 2, CO (granted by HR), WFH 24, LOP (no limit)
  - AppSetting `hrmsNoticeDays` 60, `hrmsDayMinutes` 480, `hrmsRegularizeDays` 30
  - HRMS page access for roles (employee side for all non-admin roles, everything for HR)

  No existing table is changed. Undo: `migrations/down/045_hrms.down.sql`.
- It is numbered 045 because main already has 030–044 (Talent Acquisition).
- Run `npm run db:migrate` in `nodejs-backend` after pulling. It applies 030–044 and 045.
### Env / config
- `nodejs-backend/docker-compose.yml`: removed the mount of `../backend/.../schema.sql`, since that folder is gone. Load the schema from the production dump, then run `npm run db:migrate`.
- Run `npm install` in `nodejs-backend`, for the Talent Acquisition packages that came in with the merge.
### Notes
- The Java `backend/` folder is deleted (379 files); nothing used it.
- The probation questions are a default for now, until the Amlan / Sindooja template arrives.
- Holidays stay empty until HR adds them (Leave → Leave Admin → Holidays).
- Welcome and resignation emails are sent only where SMTP is configured.
- Leave marked only in the Taskly worklog shows in Attendance and Team on Leave, but does not reduce the HRMS balance.
- Already on main from Talent Acquisition, not changed here: `npm run build` (tsc) reports 4 type errors in `jobApplications.routes.ts` / `ocrPdf.ts` (pdf-parse types, pdfjs v6 types). tsc still writes `dist/`.

---

## 2026-11-27 — MariaDB server fixes + My Variable Pay like My Appraisal  (branch PeopleHub-Update → main)
Summary: the dev server (`peoplehub.tapmind.io`) runs **MariaDB 10.11 on Linux** with case-sensitive table names, where several pages returned 500. This makes the backend run there (these fixes were on the server only, in local commits that were never pushed, so every pull brought the errors back). It also reworks My Variable Pay to work like My Appraisal, half-yearly, with the policy as a document popup.

### Frontend
- `vite.config.ts`: `peoplehub.tapmind.io` added to `server.allowedHosts` (dev site moved from dev-taskly.tapmind.io).
- **My Variable Pay** (`peoplehub/views/VariablePay.tsx`), built like My Appraisal: on entry one card with **Appeal for Variable Pay** (no eligibility shown yet). It opens three tabs:
  - **Goals and targets by quarter:** the appraisal's PMS tables for the half year's quarters.
  - **Variable pay calculation:** per-quarter and half-year Goal % / Target % / PMS score, the policy slab highlighted, and the amount. Then either **Eligible** + **Apply for Variable Pay** (goes to the Finance Head), or a small **Not eligible** tag with one short reason.
  - **Appeal status:** steps, amounts, history.
  - Earlier half years in a table below.
- **Variable Pay Policy:** the "Policy & Slabs" page/menu item is removed. A **Variable Pay Policy** button (calculation tab, Variable Pay Overview) opens it as a document page; people with policy update access edit the slabs there.
- Eligibility (HR): everyone is half-yearly now, so the cycle picker is gone ("Per half year").
- `components/appraisal/QuarterGrid.tsx`: quarters sorted by year then quarter.
### Backend
- `app.ts`: `app.set('trust proxy', 1)`, because the backend sits behind nginx. Without it the sign-in rate limit (10 per 15 min) was shared by everyone, and `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR` was logged on every request.
- Notifications (`notifications.service.ts` `AUDIENCE_SQL`, `scripts/appraisalFlowCheck.ts`): `CAST(x AS JSON)` (MySQL only) → `CAST(x AS CHAR)`. Fixes `GET /notifications/mine` 500 on every page.
- Exact table-name case `QuarterlyReview`, `MonthlyReview` and `PmsGoals` (was lowercase), including `ownerOf(...)` in `reviews.routes.ts`. Files:
  - appraisal: service, flow
  - reviews: pmsReviews, pmsOverview, quarterReflection, routes
  - seed-demo, seed-demo-pms, scripts/appraisalTest

  This fixes My Appraisal, Appraisal overview / split / allocation, Quarterly Review, PMS overview, Quarter Reflection and Goal review status.
- **TAM accounts** (`sales.service.ts`, `sales.routes.ts` `/tam`): rewritten against the real table `tam_accounts`, with the bodies `DailyActivityLog.tsx` sends. Previously it used a `TAMAccount` table that does not exist.
  - `POST /tam/create {publisherName, status, entryDate}`: `live_date` = today when LIVE.
  - `PUT /tam/update {accountId, publisherName?, status?}`: LIVE keeps the first live date; NOT_LIVE clears it; 404 if not found.
  - `GET /tam/list?page&size&status=ALL|LIVE|NOT_LIVE` returns `{data:[{accountId, publisherName, status, entryDate, liveDate}], totalItems, totalPages, currentPage}`, unwrapped; pages start at 1.
  - The created-by / updated-by user is the signed-in user.
- Variable Pay:
  - Every period is half-yearly. Eligibility has a one-line `short` reason.
  - New `GET /variable-pay/me/period/:key`: the half year's quarters, PMS rows and Quarter Highlights. Uses `pmsQuartersBetween` in appraisal.service.
  - `GET /variable-pay/policy` is open to My / Finance / Policy access holders and returns the level %. Saving slabs still needs policy update access.
- Access catalog: `hub_variable_pay_policy` is labelled "Variable Pay Policy".
### Database
- none (no new tables or columns).
### Env / config
- none.
### Notes
- **On the server:** the local commits `0c1d458` / `f520ec5` hold the same fixes. Before pulling, drop them (`git reset --hard origin/main` after checking nothing else is in them), otherwise the pull conflicts.
- **Rules for backend SQL from now on:**
  - It must run on **MariaDB 10.11**. No `CAST(... AS JSON)`, `->` / `->>`, `MEMBER OF`, `ANY_VALUE()`, `REGEXP_LIKE()`, `utf8mb4_0900_*` collations or `INSERT … AS new`.
  - Write table names in their exact case.
  - Every new table or column needs a migration in `src/config/migrations/`.
  - Test against MariaDB before merging.
- **Still open, not fixed here:**
  - **Weekly Pulse:** the `sprintEntry` module uses an old `SprintEntry` shape, while the DB only has an empty `sprint_entries` table. It needs a real backend and a migration.
  - **Endpoints pointing at missing tables** (no page uses them yet):
    - TA call reschedule (`TACall` → `TACallSchedule`)
    - tech sprint users (`TechSprintUser` → `TechSprintUserMapping`)
    - push inbox (`notifications`)
    - admin audit log (`audit_logs`)
    - HR query rating / survey activation (`HRQuery`, `Survey`)

---

## 2026-11-25 — People Hub: new shell, real PMS Dashboard / Target & Goals / Variable Pay, access, invitations  (branch PeopleHub-Update → main)
Summary: the app is now **People Hub**. Existing Taskly pages are unchanged and sit under a "Taskly" parent in the sidebar. The People Hub blueprint modules are ported under `/hub` (sample data), and three of them run on real data: PMS Dashboard, PMS → Target & Goals and Variable Pay. The PMS score is the user's Model X engine. Every People Hub page is an Access Management permission; Admins can bulk-invite users by email, and the first sign-in forces a new password. The app opens on PMS Dashboard.

### Frontend
- **Shell:** sidebar header = People Hub logo (`public/peoplehub-logo.svg`); login page and `index.html` title rebranded; existing menu under a collapsible **Taskly** parent (last); main menu = People Hub groups + Taskly's Appraisal (below Growth & Rewards), Admin, HR Experience, Support. Menu items follow access (`hub_*` / `hubg_*` modules); Team-only pages appear only for people with a team by the Hierarchy. Landing page after sign-in / logo = PMS Dashboard (`lib/permissions.ts` `homePath()`; Taskly dashboard for anyone without it).
- **`src/peoplehub/`** (new): blueprint modules ported from Next.js (config-driven `ModulePage`, blocks on `@/components/ui`, ApexCharts), routes `/hub/...`, `nav.ts` (with `hubPageAccess` / `hubGroupAccess` ids), `HubShell` (sample-data bar only on sample pages; page access guard). New sample modules Ideabox and Brand Kit; Marketing & Events (no ROI); PIP / Admin / Support sample items removed.
- **PMS Dashboard** (`views/TargetGoals.tsx`): Admin = "PMS Overview" (company); EL / FL / Manager / Lead with a team = "My PMS Dashboard" + "Team PMS Overview"; others = My only. Cards: Avg Goal %, Avg Target %, PMS Score (with "View calculation"); All / Goals / Targets tabs; department breakdown; team scores with the manager's ±5% yearly weighting (justification required); "Why your score is what it is" (went well / held back / next step / trend + What would raise it most); charts; entries tables; Excel. "How your score is calculated" popup (`views/ScoreGuide.tsx`: explainer video `public/videos/pms-score-explained.mp4` + the "Your PMS score, simply explained" note).
- **Target & Goals:** "My Target & Goals" + team / company tab; entries list with All / Goals / Targets; Add target (everyone, own); Add goal (Admin only).
- **Variable Pay** (`views/VariablePay.tsx`): My Variable Pay (PMS score, slab, amount, eligibility with reasons + encouragement, appeal), Team Variable Pay (status only), Variable Pay Overview (Finance Head / Admin: years + quarters multi-select, appealed vs approved vs paid, all employees with calculated payout, approve / send back / mark paid), Policy & Slabs, Eligibility (HR).
- **Performance Report** renamed **Performance Overview**, Admins only (`pages/performanceReport.tsx` exports its chart / table pieces for reuse; figures unchanged).
- **Access Management → Users:** bulk select + "Send invitation" with results; "Invited …" / "Has not set own password yet".
- **First sign-in:** `components/ForcePasswordChange.tsx` (in `layout.tsx`): can't-close popup to set a new password.
- New dependency: `qrcode.react` (ID card). Print CSS hides the sidebar.
### Backend
- `modules/pms/pmsScore.ts` (+ test): Model X engine X-1.1 (user's file; shift wording "for this year").
- `modules/reports/performanceReport.service.ts`: adds Model X figures (`pms`, `people[].pms`: metric-equal Goal % / Target %, score, reason, human reason, per-period series) — existing figures untouched. `reports.routes.ts`: Performance Overview = role 1 only.
- `modules/reports/targetGoals.routes.ts` (new, `/target-goals`): context, report, add-options, add target (UserWorkData + efficiency recalculation), add goal (Admin only), manager shift `PUT /shift/:userId`. Team = Hierarchy (`access/hierarchy.ts` `hierarchyTeamOf`; `GET /access/hierarchy-team`).
- `modules/variablePay/*` (new, `/variable-pay`): periods by each person's Variable Cycle, CTC × level % target (HR override), slabs, eligibility, appeal → Finance Head (Admin for the Finance Head's own) → approved → paid; team status; overview by year / quarter.
- Access: People Hub modules in `access/catalog.ts`; Finance Head / HR department defaults for Variable Pay. Invitations `POST /access/users/invite` (`access/invite.service.ts`: new temp password emailed only if the mail is sent). Auth: `MustChangePassword` skips the emailed code on that sign-in; `POST /user/change-password`; new users created with the flag.
### Database — run `npm run db:migrate` in nodejs-backend (or apply these files in order)
- `026_pms_weightage.sql`: `PmsWeightage` (manager's ±5% shift per person per year).
- `027_people_hub_access.sql`: People Hub defaults for every non-admin role (PMS Dashboard, Target & Goals, My Variable Pay, Policy & Slabs; Team Variable Pay for leader roles; Finance / HR roles their Variable Pay pages).
- `028_first_login_password.sql`: `Users.MustChangePassword`, `InvitedAt`, `InvitedBy`.
- `029_variable_pay.sql`: `VariablePayRequest`, `VariablePayReview`, `VariablePayTarget`, default slabs in `AppSetting`.
- Down scripts in `migrations/down/`.
### Env / config
- Invitations need working SMTP (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`); without it the invite reports "Email is not set up" and no password changes. Email logo loads from `FRONTEND_URL/peoplehub-logo-email.png`, so `FRONTEND_URL` must be the public address.
### Notes
- Most People Hub modules are still sample data (UI only). Variable Pay needs CTCs in Appraisal Setup (or amounts in Eligibility) before people are eligible.
- Old Taskly pages keep their own team rule (`access/team.ts`); only People Hub uses the Hierarchy.
- Locally the Appraisal module data was reset on 2026-11-25 (backup outside the repo); nothing is reset by these migrations.

## 2026-11-20 — Performance Report: Goal + Target in one Excel file  (main)
Summary: a "Download Goal + Target Excel" button above the two tables downloads one .xlsx with two sheets, for the current filters.

### Frontend
- `pages/performanceReport.tsx`: sheet "Goal Performance" (Period, Date, Department, Sub Department, Associate, Goal Name, Goal Expected, Goal Achieved, % Achieved, Frequency, Remarks) and sheet "Target Performance" (the Target table's columns). Every row, not just the page on screen; each sheet sorted by date, then associate; header row frozen, columns sized to fit. Uses the `xlsx` package already in the project (loaded only when the button is clicked).
### Backend
- none
### Database
- none
### Env / config
- none

## 2026-11-18 — Dashboard → Performance Report  (branch GoalsandTargetAchievement)
Summary: a new Performance Report under Dashboard: % of target and goal achieved, average working and allocated hours (h:mm), a chart for each by day / month / quarter / year (bar labels to 2 decimals, e.g. 87.07, so they add up to the card), and the target and goal entries behind them. Opens on the whole company; a department, sub department or person narrows it. Runs on the real Taskly tables, no copy of data. Every database entry counts once (never merged by name, goal or month). Brijesh HN (User 86), 2026: target 90.37%, goal 108.11%.

### Frontend
- New page `pages/performanceReport.tsx` at `/dashboard/performance-report`; menu Dashboard → Performance Report (`sidebar.tsx`, `App.tsx`).
- Filters: Department, Sub Department, Associate (type to search), Year, Period (All quarters, Q1–Q4, Custom), From / To, View by, Exclude days with no target set. Lists follow each other (department → sub departments → people) and show only what the viewer may see.
- View by: Day, Month, Quarter (default), Year.
- Period is a multi-select of quarters: tick any mix (e.g. Q2 + Q4, the quarter in between is left out), "All quarters" ticks all four, "Custom" uses the From / To dates. The report gets the chosen quarters (`quarters: [2, 4]`) and counts only entries in them. Brijesh Q2 + Q4 2026: target (84.65 + 104.95) / 2 = 94.80%, goal Q2 129.15%.
- Top row: Weighted Average % of Target Achieved and Weighted Average % of Goal Achieved = Σ (quarter % × entries in that quarter) ÷ Σ entries, using the quarter % as shown (2 decimals), with the working on the card. Brijesh 2026: target (Q2 84.65 × 154 + Q3 81.51 × 333 + Q4 104.95 × 68) ÷ 555 = 47,315.53 ÷ 555 = 85.25%; goal (Q2 129.15 × 4 + Q3 87.07 × 6) ÷ 10 = 1,039.02 ÷ 10 = 103.90%. A department or the company counts every person's entries in each quarter. The average cards below them are unchanged.
- Card layout: one row of 4 cards — Weighted Average % of Target Achieved, Weighted Average % of Goal Achieved, Avg % of Target Achieved, Avg % of Goal Achieved (each with its working). The other 6 (Avg Working Hours, Avg Allocated Hours and the 4 combined score cards) are behind a "More detailed calculated performance" button. Every card's calculation is hidden until its "View calculation" link is clicked ("Hide calculation" folds it again).
- Dates: the two plain From / To boxes are replaced by the date range field the other reports use (one field, quick ranges + two-month calendar). On this page the quick ranges are Year, Q1 – Q4 of the chosen year, This month, Last month and Last 30 days; the one in use is highlighted. `DateRangeField` takes an optional `presets` list for this. Filter order: Department, Sub Department, Associate, Year / View by, Period, Dates. The labelled date field (`fieldLabel`) now has the same height, label and text style as the dropdowns beside it (also on the PMS dashboard, the only other page using it).
- Combined score: one column with a goal % box and a target % box (open at 70 + 30); typing one sets the other to the rest of 100, and the Average and Weighted combined scores recalculate as you type. Reset puts it back to 70 + 30. Not saved: the page opens at 70 / 30 again. The fixed 60 / 40 cards were removed, since any weights can now be typed in.
- Weighted combined score: goal weight × weighted goal % + target weight × weighted target %, with the working. Brijesh 2026 at 70 / 30: 70% × 103.90 + 30% × 85.25 = 98.31%.
- Cards are the average of the quarters in the chosen dates: All quarters = Q1–Q4, one quarter = that quarter, a custom range = the quarters it touches (a quarter cut by the dates uses only those dates and shows "(part)"; a quarter with no entries is left out). Combined score: goal weight × goal % + target weight × target % (70 / 30 to start), showing the quarters used and the working, e.g. Brijesh 2026: Goal = (Q2 129.15 + Q3 87.07) / 2 = 108.11, Target = (Q2 84.65 + Q3 81.51 + Q4 104.95) / 3 = 90.37, 70/30 = 102.79%.
- Target performance table: Period, Date, Department, Sub Department, Associate, Target Name, Days, Target Expected Unit, Target Achieved Unit, % Achieved, Allocated Time, Time Taken (h:mm), Target Frequency, Remarks. Goal performance table: Period, Date, Department, Sub Department, Associate, Goal Name, Goal Expected Unit, Goal Achieved Unit, % Achieved, Goal Frequency, Remarks / Comments. One row per database entry (same goal or target in the same month stays as separate rows), sortable, rows per page 25 / 50 / 100 / All at the bottom, row count at the bottom in bold ("Showing 1–25 of 551 rows"), Download CSV.
- Target Name comes from DepartmentTarget (UserWorkData.TaskID = DepartmentTarget.TargetID when IsForTarget = 1), as Entry Approval does; Target Frequency too. Entries whose ID is not in DepartmentTarget (about 130 in 2026, e.g. ID 618) show "Target not in target list (ID 618)" and still count, as in the daily calculation.
- Allocated Time / Time Taken on a target row: time is logged on task rows, not on target rows, so these are the person's working hours (EfficiencyUtilizationSummary) on the day that entry was logged.
### Backend
- New `reports/performanceReport.service.ts`; routes in `reports.routes.ts`: `POST /performance-report` and `GET /performance-report/options?from&to`, both need the new `perf_report` permission.
- `efficiencySummary.service.ts`: `enrichedDayRows` added (the day rows of Performance Insights: leave applied, full-day leave dropped).
- How figures are worked out:
  - Target: each target entry (UserWorkData, IsForTarget = 1) is achieved ÷ expected × 100; a period (day / month / quarter) is the plain average of its entries — 10 entries are divided by 10. Entries with no expected units have no % and are not averaged. Goal: each goal entry is achieved ÷ goal × 100 (EL-approved revised goal when there is one; goal 0 → 0%); a period is the plain average of its entries. Brijesh Q2 goal = (85.10 + 155.50 + 176.00 + 100.00) / 4 = 129.15%. A year or the whole range = the average of its quarters. Hours = average of the day rows. Full-day leave is left out.
  - Days whose target a department rule sets count as one entry with that day's figure, in place of its unit entries, and show in the target table under the rule's name: time taken vs planned in Apr – Jun (sub departments 7, 14, 16, 18, 19, 20, 23, 25, 26, 31, 32, 38, 42 – 46), department 19 tasks 68 / 78 (22 May – 30 Jun), department 23 TAM, department 22 Q2 target = goal %, and EL-approved revised targets. Departments 59 – 61 lose 10 points on an entry over its target. Without this, people like Sindooja M (HR Operations) had no Q2 target at all (now 99.90% from 60 days, the same as the daily rows).
  - Above one person every person counts once: people → sub department → department → company, each level the average of the one below.
  - Exclude days with no target set: leaves out the days whose target % is 0 (and their entries and hours).
  - Sub departments with no department are grouped as "No Department".
- Who sees what: Admin / Super Admin the whole company; everyone else themselves and their team (people reporting to them and the sub departments they lead as EL / FL). Asking for someone outside that gives 403.
### Database
- `025_performance_report_access.sql` gives every role the Performance Report permission (Access Management can take it off). Run `npm run db:migrate` in `nodejs-backend`. Undo: `down/025_performance_report_access.down.sql`.
- Tables read (date column `WorkDate`): EfficiencyUtilizationSummary (PK SummaryID), UserWorkData (PK DailyTaskLogID, rows with IsForTarget = 1, TaskID → DepartmentTask), UserGoalData (PK UserGoalDataID, GoalID → DepartmentGoal), Department (sub department, PrimaryDepartmentId → PrimaryDepartment).
### Env / config
- none
### Notes
- People already signed in see the new menu item after signing in again (the permission list is read at sign-in).

## 2026-11-04 — Form testing with test users: daily activity submit fixed, approvals and reviews limited to the team, form checks
Summary: every form was run with test users (Appraisal Test EL / FL / Associates / Finance / HR, and new QA Test Manager / Lead / Intern). The bugs found are fixed below. The most serious: nobody could submit Daily Activity, and any signed-in person could read everyone's quarterly reviews, the HR query queue and pending entries, and approve any entry (including their own).

### Frontend
- `TaskManagement.tsx`: a task needs a name and a task type before saving; the form stays open (with what was typed) when saving fails.
- `targetManagement.tsx`, `goalManagement.tsx`: a role is required (it was marked required but not checked; a target / goal without a role is shown to nobody); the target form keeps its input when saving fails.
- `deptmgmt/parts.tsx`: the Move person dialog no longer closes when a sub department is picked from the list.
- `EntryApproval.tsx` (Logs Approval): leaders open on their whole team (Associates / Interns on their own entries); the Task / Goal and Worked columns show their values; Interns no longer see Approve / Reject; a failed reject shows the reason.
- `monthlyReview.tsx`, `quarterlyReview.tsx`: the person list offers only the reviewer's team.
### Backend
- `form/form.routes.ts`: Daily Activity submit accepts the achieved % as a number (every submission failed with "Failed to submit activity log").
- `tasks`, `targets`, `goals` routes: creating needs a name and a department, and for targets / goals a role; role 0 (nothing picked) is treated as none; a target's unit may be a number (it failed "Validation failed"); a goal without a role no longer crashes (500).
- New `access/team.ts` and `GET /access/team`: a person's team = everyone below them in the reporting line plus everyone in the sub departments they lead as EL or FL, never themselves or people above them; Admin / Super Admin: everyone.
- `reports` (Logs Approval, `/combined/*`): list only the viewer's own and their team's entries; approve / reject only team members' entries (not your own); reject needs a reason; entries are grouped per person per day (different people were shown under one name).
- `reviews` (monthly feedback, quarterly reviews): reading needs to be the person, their team leader, Admin / Super Admin or PMS Report (HR); writing needs the module right and the person in your team; deleting the same.
- `hr` (Support queries): the queue, reply, resolve and reassign are for the team the query was sent to ("Receives queries for") and Admin / Super Admin; the query summary for the HR / L&D teams.
- `appraisal` routes: an impossible date (e.g. 2024-13-45) is refused ("That date does not exist") instead of a 500.
- `access.service.ts` (roles): creating a role with the name of a removed role brings that role back instead of failing with a 500; renaming onto a removed role's name is refused with a message.
### Database
- none (no migration). Local test data only: QA Test Manager / Lead / Intern users (`qa.manager|lead|intern@tapmind.test`, password `Test@12345`) and a QA task / target / goal in TM-SD01 Appraisal Cycle Test.
### Env / config
- none
### Notes
- `docs/test-cases/Release_Test_Cases_2026-11-04_v2.xlsx` updated: Pending is now only what still needs a hand test (Excel file reading in bulk upload, onboarding / engagement survey filling, earlier-date entries, goal entry, editing an entry).
- Checked after the fixes: 117 API access checks, the browser sweep of every menu page for six user types, backend unit tests, the full appraisal flow (29 steps) with the test people (appraisal test data restored afterwards).

## 2026-11-04 — Super Admin gets full access; appraisal pages show "No access"; release test cases
Summary: a Super Admin (any role with user type Super Admin) now has every module and sees everyone's data, exactly like Admin. Opening an appraisal page someone may not use now shows the "No access" screen instead of an empty page with an error. The release test case workbook is added with the results of today's automated run.

### Frontend
- `App.tsx`: each appraisal page checks its own permission (My Appraisal, Overview, Department Budgets, Budget Split, Team Allocation, Change Requests, HR Postponements, Appraisal Setup).
### Backend
- `auth/auth.service.ts`: at sign-in (and Switch user) a Super Admin works with the Admin's rights (role 1 in the session); their own role stays Super Administrator in the database and in Access Management.
- `access/access.service.ts`: the Super Admin user type has full access, and the Super Administrator role shows as a full-access role.
### Database
- none
### Env / config
- Sign-in codes are not emailed yet: `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` are empty in `nodejs-backend/.env`, so the code is shown on screen (development only). Once they are filled and the email arrives, the on-screen code stops by itself.
### Notes
- `docs/test-cases/Release_Test_Cases_2026-11-04_v2.xlsx`: one sheet per user type. "Tested - Working" = checked today against the running app (every menu, every page in it, blocked pages, Access / Department / Notification create-edit-delete over the API); "Pending" = to be tested by hand.
- A Super Admin who is signed in must sign in again to get full access.

## 2026-11-03 — Fix: Access Management role drawer cut off the View / Create / Edit / Delete boxes
Summary: since the appraisal pages were added, their longer descriptions stayed on one line (the global "table cells do not wrap" rule), so the Module column filled the drawer and pushed the tick boxes off to the right behind a sideways scroll.

### Frontend
- `components/access/PermissionMatrix.tsx`: module names and descriptions wrap; the four action columns have a fixed width; the header row (Module, View, Create, Edit, Delete) stays at the top while scrolling. Same for a person's access panel.
- `components/access/RolesTab.tsx`: "Role name" and "User type" labels sit on the same line.
### Backend
- none
### Database
- none
### Env / config
- none
### Notes
- "Full access", "View only" and "Clear" only change the ticks in the drawer; nothing is saved until Save role.

## 2026-11-03 — Appraisal: each page is its own permission in Access Management  (commit: 5f857e7)
Summary: the Appraisal menu now follows one fixed list per user type, and nobody gets an appraisal page beyond it unless it is given in Access Management. The eight pages (My Appraisal, Overview, Department Budgets, Budget Split, Team Allocation, Change Requests, HR Postponements, Appraisal Setup) are separate permissions under Appraisal. A page still shows only when there is something in it for the person (an open cycle, a sub department they lead, someone reporting to them, a postponed case).

| User type | Appraisal pages |
|---|---|
| Super Admin | Overview, Appraisal Setup (view) |
| Admin (Admin, Finance, HR roles) | Overview, Department Budgets, HR Postponements, Appraisal Setup (view; the HR role can change it) |
| Executive Leader | My Appraisal, Budget Split, Change Requests |
| Functional Leader | My Appraisal, Team Allocation, Change Requests |
| Manager, Lead | My Appraisal, Team Allocation |
| Associate, Intern | My Appraisal |
| Finance Head (EL of Strategic Financial Management) | their own pages plus Overview and Department Budgets |
| Anyone in HR Operations | their own pages plus HR Postponements and Appraisal Setup (can change) |

### Frontend
- none (Access Management reads the module list from the server, so the eight pages appear under Appraisal in the role, department and person access screens)
### Backend
- `access/catalog.ts`: Appraisal gets eight child permissions `appr_my`, `appr_overview`, `appr_departments`, `appr_split`, `appr_allocation`, `appr_requests`, `appr_hr`, `appr_setup` (read = view, update = change). The Admin role's full access leaves out My Appraisal, Budget Split, Team Allocation and Change Requests, and has Appraisal Setup as view only.
- `access/access.service.ts`: the Finance Head and members of HR Operations get their appraisal pages in the role layer (a personal removal in Access Management still takes them away).
- `appraisal/appraisal.routes.ts`: every appraisal endpoint checks its page permission (403 with a clear message otherwise); Overview, Department Budgets, HR Postponements and Appraisal Setup are decided by the permission instead of the role. `/availability` shows a page only with its permission.
### Database
- `023_appraisal_page_access.sql`: gives each role its pages by user type (table above). Undo: `migrations/down/023_appraisal_page_access.down.sql`. Run `npm run db:migrate`.
### Env / config
- none
### Notes
- Changes from before: Admin-type roles (Finance, HR) no longer have My Appraisal; Managers and Leads no longer see Change Requests; an EL never gets Team Allocation unless it is given.
- Checked: the menu for one or two real people of every user type, 19 HTTP checks (allowed pages open, others 403), backend unit tests (36 passed).

## 2026-11-03 — Query & HR: L&D queue fix and "Receives queries for" in Access Management  (commit: 6dad4fe)
Summary: an L&D person now sees the L&D queue (it always loaded the HR one), and Access Management can set who receives HR and L&D queries.
### Frontend
- `HR - Modules Taskly/.../TasklyHRModules.jsx`: a resolver loads the queue of their own team (HR or L&D) instead of always HR. `lib/api.js`: the team is URL-encoded (`L&D` used to reach the server as `L` and was rejected).
- `components/access/UsersTab.tsx`: new **HR Support → Receives queries for** (None / HR / L&D) when adding or editing a user. It saves the user's existing feedback resolver team.
### Backend
- `auth/auth.schema.ts`: `feedbackresolverteam` on create and update is now `HR` or `L_D` (or null to clear); anything else is rejected.
### Database
- none
### Env / config
- none
### Notes
- The person has to sign in again to see the change; the team is read at sign-in.

## 2026-11-03 — Dashboard user summary matches Java (leave days, departments first)  (commit: 6dad4fe)
Summary: the person's own dashboard (`/DashBoardAll` with a user) now averages like Java: full-day leave days are dropped, each department the person worked in is summarised on its own, then the departments are averaged. Before, every daily row was averaged together, leave days included.
### Frontend
- none
### Backend
- `reports/reports.service.ts`: `getUserSummary` replaced by `getUserSummaries(filter, withDailyData)` (Java `getUserSummary` / `getUserSummaryForUsers`). A role 2 request also returns `DailyData` (leave days left out); other roles get the averages only. The business / support split applies to the non-role-2 path, as in Java.
- `reports/efficiencySummary.service.ts`: new `dashboardUserRows` (the person's day rows with the leave type attached and the department 19 / 23 / 22 target rules applied, using the dashboard's own goal rule); `computeRowAverages` exported.
- `calculations/calculationLogic.ts`: `calculateTarget({ kind: 'userAverage' })` (a person across departments, zeros counted); `calculateGoal({ kind: 'day', rules: 'dashboard' })` (the dashboard's goal rule: department 7 is 100, department 19 its own rule, everyone else the average of the day's goals).
### Database
- none
### Env / config
- none
### Notes
- Checked against production for every user, three date ranges, role 1 and role 2: 402 of 408 identical. The rest are local test entries added for one user, and two rows of the same day that Java returns in a different order.
- Still not ported: `userGoalSummary` that Java returns next to `userSummary` for a role 2 request.

### Performance Insights target (same entry)
- `/efficiency-report` (`pages/efficiency.tsx`) now sends `targetByDepartment: true`; `list-efficiency-summary` then sets that person's summary Avg Target % the dashboard's way (each department on its own, then averaged, from the dashboard's day rows). Every other caller of the API is unchanged. Only the summary figure moves; the table rows, utilization, hours and goal stay as they were.

## 2026-11-03 — Utilization and efficiency calculation in one place  (commit: 6dad4fe)
Summary: every utilization % and every efficiency level now comes from `calculateUtilization` and `calculateEfficiency` in `calculations/calculationLogic.ts`, next to the goal and target logic. No change in results.
### Frontend
- none
### Backend
- `calculationLogic.ts`: new `calculateUtilization({ kind: 'day' | 'average' })`. 'day' is the day's time taken ÷ standard hours (moved out of the daily efficiency calculation); 'average' is the 2-place mean used for user, department, EL and company figures (`skipMissing` for the EL average).
- `calculateEfficiency` gained `kind: 'levelScore' | 'scoreLevel' | 'periodLevel' | 'reportLevel'` for the level of an average (High 3 / At Par 2 / Low 1 scores, a period's average target and utilization, a person's summary against allocated hours). The day, live account and closed position kinds are unchanged.
- `reports/dashboardRollup.ts`, `reports/efficiencySummary.service.ts` and `reports/reports.service.ts` call these instead of their own sums, means and level rules (`levelScore` / `scoreToLevel` removed from `dashboardRollup.ts`). New unit tests: `calculations/utilization.test.ts`, `calculations/efficiency.test.ts`.
### Database
- none
### Env / config
- none
### Notes
- Checked against production with the same requests: 136 user and 100 department cases identical; the remaining differences are the known ones (production fails on very large ranges, Java's order of same-date rows, Java returns 500 for week/month grouping).
- The `AVG(e.UtilizationPercent)` averages and the `CASE ... 'High' / 'At Par'` level rules written in SQL in `reports/reports.service.ts` still run in the database.

## 2026-11-03 — Quarter notes: employee's biggest achievement and failure  (commit: 6dad4fe)
Summary: each employee writes their own biggest achievement and biggest failure per quarter (Quarter Highlights). The manager's PMS Quarterly Review cannot be submitted until both are in, and Appraisal reads them instead of guessing from feedback categories.
### Frontend
- New page `/pms/my-quarter` ("Quarter Highlights", PMS menu): `components/QuarterNotes.tsx`, route in `App.tsx`, `PmsMyQuarterPage` in `pages/pmsPages.tsx`, sidebar item. One text box each per quarter, 1000 characters, only the signed-in person writes them; future quarters are closed and a quarter locks once its review is submitted.
- `components/quarterlyReview.tsx`: the review form shows the employee's notes read only (section 4) and disables "Save Quarterly Review" for a new review until the employee has written them.
- Appraisal quarter grid / My Appraisal wording updated (`QuarterGrid.tsx`, `MyAppraisal.tsx`).
### Backend
- New `modules/reviews/quarterReflection.service.ts`; routes in `reviews.routes.ts`, mounted at `/quarter-reflection` in `app.ts`: `GET /mine?year=`, `PUT /mine` (always the token's user), `GET /employee/:empId?quarter=&year=` (reviewers, needs `pms_quarterly`).
- `createQuarterly` now rejects with 400 when the employee has no notes for that quarter. Updating an already submitted review is not blocked.
- `appraisal.service.ts`: achievements / failures come from the notes; older quarters without notes fall back to the previous feedback-category text.
- New permission `pms_my_quarter` (Quarter Highlights) in `access/catalog.ts`.
### Database
- Migration `022_quarter_reflection.sql`: table `QuarterReflection` (unique per user, quarter, year) and `pms_my_quarter` granted to every role. Down script in `migrations/down/`. After pulling run `npm run db:migrate`.
### Env / config
- none
### Notes
- Reviews submitted before this change are not affected; only new reviews need the notes.
- Per-user and per-department access overrides do not get `pms_my_quarter` automatically; roles do.

## 2026-11-03 — Push: modules audit (parts 1–3) into main  (commits: 0c1501f, fa0ad85, 43a969d and the layout fix below)

Summary: the modules-audit branch goes into main: user form and notifications (part 1), user types and user roles (part 2), Department Management (part 3). The details are in the three entries below.

### Frontend
- Department page: the sub department cards now come first, the people table after them.
### Backend
- none beyond parts 1–3
### Database
- Migrations 018, 019, 020 and 021 come with this push. After pulling, run `npm run db:migrate` in `nodejs-backend`.
### Env / config
- none
### Notes
- Appraisal data was reset on my local database only (a backup was taken); nothing in this push touches appraisal data.

## 2026-11-02 — Modules audit (part 3): Department Management  (branch modules-audit)

Summary: Department Management rebuilt as approved in the blueprint. Departments get IDs TM-D01 … and sub departments TM-SD01 …; departments show as cards or a table; a new department asks whether it has sub departments; a department page shows its people first, then its sub departments; a sub department page shows its leaders and people; tasks, targets and goals are managed inside each sub department, so the Data Management menu is gone. A Hierarchy tab shows departments, sub departments and reporting lines.

### Frontend
- `pages/departments.tsx` rewritten: `/departments` (tabs Departments, Hierarchy), `/departments/:id` (a department), `/departments/sub/:subId` (a sub department). New `components/deptmgmt/` (api, parts, forms, ListView, HierarchyView, DepartmentPages).
- Departments tab: totals, a notice for the 15 older sub departments under no department with a "Place them" panel, search, type and status filters, Cards / Table (table rows open to their sub departments).
- New department: ID shown, name, type (Business / Support), goal and target criteria, description, "Would you like sub departments?" Yes (first sub departments with EL / FL) or No (one team: people, tasks, targets and goals sit directly in the department).
- Department page: sub department cards with an Add card at the top, then People (with sub department, user type, reports to, status, Move), and Tasks / Targets / Goals tabs that pick a sub department. A one-team department shows its people and data directly.
- Sub department page: EL / FL (Choose when not set), people with joining date and appraisal cycle, Add people (each person belongs to one sub department), Move, Edit (name, leaders, description, department, active), Remove. Tasks / Targets / Goals tabs show Task, Target and Goal Management locked to the sub department.
- Add sub department: ID shown, department fixed, EL / FL, description, people to move in (people of the department suggested), start with the tasks, targets and goals of another sub department.
- `DepartmentSplit` takes `lockedDepartment`; Task, Target and Goal Management take `departmentId` (no page title, no department list). Their own pages (/tasks, /target, /Goal-management) still work.
- Menu: Data Management removed; Admin → "Department Management".

### Backend
- New `modules/deptmgmt` at `/dept-mgmt` (module deptmgmt: read / create / update): `GET /` (departments and sub departments with counts), `GET /departments/:id`, `POST /departments`, `PUT /departments/:id`, `GET /sub-departments/:id`, `POST /sub-departments` (people, copyFrom), `PUT /sub-departments/:id`, `DELETE /sub-departments/:id` (archives; only with no active people), `POST /sub-departments/:id/people` (moves people in), `PUT /mapping` (places older sub departments).
- IDs are given from the highest ever used (never reused). The old `/Department/create` and `/PrimaryDepartment/create` give IDs too.
- Copied goals start not approved by the EL.

### Database
- `021_department_codes.sql`: PrimaryDepartment.Code (TM-D01 … in the order they were made), PrimaryDepartment.Description, Department.Code (TM-SD01 …: department by department, then by name; the 15 under no department last; deleted ones get none), Department.IsDepartmentTeam. Undo: `migrations/down/021_department_codes.down.sql`.
- Run `npm run db:migrate`.

### Env / config
- none

### Notes
- With that numbering Technology's sub departments are TM-SD01 Appraisal Cycle Test, TM-SD02 Engineering, TM-SD03 technology (the blueprint drew Engineering as TM-SD01).
- Only Admin has Department Management and Task / Target / Goal Management today; the tabs inside a sub department follow those module rights.
- Checked: write checks on temporary data (IDs, one-team department, rename, copy, move, name clashes, deactivate / remove rules, ID never reused, mapping), the same calls over HTTP with the forms' payloads, an EL refused, all pages and drawers opened in the browser, Task Management page unchanged; appraisal flow check, notification checks and unit tests still pass.

## 2026-11-02 — Modules audit (part 2): user types and user roles, appraisal notifications out of the bell  (branch modules-audit)

Summary: people are shown by **user type** (Super Admin, Admin, Executive Leader, Functional Leader, Manager, Lead, Associate, Intern) and may hold a **user role** (CEO, CBO, Finance Head, HR Manager). The old roles keep their names and ids, so nothing wired to them changes; each is grouped under a user type. Appraisal notifications no longer show anywhere (the appraisal's own screens, Budget Split's budget discussion, carry them).

### Frontend
- New `components/access/userTypes.ts`: the 8 user types, the 4 user roles, labels.
- Access Management → Users: column "User type" (a role that is not the type's main one is named underneath, e.g. "Finance role" under Admin; a user role shows as a tag); filter "All user types". Add / edit user: user type cards (Super Admin … Intern); when a type has several roles (Admin: Admin / Finance / HR; Executive Leader: ExecutiveLeader / Executive) an "Access from role" picker; "User role" None / CEO / CBO / Finance Head / HR Manager.
- Roles tab: "User type" column; a role's user type is chosen in its editor (new roles too).
- Hierarchy tab and Profile show the user type (Profile also the user role).

### Backend
- `access/userTypes.ts` (USER_TYPES, USER_ROLES). Roles list / save carry `userType`; users list carries `userType`, `userRole`; profile carries both; hierarchy people carry `userType`.
- auth: create / update user accept `userRole` (CEO / CBO / FINANCE_HEAD / HR_MANAGER or null) and return it in the user list.
- hierarchy: the Executive role (no users today) counts as an Executive Leader, as its user type says.
- notifications: the bell leaves out Source APPRAISAL. Appraisal notifications are still recorded, shown nowhere.

### Database
- `020_user_types_and_roles.sql`: AMRole.UserType, filled for the existing roles (Super Administrator → SUPER_ADMIN; Admin, Finance, HR → ADMIN; ExecutiveLeader, Executive → EL; FunctionalLeader → FL; Manager; Lead; normalUser → ASSOCIATE; Intern). Users.UserRole; the EL of Strategic Financial Management (Mithilesh) is set as FINANCE_HEAD. Role names and ids are unchanged. Undo: `migrations/down/020_user_types_and_roles.down.sql`.
- Run `npm run db:migrate`.

### Env / config
- none

### Notes
- Access is unchanged: what a person can open still comes from their role. The Admin role (id 1) keeps full access; the Super Administrator role keeps its appraisal overview access.
- The appraisal still finds the Finance Head from the department (EL of Strategic Financial Management); the new user role does not drive it yet.
- Checked: user type / user role API checks (old roles mapped, create / update / clear a user role, bad value refused, profile), no appraisal notification in the bell for an Associate, FL, EL and the Finance Head, notification checks, appraisal flow check, unit tests, pages opened in the browser.

## 2026-11-02 — Modules audit (part 1): user form, HR Experience / Support menus, scheduled and emailed notifications  (branch modules-audit)

Summary: first batch of the modules audit. The new-user form loses the secondary role and gains joining date, appraisal cycle and variable cycle; HR Support becomes HR Experience and Support; notifications can go out now, at a set time or every week, and by email; appraisal messages leave the Notifications page; Admin down to Lead can use Notifications; the daily log report job is repaired. Department Management is only designed so far (blueprint artifact, waiting for approval).

### Frontend
- Access Management → Add / edit user: no "Second role" field (two people who already have one keep it until edited by hand). New "Joining and cycles": Joining date; Appraisal cycle April / October, filled in from the joining date (December–May → April, June–November → October); Variable cycle Quarterly / Half yearly / Annual. The old "Appraisal cycle" select offered Quarterly / Half yearly / Annual and overwrote people's April / October on save; fixed.
- Menu: HR Support is split into **HR Experience** (Onboarding Experience, Employee Engagement) and **Support** (Query). Page links (/support/…) are unchanged.
- Notifications page: tabs Sent / Scheduled / Weekly / System; the composer has a When step (Send now, Schedule at a date and time, Every week on a day and time, India time) and "Also send by email"; the list shows when each goes out, its email status and emails sent. System lists the jobs that notify people on their own, with an email switch.

### Backend
- auth: create / update user accept `dateOfJoining`, `variableCycle`; return both in the user list.
- notifications: `Source` (MANUAL / APPRAISAL / SYSTEM); the page lists MANUAL only. Scheduling (`sendAt`), weekly repeat (`repeat`, `repeatDay`, `repeatTime`), email (`sendEmail`, one mail per person with an Open in Taskly button to the link, `EmailedCount` counts only mails really sent). The bell shows a notification only once it has gone out, dated by when it last went out; a weekly one comes back as new each week. New job `jobs/notificationScheduler.ts` (every minute). `GET /notifications/system`, `PUT /notifications/system/:job { email }`.
- appraisal: its notifications are stored with Source APPRAISAL (not on the Notifications page; part 2 takes them out of the bell too).
- jobs/dailyTaskAudit.ts: it could never run (it selected `Department.IsActive`, `Users.DepartmentID`, `Users.IsActive`, none of which exist) and its schedule ran at 04:30, not 10:00 India time. Queries fixed (DepartmentUser, DepartmentStatus, UserStatus), schedule `0 10 * * *` India time, and its email now has a switch on Notifications → System, **off by default** because these emails never went out before.
- mailer: `sendMail` returns whether it really sent (false when SMTP is not configured).
- Access catalog: HR Support permission group renamed HR Experience & Support; "Query & HR" → "Query".

### Database
- `018_user_joining_variable_cycle.sql`: Users.VariableCycle; values QUARTERLY / HALF_YEARLY / ANNUAL that the old form wrote into AppraisalCycle are moved there.
- `019_notification_schedule.sql`: Notification.Source, SendAt, RepeatRule, RepeatDay, RepeatTime, SendEmail, DeliveredAt, EmailedCount (existing ones marked delivered; appraisal ones marked APPRAISAL); roles ExecutiveLeader, FunctionalLeader, Manager, Lead get the Notifications module.
- Run `npm run db:migrate`.

### Env / config
- Emails need SMTP_HOST / SMTP_USER / SMTP_PASS (unchanged); email buttons use FRONTEND_URL.

### Notes
- Waiting for approval, not built: Department Management (department / sub department IDs TM-D01 / TM-SD01, card and table views, people first, sub departments, tasks / targets / goals inside each sub department, hierarchy tab); see the blueprint artifact. User types and user roles: done in part 2; Department Management: part 3.
- Checked: notification schedule checks (now, scheduled, weekly once per slot and again next week, closing, validation, email html, job switch), the repaired daily log report runs end to end without SMTP, appraisal flow check and unit tests still pass, pages opened in the browser.

## 2026-11-02 — Fix: Profile sign-in activity  (commit: see git log)

Summary: the Activity Log on My Profile (and on someone's profile opened from Access Management) failed with "Invalid user".

### Frontend
- none

### Backend
- [profile.routes.ts](../nodejs-backend/src/modules/profile/profile.routes.ts): `GET /profile/activity` and `/profile/:userId/activity` are registered before `GET /profile/:userId`, which had been taking "activity" as a user id. No other change: own profile, another user's profile (Admin), and "You can only open your own profile" for everyone else behave as before.

### Database
- none

### Env / config
- none

### Notes
- Checked: own and another user's profile and activity (Admin), own profile and activity (Associate), another user's refused (403), invalid id (400); every page re-opened as Admin, Finance Head, EL, FL and Associate.

## 2026-11-02 — Merge: appraisal module and PMS / notifications work into main  (merge of appraisal-flow-v2 with main 16cf867, a57c6f9)

Summary: brings the whole appraisal module (flow v2) and the earlier PMS section / notifications / hierarchy work from the branch onto main, together with the user profile, HR Support permissions, Goals, calculation and survey template work already on main. Every entry below from both sides is kept.

### Frontend
- Conflicts resolved: sidebar keeps the new Manager Feedback item and the Appraisal group; App.tsx keeps main's PMS pages (Goal Setting page gone) plus the appraisal pages; the date range field uses main's `fieldLabel` version (DateRangeField, CustomDateRangePicker, PMS dashboard).

### Backend
- Conflicts resolved: app.ts mounts both `/profile` and `/appraisal`; server.ts schedules both the efficiency calculation (6:00) and the appraisal job (00:30); the access catalog keeps `appraisal`, `pms_feedback` and the HR Support group with its five pages.

### Database
- **The appraisal migrations are renumbered to run after main's: `012_appraisal.sql` … `017_appraisal_review_reset.sql`** (they were 006–011 on the branch, which clashed with main's 006–011). Down scripts renamed to match (`down/015…017`).
- New database: `npm run db:migrate` applies 001–017 in order.
- A database that already ran the branch's appraisal migrations under the old names must rename them first, or they run twice:
  `UPDATE SchemaMigration SET Name = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Name,'006_appraisal.sql','012_appraisal.sql'),'007_appraisal_budget_requests','013_appraisal_budget_requests'),'008_appraisal_quarter_comments','014_appraisal_quarter_comments'),'009_appraisal_flow_v2','015_appraisal_flow_v2'),'010_appraisal_budget_negotiation','016_appraisal_budget_negotiation'),'011_appraisal_review_reset','017_appraisal_review_reset');` then `npm run db:migrate`.

### Env / config
- none new (appraisal: `APPRAISAL_TIME_WINDOWS`, `APPRAISAL_FINANCE_ROLE_IDS`, `APPRAISAL_HR_ROLE_IDS`, `APPRAISAL_JOB_ENABLED` as before).

### Notes
- docs/APPRAISAL_ARCHITECTURE.md is the first plan and is marked superseded; the CHANGELOG entries describe the module as built.
- Checked after the merge: backend tsc clean, 21 unit tests, 90-check appraisal flow; frontend `vite build` passes and has the same type errors as main before the merge (all pre-existing, so `npm run build`, which runs `tsc` first, still fails as it did on main); every page opened as Admin, Finance Head, EL, FL and Associate.
- Found on main, not from the merge: Profile → sign-in activity returned 400 "Invalid user". Fixed in the next entry.

## 2026-11-02 — Appraisal: reset / revise / approve, override on every hike, overview for a Super Administrator (branch appraisal-flow-v2)

Summary: the manager's second review. Associates and FLs only see "Your appeal is submitted and in progress, we will let you know soon". Every hike anyone enters has a variable pay override. The rest of the EL's budget goes to the FLs automatically. The EL, Finance Head and Admin see Budget discussion first, then Appeals, then the split, with old → new CTC and the increase in %. On an FL's proposal, the EL can Reset budget, Revise proposal or Approve proposal. A new Super Administrator role sees an overview of every department. Every accepted hike gets a celebration, and everyone sees their own final split.

### Frontend
- My Appraisal: once submitted, an Associate / FL sees only "Your appeal is submitted and in progress. We will let you know soon." (no budget or split wording; the EL keeps the tracker). On offer: "Your appraisal hike is released". Accepting shows a celebration (with confetti) whether or not a change was asked, and a "Final split" row of their own: expected, targeted, accepted (fixed / variable), old → new CTC, % of expected / targeted.
- Budget Split (EL): tabs **Budget discussion** (accept / negotiate, the log) → **Appeals** (with CTC and % on CTC) → **Budget split**. The own hike and direct-report hikes have the variable pay override. The FL shares (now at the bottom) are filled automatically with the rest of the budget, spread by each team's expected total; changing a share sets it by hand. On each FL proposal: **Reset budget** (reason required), **Revise proposal** (optional note), **Approve proposal**. The final split table shows Current CTC → New CTC and CTC increase. Team Allocation is no longer in an EL's menu.
- Department Budgets detail (Finance Head and Admin, same screen): tabs Budget discussion → Appeals (expected / target as % on CTC) → Split (with CTC), FL shares at the bottom.
- Team Allocation (FL): override on every team hike and their own; a "sent back to revise" box with the EL's note; waiting text has no budget wording; after approval, a final split of the team and themselves (no team CTC).
- New page **Appraisal → Overview** ([Overview.tsx](../frontend/src/components/appraisal/Overview.tsx)): every department of a cycle with search, status filter, totals (expected, targeted, budget, decided) and a split view per department (split table with CTC, budget discussion, FL shares). Shown to the Super Administrator, Admins and the Finance Head.

### Backend
- [appraisal.flow.ts](../nodejs-backend/src/modules/appraisal/appraisal.flow.ts): allocations carry the variable override and the offer uses it; new `reviseShare` (clears the FL's and team's hikes, share back to the FL with the note) and `resetSplit` (withdraws hikes on offer, clears allocations not yet answered and every share, round back to BUDGET_WITH_EL, logged as RESET; accepted / rejected hikes stay); decided hikes cannot be changed in a split or allocation; new `overview(period)`; the FL no longer receives the team's CTC; "hike released" notifications.
- [appraisal.service.ts](../nodejs-backend/src/modules/appraisal/appraisal.service.ts): Super Administrator role (by name) → `OVERVIEW_ROLE`, no appraisal of their own; `isOverview`; availability has `overview` and hides Team Allocation for ELs without a share. `splitWith` moved to appraisal.calc.ts.
- Routes: `GET /appraisal/overview?period=`, `PUT /appraisal/split/:d/:p/shares/:fl/revise` { comment? }, `PUT /appraisal/split/:d/:p/reset` { comment }; split, allocation and direct bodies accept `variable` { mode: PCT | AMOUNT, value }.
- `appraisalFlowCheck.ts`: 90 checks (adds revise, reset, overrides on decided hikes, menus, overview).

### Database
- `017_appraisal_review_reset.sql` (`npm run db:migrate`): AppraisalAllocation `VariableMode` / `VariableValue`; AppraisalShare `ReturnComment` / `ReturnedAt`; AppraisalBudgetLog.Action gains RESET; inserts role **Super Administrator** (appraisal + dashboard read).
- Locally a user was created for it: Super Administrator, superadministrator@tapmind.com (password Test@12345, change it). On other environments create the user in Access Management with that role.
- To undo: `src/config/migrations/down/017_appraisal_review_reset.down.sql` by hand, before the 016 down script.

### Env / config
- none

### Follow-up (same day): Finance Head picker removed, Appraisal Setup read only except for HR
- The Finance Head is always the head (EL) of Strategic Financial Management; the "Finance Head" card in Appraisal Setup and `PUT /appraisal/finance-head` are gone, and the stored `financeHeadUserId` AppSetting is no longer read (deleted locally; on other environments run `DELETE FROM AppSetting WHERE SettingKey = 'financeHeadUserId'`).
- Appraisal Setup: only HR (HR Operations department / HR roles) edits, downloads the template and bulk uploads. Admins, the Super Administrator and the Finance Head see the same page read only (availability `setup.edit`; `updatePerson` / `bulkUpdatePeople` need `isHrStaff`).

### Follow-up: Overview shows the most recent first
- Overview lists departments by their last activity this cycle (appeal, budget step, split, FL proposal, answer), newest first, whatever the status; departments with nothing yet come last. New "Last activity" column. Board rows carry `lastActivity`. Department Budgets (Finance Head / Admin) is ordered the same way, with the same column; departments waiting for the Finance Head stay highlighted.

### Follow-up: split tables show who each person is; FL view without repeats
- Every split table (EL, Finance / Admin, Overview, FL, the person's own) shows the person's role under the name (EL, FL, Associate, Intern, …) and the status in a new last column. The round now carries `roleName` per person.
- Team Allocation (FL): once the proposal is sent or approved, only the team budget, the note, the split table ("Proposal sent" / "Final split") and the justification are shown; the editing table, own-hike box and budget bar appear only while allocating.

### Follow-up: Budget discussion tab redesigned
- The Budget discussion tab (Finance Head / Admin department page and the EL's Budget Split) is now the discussion itself, full width: a budget strip on top (department budget and where it stands, total expected / targeted with the budget's %, decided so far), the conversation as messages (Finance Head and EL on opposite sides, the viewer's own on the right; proposals, negotiations in red, acceptance in green, resets in amber, each with amount and comment), and the reply box under it (Finance: propose / revise with amount and answer; EL: Accept budget / Negotiate budget). New `BudgetThread` and `BudgetStrip` in parts.tsx.

### Notes
- "Team Budget → Budget split, remove Team Allocation if not in use" was read as: Team Allocation is hidden for ELs (they split the department budget in Budget Split).
- Reset budget keeps hikes people already accepted or rejected; everything else returns to the Finance Head's budget.

---

## 2026-11-01 — Appraisal: budget negotiation, own variable pay, final split view, departments follow edits (branch appraisal-flow-v2)

Summary: changes from the manager's review. The EL now accepts the Finance Head's budget or negotiates it (with a comment and, optionally, the amount they ask for); the Finance Head revises it; every step is logged and shown to both. Only an accepted budget can be split. Employees can override their variable pay on the hikes they appeal for. After the split, the EL and the Finance Head see one final table per department. An EL can add their own designation / team change. Separately (commit bc13711), a person's appraisal follows their department membership and user-record edits until the budget is set.

### Frontend
- Department Budgets (Finance Head): columns renamed "Department Total Expected" / "Department Total Targeted"; the button is "Submit budget" ("Submit revised budget" after the first one); a department whose EL is negotiating is highlighted on the board ("<EL> resubmitted for negotiation", asks ₹…) with a Respond button, and on its page with the EL's comment; a "Budget discussion" timeline shows every step; finalised departments have "View split", opening the final table.
- Budget Split (EL): a new first step, Accept budget / Negotiate budget (comment required, amount optional), beside the discussion timeline; the budget is not shown in the summary until accepted; the split opens only after accepting. After the split the "Decided by" column is gone; the bottom table is the final split: Name, Expected hike, Targeted hike, Accepted hike (fixed and variable under it), % of total budget, % of expected, % of targeted, with totals.
- My Appraisal: each hike field has a "Variable pay override" tick with Custom % / Custom ₹; fixed and variable are worked out from it. An EL accepting their hike can add a designation / team change, recorded at once.
- Team Allocation: the waiting message covers the budget being agreed.

### Backend
- [appraisal.flow.ts](../nodejs-backend/src/modules/appraisal/appraisal.flow.ts): round statuses BUDGET_WITH_EL (waiting for the EL), BUDGET_NEGOTIATION, BUDGET_ACCEPTED; `setBudget` logs PROPOSED / REVISED and is refused once accepted; new `respondBudget` (accept, or negotiate with a comment and optional amount; notifies the Finance Head); `saveSplit` needs an accepted budget; the round carries `budgetLog`, `elAcceptedAt`, and the approved fixed / variable per person; board rows carry the EL's latest ask.
- [appraisal.service.ts](../nodejs-backend/src/modules/appraisal/appraisal.service.ts): `splitWith` (level percentage, or the employee's own percentage / amount; variable can't exceed the hike); the appeal takes `expectedVariable` / `targetVariable`; level changes leave an own variable pay alone; an EL's own change request is stored as approved; menu counters include negotiations (Finance Head) and budgets to accept (EL). From bc13711: `syncOpenCycles` keeps undecided appraisals in line with department membership, A1 / A2, level and CTC until the department's budget is set; an EL in several departments lands in the one they lead; an inactive EL counts as none.
- Route: `PUT /appraisal/split/:departmentId/:period/budget-response` { accept, comment?, amount? }.
- `npx tsx src/scripts/appraisalFlowCheck.ts`: 69 checks (negotiation, own variable pay, EL change request, department / record edits).

### Database
- `016_appraisal_budget_negotiation.sql` (`npm run db:migrate`): AppraisalRound.Status gains BUDGET_NEGOTIATION and BUDGET_ACCEPTED, new column `ElAcceptedAt`; new table `AppraisalBudgetLog`; AppraisalHike gets `VariableOverride` (PCT / AMOUNT / NULL).
- To undo: `src/config/migrations/down/016_appraisal_budget_negotiation.down.sql` by hand (before the 015 down script if going back to appraisal-module).

### Env / config
none

### Notes
- A budget already sent to an EL before this change shows as "Waiting for EL to accept": the EL accepts it before splitting.
- An EL's own designation / team change needs nobody's approval (agreed with Management); tell us if Management or the Finance Head should approve it instead.

---

## 2026-10-31 — Appraisal flow v2: requests go up, money comes down (branch appraisal-flow-v2)

Summary: the appraisal now follows the "Taskly – Appraisal Cycle Workflow" brief. Everyone (Associate / Intern, FL, EL) appeals with expected hike, target hike and why. When a department is complete the Finance Head is told, reviews it and sets its budget with a reason. The EL splits it: their own hike (agreed with Management), people reporting to them directly, and a share with a note for each FL. Each FL allocates their share to the team with a reason per person, adds their own hike, and sends it to the EL, who approves (no reject). The hikes then go out. Associates / Interns may accept or reject; FLs and ELs accept. Designation / team requests: an Associate's goes to their FL, who forwards it with a recommendation to the EL; an FL's goes straight to the EL; the EL's approval opens the celebration. Built on a separate branch so it can be dropped: the previous flow is on appraisal-module (commit 317b4df).

### Frontend
- New pages ([components/appraisal/](../frontend/src/components/appraisal)): **Department Budgets** (Finance Head: all departments of an April / October cycle with appeals in, totals and status; a department page with every appeal on a timeline, the totals and the budget with a required reason), **Budget Split** (EL: the budget and the Finance Head's note, own hike with Management's comment, direct reports, a share and note per FL, then the FL proposals to approve), **Team Allocation** (FL: the share and the EL's note, a hike and reason per team member, own hike in its own box, justification, Submit to EL), **Change Requests** (FL forwards with Recommend / Do not recommend; EL approves or not), and a read-only **person page** (`/appraisal/person/:cycleId`).
- My Appraisal: one question ("Why are you expecting this salary / hike?"), a five-step tracker while waiting, Reject only for Associates / Interns, requests show where they are (with FL / with EL), the celebration stays.
- Removed: Team Appraisals, the assessor review form, the old Budget page. Sidebar: My Appraisal, Department Budgets, Budget Split, Team Allocation, Change Requests, HR Postponements, Appraisal Setup, each shown only to whoever needs it.

### Backend
- New [appraisal.flow.ts](../nodejs-backend/src/modules/appraisal/appraisal.flow.ts): department rounds (department + period), who decides each person's hike (EL own / EL direct / FL team / FL own), the Finance Head's board and budget, the EL's split and approval, the FL's allocation, postponed hikes returning to whoever decided them, in-app notifications at every hand-off.
- [appraisal.service.ts](../nodejs-backend/src/modules/appraisal/appraisal.service.ts): appeal submit -> SUBMITTED and "department complete" check; employee and person views with the stage; respond (FL / EL cannot reject; request routing; HR told of a rejection); `forwardRequests`; `decideRequests` by the department's EL; new sidebar data. Assessor reviews, the auto-decider and Finance approval of single hikes are gone; [appraisal.budget.ts](../nodejs-backend/src/modules/appraisal/appraisal.budget.ts) removed.
- Routes: `GET /periods`, `GET /departments`, `GET /departments/:id/:period`, `PUT /departments/:id/:period/budget`, `GET /split`, `PUT /split/:id/:period`, `PUT /split/:id/:period/shares/:fl/approve`, `PUT /split/:id/:period/direct/:cycleId`, `GET /allocation`, `PUT /allocation/:id/:period`, `GET /requests`, `PUT /cycles/:id/request-forward`. Removed: `/team`, `/assessor-review`, `/budget-approval`, `/finance-note`, `/budget*`.
- Daily job: with date windows on, a department goes to the Finance Head when the appeal window closes (non-submitters marked); postponed hikes return to the FL (EL approves again) or the EL.
- `npx tsx src/scripts/appraisalFlowCheck.ts`: end-to-end check of the whole flow on a temporary department (41 checks; everything it creates is deleted).

### Database
- `015_appraisal_flow_v2.sql` (`npm run db:migrate`): cycle statuses become EMPLOYEE_OPEN / SUBMITTED / OFFERED / ACCEPTED / POSTPONED (old ASSESSOR_OPEN / FINANCE_REVIEW -> SUBMITTED); cycles get `DepartmentID` and `PeriodStart`; new tables `AppraisalRound`, `AppraisalShare`, `AppraisalAllocation`; `AppraisalRequestReview.Recommendation`. The old `AppraisalBudget` / `AppraisalBudgetAlloc` tables are left in place, unused.
- To go back to appraisal-module: run `src/config/migrations/down/015_appraisal_flow_v2.down.sql` by hand, then switch branch.

### Env / config
none

### Notes
- Decisions taken as recommended in the blueprint: a department also goes to the Finance Head when the window closes; the EL's own hike counts against the department budget and the EL accepts it; own hikes come out of the budget being split; FLs have no Reject; after the EL approves only an Admin can change a hike; hike reasons are seen by the EL and Finance Head only; FL / EL come from the user record.
- While testing (`APPRAISAL_TIME_WINDOWS=false`) department members who have not opened My Appraisal count as "not submitted"; the Finance Head can still set a budget early.

---

## 2026-10-31 — Appraisal: assessor chain, HR setup, testing mode (branch appraisal-module, checkpoint before the v2 flow)

Summary: the last assessor set on an appraisal decides the hike; HR keeps joining date, level and CTC and the April / October cycle follows; while date windows are off everyone can open and appeal. Checkpoint commit before the v2 flow (branch appraisal-flow-v2).

### Frontend
- Hike boxes show Fixed and Variable as two compact tiles; the employee-facing "Overall rating" box is gone.
- Team Appraisals progress shows Self and the real assessors (A1, A2), the one with the last word marked Final.
- My Appraisal celebrates an approved designation / team change; a declined one is shown gently ("Not this cycle").
- Appraisal Setup (HR only): joining date, level, CTC, automatic April / October cycle, Save starts the appraisal when due; template download and bulk upload with a checked preview. No "Start cycle" button.
- EL budget split lists FLs / Managers only (not the EL or Admins).

### Backend
- `hierarchy.ts`: assessors come from Reporting manager and Executive Leader on the user record, junior first; the senior one decides.
- `appraisal.service.ts`: decider = Assessor 2 if set, else Assessor 1; Finance approves only when nobody is set. `ensureCycle`, `people`, `POST /people/bulk`; HR = HR roles + the HR Operations department. Testing mode (`APPRAISAL_TIME_WINDOWS=false`): My Appraisal starts a cycle on first open; the menu shows for everyone.
- Daily job starts April / October cycles instead of anniversaries.

### Database
none (no schema change)

### Env / config
none

### Notes
- No minimum tenure before the first appraisal yet.

---

## 2026-10-30 — Survey templates for Onboarding and Engagement  (commit: 16cf867)
Summary: HR can add Onboarding Experience and Employee Engagement surveys with their own questions; permissions are in Access Management and HR has them by default. The Node engagement backend, which was only placeholders, is now a real port of Java.
### Frontend
- New canvas **Manage templates** (`modules/templates/SurveyTemplates.jsx`) on the Onboarding and Engagement HR consoles: add, edit, copy, set default, turn on/off; questions can be rating, open or (engagement) monthly, grouped into sections for onboarding.
- Send new survey / Roll out survey now pick a **Survey template**. Employee form, HR console and admin views read the questions from the survey (`lib/surveyStructure.js`); surveys from before templates use the original questions. The HR-team block of an onboarding survey starts at the first section whose name contains "HR".
### Backend
- New `modules/hr/surveyTemplates.{service,routes}.ts` at `/hrFeedback/templates` (list is open to signed-in users; changes need the template permission of that kind).
- `engagement.service.ts`: port of Java EngagementService (open surveys, submit, HR list, scores, rollout, admin), with the template's questions. Push notifications are not ported.
- Onboarding send/submit use the template: a survey keeps a copy of its questions, and answers are checked against it.
- Access: new modules `hr_onb_templates` and `hr_eng_templates`. HR role (4) and everyone whose Feedback Resolver Team is HR or L&D get them by default (`HR_TEAM_DEFAULTS` in `access.service.ts`); a personal removal still takes them away.
### Database
- Migration `011_survey_templates.sql`: `SurveyTemplate`, `SurveyTemplateQuestion`, `TemplateID`/`Questions` on `onboarding_surveys` and `engagement_surveys`, and the two current surveys as default templates. Run `npm run db:migrate`.

---

## 2026-10-30 — Goals Achieved list matches Java  (commit: 16cf867)
Summary: `POST /userGoalData/list` now follows Java `listPaginated`, so the Goals page shows the same rows and averages as production.
### Frontend
- none
### Backend
- New `jobs/efficiencyCalculation.ts`: port of Java `calculateAndSaveDailyEfficiency`. Rebuilds `EfficiencyUtilizationSummary` from the work entries (plus live TAM accounts, dept 23, and closed-position goals, dept 22) every day at 6:00 AM IST (`node-cron`, started in `server.ts`) and on `GET /calculateAll` (was a stub; now returns 200 so the dashboard refreshes). Old rows are replaced in one transaction, so a failed run leaves the table untouched. The per-row rules (`calculateEfficiency`) are in `calculationLogic.ts`. Checked against the Java-built table: 9,748 of 9,749 rows identical; the one row differs because its entries changed after Java last ran.
- `calculationLogic.ts` also holds the target rules: `calculateTarget({ kind: 'day' | 'revision' | 'dayAverage' | 'groupAverage' | 'units' })` (department day rules, EL-revised targets, user / department / EL / company averages, Entry Approval %). The daily Target Achieved % itself is still read from `EfficiencyUtilizationSummary` (Java `EfficiencyServiceImpl` is not ported).
- New `modules/calculations/calculationLogic.ts`: goal rules in one place. `calculateGoal({ kind: 'entry' | 'day' | 'user' })` for a goal entry, a user day, a user over a range; `loadGoalContexts` loads the data for the range case. The Goals list, goal form, dashboard rollup (`dashboardRollup.ts`) and efficiency report (`efficiencySummary.service.ts`) all call it. Adds the April–June 2026 rules for users 153/154/155 to the dashboard, so company Q2 goal % is now 66.88 like production.
- `userGoalData.service.ts`: newest entry first (by id; `sortBy=workDate` supported), per-department efficiency (depts 37, 13, 1, 22, 14/31/32, user 129), monthly breakdown with quarterly goals counted across their quarter, overall % from the dashboard goal rollup (`dashboardRollup.ts` now also returns `goalOf`/`usersInDept`), department 21/37 sum-over-sum. Response uses Java's `{ status, statusCode, message, response }` envelope.
### Database
- none
### Notes
- Verified against production on 33 of 35 request shapes. Not ported: Goal = Target users' April–June rows and user 155 April–June sum/sum;  `sortBy=workDate` tie order is arbitrary in Java.

---

## 2026-10-29 — Appraisal module (branch appraisal-module)  (commits: see branch)

Summary: yearly appraisal flow from the Appraisal Module spec, reworked after the product owner's walk-through (Part A from PMS, FL / EL review of requested changes, hike budget Finance -> EL -> FL, EL approves hikes). Each person's cycle starts on their joining anniversary: days 1 to 15 the employee fills the form, days 16 to 30 the two assessors, then Finance approves the budget, then the employee can only Accept or Reject the offer (reject postpones the hike by 3 or 6 months, HR decides on it). Every hike amount is annual and split into fixed + variable by level on the server. The **Appraisal** menu sits after PMS and appears only while there is something open for the person.

### Frontend
- Sidebar ([components/sidebar.tsx](../frontend/src/components/sidebar.tsx)): new **Appraisal** group after PMS with My Appraisal, Team Appraisals, Budget Approval, HR Postponements, Appraisal Setup. Each item shows only when `GET /appraisal/availability` says it has something for the person now, and the whole group is hidden when nothing is (so an employee sees it from their cycle start until 30 days after they accept; an assessor while a team cycle is running; Finance and HR also always see Setup). Availability is re-asked on every page change.
- Routes in [App.tsx](../frontend/src/App.tsx): `/appraisal`, `/appraisal/team`, `/appraisal/team/:cycleId`, `/appraisal/budget`, `/appraisal/hr`, `/appraisal/setup`; pages in [pages/appraisalPages.tsx](../frontend/src/pages/appraisalPages.tsx), screens in [components/appraisal/](../frontend/src/components/appraisal).
- My Appraisal: status stepper, Q1 to Q4 grid (one row per quarter), ten self-review questions, expected and target hike with a live `₹1,00,000 → ₹90,000 fixed + ₹10,000 variable` preview, optional designation / team change request, Save draft and Submit; read-only with a closed banner once the window ends. The Offer panel (ratings, approved hike as annual / fixed / variable / per half-year, Accept with confirm, Reject form with 3 or 6 months, reason and expectations) appears when the offer is out.
- Team Appraisals (A1, A2) and the review form (see above). HR Postponements: approve or return with a comment. Appraisal Setup (Finance / HR): joining date, level and current CTC per person, and "Start cycle" for exceptions.
- **Part A comes from PMS**: [PmsTable.tsx](../frontend/src/components/appraisal/PmsTable.tsx) shows the four quarters (target, goal, utilization, efficiency, system grade, manager and final rating, grade label, manager feedback) taken from the person's PMS Quarterly Reviews. Nobody types it. Part B (ten self-review questions) is optional; Part C is the expected / target hike and the designation / team requests, each with a comment.
- **Team Appraisals** is consolidated: one table per FL with PMS average, what each person asks for, the proposed hike, status and progress. An EL sees one group per FL, with that FL's budget, used and left.
- **Review form (FL / EL)**: the FL comments on each requested change and proposes a hike, with the team budget left shown while they type; the EL also approves or rejects each request, then gives the final approval of the hike. Finance gets the same approval for an EL's own hike, or writes a note to that EL.
- **Budget page** ([Budget.tsx](../frontend/src/components/appraisal/Budget.tsx)), a different view per role: Finance gives each department a yearly budget (search, departments with a budget first) and sees EL hikes waiting; an EL splits their department budget between the FLs; an FL sees only their own share. An Associate sees nothing. The old Budget Approval page is gone.
- The Associate sees the EL's decision and comment on each request once the offer is out (never the FL's comment).
- **Associate screen, reworked after review**: no cycle / status / level / salary strip and no step bar. One button, **Appeal for Appraisal**, opens the appraisal on the page in two tabs: *Goals and targets by quarter* (PMS numbers read-only, then per quarter **Comments, Biggest achievements, Biggest failures** to fill in, [QuarterGrid.tsx](../frontend/src/components/appraisal/QuarterGrid.tsx)) and *Hike proposal* (expected / target hike, designation and team requests). The written self-review questions (Part B) are removed. The **only pop-up** is the offer, once the EL has approved: amount, fixed / variable / half-yearly, the approval state of each requested change, and Accept / Reject ([OfferModal.tsx](../frontend/src/components/appraisal/OfferModal.tsx)).
- **Associate screen, second rework**: three tabs. *Goals and targets by quarter* is read-only and all from PMS, including the per-quarter **Comments / Biggest achievements / Biggest failures**, taken from the PMS manager feedback (Meets Expectations -> comments, Exceeds -> achievements, Needs Improvement -> failures). *Hike proposal* holds only the expected / target hike with its own Save draft / Submit for review. *Proposed hike* says it is waiting until the EL approves, then shows the amount with Accept / Reject. Accepting opens a pop-up asking (optionally) for a new designation and / or team with a reason; those go to the EL, who gives the final decision ([MyAppraisal.tsx](../frontend/src/components/appraisal/MyAppraisal.tsx), [OfferModal.tsx](../frontend/src/components/appraisal/OfferModal.tsx)). The EL decides on the review page ("Requested changes", "Decide changes" on the team list).
- **The EL's amount is the final hike**: with date windows off there is no separate approval step for an Associate or an FL. Once the needed reviews are in, the EL's hike from their review ("Final hike" on the EL's form) becomes the approved hike and the offer goes straight to the employee. An EL's own hike still waits for Finance. The "Final approval" panel stays only for a cycle that reached it with no EL amount.
- **Finance Head**: a real person now acts as Finance, not only a role ID. By default it is the head (EL) of the *Strategic Financial Management* department (Mithilesh, UserID 141); an Admin can choose someone else in Appraisal Setup (`GET` / `PUT /appraisal/finance-head`, stored as `AppSetting.financeHeadUserId`). Inside the appraisal module the Finance Head gets Finance rights (`FINANCE_HEAD_ROLE`): all department budgets, every appraisal in Team Appraisals, approving ELs' hikes. They keep their EL duties: reviewing their own departments' people, and splitting their own departments' budgets between FLs (Budget page, "Your own departments"). `APPRAISAL_FINANCE_ROLE_IDS` still works next to it (the test Finance role uses it).
- **No date windows for now** (`APPRAISAL_TIME_WINDOWS`, default `false`): submitting sends the appraisal straight to the FL, EL and Finance; once the reviews that are needed are in (Associate: FL and EL; FL: the EL; EL: none) it moves to final approval by itself. Assessors can change their review until the hike is approved. The daily job then only creates cycles and returns postponed offers. Set `APPRAISAL_TIME_WINDOWS=true` to bring the 15-day windows back.
- **FL and EL have their own appraisal** (My Appraisal, same three tabs). Who decides, by level (`deciderRole`): Associate -> the EL as Assessor 2; FL -> the EL as Assessor 1; EL -> Finance for the hike, the CEO (or an Admin) for a designation / team change. The decider sees the approved hike and the decisions. The test seed gives the FL and EL PMS quarters; `advance` sets the status directly when windows are off.
- **FL and EL see the employee's hike proposal**: the expected and target hike (with the split) and the four reasons, in "The employee's hike proposal" panel and an "Expected hike" column on Team Appraisals. The spec had hidden these from the assessors; the product owner wants them visible.
- **Third round**: four questions go with the hike, inside the Hike proposal tab under "Why this hike" (why you deserve this salary, biggest milestone, biggest achievement, why you expect this much salary); there is no separate Self review tab. FL / EL / Finance read the answers. The six other questions from the spec are no longer asked; old answers stay stored. The person being appraised (an Associate, or an FL / EL in their own appraisal) now sees each assessor's **proposed hike and comment** once that assessor has submitted; never a draft, the rating or the manager feedback. The PMS table no longer shows the efficiency label (At Par / High).
- **Comments travel upwards only**: the Associate sees no assessor rating or comment (only the EL's decision on each request, as a tag); the FL sees their own review; the EL sees the FL's too; Finance sees everything (`maskCycle`).
- The approval stage is labelled **Final approval** ("By the EL", or "By Finance" for an EL's own cycle) instead of "Finance / Budget approval".
- The screens draw only the keys the API sent, so a field hidden for a role leaves no empty box.

### Backend
- New module [modules/appraisal/](../nodejs-backend/src/modules/appraisal): `appraisal.calc.ts` (split rule, IST date helpers), `appraisal.mask.ts` (`maskCycle`: hidden keys are removed, not null), `appraisal.service.ts` (transactions, status + date guards, audit rows), `appraisal.routes.ts` (zod). Mounted at `/t2.0/authentificationUtilization/appraisal` in [app.ts](../nodejs-backend/src/app.ts).
- Routes: `GET /availability`, `/my`, `/team?status=`, `/hr`, `/people`, `/cycles/:id`; `PUT /cycles/:id/self-review`, `/assessor-review`, `/budget-approval`, `/hr-decision`, `/people/:userId`; `POST /cycles/:id/respond`, `/cycles`. 403 wrong role, 409 closed window or wrong status ("Appraisal window is closed"), 422 validation.
- Daily job [jobs/appraisalCycle.ts](../nodejs-backend/src/jobs/appraisalCycle.ts) at 00:30 IST, registered in [server.ts](../nodejs-backend/src/server.ts): creates cycles on joining anniversaries, moves EMPLOYEE_OPEN to ASSESSOR_OPEN (day 16) to FINANCE_REVIEW (day 31), returns postponed offers to the assessors with a new 15-day window, sends reminders (employee day 10 and 14, assessors day 25, Finance on arrival; each sent once). Safe to run twice. `APPRAISAL_JOB_ENABLED=false` switches it off.
- **Part A**: `loadFull` reads `quarterlyreview` for the 12 months before the cycle began (`pms`, visible to the employee, FL and EL, not to Finance or HR). The per-quarter ratings typed by assessors are no longer used by the screens; the API still accepts the old fields.
- **Requests**: asked by the employee when accepting (`request` on `POST /respond` ACCEPT); the EL gives the final decision with `PUT /cycles/:id/request-decision` (A2 or Admin, once per change, only after acceptance). The FL and Finance cannot decide; the employee sees the decision only, the FL not at all, Finance with the EL's comment. Requests made in the self review and the review-time comments are no longer used by the screens.
- **Hike**: the FL's and EL's "minimal hike" is now their **proposed hike** (same column, new label). The final approval is given by the **EL** for an Associate / FL cycle and by **Finance** for an EL's own cycle (`canApproveHike`; Admins can step in). `PUT /cycles/:id/finance-note` lets Finance write to an EL about the budget; only that EL sees it.
- **Budget** ([appraisal.budget.ts](../nodejs-backend/src/modules/appraisal/appraisal.budget.ts)): `GET /budget`, `PUT /budget/department` (Finance), `PUT /budget/allocation` (the department's EL). Per year and department. Finance cannot set a budget below what the EL has given out, the EL cannot give out more than the budget, an FL sees only their own share, an Associate gets nothing. "Used" is the approved hike once it is on offer or accepted, otherwise the FL's proposal; postponed hikes and the EL's own hike are not counted.
- Dev tool [scripts/appraisalTest.ts](../nodejs-backend/src/scripts/appraisalTest.ts) (never runs in production): `seed` creates the department "Appraisal Cycle Test" with an EL, an FL, three associates, Finance and HR (all `appraisal.*@tapmind.test`, password `Test@12345`) and starts Associate 1's cycle; `advance <name> assessor|finance|return` moves a cycle to the next window so a whole cycle can be tried in one sitting; `status`, `start`, `reset [name]`, `reset-budget`, `remove`. `seed` also writes four PMS quarters for each test associate.
- Access: new `appraisal` module in [access/catalog.ts](../nodejs-backend/src/modules/access/catalog.ts); the router needs `appraisal` read.

### Database
- New migration [012_appraisal.sql](../nodejs-backend/src/config/migrations/012_appraisal.sql): adds `Users.DateOfJoining`, `Users.EmployeeLevel`, `Users.CurrentAnnualCtc`; creates `AppraisalCycle`, `AppraisalQuarter`, `AppraisalQuarterReview`, `AppraisalReview`, `AppraisalHike`, `AppraisalRequest`, `AppraisalResponse`, `AppraisalAudit`; gives every role except Admin `appraisal` read.
- PMS notes (`comments`, `achievements`, `failures`) are derived per quarter in `pmsQuarters`; no schema change. `AppraisalQuarter.Comments` from 008 is no longer filled by the screens.
- New migration [014_appraisal_quarter_comments.sql](../nodejs-backend/src/config/migrations/014_appraisal_quarter_comments.sql): `AppraisalQuarter.Comments`. The quarter rows are the four calendar quarters that ended before the cycle began (`quarterSlots`), returned as `slots`.
- New migration [013_appraisal_budget_requests.sql](../nodejs-backend/src/config/migrations/013_appraisal_budget_requests.sql): `AppraisalRequestReview`, `AppraisalBudget`, `AppraisalBudgetAlloc`.
- Backfills `EmployeeLevel` from the role (Executive Leader = HEAD_EL, Functional Leader / Manager / Lead = MANAGER, everyone else = ASSOCIATE; Admins are left empty). **`DateOfJoining` is empty for everyone**: set it in Appraisal Setup, or no cycle starts.
- **After pulling, run `npm run db:migrate` in `nodejs-backend`.**

### Env / config
- `APPRAISAL_FINANCE_ROLE_IDS`, `APPRAISAL_HR_ROLE_IDS` (comma separated RoleIDs, default empty) and `APPRAISAL_JOB_ENABLED` (default true), in [config/env.ts](../nodejs-backend/src/config/env.ts) and `.env.local.example`. Admins (role 1) always act as Finance and HR. There is no Finance or HR role in `AMRole` yet: create them in Access Management, then put their RoleIDs here.

### Notes
- The flow changes (Part A from PMS, budget chain, EL approves) come from the product owner's brief and replace the spec's "Finance approves every hike" and its minimal-hike wording. The FL never sees the employee's expected or target hike, nor per-person approved hikes, only their team's used / left.
- Budget is soft: the form shows what is left in red when a proposal goes over, but only the allocation itself is capped. Approving above the share is not blocked.
- Deviations from the spec: (1) the migration is in `src/config/migrations` (the repo's runner) instead of `sql/appraisal_001.sql`; (2) Assessor 1 and 2 are taken from the hierarchy resolver (`assessorsOf`, same rules as Quarterly Review) at creation instead of reading `ReportingManagerID` / `ElManagerID` directly, because those columns are empty for many people; (3) responses use the repo's `{ success, response }` shape.
- Existing data: `Users.AppraisalCycle` already holds APRIL / OCTOBER for 84 people. The spec's joining-anniversary rule does not use it. Confirm with the product owner which one is meant.
- Assumptions from the spec are built as written and kept in one place each: the split percentages in `VARIABLE_PCT` (`appraisal.calc.ts`), the visibility table in `maskCycle`, ratings 1.0 to 5.0. Choices the spec left open: a user's own cycle is always viewed as the employee, even for an Admin; on Submit the employee must enter expected and target hike, assessors an overall rating and a minimal hike; assessors can edit until the window closes even after submitting; a rejection is hidden again once the offer returns to the assessors (it stays in the audit trail).
- Checked: 55 checks over the real API for the new flow (budget chain and its limits, Part A numbers, requests and EL decisions, EL approval and the refusals for FL / Finance / Associate, an EL cycle approved by Finance with the note going to the EL only, menu per person), then each screen in a browser; 34 earlier checks on the seeded people; 18 unit tests (split, dates, masking per role); an HTTP walk with five real logins covering draft, closed windows, role limits, the 3-month rejection, HR, the return to assessors and Accept (86 checks, all passing); the job run twice on one day; the screens in a browser (light and dark, phone width). Throwaway test users and data were removed afterwards.
- Part A uses the quarters ending in the 12 months before the day the cycle was created. A person with no PMS review that year sees "No PMS quarterly review was found".
- Not tested: the new Budget screens on a phone, reminder emails (SMTP is not configured locally), saving a row on the Appraisal Setup screen in a browser (it renders; the API behind it was tested), a Finance or HR role other than Admin.
- Source files use CRLF line endings.

---

## 2026-10-29 — PMS section, Notifications, Hierarchy and assessors, Daily Activity by level  (commits: 658905c, 40e7a81, a9b0e72, c09d2d0, e70016d, ef2fb89, 2bbdaab)

Summary: a batch of earlier work that was pushed without a changelog entry, written up now so it is not lost. PMS becomes its own sidebar section, admins can send Notifications, the reporting ladder decides who reviews whom, and team members get a reduced Daily Activity form. Merged with the dashboard work above; the Taskly dashboard still shows the production numbers after the merge.

### Frontend
- Sidebar ([components/sidebar.tsx](../frontend/src/components/sidebar.tsx), [App.tsx](../frontend/src/App.tsx))
  - **Dashboard** group with two items: Taskly (`/dashboard`) and PMS Dashboard (`/pms/dashboard`). **PMS** is its own group: Goal Setting, Manager Feedback, Quarterly Review, Report. Routes are `/pms/dashboard`, `/pms/goal-setting`, `/pms/manager-feedback`, `/pms/quarterly-review`, `/pms/report`; `/pms` redirects to the first tab the person may open. [pages/pmsPages.tsx](../frontend/src/pages/pmsPages.tsx) holds the page wrappers.
  - The old in-page PMS tabs and the sidebar announcement are gone. Onboarding is hidden 45 days after the join date ([lib/onboarding.ts](../frontend/src/lib/onboarding.ts); `joinedAt` is now in the login session).
- Notifications: [pages/notifications.tsx](../frontend/src/pages/notifications.tsx) (Admin screen to create / edit / end a notification for everyone, departments, roles or named people) and [components/notifications/](../frontend/src/components/notifications) (the bell in the top bar; a person can close a notification and it stays closed).
- PMS pages
  - [goalSetting.tsx](../frontend/src/components/goalSetting.tsx) rewritten; [monthlyReview.tsx](../frontend/src/components/monthlyReview.tsx) (Manager Feedback) made compact.
  - [pmsDashboard.tsx](../frontend/src/components/pmsDashboard.tsx): starts on a chosen department and employee instead of everyone; newest quarter first (your colleague then reversed the quarter tabs to oldest first, newest still selected); a compact **live preview strip** above the review, with the grading guide in a popover.
  - [pmsReport.tsx](../frontend/src/components/pmsReport.tsx) reduced to the report cards only. Monthly Breakdown in Quarterly Review now shows data (see Backend).
  - [quarterlyReview.tsx](../frontend/src/components/quarterlyReview.tsx) takes the assessors from the server (see Backend). The form layout itself is **not** redesigned yet.
- Access Management: new **Hierarchy** tab ([access/HierarchyTab.tsx](../frontend/src/components/access/HierarchyTab.tsx)): the ladder with counts, who reviews whom, who is the CEO / CBO, and everyone with their two assessors.
- Daily Activity ([DailyActivityLog.tsx](../frontend/src/components/DailyActivityLog.tsx), [pages/forms.tsx](../frontend/src/pages/forms.tsx)): Managers, Leads and above can pick a team member; for a team member's day only **Target** and **Goal** entry are shown. A person's own day keeps Task, Target and Goal.
- Date range filter: [DateRangeField.tsx](../frontend/src/components/DateRangeField.tsx) takes an optional `label`. With a label it renders as a field (height `h-14`, label inside, chevron) so it lines up with the Select boxes beside it. Used by the PMS dashboard filters. It also copes with an empty range ("All dates") instead of crashing.
- Crash guards for missing data in [History.tsx](../frontend/src/pages/History.tsx), [QueryReport.tsx](../frontend/src/pages/QueryReport.tsx), [salesForward.tsx](../frontend/src/pages/salesForward.tsx). Query & HR inbox redesigned (`HR - Modules Taskly/.../QueryEmployee.jsx`).

### Backend
- Hierarchy: [access/hierarchy.ts](../nodejs-backend/src/modules/access/hierarchy.ts) (new). Ladder: Admin (CEO / CBO) > Executive Leader > Functional Leader / Manager / Lead > Employee > Intern. Assessors:
  - Employee / Intern: accessor 1 = their manager or FL, accessor 2 = their EL.
  - FL / Manager / Lead: accessor 1 = the EL of their department, accessor 2 = CEO / CBO (optional).
  - EL: accessor 1 = CEO / CBO, no accessor 2.
  - A manager or EL set on the person (`ReportingManagerID`, `ELManagerID`) wins over the department's leaders. The CEO / CBO is `AppSetting.ceoUserId`, else the first real Admin account.
- New routes in [access/access.routes.ts](../nodejs-backend/src/modules/access/access.routes.ts): `GET /access/hierarchy`, `PUT /access/hierarchy/ceo`, `GET /access/assessors/:userId`.
- Notifications: [modules/notifications/](../nodejs-backend/src/modules/notifications) (new), mounted at `/notifications` in [app.ts](../nodejs-backend/src/app.ts). Timestamps are written from Node, not MySQL `NOW()`, to avoid a time-zone shift.
- [access/catalog.ts](../nodejs-backend/src/modules/access/catalog.ts): PMS is split into `pms_goals`, `pms_feedback`, `pms_quarterly`, `pms_dashboard`, `pms_report`; new `notifications` module under Admin.
- [reports/reports.service.ts](../nodejs-backend/src/modules/reports/reports.service.ts) `getUserSummary` returns the aggregates plus `DailyData` (it used to return raw rows, which showed zeros / NaN on the employee dashboard).
- [reports/efficiencySummary.service.ts](../nodejs-backend/src/modules/reports/efficiencySummary.service.ts) and [userGoalData/userGoalData.service.ts](../nodejs-backend/src/modules/userGoalData/userGoalData.service.ts): `monthlyBreakdown`, `isQuarterly`, `revisedGoal` so Monthly Breakdown fills in.
- [auth/auth.service.ts](../nodejs-backend/src/modules/auth/auth.service.ts): `joinedAt` (from `UserCreateTime`) in the session.

### Database
- New migration [004_notifications_pms_tabs.sql](../nodejs-backend/src/config/migrations/004_notifications_pms_tabs.sql): creates `Notification` and `NotificationState`, and splits the `pms` privilege into the five PMS tab keys on `AMRole` so existing roles keep what they could see.
- **After pulling, run `npm run db:migrate` in `nodejs-backend`** (applies 004 to 008; 005 is from the entry above).
- No schema change for the hierarchy: it only reads `Users`, `Department`, `DepartmentUser`, and writes one `AppSetting` row (`ceoUserId`).

### Env / config
- None.

### Notes
- Verified in a headless browser as Super Admin: Taskly and PMS dashboards, the Hierarchy tab, Notifications, date range alignment (light and dark). Notifications targeting and the hierarchy assessors were checked through the API.
- **Not tested:** submitting a Daily Activity log as a manager, the Grading guide popover, the manager / EL / FL dashboards after the merge.
- Open: Quarterly Review form layout; default module access per level is not driven by the hierarchy yet.
- Local test accounts `superadmin1@tapmind.com` / `superadmin2@tapmind.com` are created by hand in the local database; they are not part of the repo.
- Source files use CRLF line endings.
## 2026-10-29 — User profile with level/band and sign-in activity  (commit: 16cf867)
Summary: every person has a profile (position, role, department, reporting line) with their sign-in/sign-out log; Designation, Level and Band are captured when a user is created.
### Frontend
- New page `pages/profile.tsx` at `/profile` (own) and `/profile/:userId` (admins); topbar menu has **My profile**; user names in Access Management → Users link to it.
- Users drawer has a **Position** section (Designation, Level, Band), all required, and an **Onboarding** section: New joiner (default Yes) + April/October cycle. Users list shows a `New · Apr/Oct` capsule.
- Onboarding Experience is shown to a user only while flagged new (`lib/onboarding.ts`); HR's survey recipient picker lists new joiners first with the same capsule.
### Backend
- New `modules/profile`: `GET /profile[/:userId]` and `GET /profile[/:userId]/activity?days=`. Other people's profiles need `accessmgmt` read.
- `designation/jobLevel/band` added to user create/update/read and the session payload (`auth.schema.ts`, `auth.service.ts`).
- Activity times are formatted in SQL (the DB stores server local time, the pool reads as UTC).
- `Users.IsNewJoiner` / `JoiningCycle` in create/update/read, session payload and `/access/me`; submitting the onboarding survey clears the flag (`onboarding.service.ts`).
- Onboarding Experience is also shown to HR / L&D team members (`feedbackresolverteam` HR or L_D), not only role 1/4.
- HR Support pages are separate access modules (`hr_onboarding`, `hr_query`, `hr_engagement`) under `hrfeedback` in `catalog.ts`; sidebar and `pages/hrFeedback.tsx` check each one (page redirects to the first allowed one).
### Database
- Migrations `008_user_profile.sql` (`Users.Designation`, `JobLevel`, `Band`) `009_new_joiner.sql` (`IsNewJoiner`, `JoiningCycle`; users from the last 45 days without a submitted survey are backfilled as new) and `010_hr_support_permissions.sql` (everyone who had Support keeps all three pages). Run `npm run db:migrate`.
### Notes
- Existing users have empty position fields; editing one requires filling all three.

---

## 2026-10-29 — Dashboard matches production, role-based overviews, Sales Forward removed  (commits: 7edc52e, b0f9468, d5fbc95)

Summary: the Node `DashBoardAll` numbers now match the Java backend (production). Executive Leaders, Functional Leaders and everyone else get the same overview design as Admin, scoped to their own data. Sales Forward is removed from the menu and from Access Management.

### Frontend
- [pages/dashboard.tsx](../frontend/src/pages/dashboard.tsx)
  - Admin keeps the company overview. Leaders get a team overview, everyone else a personal overview. The old non-admin layout, its helpers and dead state were removed (about 950 lines).
  - Each role asks the API for its own slice: a leader sends `elID` / `flID` with `userID: null`; anyone else sends their own `userID`.
  - Role checks use the `isHeExecutiveLeader` / `isHeFunctionalLeader` flags from login instead of hard-coded role numbers, and the handlers no longer crash when a response is missing.
- [components/overview/RoleOverviews.tsx](../frontend/src/components/overview/RoleOverviews.tsx) (new)
  - `TeamOverview` (Executive / Functional Leader): team pulse, a bubble map with one bubble per person, and Top / Needs help / Departments rankings.
  - `PersonalOverview` (everyone else): pulse gauge, hours, efficiency, and **Your days**, a calendar of small tiles (date and hours, colored by target), a week-by-week average target and hours beside each row, and a selected-day panel.
  - Calendar dates are read from the API's UTC midnight so the day is right in any time zone.
- [components/overview/AdminOverview.tsx](../frontend/src/components/overview/AdminOverview.tsx): now exports `Speedometer`, `Bullet`, `DeptMap`, `RankRow`, `Rules` and the `Bubble` type so the three views share one look.
- [components/pmsDashboard.tsx](../frontend/src/components/pmsDashboard.tsx): quarter and month tabs run oldest to newest (Q1, Q2, …); the newest is still selected by default.
- [components/sidebar.tsx](../frontend/src/components/sidebar.tsx), [App.tsx](../frontend/src/App.tsx): Sales Forward menu item and `/sales-forward` route removed. [pages/salesForward.tsx](../frontend/src/pages/salesForward.tsx) is left in place and unreferenced.

### Backend
- [reports/dashboardRollup.ts](../nodejs-backend/src/modules/reports/dashboardRollup.ts) (new): port of the Java `getCompanySummary` / `getELSummaryUsers` / FL equivalent. Numbers are averages of averages: user -> department -> leader -> company.
  - Full-day leave is excluded. Target averages count only targets above 0 (a user's days also count in department 54).
  - Only Executive Leaders with `RoleID 3` and Functional Leaders with `RoleID 4` are rolled up. Leaders with no logged work in the range are left out, as in Java.
  - Goal rules: user 90, user 117, departments 21 / 37 / 22, and the "goal equals target" users (135, 122, 131, 112, 102, 121, 108).
  - Loads the data in a few bulk queries and rolls up in memory; Java runs several queries per user.
- [reports/reports.service.ts](../nodejs-backend/src/modules/reports/reports.service.ts)
  - `departmentType` (`business` | `support` | `all`) now filters every dashboard query, using `PrimaryDepartment.Type`. It was ignored before, so the three tabs showed identical numbers.
  - The company summary comes from the roll-up. The flat query only supplies headcounts (`TotalUsers`, `TotalDepartments`).
  - Leader requests (`elID` / `flID` with the leader flag) return leader -> departments -> users. They used to return flat user rows, which made leader dashboards show zeros. `elSummaryAdmin.eldata` is filled in for Admin.
  - EL, FL and department lists also return `AvgAllocatedHrs`, `AvgTotalWork` and `EfficiencyLevel`.
  - The old flat `getELSummaryUsers` / `getFLSummaryUsers` were removed.
- [access/catalog.ts](../nodejs-backend/src/modules/access/catalog.ts): `salesfwd` module removed, so it no longer appears in Access Management. [config/seed.ts](../nodejs-backend/src/config/seed.ts) and [config/seed-demo.ts](../nodejs-backend/src/config/seed-demo.ts) no longer grant it.

### Database
- New migration [005_remove_sales_forward.sql](../nodejs-backend/src/config/migrations/005_remove_sales_forward.sql): removes the `salesfwd` key from `AMRole.RolePrivileges`, `DepartmentAccess.Privileges` and `UserAccess.Grants` / `Denies`. Data only, no schema change.
- **After pulling, run `npm run db:migrate` in `nodejs-backend`.** Migrations 002 to 004 (access management, support access, notifications) must be applied too. The production dump is only the base schema; the migrations bring it up to date (for example the login needs the `ThemePreference` column from 001).

### Env / config
- `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` must be set in `nodejs-backend/.env`, otherwise the server crashes on start (`push.service.ts`), even though `.env.local.example` calls them optional. Generate a pair with `npx web-push generate-vapid-keys`.

### Notes
- Checked against production for 29 Sep to 29 Oct 2026, Whole Company: target 84.64, allocated 10.25h, worked 10.14h, goal 69.2. Department levels 3 High / 5 At Par / 21 Low.
- All leaders and users showing "Low" in `elSummaryAdmin.eldata` is expected: it is scored from the efficiency level stored on each daily row, which is almost always "Low" in the dump.
- Not ported from Java (one-off rules): the April to June 2026 windows for departments 19 / 22 / 42 and users 153 / 154 / 155 / 158, and department 23's TAM-account target. Ranges that fall in those windows can differ from production.
- Who sees which dashboard: Admin (`RoleID 1`) sees the company overview. Executive and Functional Leaders who lead a department see their team. Everyone else sees their own numbers. A role 3 or 4 user who leads no department is treated like an employee.
- Source files use CRLF line endings; keep them to avoid whole-file diffs.
