# Module brief: Idea Box

Filled in by: Prashanta Ilager · Business owner: HR / JB (to confirm) · Date: 9 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> This brief describes the Idea Box **as built today** in People Hub (menu **Idea Box › My Ideas** and **Idea Box › All Ideas**).
> It is written for rebuilding the module in another codebase: it says what the module does, not how the code does it.
> Where something is not built, or nobody decided it, the brief says so instead of guessing. The files behind each
> screen are listed at the end.

---

## 1. Purpose
- **What problem does it solve, and for whom?** Anyone in the company can share a business idea: one that saves cost,
  earns revenue, improves a process or automates work. Executive Leaders review the ideas of their own team and decide
  on each one. HR and the Super Admin see every idea. The author's name is always shown; there are no anonymous ideas.
- **How will we know it works?** Not defined. The page shows counts (ideas, people, this month, in review,
  implemented), but no target was set.
- **Must / Should / Later (as built):**
  - **Must (built):**
    - submit an idea (title, description, files);
    - monthly limit per person;
    - my own list;
    - All Ideas with filters;
    - review: In review, then Implemented or Rejected, with a reason;
    - bell notifications and emails;
    - the Super Admin's activity log.
  - **Later (not built):**
    - editing the monthly limit on a screen;
    - Kudos points for implemented ideas (the screens promise them, see section 18);
    - editing, withdrawing or deleting an idea;
    - comments;
    - export.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Employee (every role) | Submits ideas (up to the monthly limit). Sees only their own ideas and each one's status and reason. |
| Manager (FL / team lead) | Same as an Employee. Managers have no special Idea Box rights. |
| EL (user type "EL") | Gets told about new ideas from their own people. In All Ideas sees **only their own team's** ideas and decides on them: In review, Implemented or Rejected. Never sees their own ideas there (those are in My Ideas). |
| Super EL | Not built: Idea Box has no Super EL tier. A Super EL with the EL user type is treated as an EL. |
| HR (a role named exactly "HR", or anyone in the department named exactly "HR Operations") | Gets told about every new idea and every implemented idea. Reads All Ideas for **everyone**. Cannot decide on ideas (read only by default). |
| Super Admin | Reads All Ideas for everyone, may decide on any idea, and is the **only** one who sees the activity log. |
| Admin (user type "ADMIN") | **Refused** All Ideas everywhere, even though Admins otherwise see every module. Only My Ideas. |

## 3. Hierarchy for this module
- **Which chain does it follow?** The EL line. An idea goes to the author's Executive Leaders. Those are the people in
  the following list who have the EL user type and are active:
  - everyone above the author in the reporting-manager chain (all the way up);
  - the author's "EL manager";
  - the Executive Leader and the Functional Leader of each department the author belongs to.
- **Who may decide on an idea:**
  - an EL, for anyone in their team. The team is everyone below them in the reporting line, everyone in a department
    they lead as EL or FL, and everyone whose "EL manager" they are. It never includes themselves or the people above them.
  - the Super Admin, for anyone.
- **There is no first and second approver:** any one of the author's ELs may decide, and the first decision counts.
  There is no fallback when an EL is absent. HR and the Super Admin still see the idea, and the Super Admin can decide.
- **Special cases:**
  - **Author with no manager and no department leader:** no EL is told, only HR. Only the Super Admin can then decide.
  - **The author is an EL:** their own EL chain (the people above them) is told. They cannot review their own idea, because an
    EL's view never includes themselves.
  - **The author is the Super Admin:** the Super Admin can review their own idea. There is no rule against
    self-review (see section 18).
- **Someone moves team or department mid-way:** the reviewer is worked out each time a list is opened, from the
  current reporting line and departments. The idea follows the person: their new EL sees it, and their old EL no longer does.
  The department shown on an idea is always the person's **current** first department, not the one they had when they
  submitted it.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | Employee | share a business idea with a title, a description and files | leaders and HR see it | Must (built) |
| 2 | Employee | see how many ideas I have left this month | I know when the box is closed for me | Must (built) |
| 3 | Employee | see every idea I shared, its status and the reason | I know what happened to it | Must (built) |
| 4 | Employee | read how to write a good idea | my idea gets picked up | Should (built: the guide) |
| 5 | EL | be told when someone in my team shares an idea | I can look at it | Must (built) |
| 6 | EL | mark an idea In review, Implemented or Rejected, with a reason | the author knows the outcome | Must (built) |
| 7 | HR | see every idea and be told when one is implemented | I can follow up and recognise people | Must (built) |
| 8 | Super Admin | see every step of an idea, with who, when and how long each took | I can check that ideas are handled | Should (built) |
| 9 | HR / Super Admin | change the monthly limit on a screen | it fits the business | Later (not built) |
| 10 | Employee | earn Kudos points when my idea is implemented | good ideas are rewarded | Later (not built) |

## 5. The flow (statuses)
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | Employee | Submits an idea | — → **Submitted** | Any time, up to the monthly limit | — |
| 2 | EL of the author, or Super Admin | Marks it in review (no reason needed) | Submitted → **In review** | None | Nothing happens: there is no deadline and no reminder |
| 3a | EL of the author, or Super Admin | Marks it implemented, with a reason | Submitted or In review → **Implemented** | None | — |
| 3b | EL of the author, or Super Admin | Rejects it, with a reason | Submitted or In review → **Rejected** | None | — |

- **Order:**
  - In review is optional: an idea can go from Submitted straight to Implemented or Rejected.
  - In review cannot be set twice.
  - There is no way back from In review to Submitted.
- **Send-back:** none. There is no "return to author" and no way to edit an idea after it is submitted.
- **The final, locked state:** Implemented and Rejected are final. Nothing can change after them, not even by the
  Super Admin: no override and no reopen. The review buttons disappear and the window shows only the outcome.
- **Every step is recorded** in the idea's history: who, when and the reason. The Super Admin sees it as the activity log.

## 6. Menu, submenus and buttons (the access matrix)
"EL" below means the user type EL with the default access. "HR" means the HR role or the HR Operations department.

| Menu › Submenu › Button | Employee | Manager | EL | Super EL | Super Admin | Positions / named people |
|---|---|---|---|---|---|---|
| Idea Box (menu group) | my | my | team | not built | all | HR: all · Admin type: My Ideas only |
| Idea Box › My Ideas › view | my | my | my | not built | my | HR: my · Admin type: my |
| My Ideas › Submit my idea | my | my | my | not built | my | HR: my · Admin type: my |
| My Ideas › How to share a great idea | yes | yes | yes | not built | yes | all |
| My Ideas › See all ideas (link) | none | none | yes | not built | yes | HR: yes · Admin type: none |
| My Ideas › row / View (opens the idea window) | my | my | my | not built | my | all: my |
| Idea Box › All Ideas › view | none | none | team | not built | all | HR: all · Admin type: none |
| All Ideas › View (opens the idea window) | none | none | team | not built | all | HR: all |
| All Ideas › idea window › Mark in review / Implemented / Reject | none | none | team | not built | all | HR: none |
| All Ideas › Activity (activity log) | none | none | none | not built | all | none |
| All Ideas › open / download an attached file | own ideas only | own ideas only | own + team | not built | all | HR: all |

- **Access Management ids:**
  - `hubg_idea_box`: the menu group, read.
  - `hub_ideabox_my`: My Ideas. Read opens the page; create allows submitting.
  - `hub_ideabox_all`: All Ideas. Read opens the page; update allows deciding.
- **Defaults:**
  - Every role except the Super Admin gets the group (read) and My Ideas (read + create).
  - The EL user type gets All Ideas (read + update).
  - The HR Operations department gets All Ideas (read only), set in code, not by a role.
  - The Super Admin holds everything.
  - All Ideas is never a role default for anyone else.
- **Granting All Ideas to someone else:** it can be given to any person through Access Management. A person who has
  it and is **not** an EL then sees **everyone's** ideas, not just a team's. That rule is as built; nobody decided it.
- **Action types:**
  - Apply / submit: built.
  - Approve / return: built as In review, Implemented or Rejected; there is no return.
  - Override: not built.
  - Delete or archive: not built, for anyone, including the Super Admin.
- **Paired menus:** My Ideas and All Ideas.

## 7. Who sees what (data)
| Information | Person (author) | Manager | EL | Super EL | HR | Finance | Super Admin |
|---|---|---|---|---|---|---|---|
| Idea title, description and files | full (own) | none (unless also EL of the author) | full (team) | not built | full | none | full |
| Author's name, photo, department | full | none | full | not built | full | none | full |
| Status, reason, who decided and when | full (own) | none | full (team) | not built | full | none | full |
| Activity log (every step with times) | none | none | none | not built | none | none | full |
| Monthly limit and how many are left | own only | none | none | not built | none | none | none |

- **Sensitive items:** none by design. The guide tells people to keep personal complaints, leave, salary and HR
  requests out of the box and to take them to their manager or HR.
- **Confidential until a date:** none.
- **People who have left (archived):** their ideas disappear from All Ideas, but nothing is deleted.

## 8. Overrides
Not built. The Super Admin cannot reopen, change or delete an idea after it is Implemented or Rejected. The only
"extra" power the Super Admin has is deciding on anyone's idea and reading the activity log.

## 9. Rules and calculations
- **Title:** required, 3–80 characters. Repeated spaces become one space.
- **Description:** required, more than 75 characters (76 to 2,000).
  - Before checking the length, repeated spaces and tabs become one, three or more blank lines become one, and the
    ends are trimmed.
  - Example: 75 characters → refused with "The description must be more than 75 characters (now 75)."; 76 → accepted.
- **Monthly limit:**
  - Each person may submit **5** ideas per calendar month. The number is a setting; see section 11.
  - **What is counted:** every idea the person submitted since the 1st of the current month, by the server's clock,
    whatever its status.
  - **Example:** limit 5, 4 submitted in December → "1 of 5 ideas remaining this month". After the 5th, the form is
    replaced by "You've shared all 5 ideas for this month", and it opens again on 1 January.
  - **Zero or missing:** if the setting is missing, or is not a whole number of 1 or more, the limit is 5.
- **Same idea twice:** the same description from the same person within 1 minute is refused with "You just submitted
  this idea." This catches double clicks.
- **Files:**
  - Optional, up to 5 per idea, each up to 25 MB.
  - Accepted types: PDF, DOC, DOCX, XLS, XLSX, CSV, PPT, PPTX, TXT, PNG, JPG, JPEG, GIF, WEBP, MP4, MOV, WEBM.
  - Files can be added only when the idea is submitted, never later.
- **Decision reason:** required for Implemented and Rejected, 5–1,000 characters, spaces tidied. Not asked for In review.
- **Numbers shown:**
  - My Ideas numbers a person's ideas 1, 2, 3 … in the order they were submitted (newest at the top).
  - All Ideas shows the idea's own record number, e.g. #42.
- **Reading time** in the idea window: the number of words ÷ 200, rounded, at least 1 minute.
- **Quarter filter:** calendar quarters (Q1 = January–March). See section 20.
- **Activity log times:** the time between one step and the next, e.g. "2 days 3 h after the step before". The footer
  shows the total time from submitted to the final stage.

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by this module or another? |
|---|---|---|---|---|
| Idea | record number; author; title; description; status (Submitted / In review / Implemented / Rejected); reason for the decision; who decided; when decided; when submitted | title, description, author, status, when submitted | no | Idea Box |
| Attached file | which idea; the file's original name; a random stored name; file type; size; when added | all | no | Idea Box |
| Idea history (activity) | which idea; the status reached; reason; who did it; when | all but reason | no | Idea Box |
| Monthly limit setting | "ideas per person per month" = 5 | yes | no | Idea Box (kept in the shared settings list) |
| Bell notifications | title, text, link, who it is for, expiry (30 days), source "Idea Box" | — | no | Notifications module |
| Master Log rows | "Shared an idea", "Changed an idea's status to …" | — | no | Admin › Master Log |

- **Database tables:**
  - **IdeaBoxIdea:** one row per idea.
  - **IdeaBoxAttachment:** one row per file.
  - **IdeaBoxEvent:** one row per step: submitted, in review, implemented, rejected.
  - **AppSetting:** the key "ideabox.monthlyLimit".
  - Migrations: 067 (ideas), 068 (files), 069 (status and monthly limit), 077 (title and history).
  - Undo scripts are in `migrations/down`.
- **Files on disk:**
  - Kept on the server in the `uploads/ideabox` folder under a random name.
  - That folder is **not** published on the web: a file is only sent to someone allowed to see the idea.
  - The original file name is kept only in the database.
- **Column limits:** the title column holds 150 characters, but the rule is 80. Ideas submitted before titles existed
  got their first line as the title.

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Ideas per person per month | 5 | whole number, 1 or more | **No screen.** Only by changing the database. A Settings page was planned and never built. | No | Now: counted on the next submit | No |
| Description minimum / maximum | more than 75 / 2,000 characters | — | Fixed in the code | — | — | No |
| Title minimum / maximum | 3 / 80 characters | — | Fixed in the code | — | — | No |
| Files per idea / size per file | 5 / 25 MB | — | Fixed in the code | — | — | No |
| Accepted file types | see section 9 | — | Fixed in the code | — | — | No |
| Reason length | 5–1,000 characters | — | Fixed in the code | — | — | No |
| Same-idea guard | 1 minute | — | Fixed in the code | — | — | No |

- **Lookup lists:**
  - the four statuses (fixed);
  - the department list in the filter (all active departments, from Departments).
- **Message texts the business may want to edit (all fixed in the code today):**
  - the guide (section 17);
  - the page headings;
  - the thank-you message;
  - the email and bell texts (section 14).

## 12. Connections to other modules
| Other module | This module **takes** from it | This module **gives** to it | When |
|---|---|---|---|
| Users | name, photo, active / archived, reporting manager, EL manager, user type (EL, Super Admin, Admin), role name ("HR"), email | — | on request |
| Departments | the author's department (the first one); department EL and FL; the list of active departments for the filter | — | on request |
| Access Management | who may open My Ideas / All Ideas and who may decide | — | on every request |
| Notifications (bell) | — | a bell notification for each new idea and each decision, with a link to the page | when the event happens |
| Email | — | one email per person for the same events, with a link | when the event happens |
| Admin › Master Log | — | "Shared an idea", "Changed an idea's status to …" (who, when, from where) | on every change |
| File viewer (shared) | the in-place viewer for PDF, images, video, Word (.docx), Excel, CSV and text | — | when a file is opened |
| My Space, Dashboards, Kudos / Rewards | not connected | not connected | — |

- **If Idea Box changes:** nothing else changes. No other module reads ideas.
- **If another module changes:**
  - **A person moves department or reporting line:** who reviews and sees their ideas changes at once, and so does
    the department shown on the idea.
  - **A person leaves (archived):** their ideas vanish from All Ideas but are kept.
  - **An EL loses the EL user type:** they no longer get new-idea notices. If they still hold All Ideas, they then see
    **everyone's** ideas (see section 6).

## 13. Dates, periods and windows
- **Period:** the calendar month, for the limit only. There is no review window and no deadline for deciding.
- **The box opens again** for a person on the 1st of the next month, by the server's clock.
- **Times shown** are the times stored by the server (India time on the live server), e.g. "05 Dec 2026 · 4:30 pm".
  Recent ones also say "just now", "5 min ago", "3 h ago" or "2 days ago".

## 14. Notifications and reminders
Each is a bell notification **and** a separate email to each person. Nobody is told about their own action. There are
no reminders.

| When | Who is told | In app / email | Text |
|---|---|---|---|
| An idea is submitted | The author's ELs (section 3) and HR | both; link to All Ideas | Title "New idea from ‹name›". Text: "‹name› (‹department›) dropped an idea in the Idea Box: "‹title›"" |
| Marked In review | The author | both; link to My Ideas | Title "Your idea is in review". Text: "‹decider› marked your idea "‹title›" as in review. It is being looked at now." |
| Marked Implemented | The author | both; link to My Ideas | Title "Your idea is implemented". Text: "‹decider› marked your idea "‹title›" as implemented. Reason: ‹reason›" |
| Marked Implemented | HR | both; link to All Ideas | Title "Idea implemented: ‹author›". Text: "‹decider› marked ‹author›'s idea "‹title›" as implemented. Reason: ‹reason›" |
| Rejected | The author | both; link to My Ideas | Title "Your idea is rejected". Text: "‹decider› marked your idea "‹title›" as rejected. Reason: ‹reason›" |

- Bell notifications expire after 30 days.
- If a notification or email fails, the idea or decision is still saved.

## 15. Reports, overviews and exports
- **All Ideas header numbers** (for what the viewer may see):
  - Ideas;
  - People (how many different authors);
  - This month;
  - In review;
  - Implemented.
- **Filters on All Ideas:**
  - search across the title, description, author name and file names (every word must match);
  - "With files";
  - date range;
  - quarter;
  - year (only the years that have ideas);
  - department (every active department, plus "No department");
  - status;
  - sort: Newest first / Oldest first;
  - "Clear" resets them all.
- **Paging:** 15 rows a page on All Ideas, 10 on My Ideas. All Ideas loads at most the latest 2,000 ideas.
- **Exports:** not built.

## 16. Edge cases
- **Joins mid-month:** gets the full monthly limit.
- **Moves team or department:** see section 3. The new EL sees the idea; the old one no longer does.
- **Leaves:** their ideas leave All Ideas but are kept. An EL who leaves simply stops being told.
- **Approver absent or gone:** there is no fallback and no reminder. Only another EL of the author, or the Super
  Admin, can decide.
- **Two people deciding at once:** both may succeed, unless the first made the idea final; the second then gets "This
  idea is already implemented. That is its final stage." Both steps appear in the activity log.
- **Limit reached in another tab:** the submit is refused with the limit message and the page refreshes the count.
- **Double click or resend:** the same description within 1 minute is refused.
- **File on the server missing:** "The file is missing on the server".
- **Old Word (.doc) and PowerPoint files:** cannot be shown in place; the viewer offers Download.
- **Super Admin's own idea:** they can decide on it (no self-review rule).

## 17. Screens

### 17.1 My Ideas: `/hub/ideabox/my` (the old link `/hub/ideabox` opens it)
**Who:** everyone with My Ideas.

**Heading:**
- Small heading: "TapMind ideas that matter".
- Title: "Big ideas start with you. Make an impact!"
- Line under it: "Your ideas. Our growth. Shared success." This line is hidden on short screens.

**Left part (about 60%): the board.**
- A large drawn wooden Idea Box with a slot. The slot glows when the form is ready to send.
- A counter: "Share your first idea!" at 0, otherwise "You've shared ‹n› great idea(s)!".
- A button: **"How to share a great idea"**, which opens the guide (17.3).

**Right part (about 40%): the form.** Heading "Your idea can make a difference" ("Share your idea" on short screens).

| Field | Type | Required | Limits / notes |
|---|---|---|---|
| Title of idea | one line | yes | 3–80 characters; example text "e.g. Automate monthly reporting" |
| Description | large text box | yes | 76–2,000 characters. The example text reads: "Tell us how it can make a difference (more than 75 characters)... For example: - Current process takes 10 hours every month. - Automating it could reduce the effort to 2 hours. - Expected savings: 8 working hours per month. - Benefit: Faster reporting and improved productivity." |
| Attach files | button plus drag-and-drop anywhere on the text box | no | Up to 5, 25 MB each, the types in section 9. Hint: "Optional: screenshots or documents that explain your idea. Drop files here · up to 5, 25 MB each". Each picked file shows as a chip with name, size and a remove (×); pictures show a small preview. |

- **Counter** under the text box: "‹n›/76 min" until it is long enough, then "‹n›/2000".
- **Shortcut:** "Ctrl + Enter to submit" (the hint shows only on wide screens).
- **Quota pill:** "‹left› of ‹limit› ideas remaining this month". It is green normally, amber when 1 is left, and red when
  none is left.
- **Card under the form** (tall screens only): "Great ideas deserve recognition! Your idea could create our next big
  improvement. Implemented ideas earn Kudos points and recognition."
- **Button:** **"Submit my idea"**. It says "Sending…" while saving and "Flying in…" during the animation. It is disabled
  until both fields have text.

**Errors**, shown in red under the form:
- "Give your idea a title."
- "The title can have at most 80 characters."
- "The description must be more than 75 characters (now ‹n›)."
- "The description can have at most 2000 characters."
- "Up to 5 files can be attached."
- "‹file› is not accepted. Attach PDF, Word, Excel, PowerPoint, text, images or videos."
- "‹file› is larger than 25 MB."
- "You have used all ‹n› ideas for this month."
- "You just submitted this idea."
- When saving fails: "Could not submit your idea. Try again."

**After submitting:**
1. An envelope flies from the button into the box's slot (about 4 seconds).
2. The box celebrates.
3. A green message replaces the form for 10 seconds. The timer pauses while an idea window is open. The message says:
   - "Idea received! It is in the box."
   - "Thank you for thinking about the business. Your leaders and HR have been told. If it is implemented, you earn
     Kudos points."
   - Then "Idea #‹n› · just now", the title, and "‹n› file(s) attached".
4. The new idea appears at the top of the list, highlighted.

**When the limit is used up:** the form is replaced by "You've shared all ‹n› ideas for this month · The box opens
again for you on the 1st. Thank you for caring about the business."

**Without submit rights:** "You can read your ideas here, but you do not have access to submit one."

**Below the form: "My Ideas (‹n›)"**
- A **"See all ideas"** link for those with All Ideas.
- A table with columns # · Title of idea · Status · Submitted on (date, time, "… ago") · **View**. Clicking a row or
  View opens the idea window (17.4) without the author block.
- Paging: 10 rows a page.
- **Empty:** "You haven't shared any ideas yet. Your first one goes in the box above."
- **Load error:** "Could not load your ideas." with **Retry**.

**Layout:** on wide screens the board and the form fill the window height, so Submit is always in view without
scrolling. On narrow screens they stack.

### 17.2 All Ideas: `/hub/ideabox/all`
**Who:** Super Admin, HR and ELs (team only). Never the Admin user type.

**Without access:** "All Ideas is for HR and leaders · Your own ideas are in My Ideas."

**Header:**
- "TapMind Idea Box"
- **"All Ideas"**
- "Every idea dropped in the box. Open one to read it with its files."
- The five numbers from section 15.

**Filters:** section 15.

**Table:**
- **#**: the record number.
- **Submitted by**: photo, name, a "You" tag on the viewer's own ideas, department or "No department".
- **Idea**: the title, on one line.
- **Files**: up to 3 type badges, then "+n"; "—" when there are none.
- **Status**: a badge: Submitted grey, In review amber, Implemented green, Rejected red.
- **Submitted on**.
- **Actions**:
  - **Activity** (Super Admin only), which opens 17.5;
  - **View**, which opens 17.4. Clicking the row also opens 17.4.

**Footer:** "Showing a–b of n" and paging (15 a page).

**Empty states and errors:**
- "No ideas in the box yet."
- "No ideas match these filters."
- Load error: "Could not load ideas." with **Retry**.

### 17.3 How to share a great idea (window, from My Ideas)
**Heading:** "TapMind Idea Box" · "How to share a great idea".

**Ideas that make a difference:**
- Save costs and eliminate unnecessary expenses
- Discover new revenue opportunities
- Improve products, processes and productivity
- Automate repetitive work and save time
- Improve customer and partner experiences
- Find smarter ways to grow our business

**Let's keep ideas business-focused:**
- Personal complaints or individual concerns
- Routine operational issues and daily tasks
- Individual leave, salary or HR requests
- Issues to raise through your manager or HR

This box ends with: "Have a personal concern? Your manager or HR team is the right place to discuss it."

**Write it in five parts:**
1. **A clear title.** One line that says what you want to change, e.g. "Automate monthly reporting".
2. **The problem today.** What happens now and why it costs time, money or customers.
3. **Your idea.** What we should do instead. Keep it simple; steps or bullet points help.
4. **The impact.** Hours saved, cost cut or revenue gained. A rough number is better than none.
5. **What it needs.** People, tools or budget to make it happen, if you know.

**Example: Automate Monthly Reporting**
- Problem: the report takes 10 hours every month, copied by hand.
- Idea: pull the numbers automatically into one sheet.
- Impact: down to 2 hours, saving 8 hours a month.
- Needs: a few days of a developer's time.

**Good to know:**
- One idea per submission, so each can be reviewed on its own.
- Small ideas count: saving 30 minutes a day adds up to over 120 hours a year.
- Attach screenshots, sheets or examples if they make it clearer.
- Write it for someone outside your team: no unexplained short forms.

**Buttons:** **Close**, and **Write my idea**, which closes the window and puts the cursor in the description. Write my
idea only shows when the person can still submit.

### 17.4 The idea window (from My Ideas and All Ideas)
**Dark header:**
- "Idea #‹n›" and the status badge.
- "‹i› of ‹n›" with **Previous** and **Next** buttons; the ← and → keys work too.
- **Close**.
- In All Ideas only: the author's photo, name ("You" if it is the viewer) and department.
- Chips: the date; the time and "… ago"; "‹words› words · ‹n› min read"; "‹n› files".

**Outcome band**, shown once the idea has been decided:
- the line for its status:
  - "This idea is being looked at"
  - "This idea is being implemented"
  - "This idea was not taken forward"
- " · ‹decider›, ‹date›";
- "Reason: …" when there is one.

**The idea:**
- The title, then the description laid out for reading.
- Nothing is stored differently; the layout is read from plain text:
  - **Headings:** a short line ending in ":" or written in capitals.
  - **Bullet points:** lines starting with "-", "*" or "•".
  - **Numbered steps:** lines starting with "1." or "a)".
  - **Label and text:** a line like "Problem: …".
  - **Quotes:** lines starting with ">".
  - **Bold:** text wrapped in `**`. Links are clickable.

**Your decision** (only for those who may decide, and only while the idea is not final):
- **Mark in review**: one click, no reason. It is disabled when the idea is already In review.
- **Implemented**: opens "Why is this being implemented? *", with example text "What will change, and who will do it".
  Buttons **Confirm implemented** and **Cancel**.
- **Reject**: opens "Why is this being rejected? *", with example text "Tell the person why, so they can learn from it".
  Buttons **Confirm rejected** and **Cancel**.
- **Note under the panel:** "The person who dropped the idea is told by email and on the bell". When Implemented is
  picked it adds ", and so is HR".
- **Reason too short:** "Give a reason (at least 5 characters)."
- **After deciding:** a confirmation and a pop-up message.
  - In review: "Marked in review · ‹name› is told by email and notification that their idea is being looked at."
  - Implemented: "Idea implemented! · ‹name› is told by email and notification, and HR is told too. This is the final stage."
  - Rejected: "Idea rejected · ‹name› is told by email and notification, with your reason. This is the final stage."
- After a final decision the buttons are gone.

**Supporting documents (‹n›):**
- Each file is a tile; pictures show a thumbnail.
- **View** or **Download**. Hover a tile to see them.
- The first file opens below the tiles, read in place:
  - read in place: PDF, pictures, video, Word (.docx), Excel, CSV and text;
  - anything else offers Download.
- **"Could not open this file."** appears when a file fails.

### 17.5 Idea activity log (window, Super Admin only, from All Ideas)
**Header:**
- "Idea activity log · #‹id›".
- The title, the author and department, the status badge, and **Close**.

**Timeline:** one entry per step, oldest first.
- **Step names:**
  - "Idea submitted"
  - "Moved to In review"
  - "Marked Implemented"
  - "Rejected"
- **Each entry shows:**
  - the date and time;
  - "by ‹name›", followed by "(author)", "(Executive Leader)" or "(Super Admin)";
  - the reason in quotes, when there is one;
  - "‹time› after the step before".

**Footer**, one of:
- "Final stage reached ‹time› after it was submitted."
- "Waiting for an Executive Leader to look at it."
- "Still open: waiting for the final decision."

**Load error:** "Could not load the activity log."

### Keep / change / drop
There was no old Idea Box screen to compare with: an earlier sample page with dummy data was replaced. Keep or change
for each screen is for the business to decide (section 20).

## 18. Problems in the old module
No users have been interviewed yet. Known issues in what is built:
1. **Kudos points are promised but not built.** The form card and the thank-you message both say implemented ideas
   earn Kudos points; nothing gives points.
2. **The monthly limit has no screen.** A Settings page was planned (with its own access id) and never built; the
   value can only be changed in the database.
3. **Anyone granted All Ideas who is not an EL sees everyone's ideas.** This rule is as built, not a decision.
4. **The Super Admin can decide on their own idea.**
5. **No reminder and no deadline.** An idea can stay Submitted forever, with no one chasing it.
6. **No edit, withdraw or delete.** A typo, or an idea sent by mistake, stays as it is. It also still counts towards
   the monthly limit.
7. **The department shown is the person's current first department,** not the one they had when they submitted. People
   in several departments show only one.
8. **All Ideas loads at most the latest 2,000 ideas**, and filters run on that list only.
9. **Mixed wording.** The server's refusal for the Admin user type says "All Ideas is for the Super Admin and HR",
   while the screen says "for HR and leaders".
10. **Hard-coded names and types:**
    - HR is found by the role name "HR" and the department name "HR Operations". Renaming either breaks HR's
      notifications and HR's full view.
    - The user types "EL", "ADMIN" and "SUPER_ADMIN" are hard-coded.
    - The Super Admin's role number (1) means "everyone" when working out a team.
    - No individual user IDs are hard-coded.

**Decisions made without being told** (to confirm in section 20):
- the reviewer is any EL of the author, the first decision counts, and there is no second approver;
- HR reads all ideas but does not decide;
- In review needs no reason, and Implemented and Rejected are final;
- calendar quarters in the filter;
- the 1-minute duplicate guard;
- files only at submit time;
- ideas of people who have left are hidden from All Ideas.

## 19. Existing data to bring over
- All ideas, their files, their history and the monthly limit setting, from the start of the module (5 Dec 2026).
- The files themselves are in the `uploads/ideabox` folder on the server; each one's original name is in the database.
- Ideas submitted before titles existed got their first line as the title.
- No real data is included in this brief.

## 20. Out of scope and open questions
- **Not in this module:** Kudos and rewards; comments or discussion on an idea; voting; anonymous ideas; export.
- **Questions, and who decides each:**
  1. Should implemented ideas give Kudos points, how many, and where are they kept? (HR, JB)
  2. Who changes the monthly limit, and on which screen? Is 5 right? (HR)
  3. Should HR be able to decide on ideas, or only read them? (HR, JB)
  4. Should a person granted All Ideas who is not an EL see everyone's ideas, or only their team's? (JB)
  5. Should there be a deadline and reminders for deciding, and a fallback when the EL does not act? (HR, JB)
  6. May the Super Admin reopen a final idea, or change its status, with a reason? (JB)
  7. May authors edit or withdraw an idea before it is reviewed? Does a withdrawn idea give back the monthly slot? (HR)
  8. Should the filter use the financial year's quarters (April–March) instead of calendar quarters? (Finance, JB)
  9. Should the department be the one at the time of submitting? (HR)
  10. Should a Super EL tier see all departments' ideas? (JB)
  11. Should someone other than the Super Admin see the activity log, e.g. HR? (JB)

---

## Files behind each screen (this repo)
| Screen / part | File path |
|---|---|
| My Ideas page | `frontend/src/peoplehub/views/ideabox/MyIdeas.tsx` |
| My Ideas table | `frontend/src/peoplehub/views/ideabox/MyIdeasTable.tsx` |
| All Ideas page | `frontend/src/peoplehub/views/ideabox/AllIdeas.tsx` |
| Idea window and decision panel | `frontend/src/peoplehub/views/ideabox/IdeaModal.tsx` |
| Activity log window | `frontend/src/peoplehub/views/ideabox/IdeaActivity.tsx` |
| How to share a great idea | `frontend/src/peoplehub/views/ideabox/IdeaGuide.tsx` |
| Reading layout of the description | `frontend/src/peoplehub/views/ideabox/IdeaText.tsx` |
| Files: picker, tiles, in-place viewer | `frontend/src/peoplehub/views/ideabox/files.tsx` (uses `frontend/src/components/files/FileViewer.tsx`) |
| Box drawing, envelope flight, submit button, animations | `IdeaBoxArt.tsx`, `EnvelopeFlight.tsx`, `SubmitButton.tsx`, `ideabox.css` (same folder) |
| Status badges | `frontend/src/peoplehub/views/ideabox/status.tsx` |
| Who may see / decide (screen side) | `frontend/src/peoplehub/views/ideabox/pages.ts` |
| Server calls and limits (screen side) | `frontend/src/peoplehub/views/ideabox/api.ts` |
| Menu entries and routes | `frontend/src/peoplehub/nav.ts`, `frontend/src/peoplehub/routes.tsx` |
| Server: addresses and access checks | `nodejs-backend/src/modules/ideabox/ideabox.routes.ts` |
| Server: rules, notifications, team scope | `nodejs-backend/src/modules/ideabox/ideabox.service.ts` |
| Access ids and HR defaults | `nodejs-backend/src/modules/access/catalog.ts`, `nodejs-backend/src/modules/access/access.service.ts` |
| Database changes | `nodejs-backend/src/database/migrations/067_idea_box.sql`, `068_idea_box_attachments.sql`, `069_idea_box_review.sql`, `077_ideabox_title_activity.sql` (undo scripts in `migrations/down/`) |
