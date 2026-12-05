# Module brief: Budget Split

Filled in by: Prashanta Ilager · Business owner: <Finance / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes Budget Split **as built today** (menu **Appraisal › Budget Split**, page `/appraisal/split`, access id
> `appr_split`). Files: `frontend/src/components/appraisal/Split.tsx`, `PersonView.tsx`, `RoundPicker.tsx`,
> `nodejs-backend/src/modules/appraisal/appraisal.flow.ts` (elRounds, respondBudget, saveSplit, approveShare,
> reviseShare, resetSplit, offerDirect).

---

## 1. Purpose
- **Problem and for whom:** the EL of a department agrees the budget with the Finance Head, then divides it: their own
  hike, hikes for people who report to them directly, and a share for each FL; then approves each FL's proposal.
- **How we know it works:** the split never exceeds the budget, and every person in the department ends with an offer.
- **Must / Should / Later:** Must (built): tabs Budget discussion · Appeals · Budget split; accept / negotiate; split;
  approve or send back FL proposals; reset budget.

## 2. People
| Role or position | What they do in this module |
|---|---|
| EL | Answers the budget, splits it, approves FL proposals, decides direct reports' hikes |
| Finance Head / Admin / Super Admin | View every department's split (only the department's EL changes it) |

## 3. Hierarchy for this module
EL of the department → FLs of the department (shares) and the EL's direct reports. The EL approves; there is no reject,
only "send back to revise".

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | EL | accept the budget or negotiate with a comment and amount | we agree before splitting | Must |
| 2 | EL | see every appeal in my department | I split fairly | Must |
| 3 | EL | enter my own hike (agreed with Management) and my direct reports' hikes | they get offers | Must |
| 4 | EL | give each FL a share with a note (the rest auto-shared) | FLs can decide their team | Must |
| 5 | EL | approve an FL's proposal or send it back with a note | hikes go out | Must |
| 6 | EL | reset the budget with a reason | we can start again | Must |

## 5. The flow (statuses)
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | EL | Accepts the budget | BUDGET_WITH_EL → BUDGET_ACCEPTED | — | — |
| 1b | EL | Negotiates (comment required) | BUDGET_WITH_EL → BUDGET_NEGOTIATION | — | Finance revises |
| 2 | EL | Saves / sends the split | BUDGET_ACCEPTED → SHARES_WITH_FLS; shares PLANNED → SHARE_RECEIVED | — | — |
| 3 | FL | Submits proposal (Team Allocation) | share DRAFT → SUBMITTED | — | — |
| 4 | EL | Approves | share SUBMITTED → APPROVED; people → OFFERED | — | — |
| 4b | EL | Sends back with a note | share SUBMITTED → DRAFT | — | FL revises |
| 5 | — | All shares approved and direct hikes given | → FINALISED | — | — |
| R | EL | Resets the budget (reason) | any accepted state → back to Finance | — | — |

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | FL | EL | Finance Head | Admin | Super Admin |
|---|---|---|---|---|---|---|
| Appraisal › Budget Split › view | none | none | own dept | all (view) | all (view) | all (view) |
| › Cycle / department / leader dropdowns | none | none | own | all | all | all |
| › Budget discussion › Accept / Negotiate | none | none | own dept | none | none | none |
| › Appeals tab | none | none | own dept | view | view | view |
| › Budget split › own hike, direct hikes, FL shares, Send | none | none | own dept | none | none | none |
| › Variable pay override (custom % or ₹) | none | none | own dept | — | yes (if EL) | — |
| › Approve proposal / Revise proposal | none | none | own dept | none | none | none |
| › Reset budget (reason) | none | none | own dept | none | none | none |
| › View a person (Employee appraisal) | none | none | own dept | all | all | all |

## 7. Who sees what (data)
| Information | FL | EL | Finance Head | HR | Super Admin |
|---|---|---|---|---|---|
| Budget, shares, everyone's appeal and hike in the department | own team | own dept | full | status | full |

## 8. Overrides
The EL may set a custom variable pay (% or ₹) on any hike they give. Admin may view, not change, another department.

## 9. Rules and calculations
- Own hike + direct hikes + FL shares ≤ budget; otherwise refused ("₹X too much").
- Before sending: the EL's own hike and every direct report's hike must be entered.
- A share can go only to an FL of the department; a decided hike cannot be changed.
- Fixed / variable split: see My Appraisal (10 / 20 / 30 % by level, or the override).

*Worked example:* Budget ₹15,60,000. EL own ₹2,00,000; two direct reports ₹1,00,000 and ₹80,000; FL A share ₹6,00,000;
FL B share ₹5,80,000 → total ₹15,60,000 = budget, accepted.

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by |
|---|---|---|---|---|
| Allocation | person's cycle, source (EL own, EL direct, FL team, FL own), amount, reason, variable override | yes | yes | Appraisal |
| Share | FL, amount, EL note, status, justification, submitted / approved / returned dates, return note | yes | amount | Appraisal |

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Who may override variable pay | EL, Admin | — | developer | — | now | No |
| Maximum amount | ₹10 crore | fixed in code | developer | — | now | No |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| Department Budgets | the budget | the EL's answer, the final split | each step |
| Team Allocation | FL proposals | shares, approvals, send-backs | each step |
| My Appraisal | appeals | offers for the EL, direct reports and approved teams | on approve / send |
| Change Requests | — | (EL decides requests there) | — |

## 13. Dates, periods and windows
Per department and period (1 April / 1 October). No deadline in code.

## 14. Notifications and reminders
Recorded only (no bell): FL told of a share, of approval or send-back; people told of their offer; Finance told of the
EL's answer.

## 15. Reports, overviews and exports
Final split table (own, direct, each FL's team) for the EL and Finance ("View split").

## 16. Edge cases
EL has no appraisal in the department → own hike refused. Postponed hike comes back → EL decides it again for direct
reports. Two departments led by one EL → pick in the dropdown.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| Budget Split | EL, Finance, Admin | dropdowns; tabs Budget discussion, Appeals, Budget split; approve / revise proposals; reset | Keep |
| Employee appraisal | EL, Finance, Admin | one person's appeal, quarters, hike | Keep |

## 18. Problems in the old module
To be filled in after talking to 2 ELs and the Finance Head.

## 19. Existing data to bring over
All allocations and shares.

## 20. Out of scope and open questions
- Questions: should the EL be able to reject (not only send back) an FL proposal? (JB)
