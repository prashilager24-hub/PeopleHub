# Module brief: My Appraisal

Filled in by: Prashanta Ilager · Business owner: <HR / Finance / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes My Appraisal **as built today** (menu **Appraisal › My Appraisal**, page `/appraisal`, access id `appr_my`).
> Files: `frontend/src/components/appraisal/MyAppraisal.tsx`, `OfferModal.tsx`, `nodejs-backend/src/modules/appraisal/`
> (`appraisal.service.ts`: myCycle, saveSelfReview, respond; `appraisal.calc.ts`; `appraisal.mask.ts`).
> Role tiers: see `docs/briefs/access-management/access-management.md`.

---

## 1. Purpose
- **Problem and for whom:** every eligible person (Associate / Intern, FL, EL) appeals for their yearly hike, sees the
  offer when it is decided, and accepts it (or, for Associates and Interns, rejects it and asks for a postponement).
- **How we know it works:** every person in a department appeals within the window, and every offer gets an answer.
- **Must / Should / Later:** Must (built): appeal with last four quarters, expected and target hike, offer, accept /
  reject, designation or team request on accept.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Associate / Intern | Appeals; accepts or rejects the offer (reject = postponement request) |
| FL / Manager / Lead | Appeals; accepts the offer (cannot reject) |
| EL | Appeals; their own hike is agreed with Management, so they only accept |
| Admin / Super Admin | No appraisal of their own; Admin sees every page in the menu |

## 3. Hierarchy for this module
- **Chain:** Access Management Hierarchy, frozen into the cycle when it starts (accessor 1 and 2).
- **Who decides the hike:** an Associate's / Intern's FL (from their share), then the EL approves; an FL's or a direct
  report's hike is decided by the EL; the EL's own hike is agreed with Management and entered by the EL.
- **Moves:** until the department's budget is set, the appraisal follows edits to the person's department, assessors,
  level and CTC.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | Employee | see my last four quarters (Goal %, Target %, PMS Score, comments) | my appeal rests on my results | Must |
| 2 | Employee | enter my expected and target hike (annual ₹) and why | my leaders know what I ask | Must |
| 3 | Employee | save a draft and submit within the window | I can take my time | Must |
| 4 | Employee | see the offer (fixed and variable split) and accept it | my new pay is agreed | Must |
| 5 | Associate / Intern | reject and ask to be reviewed again in 3 or 6 months | I can try again later | Must |
| 6 | Employee | ask for a new designation or team when accepting | my growth is considered | Must |

## 5. The flow (statuses)
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | — | Cycle starts (1 April or 1 October) | — → EMPLOYEE_OPEN | needs level and cycle in Appraisal Setup | no cycle without them |
| 2 | Employee | Saves draft / submits appeal | EMPLOYEE_OPEN → SUBMITTED | days 1–15 of the cycle | after day 15 the department goes to Finance without them |
| 3 | FL / EL | Decide the hike (Team Allocation / Budget Split) | SUBMITTED → OFFERED | after the budget is accepted | — |
| 4 | Employee | Accepts | OFFERED → ACCEPTED (celebration) | — | — |
| 4b | Associate / Intern | Rejects: 3 or 6 months, reason, expectations | OFFERED → POSTPONED | — | HR follows up (HR Postponements) |
| 5 | — | Postponement ends | POSTPONED → SUBMITTED (decided again) | after 3 or 6 months | — |

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | FL / Manager / Lead | EL | Admin | Super Admin |
|---|---|---|---|---|---|
| Appraisal › My Appraisal › view | my (while their cycle is open) | my | my | menu shown, no own appraisal | none (overview only) |
| › Appeal page › Save draft / Submit | my | my | my | none | none |
| › Expected / target variable pay override (custom % or ₹) | none | none | my | — | — |
| › Offer › Accept | my | my | my | — | — |
| › Offer › Reject (postpone 3 / 6 months) | my | none | none | — | — |
| › Accept › request designation / team change | my | my | my (recorded as approved) | — | — |

## 7. Who sees what (data)
| Information | Person | FL | EL | Finance Head | HR | Super Admin |
|---|---|---|---|---|---|---|
| Expected and target hike, why | full | full (team) | full (dept) | full | status | full |
| Offer (fixed, variable) | full, once offered | full (team) | full (dept) | full | status | full |
| Current CTC | full | full (team) | full (dept) | full | none | full |

Amounts a role may not see are removed by the server (`maskCycle`), never only hidden on screen.

## 8. Overrides
Variable pay can be set as a custom % or ₹ instead of the level's percentage: by an EL or an Admin only.

## 9. Rules and calculations
- **Variable share by level:** Associate 10 %, Manager 20 %, Head / EL 30 % of the hike. Fixed = hike − variable;
  variable per half year = variable ÷ 2.
- **Quarters looked back on:** the last four calendar quarters that had ended by the cycle start.
- **Cycle month:** joined December–May → April cycle; June–November → October; Appraisal Setup can set it directly.
- **Eligibility:** joined before the cycle's start date; has a level; Admin accounts have no appraisal.

*Worked example:* Manager, hike ₹1,20,000 a year → variable 20 % = ₹24,000 (₹12,000 per half year), fixed ₹96,000.

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by |
|---|---|---|---|---|
| Appraisal cycle | person, year, start, windows, status, level, variable %, assessors 1 and 2, current CTC, department, period | yes | CTC | Appraisal |
| Hike | cycle, kind (expected, target, approved), annual, fixed, variable, override, by whom | yes | yes | Appraisal |
| Self review | per quarter comments, achievements, failures; why | no | no | Appraisal |
| Response | accept / reject, months, reason, expectations, comment | yes | no | Appraisal |
| Change request | new designation, new team, comments | no | no | Appraisal |
| Audit | action, from / to, who, when | yes | no amounts | Appraisal |

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Variable % per level | 10 / 20 / 30 | fixed in code | developer | — | next cycle | yes (EL / Admin override) |
| Appeal window | days 1–15 | fixed in code | developer | — | next cycle | No |
| Date windows on / off | env `APPRAISAL_TIME_WINDOWS` | on / off | developer | — | now | No |
| Postponement lengths | 3 or 6 months | fixed in code | developer | — | now | No |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| Appraisal Setup | level, CTC, cycle month | — | at cycle start (and until the budget is set) |
| Access Management | assessors, department, user type | — | at cycle start (and until the budget is set) |
| EPA Review / PMS | last four quarters' figures and comments, period total | — | on request |
| Department Budgets | — | the department's appeals (expected and target totals) | on submit |
| Team Allocation / Budget Split | the decided hike | — | when offered |
| Change Requests | — | designation / team requests | on accept |
| HR Postponements | — | rejected offers | on reject |

## 13. Dates, periods and windows
Periods start 1 April and 1 October; appeal days 1–15; assessors days 16–30.

## 14. Notifications and reminders
Recorded only (no bell): FL or EL told of a change request; HR and FL told of a rejected offer.

## 15. Reports, overviews and exports
None for the employee.

## 16. Edge cases
Joined after the cycle start → first appraisal at the next cycle. Window missed → the department goes to Finance
without them. Level changed before submit → split follows the new level.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| My Appraisal | appraisees | status, last four quarters with Total, appeal (expected, target, why), offer, Accept / Reject | Keep |
| Appeal page | appraisees | own page with breadcrumbs, Save draft / Submit | Keep |

## 18. Problems in the old module
To be filled in after talking to 2–3 users.

## 19. Existing data to bring over
All appraisal cycles, hikes, responses and requests.

## 20. Out of scope and open questions
- Not in this module: budgets, allocation, HR follow-up.
- Questions: should FLs also be able to reject? Should the window length be a setting? (HR / JB)
