# Module brief: Target & Goals

Filled in by: Prashanta Ilager · Business owner: <HR / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes Target & Goals **as built today** (menu **PMS › Target & Goals**, page `/hub/taskly/goals`, access id
> `hub_taskly_goals`). Files: `frontend/src/peoplehub/views/pms/TargetGoals.tsx`, `MultiEntryForm.tsx`,
> `BulkEntryUpload.tsx`, `nodejs-backend/src/modules/reports/targetGoals.routes.ts`, `entryDocuments.ts`.

---

## 1. Purpose
- **Problem and for whom:** every person records what they achieved against the targets and goals of their sub
  departments, with the period each figure covers. These entries are the only input to the PMS Score.
- **How we know it works:** entries saved here show in the PMS Dashboard and every PMS score at once; no wrong entry
  (someone else's target, wrong Expected) can be saved.
- **Must / Should / Later:** Must (built): one entry, multiple entries with preview, Excel upload, template, supporting
  documents, My / Team / Company lists, Excel download.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Associate / Intern | Add own target and goal entries; see own entries |
| Lead / Manager / FL / EL | Add own entries; see their team's entries; attach documents to team entries |
| Admin / Super Admin | Add own entries; see everyone's entries; remove any document |

## 3. Hierarchy for this module
Team = the Access Management Hierarchy. Entries are always the signed-in person's own; no one enters for someone else.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | Employee | add one target or goal entry with its period | my score stays current | Must |
| 2 | Employee | add several entries, check them in a preview, save together | logging is fast | Must |
| 3 | Employee | upload many entries from the Excel template | I can bring a month's work at once | Must |
| 4 | Employee | attach proof (PDF, Excel, image, video) | my manager can check it | Must |
| 5 | Leader | see my team's entries by quarter, sub department, person | I can review them | Must |
| 6 | Anyone | download the list as Excel | I can work with it offline | Must |

## 5. The flow (statuses)
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | Person | Saves an entry | — → saved (dated today) | none | a month with no entries counts as 0 in its quarter |
| 2 | Person / leader | Attaches documents | saved → saved with documents | none | — |

- An entry cannot be edited after saving. A goal saved again for the same goal and period on the same day replaces the
  earlier value.

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | Lead / Manager / FL | EL | Admin | Super Admin |
|---|---|---|---|---|---|
| PMS › Target & Goals › view | my | team | team | all | all |
| › My / Team / Company tabs | My | My, Team | My, Team | My, Team, Company | My, Team, Company |
| › Add target / Add goal | my | my | my | my | my |
| › Add › One entry | my | my | my | my | my |
| › Add › Multiple targets / goals (with preview) | my | my | my | my | my |
| › Add › Bulk upload (Excel) | my | my | my | my | my |
| › Add › Download template | my | my | my | my | my |
| › Attach documents to an entry | my | team | team | all | all |
| › Remove a document | own uploads | own uploads | own uploads | all | all |
| › Filters: Year, Quarter, Sub Department, Associate, Search | my | team | team | all | all |
| › All / Goals / Targets tabs, Download Excel | my | team | team | all | all |

Default grant: every role has `hub_taskly_goals` read and create.

## 7. Who sees what (data)
| Information | Person | Manager | EL | Admin | Super Admin |
|---|---|---|---|---|---|
| Entries (expected, achieved, %, period, remarks) | full | full (team) | full (team) | full | full |
| Supporting documents | full | full (team) | full (team) | full | full |

## 8. Overrides
None. A wrong entry is fixed by adding the right one (goals: same goal and period on the same day replaces it).

## 9. Rules and calculations
- **Entry %** = achieved ÷ expected × 100.
- **Checks on every entry:** the target or goal must be an active one of the person's sub departments; Expected and
  Achieved are numbers, 0 or more; Period is Daily, Weekly, Monthly, Quarterly or Annually; remarks up to 2000
  characters. Goals of sub department 18 are logged elsewhere and refused here.
- **Bulk upload and Multiple entries also check:** Emp ID must be the person's own; the target / goal is found by name
  (Sub Department needed when the same name is in two of their sub departments); Expected must equal the value stored
  in Department Management (empty = that value). If any row is wrong, nothing is saved and every wrong row is listed.
- Up to 1000 rows per upload.

*Worked example:* Target "Meetings scheduled", Expected 4 (Department Management), Achieved 6 → 150 %. The same row with
Expected 5 is refused: "Expected 5 does not match this target's Expected 4 in Department Management".

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by |
|---|---|---|---|---|
| Target entry | person, sub department, target, date, period, expected, achieved, remarks | all but remarks | no | Target & Goals (shared table with Daily Activity) |
| Goal entry | person, sub department, goal, date, period, expected, achieved, comment | all but comment | no | Target & Goals (shared table with Daily Activity) |
| Supporting document | entry, owner, uploaded by, file, name, size, date | yes | maybe | Target & Goals |
| Targets and goals catalogue | name, expected (unit), frequency, sub department | — | — | Department Management |

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Targets and goals of a sub department, their Expected and frequency | per sub department | — | Admin (Department Management) | No | now | No |
| Rows per upload | 1000 | fixed in code | developer | — | now | No |
| Documents per upload / size | 10 files, 50 MB each | fixed in code | developer | — | now | No |
| Document types | PDF, Word, Excel, CSV, images, videos | fixed in code | developer | — | now | No |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| Department Management | the targets and goals of each sub department, Expected and frequency | — | on request |
| Access Management | access, team, Emp ID | — | on request |
| PMS Dashboard, PMS Weightage, EPA Review, Performance Report, Appraisal, Variable Pay | — | the entries behind every score | on request |
| Daily day rows (efficiency job) | — | a refresh after each target entry | on save |

- **If this module changes:** every score that covers the entry's date changes.
- **If another changes:** a target's new Expected in Department Management applies to new uploads; old entries keep
  their own values.

## 13. Dates, periods and windows
An entry is dated the day it is saved; the Period says what the figure covers. No window: entries can be added any day.

## 14. Notifications and reminders
None today.

## 15. Reports, overviews and exports
My / Team / Company lists with All, Goals, Targets; Download Excel (goal and target sheets).

## 16. Edge cases
Same goal and period twice on one day (replaced); a person in several sub departments (Sub Department column); a target
with no Expected stored (any value accepted); an empty month (counts as 0 in the quarter).

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| Target & Goals | everyone | views, filters, entries tabs, Excel, Add target / Add goal | Keep |
| Add target / goal pop-up | everyone | One entry · Multiple · Bulk upload · Download template; documents | Keep |

## 18. Problems in the old module
To be filled in after talking to 2–3 users.

## 19. Existing data to bring over
All target and goal entries from Daily Activity, with their documents.

## 20. Out of scope and open questions
- Not in this module: defining targets and goals (Department Management), scores (PMS Dashboard).
- Questions: should a leader be able to correct a team member's entry? (JB) Should entries close after a quarter's
  weightage window? (JB)
