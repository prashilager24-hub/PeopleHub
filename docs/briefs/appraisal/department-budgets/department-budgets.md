# Module brief: Department Budgets

Filled in by: Prashanta Ilager · Business owner: <Finance / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes Department Budgets **as built today** (menu **Appraisal › Department Budgets**, page
> `/appraisal/departments`, access id `appr_departments`). Files: `frontend/src/components/appraisal/Departments.tsx`,
> `nodejs-backend/src/modules/appraisal/appraisal.flow.ts` (board, loadRound, setBudget, respondBudget).

---

## 1. Purpose
- **Problem and for whom:** the Finance Head sees every department's appeals for a period and gives each department a
  budget, agreed with its EL, before anyone's hike is decided.
- **How we know it works:** every department with appeals gets an accepted budget; every budget step has a reason.
- **Must / Should / Later:** Must (built): period picker, department board, budget with reason, EL accept / negotiate,
  revise, budget log, view split.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Finance Head (EL of Strategic Financial Management) | Opens a ready department, sets and revises its budget |
| EL | Answers the budget in Budget Split (accept or negotiate) |
| Admin / Super Admin | View every department; Admin can act as Finance |

## 3. Hierarchy for this module
Finance Head → EL of the department. No other approver. The Finance Head is whoever leads Strategic Financial
Management (no picker).

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | Finance Head | see each department's status and total expected / target | I know what is asked | Must |
| 2 | Finance Head | open a department only when its appeals are in | the budget covers everyone | Must |
| 3 | Finance Head | set a budget with a reason | the EL knows why | Must |
| 4 | Finance Head | revise it when the EL negotiates | we agree | Must |
| 5 | Finance Head | see the final split | I know where the money went | Must |

## 5. The flow (statuses)
| Step | Who | Does what | Round status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | — | Appeals come in | — → COLLECTING | days 1–15 | — |
| 2 | — | All appeals in, or day 15 passes | COLLECTING → READY_FOR_FINANCE (Finance told) | — | — |
| 3 | Finance Head | Sets budget + reason | READY_FOR_FINANCE → BUDGET_WITH_EL | — | — |
| 4 | EL | Accepts / negotiates (with comment, optional amount) | → BUDGET_ACCEPTED / BUDGET_NEGOTIATION | — | — |
| 5 | Finance Head | Revises | BUDGET_NEGOTIATION → BUDGET_WITH_EL | — | — |
| 6 | EL | Splits and approves (Budget Split) | BUDGET_ACCEPTED → SHARES_WITH_FLS → FINALISED | — | — |

The EL can reset an accepted budget (with a reason), which sends it back to the Finance Head.

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | FL | EL | Finance Head | Admin | Super Admin |
|---|---|---|---|---|---|---|
| Appraisal › Department Budgets › view | none | none | none | all | all | all |
| › Period picker, department board | none | none | none | all | all | all |
| › Open department (only when all appeals are in) | none | none | none | all | all | all |
| › Set / revise budget (with reason) | none | none | none | all | all | view |
| › Budget log, View split | none | none | none | all | all | all |

## 7. Who sees what (data)
| Information | FL | EL | Finance Head | HR | Super Admin |
|---|---|---|---|---|---|
| Department totals (expected, target), budget, log | none | own dept | full | none | full |
| Each person's appeal and hike | team | own dept | full | status | full |

## 8. Overrides
Admin can act as Finance. A budget can be reset only by the EL, with a reason.

## 9. Rules and calculations
- Budget between ₹0 and ₹10,00,00,000; a reason is required.
- A budget can be set only when the department has an EL and has not accepted a budget yet.
- *Worked example:* Technology: 12 appeals, expected ₹18,00,000, target ₹14,00,000 → Finance sets ₹15,00,000 "within
  this year's 8 % plan" → EL negotiates "two promotions due" asking ₹16,00,000 → Finance revises to ₹15,60,000 → EL accepts.

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by |
|---|---|---|---|---|
| Round | department, period, status, budget, Finance comment, dates set / accepted / sent | yes | budget | Appraisal |
| Budget log | action (proposed, revised, negotiate, accepted, reset), amount, comment, by, when | yes | amount | Appraisal |

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Finance Head | EL of Strategic Financial Management | one person | Admin (Department Management) | No | now | No |
| Extra Finance roles | env `APPRAISAL_FINANCE_ROLE_IDS` | role ids | developer | — | now | No |
| Maximum amount | ₹10 crore | fixed in code | developer | — | now | No |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| My Appraisal | appeals, totals, completeness | — | on submit / day 15 |
| Department Management | departments and their EL | — | on request |
| Budget Split | the EL's answer and final split | the budget | each budget step |

## 13. Dates, periods and windows
Periods 1 April and 1 October; a department becomes ready when complete or after day 15.

## 14. Notifications and reminders
Recorded only (no bell): Finance told when a department is ready; EL told when a budget arrives; Finance told when the
EL negotiates or accepts.

## 15. Reports, overviews and exports
The department board per period, the budget log and the final split per department.

## 16. Edge cases
People move in or out of a department before its budget → it waits again until complete. Department without an EL →
budget refused. A postponed hike coming back reopens the round for that person.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| Department Budgets | Finance, Admin | period, departments with status and totals, Open | Keep |
| Department detail | Finance, Admin | appeals, budget form with reason, log, View split | Keep |

## 18. Problems in the old module
To be filled in after talking to the Finance Head and 2 ELs.

## 19. Existing data to bring over
All rounds and budget logs.

## 20. Out of scope and open questions
- Not in this module: splitting the budget (Budget Split).
- Questions: should a company-wide budget cap be checked across departments? (Finance / JB)
