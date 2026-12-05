# Module brief: Team Variable Pay

Filled in by: Prashanta Ilager · Business owner: <Finance / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes Team Variable Pay **as built today** (menu **Variable Pay › Team Variable Pay**, page
> `/hub/variable-pay/team`, access id `hub_variable_pay_team`). Files: `frontend/src/peoplehub/views/variablePay/VariablePay.tsx`
> (TeamVariablePay), `nodejs-backend/src/modules/variablePay/variablePay.service.ts` (team, lastPeriodScores).

---

## 1. Purpose
- **Problem and for whom:** managers and ELs see where their team's variable pay stands, without approving anything.
- **How we know it works:** a manager can answer "has my team appealed, and was it paid?" from this page alone.
- **Must / Should / Later:** Must (built): team list with last half year's score and status, all appeals.

## 2. People
| Role or position | What they do in this module |
|---|---|
| FL / Manager / Lead / EL | See their team's status (read only) |
| Admin / Super Admin | See everyone (read only) |
| Associate / Intern | Page shows an empty team |

## 3. Hierarchy for this module
Team = Access Management Hierarchy (everyone below the person). Nobody in the team approves; Finance decides.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | Manager | see each person's last half year, PMS Score and status | I can remind or coach them | Must |
| 2 | Manager | see what was appealed and paid | I know the outcome | Must |
| 3 | Manager | see every appeal of my team with its history | I can answer questions | Must |

## 5. The flow (statuses)
Not applicable: read only. Statuses shown: Not appealed, With Finance, Approved, Paid, Returned.

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | FL / Manager / Lead | EL | Finance Head | Admin | Super Admin |
|---|---|---|---|---|---|---|
| Variable Pay › Team Variable Pay › view | my (empty) | team | team | team | all | all |
| › Tab: Team (people, last half year, score, status, appealed, paid) | — | team | team | team | all | all |
| › Tab: All appeals (with history) | — | team | team | team | all | all |

Default grant: every role has `hub_variable_pay_team` read.

## 7. Who sees what (data)
| Information | Manager | EL | Finance Head | Admin | Super Admin |
|---|---|---|---|---|---|
| Team's score, status, appealed and paid amounts | team | team | team | all | all |

## 8. Overrides
None.

## 9. Rules and calculations
- The last finished half year of each person; the score is worked out now (appealed or not) with the PMS engine, the
  same as My Variable Pay.
- Appealed = sum of computed amounts of their appeals; Paid = sum of final amounts of paid appeals.

*Worked example:* Team of 3 for H1: A appealed ₹70,000, paid; B score 35 % (not eligible); C eligible, not appealed.

## 10. Information we keep
None of its own.

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Who sees which team | by Hierarchy | — | Admin (Access Management) | No | now | Yes (grants) |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| Access Management | the team | — | on request |
| My Variable Pay / Overview | appeals and statuses | — | on request |
| PMS engine | each person's last half-year score | — | on request |

## 13. Dates, periods and windows
Last finished half year per person.

## 14. Notifications and reminders
None.

## 15. Reports, overviews and exports
The team table and the list of all appeals.

## 16. Edge cases
No team → empty page. Person not set up → "not set up" and no amount.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| Team Variable Pay | managers, ELs, Admins | tabs Team · All appeals | Keep |

## 18. Problems in the old module
To be filled in after talking to 2 managers.

## 19. Existing data to bring over
None of its own.

## 20. Out of scope and open questions
- Questions: should managers be able to remind a person to appeal? (JB)
