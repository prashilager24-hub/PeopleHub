# Module brief: Document Centre

Filled in by: Prashanta Ilager · Business owner: HR / JB (to confirm) · Date: 9 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> This brief describes the Document Centre **as built today** in People Hub (menu **HRMS › Document Centre** with three
> pages: **Company Documents**, **Employee Documents** and **My Documents**).
> It is written for rebuilding the module in another codebase: it says what the module does, not how the code does it.
> Where something is not built, or nobody decided it, the brief says so instead of guessing. The files behind each
> screen are listed at the end.
>
> One feature is **built but switched off**: the signed copy (HR asks for a signed copy back, the employee sends it,
> HR approves it). The user asked on 9 Dec 2026 to hide it completely until asked again. It is described in its own
> part (section 5.4) and marked "switched off" wherever it appears.

---

## 1. Purpose
- **What problem does it solve, and for whom?**
  - One place for every document between the company and its people.
  - **Company documents** are for everyone: policies, the handbook, holiday calendars and forms. They can need every
    employee's acknowledgement by a deadline.
  - **Employee documents** belong to one person: letters HR sends them (offer, appointment, pay slip…) and documents HR
    asks them for (ID proofs, marksheets…).
  - HR asks for a document, the employee uploads it, and HR approves it or sends it back. HR decides whether each
    document shows on the employee's own page ("published").
  - Employees always see **"HR Team"**, never the name of the person in HR who sent, asked for or checked a document.
- **How will we know it works?** Not defined. The screens show counts (to verify, open requests, x of y acknowledged),
  but no target was set.
- **Must / Should / Later (as built):**
  - **Must (built):**
    - company documents with an optional acknowledgement and deadline;
    - acknowledgement at sign-in, with daily reminders until done;
    - who acknowledged and who has not, with an Excel export;
    - HR uploads a document for one employee, published or kept with HR;
    - HR requests a document from one employee; the employee uploads it (several files);
    - HR approves (publish or keep) or sends back with a reason;
    - publish and unpublish;
    - delete with a reason (recorded in the Master Log);
    - HR's list of document categories;
    - bell notifications and emails for every step.
  - **Built, switched off:** the signed copy (section 5.4).
  - **Later (not built):**
    - a screen for each document's history (the history is recorded, see section 10);
    - employees uploading a document on their own, without a request;
    - company documents for only some employee types (a column exists, nothing uses it);
    - restoring a deleted document;
    - a version history when a document is replaced.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Employee (every role) | Reads and downloads company documents; acknowledges those that need it. In My Documents sees their own **published** documents and the requests from HR; uploads a document only through a request. |
| Manager (FL / team lead) | Same as an Employee. Managers have no Document Centre rights over their team. |
| EL | Same as an Employee. |
| Super EL | Not built: the module has no Super EL tier. |
| HR Operations department | By default **the same as an Employee** (company read, My Documents read + upload). HR Operations does **not** get Employee Documents by default; it must be granted per person in Access Management. |
| Onboarding HR (whoever has Onboarding with update) | Handles only the **joining documents** of new joiners (upload, replace, verify, send back), from Onboarding › Document Collection. Nothing else of a person's documents. |
| "HR Team" (whoever has Employee Documents, or update on Company Documents) | Runs the module. Shown to employees as "HR Team". |
| Super Admin | Holds everything: adds and deletes company documents, sees who acknowledged, and runs Employee Documents. |
| Admin (user type "ADMIN") | **Never** manages Document Centre, even if granted: the server refuses (e.g. "Only the HR Team sees employee documents"). Uses it like an Employee. |

## 3. Hierarchy for this module
- **Which chain does it follow?** None. There is no manager or EL step. Every decision is made by the HR Team.
- **Who may approve:** anyone with Employee Documents (update), or the Super Admin. For joining documents, also
  Onboarding HR. There is no first and second approver; any one of them may act.
- **Fallback when the approver is absent:** none. Uploads wait in "To verify" with no deadline or reminder to HR.
- **Someone moves team or department mid-way:** no effect. Documents belong to the person, not to a team. The
  department shown is the person's current one.
- **A person leaves:** archived or inactive people drop out of the Employee Documents list, so their documents can no
  longer be opened from that page. New requests to them are refused ("This employee is not available").

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | HR Team | add company policies, the handbook and holiday calendars | everyone has the current version | Must (built) |
| 2 | HR Team | ask everyone to acknowledge a policy by a date | we have proof they read it | Must (built) |
| 3 | Employee | read and acknowledge a policy when I sign in | I cannot miss it | Must (built) |
| 4 | HR Team | see who acknowledged and who has not, and export it | I can chase people | Must (built) |
| 5 | HR Team | upload a letter for one employee and choose whether they see it | letters reach the right person | Must (built) |
| 6 | HR Team | ask one employee for a document, with a note and a due date | I get what I need | Must (built) |
| 7 | Employee | upload what HR asked for, in several files | I hand in what is needed | Must (built) |
| 8 | HR Team | approve or send back an upload with a reason | only correct documents are kept | Must (built) |
| 9 | HR Team | publish or unpublish a document | I control what the employee sees | Must (built) |
| 10 | HR Team | delete a document with a reason | mistakes are removed and the reason is kept | Must (built) |
| 11 | HR Team | keep my own list of document categories | documents are filed the way we work | Should (built) |
| 12 | HR Team | ask for a signed copy back and approve it | I hold the signed letter | Should (built, switched off) |
| 13 | HR Team | see the full history of one document | I can answer "who did what, when" | Later (recorded, no screen) |
| 14 | Employee | upload a document without being asked | I can hand in something new | Later (not built; removed on purpose) |

## 5. The flow (statuses)

### 5.1 An employee document that HR sends
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | HR Team | Uploads a document for one employee, ticks or unticks "Publish to employee portal" | — → **Uploaded by HR Team**, published or not published | Any time | — |
| 2 | HR Team | Publishes it later (if not published) | Not published → **Published to employee** | Any time | — |
| 3 | Employee | Acknowledges it at sign-in (only if acknowledgement was asked) | Pending → **Acknowledged** | Optional deadline | Daily reminder; shown as **Overdue** after the deadline |
| 4 | HR Team | Unpublishes it (optional) | Published → Not published | Any time | The employee is **not** told |

### 5.2 A document HR asks for (a request)
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | HR Team | Requests a document from one employee | — → request **Waiting for upload** (OPEN) | Optional "Needed by" date | Shown as **Overdue**; **no reminder is sent** |
| 2 | HR Team | Cancels the request (optional) | Waiting for upload → **Cancelled** | While open | — |
| 3 | Employee | Uploads one or several files on the request | Request → **Uploaded** (FULFILLED); document → **Approval pending** | — | — |
| 4a | HR Team | Approves, choosing "Publish to employee portal" or "Keep with the HR Team only" | Approval pending → **Approved** | None | No reminder to HR |
| 4b | HR Team | Sends it back with a reason | Approval pending → document removed for good; request back to **Waiting for upload** with "Sent back: {reason}" as its note | None | — |

- The request's "Publish to employee portal" choice decides whether the employee's upload shows on their portal. The
  approval can change it.
- **Send-back:** step 4b. The employee uploads again on the same request. There is no limit on how many times.
- **Joining documents** (Onboarding): a sent-back joining document is **not removed**: it stays, marked **Sent back**,
  until a new one replaces it.

### 5.3 A company document
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | HR Team | Adds one or several company documents | — → live for everyone at once | Any time | — |
| 2 | Every active person except the one who added it | Acknowledges it at sign-in (only if acknowledgement was asked) | Pending → **Acknowledged** | Optional deadline | Daily reminder; **Overdue** after the deadline |
| 3 | HR Team | Deletes it, with a reason | live → gone for everyone | Any time | — |

- Company documents are never "not published" and are never approved: they are live as soon as they are added.

### 5.4 The signed copy (built, **switched off**)
When switched on: on upload HR ticks "Signed copy required"; the employee sees "Send signed copy"; HR approves it
(publish or keep) or sends it back (the copy is removed and the employee sends again). Once approved, the signed copy
**replaces** HR's original on the screens. An approved copy kept with HR hides the whole document from the employee.
Today none of this shows anywhere, the server refuses it ("The HR Team did not ask for a signed copy of this
document"), and no new upload can ask for one.

- **The final, locked state:**
  - There is no locked state. Any document can be unpublished, published again or deleted at any time by the HR Team.
  - An employee can never change or remove what they uploaded: "Once uploaded, they cannot be replaced unless the HR
    Team sends them back."
- **Every step is recorded** in the document's history (section 10) and in the Admin Master Log.

## 6. Menu, submenus and buttons (the access matrix)
"HR Team" below means whoever has Employee Documents (update) or the Super Admin. "Default" means without any change in
Access Management.

| Menu › Submenu › Button | Employee | Manager | EL | Super EL | Super Admin | Positions / named people |
|---|---|---|---|---|---|---|
| HRMS › Document Centre (menu group) | yes | yes | yes | not built | yes | everyone |
| Company Documents › view, open, download | all | all | all | not built | all | everyone |
| Company Documents › Add documents | none | none | none | not built | yes | whoever has Company Documents update (Admin type never) |
| Company Documents › Delete | none | none | none | not built | yes | same as Add |
| Company Documents › Who acknowledged (+ Export to Excel) | none | none | none | not built | yes | same as Add |
| Employee Documents › view (any employee) | none | none | none | not built | all | whoever is granted Employee Documents (update); not HR Operations by default |
| Employee Documents › Upload document / Request document | none | none | none | not built | all | same |
| Employee Documents › Approve / Send back | none | none | none | not built | all | same; Onboarding HR for joining documents only |
| Employee Documents › Publish / Unpublish | none | none | none | not built | all | same |
| Employee Documents › Delete | none | none | none | not built | all | same |
| Employee Documents › Cancel request | none | none | none | not built | all | same |
| Employee Documents › Edit categories (pencil) | none | none | none | not built | yes | same |
| My Documents › view | my | my | my | not built | my | everyone |
| My Documents › Upload (on a request) | my | my | my | not built | my | everyone |
| Sign-in acknowledgement window | my | my | my | not built | my | everyone |

- **Access Management ids** (under "People Hub: HRMS", `hubg_hrms`):
  - `hub_hrms_documents_company`, "Document Centre: Company Documents". Read opens the page; update = add, delete and
    see who acknowledged.
  - `hub_hrms_documents_employee`, "Document Centre: Employee Documents". Update = open the page and do everything on
    it.
  - `hub_hrms_documents_mine`, "Document Centre: My Documents". Read opens the page; create = upload on a request.
  - `hub_hrms_onboarding` (update) also allows joining documents only.
- **Defaults:**
  - Every role except the Super Admin: the group (read), Company Documents (read), My Documents (read + create).
  - The HR Operations department: the same, set in code, not by a role.
  - Employee Documents: **never a role default**. Super Admin only unless granted to a person.
  - The Super Admin holds everything.
  - The Admin user type is refused managing even when granted.
- **Action types:**
  - Apply / submit: built (an employee's upload on a request).
  - Approve / return: built (Approve; Send back).
  - Override: not built (no one above the HR Team).
  - Delete = archive: built. The document is only marked deleted, with who, when and why. There is no restore screen.
- **Paired menus:** Employee Documents (HR side) and My Documents (employee side). Company Documents is one page
  for both, with extra buttons for the HR Team.

## 7. Who sees what (data)
| Information | Person (owner) | Manager | EL | Super EL | HR Team | Finance | Super Admin |
|---|---|---|---|---|---|---|---|
| Company documents and their files | full | full | full | not built | full | full | full |
| Who acknowledged a company document, and when | own status only | own status only | own status only | not built | full (name, employee ID, department, time) | own status only | full |
| A person's published documents and files | full (own) | none | none | not built | full | none | full |
| A person's **not published** documents | none (not even that they exist) | none | none | not built | full | none | full |
| A person's requests (title, note, due date) | full (own) | none | none | not built | full | none | full |
| Who in HR uploaded, requested, approved | **none**: always "HR Team" | none | none | not built | "HR Team" on screen; real names in the history table and Master Log | none | same as HR |
| Send-back reason | full (in the notification and the reopened request) | none | none | not built | full | none | full |
| Delete reason | told only if they could see the document or uploaded it | none | none | not built | full | none | full (also in the Master Log) |

- **Sensitive:** every employee document is sensitive (ID proofs, pay slips, letters). Nobody but the owner and the
  HR Team can open its files.
- **Who may open a file:** whoever uploaded it; the Super Admin's role; anyone, for a company document's files; the
  owner, once their document is published; the owner and approver of an exit, for exit attachments (and Exit HR); and
  **anyone who manages Company Documents or Employee Documents or Onboarding**. That last rule means a person who can
  only manage company documents can still open any employee's file by its number (see section 18).
- **Confidential from the employee:** documents HR keeps unpublished, and the names of the HR people.

## 8. Overrides
- None built. No one can approve on behalf of HR above the HR Team, reopen a deleted document, or change a decision
  except by unpublishing, publishing or deleting.
- The HR Team can at any time unpublish, publish again or delete any employee or company document. Delete always
  needs a reason.

## 9. Rules and calculations
- **Files:**
  - Up to **5 MB** each. Allowed: pdf, doc, docx, xls, xlsx, ppt, pptx, txt, gif, jpg, jpeg, png.
  - Messages: "Allowed files: pdf, xls, xlsx, doc, docx, txt, ppt, pptx, gif, jpg, jpeg, png", "The file is empty",
    "Files can be up to 5 MB".
  - **Company documents are PDF or Word only**: "The document must be a PDF or Word file (pdf, doc, docx)". One file
    per company document on the screen.
  - An employee document may hold **several files**, up to **20** at a time ("Attach up to 20 files at a time").
  - Characters `\ / : * ? " < > |` in a file name become `_`; names keep their last 200 characters.
- **Names:**
  - Document name: 2 to 200 characters ("Name the document").
  - **One name once per place**: once among company documents, once among each employee's documents (case and
    spaces at the ends ignored): `A document named "X" already exists for this employee. Use another name.` The same
    check runs when requesting, so a request cannot use a name already in use.
  - A request may leave the name empty: it then takes the category's name.
  - The same title cannot be requested twice while open: `"X" is already requested from this employee`.
- **Acknowledgement:**
  - Only company documents and documents HR uploads for an employee can ask for it.
  - Needs instructions (up to 1,000 characters): "Write the instructions for employees: what they should read and
    agree to". The screen also asks for at least 5 characters.
  - The deadline cannot be in the past: "The acknowledgement deadline cannot be in the past". The screen requires a
    deadline; the server does not.
  - A company document asks **every active person except the one who added it**, including people who join later.
  - Each person acknowledges once; a second time changes nothing.
- **Publishing:**
  - Company documents: always published.
  - HR's upload for an employee: published if "Publish to employee portal" is ticked (ticked by default).
  - Joining documents: always published.
  - An employee's upload: as the request said ("Publish to employee portal", ticked by default); the approval may change it.
  - "This document is already published".
  - Unpublish is refused while an upload waits for approval: "Approve or send it back first".
- **Employees cannot upload on their own:** "Upload a document when the HR Team asks for it: use Upload on the request
  in My Documents". On a request, the name and category come from the request and cannot be changed.
- **Joining documents** (Onboarding checklist): Passport-size photo, PAN card, Aadhaar card, Address proof, Highest
  education certificate, Bank details / cancelled cheque (required); Relieving / experience letter (last job), Last 3
  payslips (last job) (optional). A person has **one current copy** of each: a new upload replaces the old one.
- **Send back:** a reason is required ("Say what is wrong so they can upload it again"). The files are deleted for good
  (joining documents excepted).
- **Delete:** a reason of at least 3 characters ("Say why this document is being deleted"), up to 500. An upload made
  for a request reopens that request.
- **Categories:**
  - Name 2 to 120 characters; the code is the name in capitals with `_`, up to 40 characters.
  - "That category already exists". A removed category with the same name is brought back instead.
  - Removing only hides it from the list; documents keep their category name. "Other" cannot be removed.
- **Lists:** 15 rows per page. Requests: the latest 3,000 per person.
- **Worked examples:**
  1. HR uploads "Offer Letter" for Asha, ticks acknowledgement with a deadline of 15 Dec, and publishes. Asha gets
     "Please acknowledge by 15 Dec 2026: Offer Letter". From the next day she gets a reminder every morning at 09:30
     until she acknowledges; after 15 Dec it says "Overdue: please acknowledge Offer Letter".
  2. HR requests "PAN card" from Ravi with "HR Team only" on upload. Ravi uploads it; it leaves his portal once sent.
     HR approves with "Publish to employee portal": it now shows in his My Documents.
  3. HR sends Ravi's PAN back: "The scan is not clear". The files are deleted, the request is open again with the
     note "Sent back: The scan is not clear", and Ravi is asked to upload it again.
  4. HR deletes Ravi's approved PAN with the reason "Uploaded to the wrong employee": Ravi is told the reason, and the
     request opens again.

## 10. Information we keep
| Table | Holds | Columns and meaning |
|---|---|---|
| HrmsDocument | One row per document (company or employee) | DocumentID; **Scope** (COMPANY or EMPLOYEE); **UserID** (the owner; empty for company); **Category** (category code, or the company type name); **Title**; **Description** (up to 500); **FileID** (the first file); **Status** (SUBMITTED = waiting for HR, VERIFIED = approved or uploaded by HR, REJECTED = a sent-back joining document); **Remarks** (HR's approve or send-back note); **UploadedBy**, **UploadedAt**; **VerifiedBy**, **VerifiedAt**; **IsPublished**, **PublishedAt**; **AckRequired**, **Instruction** (up to 1,000), **AckDeadline**, **AckRemindedOn** (last reminder day); **EmployeeTypes** (not used); **SignedCopyRequired** (switched off); **IsDeleted**, **DeleteReason**, **DeletedBy**, **DeletedAt** |
| HrmsDocumentFile | The files of each document | DocumentID, FileID, SortOrder |
| HrmsFile | The files themselves | FileID, FileName, MimeType, SizeBytes, **Content (the file itself)**, UploadedBy, UploadedAt |
| HrmsDocCategory | HR's categories for employee documents | Code, Description, IsActive, EmployeeUpload (no longer used), SortOrder, CreatedAt |
| HrmsDocRequest | HR's requests | RequestID, UserID (asked from), Category, Title, Note (HR's note, or "Sent back: …"), DueDate, Publish, RequestedBy, RequestedAt, Status (OPEN, FULFILLED, CANCELLED), DocumentID (the upload that answered it), FulfilledAt |
| HrmsDocumentAck | Who acknowledged | DocumentID, UserID, AckAt |
| HrmsDocumentReply | Signed copies (switched off) | DocumentID, UserID, FileID, Note, RepliedAt, Status, IsPublished, Remarks, VerifiedBy, VerifiedAt |
| HrmsDocumentEvent | Each document's history (no screen) | EventID, DocumentID, RequestID, Kind (REQUESTED, CANCELLED, UPLOADED_HR, UPLOADED_EMP, APPROVED, SENT_BACK, PUBLISHED, UNPUBLISHED, ACKNOWLEDGED, DELETED, plus signed-copy kinds), ActorID (real person), Note, Files (names and sizes at that step), Detail (PUBLISHED or KEPT, or the due date), At |

- **Files are stored inside the database** (HrmsFile.Content), not on disk. Deleted documents keep their files; only a
  send-back deletes files for good.
- The Admin **Master Log** also records every Document Centre action (section 12).

## 11. Settings: everything the business may change
| Setting | Today's value | Where it is set | Who may change it |
|---|---|---|---|
| Employee document categories | Pay Slip, Offer Letter, Appointment Letter, Confirmation Letter, Hike Letter, Variable Pay Letter, Appraisal Letter, Relieving Letter, Background Verification, Previous Employment, Qualification, Registration Detail, TapMind Documents, Vaccination Certificate, the eight joining documents, 10th / 12th / UG / PG Marksheet, Previous Company Offer Letter, Other | Screen: Edit categories (pencil) | HR Team |
| Company document types | Policy and Process, HandBook, Holiday Calendars, Others | Code only | Developer |
| Joining documents and which are required | see section 9 | Code only | Developer |
| Profile's mandatory documents | Aadhaar Card, PAN Card, 10th / 12th / UG / PG Marksheet, Previous Company Offer Letter, Previous Company Relieving Letter | Code only | Developer |
| Largest file | 5 MB | Code only | Developer |
| Allowed file types | see section 9 | Code only | Developer |
| Files per upload | 20 | Code only | Developer |
| Reminder time | Every day 09:30 India time | Code only | Developer |
| Signed copy | Off | Code only (two switches, server and screen) | Developer |
| Rows per page | 15 | Code only | Developer |

- **Lookup lists:** categories (above); request statuses; document statuses.
- **Message texts:** every message is quoted in sections 9, 14 and 17. None can be changed on a screen.

## 12. Connections to other modules
| Module | What Document Centre gives or takes |
|---|---|
| Users | Names, employee IDs, email, active / archived. Only active people can be picked, asked or reminded. |
| Departments | Department and sub-department lists for the Employee Documents filters; department names in the acknowledgement list. |
| Access Management | The three ids, the defaults, the HR Operations department default. |
| Onboarding | Document Collection uses the joining documents: HR uploads, replaces, verifies or sends back each one; the checklist counts how many required ones are verified. The welcome email and "Onboarding complete" notification link to My Documents. |
| My Profile (employee master sheet) | Shows the mandatory documents (verified / uploaded / requested / sent back / not uploaded) and every other verified, published document. It reads the first file only. |
| Exit | Exit attachments are stored as the same kind of file and opened through the same file rules. |
| Notifications (bell) and email | Every step tells the right person, by bell and by one email each (section 14). |
| Sign-in | The acknowledgement window and the "documents needed" reminder open after sign-in. |
| Admin › Master Log | Every action is logged with a label (e.g. "Uploaded a document", "Approved a document", "Sent back a document"); a delete also logs "{title} of {owner} · Reason: …". Opening a file from the sign-in window is not logged. |
| My Space | No direct link found. |

- **Change ripple:** a category renamed in the database renames it everywhere; a removed category keeps its documents.
  Archiving a person hides their documents from Employee Documents.

## 13. Dates, periods and windows
- Acknowledgement deadline: optional on the server, required on the screen; today or later.
- Request "Needed by": optional; the screen offers only today or later, the server accepts any date.
- Reminders: daily at 09:30 India time, for documents with an acknowledgement deadline, from the day after publishing,
  once a day per document, until each person acknowledges (also after the deadline).
- Period filter on every table: Year, Quarter (calendar quarters: Q1 Jan–Mar … Q4 Oct–Dec) and a date range, on the
  upload date (requests: the request date).

## 14. Notifications and reminders
Every notification is a bell entry **and** one email per person. The person who acted is never emailed.

| When | To | Title | Text |
|---|---|---|---|
| Company document added with acknowledgement | every active person but the one who added it | Please acknowledge[ by DD Mon YYYY]: {title} | {title} needs your acknowledgement[ by …]. You will be asked when you sign in. |
| Company document added without acknowledgement | nobody | — | — |
| HR uploads and publishes a document for an employee (not joining) | the employee | New document for you: {title} (or the acknowledgement text above) | {title} is in your My Documents. |
| HR publishes later | the employee | same as above | same as above |
| HR requests a document | the employee | Please upload: {title} | The HR Team needs this document from you[ by …].{note} Upload it in My Documents. |
| HR cancels a request | the employee | No longer needed: {title} | The HR Team cancelled this request. You do not need to upload it. |
| Employee uploads on a request | the HR person who asked | {name} uploaded: {title} | {name} uploaded the document you asked for ({title}). Please verify it. |
| HR approves | the employee | Approved: {title} | The HR Team approved {title}. It is in your My Documents. / The HR Team approved {title}. |
| HR sends back | the employee | Please upload {title} again | {reason} Upload it again on the request in My Documents. |
| Employee acknowledges an employee document | the HR person who uploaded it (bell only) | {name} acknowledged a document | {title} was acknowledged. |
| HR deletes a document the employee could see or uploaded | the employee | Document removed: {title} | The HR Team removed {title} from your documents. Reason: … |
| Daily, before or on the deadline | each person who has not acknowledged | Reminder: acknowledge {title} by DD Mon YYYY | {title} needs your acknowledgement by …. You will be asked when you sign in. |
| Daily, after the deadline | same | Overdue: please acknowledge {title} | The deadline was …. Please read and acknowledge {title} now. |
| Unpublish | nobody | — | — |

- No reminder is sent for an overdue **request**, and none to HR for uploads waiting for approval.

## 15. Reports, overviews and exports
- **Who acknowledged** (company documents, HR Team): two tabs, "Not acknowledged" and "Acknowledged", with counts,
  search, and **Export to Excel**: a file "{title} - acknowledgements.xlsx" with two sheets, "Not acknowledged"
  (Employee, Employee ID, Department, Status = Pending / Overdue) and "Acknowledged" (… , Acknowledged on).
- **Counts on screen:** "{n} to verify", "{n} open requests", "x of y acknowledged" with a percentage bar.
- No other report or export.

## 16. Edge cases
- **Several files, sign-in window:** the acknowledgement window shows only the **first** file of a document.
- **A company document added by someone who later leaves:** the count of people expected is "everyone active minus
  one", so it may be off by one.
- **Two HR people approve the same upload at once:** both succeed; the second overwrites the first.
- **An employee whose request was sent back** sees the request again with "Sent back: …" as its note.
- **Delete of an approved upload** reopens the request, so the employee is asked again without a new "Please upload"
  notice (only the "Document removed" one).
- **A request whose name is already used** by an existing document is refused, even if that document is unpublished.
- **Opening a file the person may not see:** "You cannot open this file".
- **Nothing to acknowledge** (already done, unpublished or deleted): "Nothing to acknowledge here".

## 17. Screens

### 17.1 Company Documents: `/hub/hrms/documents/company`
- **Who:** everyone. The HR Team also gets Add documents, Delete, and the acknowledgement summary.
- **Header:** eyebrow "Document Centre", title "Company Documents", line "Policies, the handbook, holiday calendars and
  forms for everyone." Button (HR Team): **Add documents**.
- **Banner** (an employee with documents to acknowledge): "{n} document(s) need(s) your acknowledgement. You are asked
  when you sign in."
- **Filters:** Search ("Name or file"); Type ("All types" + the four types); Acknowledgement ("Any acknowledgement",
  "Acknowledgement required", "Pending", "Acknowledged", "Not needed"); Year ("All years"); Quarter ("All quarters",
  "Q1 (Jan–Mar)" …); Date range. Under them: "{n} documents" or "{shown} of {total} documents" and **Clear filters**.
- **Table:** Document (name + type tag) | Files (each with type badge, name, size, **View**, **Download**) | Uploaded on
  (date, time · "HR Team") | Acknowledgement | Actions (HR Team: **Delete**).
  - Employee's acknowledgement: "Not needed" / "Pending" (by date) / "Overdue" / "Acknowledged" (on date).
  - HR Team's: "{x} of {y} acknowledged", percentage bar, "By {date}" or "Overdue {date}" or "No deadline",
    **Who acknowledged**.
- **Empty:** "No company documents yet" / "Add policies and the handbook here." (HR) or "The HR Team adds policies and
  the handbook here." (others). Filtered: "Nothing matches" / "Change or clear the filters."

### 17.2 Add company documents (window)
- Title "Add company documents". One block per document, "Company document {n}", with ✕ to remove it when several.
  - **Name of document** * (placeholder "e.g. Asset Policy"), **Type of document** * (the four types),
    **Choose file** * (PDF or Word, hint "PDF or Word (pdf, doc, docx) · up to 5 MB").
  - Tick **Acknowledgement required**: "They read it and acknowledge it when they sign in. Told by email and
    notification, then reminded every day until done." When ticked: **Instructions for Employees** * (up to 1,000,
    placeholder "What they must read and agree to") and **Acknowledge by** * (date, today or later).
- Link "+ Add another company document". Buttons **Cancel**, **Upload**.
- Errors: "Document {n}: name the document." / "two documents have the same name." / "choose the file." / "the file
  must be a PDF or Word file." / "write the instructions for employees." / "pick the date to acknowledge by."
- Done: "Document added" or "{n} documents added", plus "Everyone was told by email and notification." when any needs
  acknowledgement. If one fails part-way, the ones before it stay added and the rest stay in the window.

### 17.3 Who acknowledged (window, HR Team)
- Title "Acknowledgement · {title}", line "Acknowledge by {date}" or "No deadline" · "published {date time}".
- Two tabs with counts: **Not acknowledged**, **Acknowledged**. Search "Search by name, employee ID or department".
- Table: Employee [ID] | Department | Status ("Pending" / "Overdue") or "Acknowledged on".
- Empty: "No one matches." / "No one has acknowledged yet." / "Everyone has acknowledged."
- Buttons **Export to Excel**, **Close**.

### 17.4 Employee Documents: `/hub/hrms/documents/employee?userId=…`
- **Who:** the HR Team.
- **Header:** "Employee Documents" / "Choose an employee to see, upload, request, approve and publish their documents."
- **Filters:** Department ("All departments"), Sub department ("All sub departments", narrowed by department),
  Employee (search, "Search {n} employees", each "Name [ID] · sub departments"), Year, Quarter, Date range, Status
  ("Any status", "To verify", "Approved / uploaded", "Not published to employee", "Acknowledgement pending").
  Counter "{n} employees", **Clear filters**.
- **Before choosing:** "Choose an employee" / "Pick a department or sub department to narrow the list, then choose the
  employee. Their documents show here."
- **Person card:** photo, name [ID], designation · department · joined {date}; pills "{n} to verify", "{n} open
  request(s)"; buttons **Request document**, **Upload document**.
- **Nothing yet:** "No documents uploaded for this employee" / "Ask {name} for a document, or upload one for them." with
  the two buttons.
- **Tabs:** "Documents ({n})", "Requests ({n})".
- **Documents table:** Document | Files | Uploaded (date, time · "by employee" / "HR Team") | Status | Acknowledgement |
  Actions. Rows waiting for HR are tinted.
  - Status pills: "Uploaded by HR Team", "Approval pending", "Approved" (+ "Approved {date}"), "Sent back"; and
    "Published to employee" / "Not published to employee".
  - Actions: **Approve** and **Send back** (when waiting); otherwise **Publish** or **Unpublish** (confirm "Hide {title}
    from {name}'s My Documents?"); **Delete** always.
  - Empty: "Nothing matches" / "Change the year, quarter, dates or status."
- **Requests table** (only open ones and uploads waiting for approval): Requested document (name, category, note) |
  Requested on (· "HR Team") | Needed by | On upload ("Publish to employee" / "HR Team only") | Status ("Waiting for
  upload", "Overdue", "Uploaded · approval pending") | Actions (**Cancel request**, confirm "Cancel the request for
  {title}?"; or **Approve** / **Send back**). Empty: "No open requests" / "Nothing is waiting from {name}[ in this
  period]. Approved uploads are in Documents."
- Messages: "Published to the employee portal" / "{name} was told in the application and by email."; "Unpublished" /
  "{title} no longer shows in {name}'s My Documents. You can publish it again any time."; "Request cancelled" /
  "{name} was told."; "Deleted" / "{title} was removed."

### 17.5 Upload a document (window, for the chosen employee)
- Title "Upload a document"; a strip "Employee {name} [ID] · department".
- **Document name** * ("e.g. Pay Slip – November 2026"); **Category** * with a pencil "Edit categories";
  **Description** (up to 500); **Files** * ("Attach files" / "Add more files", "· {n} attached", hint "PDF, XLS, XLSX,
  DOC, DOCX, TXT, PPT, PPTX, GIF, JPG, PNG · up to 5 MB each. Attach as many files as you need.");
  acknowledgement block (as in 17.2, wording "Write the instructions for the employee.");
  tick **Publish to employee portal** (on: "It shows in their My Documents and they are told by email and
  notification." / off: "Kept with the HR Team only. You can publish it later.").
- Button **Upload and publish** or **Upload**. Errors "Name the document.", "Pick a category.", "Attach the file.",
  "Pick the date to acknowledge by.". Done: "Sent to {name}" / "They were told in the application and by email." or
  "Saved for the HR Team" / "Not on the employee portal. You can publish it later."

### 17.6 Document categories (window, from the pencil)
- Title "Document categories"; table Description | Code | remove (not for "Other"); **New category** ("e.g. Tax
  Declaration") with **Add**; **Done**.

### 17.7 Request a document (window)
- Title "Request a document"; employee strip; **Category** *; **Document name** ("Leave empty to use the category
  name"); **Note for the employee** (up to 1,000, "e.g. A clear scan of both sides"); **Needed by** (date); tick
  **Publish to employee portal** (on: "What they upload stays in their My Documents." / off: "What they upload is kept
  with the HR Team only; it leaves their portal once sent.").
- Button **Send request**. Done: "Requested from {name}" / "They were told in the application and by email."

### 17.8 Approve (window)
- Title "Approve: {title}", line "Uploaded by {name} on {date time}. Where should it be kept?"
- Two choices: **Publish to employee portal** ("It shows in their My Documents.") / **Keep with the HR Team only**
  ("It does not show on their portal."). Starts on what the request said. Buttons **Cancel**, **Approve**.
- Done: "Approved" / "It is on the employee portal and they were told." or "Kept with the HR Team only. The employee
  was told it is approved."

### 17.9 Send back (window)
- Title "Send back: {title}"; note "The file they sent is removed for good. {name} sees your reason and uploads it
  again on the same request."; **Reason** * (up to 500, "e.g. The scan is not clear, please upload both sides").
- Buttons **Cancel**, **Send back**. Done: "Sent back" / "The old upload was removed and the employee was asked to
  upload it again."

### 17.10 Delete (window, company and employee documents)
- Title "Delete: {title}". Note, one of: "The document leaves Company Documents for everyone." / "{name} no longer sees
  it and is told your reason." / "It is removed from {name}'s documents. They never saw it, so they are not told."
  followed by "The reason is kept in the Master Log."
- **Reason for deleting** * (3 to 500, "e.g. Uploaded to the wrong employee"). Buttons **Cancel**, **Delete**.

### 17.11 My Documents: `/hub/hrms/documents/mine`
- **Who:** everyone.
- **Header:** "My Documents" / "What the HR Team sent you, what you uploaded, and what is asked from you."
- **Open requests box** (when any): "The HR Team needs {n} document(s) from you"; each row: name, category · note,
  "Asked {date}", "Due {date}" / "Overdue · was due {date}" / "No due date", **Upload**.
- Acknowledgement banner as on Company Documents.
- **Tabs:** "Documents ({n})", "Requests ({n})".
- **Filters:** Search, Category ("All categories"), From ("Everything", "From the HR Team", "My uploads"), Year,
  Quarter, Date range.
- **Documents table:** Document | Files | Uploaded on (· "by you" / "HR Team") | Status ("From HR Team", "Approval
  pending", "Approved") | Acknowledgement | Actions (empty while signed copies are off).
- **Empty:** "No documents yet" / "Documents the HR Team sends you, and what you upload, show here." Filtered:
  "Nothing matches".
- **Requests table:** Requested document | Requested on | Needed by | Status | **Upload**. Empty: "Nothing to upload" /
  "Everything the HR Team asked for is uploaded. New requests show here."

### 17.12 Upload: {title} (window, the employee)
- A box: "The HR Team asked for this[ by {date}]. {note}" and "Check the files before you upload. Once uploaded, they
  cannot be replaced unless the HR Team sends them back."
- **Files** * (several); **Note (optional)** (up to 500). Button **Upload** / "Upload {n} files".
- Error "Attach at least one file.". Done: "Uploaded" / "The HR Team was told."

### 17.13 At sign-in: acknowledgement window and request reminder
- **Acknowledgement:** cannot be closed. Header "Acknowledgement required[ · 1 of {n}]", the title, "{category} · shared
  by HR Team", "Acknowledge by {date}" or "Overdue · was due {date}", **Download**. Then "Instruction: …", the document
  itself as one long page, and at the end "End of document", "By pressing **I acknowledge**, you confirm that you have
  read, understood and will follow **{title}**." The **I acknowledge** button lights up only when the end is reached;
  until then "Scroll to the end of the document to acknowledge." Next document follows.
  - Errors: "Could not open the document. Close the app and sign in again, or tell the HR Team." / "Could not save
    your acknowledgement. Try again."
- **Request reminder** (once per sign-in session, after any acknowledgements): "Reminder" / "The HR Team needs {n}
  document(s) from you", the list with due dates, buttons **Later** and **Upload now** (opens My Documents).

### 17.14 Onboarding › Document Collection (part of Onboarding, HR)
- The eight joining documents with "Not uploaded", **Upload** / **Replace**, **Verify**, **Reject** (reason "What is
  wrong? (they will see this)"), **Send back**. Counted as "Documents (verified/required)".

### Keep / change / drop
Not decided. An older one-page Document Centre (with tabs) was replaced by these three pages; old links
(`/hub/hrms/documents?tab=…`) open the matching page.

## 18. Problems in the old module
No users have been interviewed yet. Known issues in what is built:
1. **New joiners are told to upload joining documents but cannot.** The welcome email says "upload your joining
   documents in Document Centre", but employees can only upload on a request. HR must request each one, or upload it
   for them from Onboarding.
2. **HR Operations cannot run Employee Documents by default.** It is Super Admin only unless granted per person.
3. **The year filter on Employee Documents offers only the current year.**
4. **The sign-in window and My Profile show only the first file** of a document with several files.
5. **Whoever manages Company Documents can open any employee's file** if they know its number.
6. **No screen for a document's history**, although every step is recorded.
7. **No reminders for overdue requests**, and none to HR for uploads waiting to be approved.
8. **Screen and server disagree on limits:** the acknowledgement deadline is required on screen but optional on the
   server; "Needed by" in the past is blocked only on screen; instructions need 5 characters on screen, 1 on the server.
9. **Unused data:** company documents' "employee types" and categories' "employee may upload" are kept but do nothing.
10. **Two lists of required documents:** Onboarding's joining documents and the profile's mandatory documents differ
    (e.g. marksheets only in the profile, photo and bank only in Onboarding).
11. **Company "x of y acknowledged"** counts everyone active minus one, which can be off when the person who added it
    has left.
12. **Deleted documents cannot be restored** on a screen, and their files stay in the database.
13. **Files are stored inside the database**, which makes it grow quickly.
14. **Hard-coded names and types:**
    - user types "ADMIN" and "SUPER_ADMIN", and the Super Admin's role number (1);
    - the department name "HR Operations" (for its defaults);
    - the category code "OTHER" (cannot be removed);
    - the joining document codes, company types and profile mandatory codes;
    - the shown name "HR Team";
    - no individual user IDs are hard-coded.

**Decisions made without being told** (to confirm in section 20):
- employees never see HR people's names, only "HR Team";
- employees upload only on a request;
- a sent-back upload's files are deleted for good (joining documents kept as "Sent back");
- a delete reopens the request it answered;
- unpublishing does not tell the employee;
- company acknowledgement also applies to people who join later;
- the person who added a company document is not asked to acknowledge it;
- reminders at 09:30 every day, also after the deadline, never on the publishing day;
- the employee must scroll to the end before acknowledging;
- calendar quarters in the filter;
- the signed copy switched off (asked by the user).

## 19. Existing data to bring over
- All documents, their files (inside the database), categories, requests, acknowledgements and history, from the
  start of HRMS (migration 045) and the later upgrades.
- Signed copies already sent stay in the database while the feature is off.
- Deleted documents are still in the table with who, when and why.
- No real data is included in this brief.

## 20. Out of scope and open questions
- **Not in this module:** e-signature; document templates or letter generation; expiry dates and renewal of documents;
  version history; employees' free uploads; payroll pay-slip generation.
- **Questions, and who decides each:**
  1. Should new joiners upload joining documents on their own, without a request? (HR)
  2. Should HR Operations get Employee Documents by default? (HR, JB)
  3. Should overdue requests send reminders, and should HR be reminded of uploads waiting for approval? (HR)
  4. Is one list of required documents wanted instead of two (Onboarding and Profile)? (HR)
  5. Should company documents be shown only to some employee types or departments? (HR)
  6. Should the signed copy come back, and when? (HR, JB)
  7. Should there be a history screen for each document, and who sees it? (JB)
  8. Should deleted documents be restorable, and by whom? (JB)
  9. Should the employee be told when a document is unpublished? (HR)
  10. Should people who join after a company document was added have to acknowledge it? (HR)
  11. Should files move out of the database to file storage? (IT, JB)
  12. Should the period filter use the financial year's quarters (April–March)? (Finance, JB)

---

## Files behind each screen (this repo)
| Screen / part | File path |
|---|---|
| Company Documents page | `frontend/src/peoplehub/views/hrms/documents/CompanyDocs.tsx` |
| Employee Documents page | `frontend/src/peoplehub/views/hrms/documents/EmployeeDocs.tsx` |
| My Documents page | `frontend/src/peoplehub/views/hrms/documents/MyDocs.tsx` |
| Every window (add, upload, request, approve, send back, delete, categories, who acknowledged, signed copy) | `frontend/src/peoplehub/views/hrms/documents/forms.tsx` |
| Table parts, status pills, file cell | `frontend/src/peoplehub/views/hrms/documents/parts.tsx` |
| Year / quarter / date filter | `frontend/src/peoplehub/views/hrms/documents/period.tsx` |
| Shared types, actions and the signed-copy switch (screen side) | `frontend/src/peoplehub/views/hrms/documents/types.ts` |
| Old link redirect | `frontend/src/peoplehub/views/hrms/Documents.tsx` |
| Sign-in acknowledgement and request reminder | `frontend/src/components/layout/DocAckGate.tsx` |
| File viewer and download | `frontend/src/peoplehub/views/hrms/common.tsx`, `frontend/src/components/files/FileViewer.tsx` |
| Onboarding Document Collection | `frontend/src/peoplehub/views/hrms/Onboarding.tsx` |
| Profile documents card | `frontend/src/components/profile/DocumentsCard.tsx` |
| Menu entries and routes | `frontend/src/peoplehub/nav.ts`, `frontend/src/peoplehub/routes.tsx` |
| Server: addresses and access checks | `nodejs-backend/src/modules/hrms/hrms.routes.ts` |
| Server: rules, notifications, files, signed-copy switch | `nodejs-backend/src/modules/hrms/documents.service.ts` |
| Server: daily reminders | `nodejs-backend/src/jobs/hrmsJobs.ts` |
| Server: profile documents | `nodejs-backend/src/modules/profile/details.service.ts` |
| Master Log labels | `nodejs-backend/src/modules/masterlog/masterLog.service.ts` |
| Access ids and HR defaults | `nodejs-backend/src/modules/access/catalog.ts`, `nodejs-backend/src/modules/access/access.service.ts` |
| Database changes | `nodejs-backend/src/database/migrations/045_hrms.sql`, `070_document_centre_upgrade.sql`, `071_employee_document_categories.sql`, `072_document_requests.sql`, `073_employee_profile.sql` (categories), `074_reply_verification.sql`, `076_document_centre_v3.sql`, `078_doc_reply_publish.sql`, `079_document_log.sql`, `080_doc_signed_copy_required.sql`, `081_doc_delete_reason.sql` (undo scripts in `migrations/down/`) |
