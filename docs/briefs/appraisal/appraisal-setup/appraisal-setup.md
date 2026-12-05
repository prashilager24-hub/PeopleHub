# Module brief: Appraisal Setup

Filled in by: Prashanta Ilager · Business owner: <HR / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes Appraisal Setup **as built today** (menu **Appraisal › HR Interaction › Appraisal Setup**, page
> `/appraisal/setup`, access id `appr_setup`). Files: `frontend/src/components/appraisal/PeopleSetup.tsx`,
> `nodejs-backend/src/modules/appraisal/appraisal.service.ts` (people, updatePerson, bulkUpdatePeople, ensureCycle).

---

## 1. Purpose
- **Problem and for whom:** HR keeps each person's appraisal details (level, current annual CTC, appraisal cycle April
  or October) so their appraisal starts at the right time with the right split.
- **How we know it works:** every eligible person has a level and a cycle before 1 April / 1 October.
- **Must / Should / Later:** Must (built): people list, edit one, bulk upload, read-only for Admin / Finance / Super Admin.

## 2. People
| Role or position | What they do in this module |
|---|---|
| HR (HR Operations department, HR roles) | Edits level, CTC and cycle; bulk upload |
| Admin, Super Admin, Finance Head | Read only |

## 3. Hierarchy for this module
Department queue: HR. No approver.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | HR | see everyone with level, CTC, cycle and their latest appraisal | I know who is ready | Must |
| 2 | HR | set one person's level, CTC and cycle | their appraisal starts correctly | Must |
| 3 | HR | update many people from a file | setup is fast | Must |

## 5. The flow (statuses)
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | HR | Saves level, CTC, cycle | — → saved | before the cycle's appeal window closes | no appraisal this cycle |
| 2 | — | If the cycle is due and the person joined before it | → appraisal cycle started (EMPLOYEE_OPEN) | days 1–15 of the cycle | starts next cycle |

Changing the level of a person whose appeal is still open updates their split.

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | FL | EL | HR | Finance Head | Admin | Super Admin |
|---|---|---|---|---|---|---|---|
| Appraisal › HR Interaction › Appraisal Setup › view | none | none | none | all | all | all | all |
| › Edit one person (level, CTC, cycle) | none | none | none | all | none | none | none |
| › Bulk upload | none | none | none | all | none | none | none |

## 7. Who sees what (data)
| Information | HR | Finance Head | Admin | Super Admin |
|---|---|---|---|---|
| Level, current CTC, cycle, latest appraisal | full | full | full | full |

## 8. Overrides
None.

## 9. Rules and calculations
- **Level:** Associate, Manager or Head / EL → variable share 10 / 20 / 30 %.
- **Cycle:** April or October as set here; if empty, from the joining date (December–May → April, June–November → October).
- **A cycle starts** when the person has a level and a cycle, joined before the cycle's start, and (with date windows
  on) the appeal window is still open.
- Admin accounts have no appraisal and are not listed. Up to 5000 rows per upload.

*Worked example:* Joined 12 Jul 2024, level Manager, CTC ₹9,00,000, cycle October → appraisal starts 1 Oct 2026 with a
20 % variable share.

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by |
|---|---|---|---|---|
| Level, current annual CTC, appraisal cycle (on the user record) | — | level and cycle to start | CTC | Appraisal Setup (fields on the Access Management user record) |

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Variable % per level | 10 / 20 / 30 | fixed in code | developer | — | next cycle | yes (EL / Admin override on a hike) |
| Who edits setup | HR | — | Admin (Access Management) | No | now | No |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| Access Management | people, joining date | level, CTC, cycle (on the user record) | on save |
| My Appraisal | — | starts the cycle; level and CTC of an open appeal | on save / cycle start |
| Variable Pay | — | level and CTC | on request |

## 13. Dates, periods and windows
Cycles start 1 April and 1 October; a cycle starts only during its appeal window (days 1–15) when windows are on.

## 14. Notifications and reminders
None.

## 15. Reports, overviews and exports
The people list with latest appraisal status.

## 16. Edge cases
Joined after the cycle start → first appraisal next cycle. No level → no appraisal. Level changed after submit → the
submitted appraisal keeps its snapshot.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| Appraisal Setup | HR (edit), Admin / Finance / Super Admin (view) | list, Level / CTC / Appraisal cycle inputs, bulk upload | Keep |

## 18. Problems in the old module
To be filled in after talking to HR.

## 19. Existing data to bring over
Level, CTC and cycle of every user.

## 20. Out of scope and open questions
- Questions: should a CTC change be recorded with history and a reason? (HR / Finance)
