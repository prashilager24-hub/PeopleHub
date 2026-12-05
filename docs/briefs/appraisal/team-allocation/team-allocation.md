# Module brief: Team Allocation

Filled in by: Prashanta Ilager · Business owner: <Finance / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes Team Allocation **as built today** (menu **Appraisal › Team Allocation**, page `/appraisal/allocation`,
> access id `appr_allocation`). Files: `frontend/src/components/appraisal/Allocation.tsx`, `PersonView.tsx`,
> `nodejs-backend/src/modules/appraisal/appraisal.flow.ts` (flShares, flWaiting, saveAllocation).

---

## 1. Purpose
- **Problem and for whom:** an FL turns the share the EL gave them into hikes for each team member and themselves, with
  a reason per person and a justification for the team, and sends it to the EL.
- **How we know it works:** every share is fully allocated within its amount and approved by the EL.
- **Must / Should / Later:** Must (built): share view, waiting list, per-person hike and reason, own hike, draft / submit.

## 2. People
| Role or position | What they do in this module |
|---|---|
| FL / Manager / Lead | Allocates their share; their own hike is part of it |
| EL | No team budget (they split the department's); sees it only if given a share |
| Admin / Super Admin | View every FL's team (entries shown read-only, "share / wait / none" for each FL) |

## 3. Hierarchy for this module
FL → their team (people whose hike comes from the FL's share) → EL approves (Budget Split).

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | FL | see my team's appeals while I wait for my share | I can prepare | Must |
| 2 | FL | give each person a hike with a reason, within my share | the money is used fairly | Must |
| 3 | FL | enter my own hike from the share | it is part of the plan | Must |
| 4 | FL | save a draft, then submit with a team justification | the EL can approve | Must |
| 5 | FL | revise when the EL sends it back | we agree | Must |

## 5. The flow (statuses)
| Step | Who | Does what | Share status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | EL | Sends the split | PLANNED → SHARE_RECEIVED | — | FL sees "waiting" until then |
| 2 | FL | Saves a draft | SHARE_RECEIVED → DRAFT | — | — |
| 3 | FL | Submits | DRAFT → SUBMITTED | — | — |
| 4 | EL | Approves / sends back | SUBMITTED → APPROVED / DRAFT | — | — |
| 5 | — | Postponed hike returns | APPROVED → DRAFT (that person decided again) | after 3 / 6 months | — |

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | FL | EL | Finance Head | Admin | Super Admin |
|---|---|---|---|---|---|---|
| Appraisal › Team Allocation › view | none | own share and team | only if given a share | none | all (view) | all (view) |
| › Cycle / department / FL dropdowns | none | own | own | — | all | all |
| › Hike per person, reason | none | own team | — | none | none | none |
| › Own hike | none | own | — | none | none | none |
| › Variable pay override | none | none | if EL | — | yes | — |
| › Save draft / Submit (with justification) | none | own | — | none | none | none |
| › View a person (Employee appraisal) | none | own team | — | — | all | all |

## 7. Who sees what (data)
| Information | FL | EL | Finance Head | HR | Super Admin |
|---|---|---|---|---|---|
| Share, team appeals, hikes, reasons | own team | own dept | full | status | full |

## 8. Overrides
Variable pay override is for an EL or Admin only; an FL uses the level's percentage.

## 9. Rules and calculations
- Sum of hikes (team + own) ≤ share; otherwise refused ("₹X too much").
- On submit: every person needs a hike; every team member needs a reason; the team justification is required.
- A decided hike cannot be changed.

*Worked example:* Share ₹6,00,000. Team: A ₹1,50,000 "led the migration", B ₹1,20,000 "met all targets", C ₹1,30,000
"new client onboarding"; own ₹2,00,000 → total ₹6,00,000. Submitted with justification "all three exceeded Q3 goals".

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by |
|---|---|---|---|---|
| Allocation | cycle, amount, reason, variable override | yes | yes | Appraisal |
| Share | justification, status, submitted at | yes | amount | Appraisal |

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Reason required per person | yes | — | developer | — | now | No |
| Maximum amount | ₹10 crore | fixed in code | developer | — | now | No |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| Budget Split | the share, approval or send-back | the proposal | each step |
| My Appraisal | team appeals | offers (after EL approval) | on approval |
| Change Requests | — | (FL forwards Associates' requests there) | — |

## 13. Dates, periods and windows
Per department and period. No deadline in code.

## 14. Notifications and reminders
Recorded only (no bell): EL told when a proposal is submitted; FL told of share, send-back, approval and returning
postponed hikes.

## 15. Reports, overviews and exports
The FL's own team table with totals.

## 16. Edge cases
FL with no share yet → waiting list. Person postponed → comes back to the FL's draft. FL who is also EL of a
sub department → gets a share like any FL.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| Team Allocation | FL, Admin | dropdowns, share, team table (appeal, hike, reason), own hike, justification, Save / Submit | Keep |

## 18. Problems in the old module
To be filled in after talking to 2 FLs.

## 19. Existing data to bring over
All shares and allocations.

## 20. Out of scope and open questions
- Questions: should FLs see the department's total budget? (Finance / JB)
