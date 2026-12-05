# Module brief: EPA Review

Filled in by: Prashanta Ilager · Business owner: <HR / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes EPA Review **as built today** (menu **PMS › EPA Review**, page `/hub/taskly/epa-review`, access id
> `hub_taskly_epa_review`). Files: `frontend/src/peoplehub/views/pms/EpaReview.tsx`,
> `frontend/src/components/pms/EpaQuarterTable.tsx`, `nodejs-backend/src/modules/epa/*`, table `EpaReview` (migration 049).

---

## 1. Purpose
- **Problem and for whom:** a quarter-by-quarter review where the employee writes about their quarter and their manager
  and HR give feedback, next to the quarter's Goal %, Target % and PMS Score.
- **How we know it works:** every quarter with figures has a self review, manager feedback and HR feedback; the figures
  match the PMS Dashboard.
- **Must / Should / Later:** Must (built): Summary, My EPA Review, Team EPA Review with statuses, manager and HR feedback.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Employee (everyone) | Writes self comments, biggest achievement, biggest failure for each quarter with figures |
| Leader (Lead / Manager / FL / EL) | Sees their team; writes Manager feedback |
| HR (Admin, Super Admin, or a role with "update" on EPA Review) | Sees everyone; writes HR feedback |

## 3. Hierarchy for this module
- **Chain:** the Access Management Hierarchy. Manager feedback = anyone the person sits under in the Hierarchy.
- **Special cases:** nobody gives feedback on their own EPA; an employee with no team has no Team tab.
- **Moves mid-period:** the new leader sees the person and can give feedback; feedback already written keeps its author.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | Employee | see my quarters with Goal %, Target %, PMS Score | I know my quarter | Must |
| 2 | Employee | write my self comments, biggest achievement and failure | my manager hears my side | Must |
| 3 | Leader | see my team for a quarter with Self / Manager / HR status | I know who is pending | Must |
| 4 | Leader | write manager feedback | the person gets my view | Must |
| 5 | HR | see everyone and write HR feedback | the review is complete | Must |

## 5. The flow (statuses)
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | — | Quarter's figures are ready (Goal %, Target %, PMS Score) | NOT READY → OPEN | after the quarter has started and figures exist | Update stays disabled |
| 2 | Employee | Writes self comments, achievement, failure | Self Pending → Self Completed (all three filled) | none | shows Pending |
| 3 | Manager | Writes manager feedback | Manager Pending → Completed | none | shows Pending |
| 4 | HR | Writes HR feedback | HR Pending → Completed | none | shows Pending |

Any of the three can be updated again later; no step locks.

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | Lead / Manager / FL | EL | Admin | Super Admin |
|---|---|---|---|---|---|
| PMS › EPA Review › view | my | my, team | my, team | all | all |
| › Summary tab (Q1–Q4, NA, View when all three figures exist) | my | my | my | my | my |
| › My EPA Review › Update (when figures are ready) | my | my | my | my | my |
| › Team EPA Review › list, year and quarter filter, statuses | none | team | team | all | all |
| › Team EPA Review › Manager feedback | none | team | team | team | team |
| › Team EPA Review › HR feedback | none | none | none | all | all |

HR positions: any role given "update" on EPA Review in Access Management also sees everyone and writes HR feedback.

## 7. Who sees what (data)
| Information | Person | Manager | EL | HR | Super Admin |
|---|---|---|---|---|---|
| Figures (Goal %, Target %, PMS Score) | full | full (team) | full (team) | full | full |
| Self comments, achievement, failure | full | full (team) | full (team) | full | full |
| Manager feedback | full | full (team) | full (team) | full | full |
| HR feedback | full | full (team) | full (team) | full | full |

## 8. Overrides
None. HR can write feedback for everyone; nobody writes another person's self review.

## 9. Rules and calculations
- Figures come from the shared engine (see PMS Dashboard brief): quarter Goal % and Target % = average of the months,
  months = average of entries; quarter score with that quarter's weight.
- **Self review** only by the employee, only for a quarter that has started and has all three figures.
- **Manager feedback** only by someone the person sits under; **HR feedback** only by HR; never on one's own EPA.
- **Self completed** = all three fields filled. Text up to 5000 characters per field.
- **Summary:** quarters listed Q1 to Q4; a missing figure shows NA; View appears only when all three figures exist.

*Worked example:* Q3 2026 Goal 74.65 %, Target 81.23 %, Score 77.22 % → Update open; the employee fills all three
fields → Self Completed; manager feedback saved → Manager Completed; HR still Pending.

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by |
|---|---|---|---|---|
| EPA review | person, year, quarter, self comments, biggest achievement, biggest failure, self updated at, manager feedback, by, at, HR feedback, by, at | person, year, quarter | yes (feedback) | EPA Review |

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Who counts as HR | Admin, Super Admin, roles with "update" on EPA Review | — | Admin (Access Management) | No | now | Yes (grant) |
| Text length per field | 5000 | fixed in code | developer | — | now | No |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| Access Management | access, team, HR right | — | on request |
| Target & Goals, PMS Weightage (through the engine) | quarter figures | — | on request |
| Appraisal, Variable Pay | — | the quarter rows (figures and what was written) for their "Goals and targets by quarter" tables | on request |

- **If this module changes:** Appraisal and Variable Pay show the new comments and feedback at once.
- **If another changes:** new entries or weights change the figures shown here; text already written stays.

## 13. Dates, periods and windows
Calendar quarters; a quarter appears once it has started. No closing date.

## 14. Notifications and reminders
None today.

## 15. Reports, overviews and exports
Team EPA Review shows the three statuses per person for a quarter. No export.

## 16. Edge cases
Figures not ready → Update disabled with the reason. Future year → all NA, no View. Person moves team → the new leader
gives manager feedback. Two people editing at once → the last save wins.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| Summary | everyone | Q1–Q4 figures, View comments | Keep |
| My EPA Review | everyone | quarter table, Update a quarter (page with the three fields) | Keep |
| Team EPA Review | leaders, HR | year / quarter filter, people with figures, Self / Manager / HR status, feedback | Keep |

## 18. Problems in the old module
To be filled in after talking to 2–3 users.

## 19. Existing data to bring over
All saved EPA reviews.

## 20. Out of scope and open questions
- Not in this module: the figures themselves (Target & Goals, PMS Weightage).
- Questions: should a quarter's review lock after a date? Should the employee be told when feedback arrives? (JB / HR)
