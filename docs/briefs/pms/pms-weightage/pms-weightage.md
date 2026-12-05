# Module brief: PMS Weightage

Filled in by: Prashanta Ilager · Business owner: <HR / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes PMS Weightage **as built today** (menu **PMS › PMS Weightage**, page `/hub/taskly/weightage`, access id
> `hub_taskly_weightage`). Files: `frontend/src/peoplehub/views/pms/Weightage.tsx`,
> `nodejs-backend/src/modules/reports/targetGoals.routes.ts` (weightage routes), table `PmsQuarterWeight`
> (migrations 058, 063, 065).

---

## 1. Purpose
- **Problem and for whom:** decides how much of a person's PMS Score comes from Goal % and how much from Target %, per
  quarter. Executive Leaders set it for themselves and their team.
- **How we know it works:** a changed weight moves that quarter's score everywhere at once; no weight outside the
  allowed range or after the window can be saved.
- **Must / Should / Later:** Must (built): one list page, year filter, row accordion with quarter inputs, live score
  preview, lock after the window.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Associate / Intern, Lead / Manager / FL | No access |
| EL | Sees own row first, then their team; changes the weights of open quarters |
| Admin | No access |
| Super Admin | Sees everyone; view only |

## 3. Hierarchy for this module
Team = the Access Management Hierarchy (everyone below the EL). An EL can change their own row and their team's.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | EL | see each person's Goal / Target weight by quarter and their year PMS Score | I know where weights differ | Must |
| 2 | EL | change a quarter's weight within the allowed range and see the new score before saving | weights fit the work | Must |
| 3 | Super Admin | see every person's weights | I can review them | Must |
| 4 | EL | pick another year (a future year shows NA) | I can look back | Must |

## 5. The flow (statuses)
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | — | A quarter starts | NOT STARTED → OPEN (standard 60 / 40) | first day of the quarter | — |
| 2 | EL | Changes the weight | OPEN → OPEN (custom weight, set by and when kept) | until 5 days after the quarter ends | — |
| 3 | — | Window ends | OPEN → LOCKED | 5 days after quarter end | the weight stays as it was |

Setting the weight back to 60 / 40 removes the custom weight.

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | Lead / Manager / FL | EL | Admin | Super Admin |
|---|---|---|---|---|---|
| PMS › PMS Weightage › view | none | none | team (own row first) | none | all |
| › Year filter, Search | none | none | team | none | all |
| › Update Weightage (row accordion) › change Goal / Target weight | none | none | team, own | none | none |
| › Save changes | none | none | team, own | none | none |
| › View (row accordion, read only) | none | none | — | none | all |

Default grant (migration 065): EL roles read and update; Super Admin full; all others none; Admin hidden.

## 7. Who sees what (data)
| Information | Person | Manager | EL | Admin | Super Admin |
|---|---|---|---|---|---|
| Quarter weights, Goal %, Target %, quarter and year PMS Score | none here | none here | full (team, own) | none | full |

## 8. Overrides
None beyond the rules: no one, Super Admin included, can change a locked quarter or go outside 55–65.

## 9. Rules and calculations
- **Goal weight** between 55 % and 65 % (5 points either side of 60); Target weight = 100 − Goal weight.
- **Window:** from the quarter's first day until 5 days after its last day.
- **Quarter score** = Goal^w × Target^(1−w), each side counted between 5 % and 150 %.
- **"PMS Score (all quarters)"** = average of the quarter scores (same as the PMS Dashboard).

*Worked example:* Q4 2026 Goal 33.33 %, Target 25.29 %. At 60 / 40: 0.3333^0.6 × 0.2529^0.4 = 29.85 %. At 65 / 35:
0.3333^0.65 × 0.2529^0.35 = 30.26 %. Q4 2026 can be changed until 5 Jan 2027.

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by |
|---|---|---|---|---|
| Quarter weight | person, year, quarter, Goal weight, reason (optional), set by, set at | person, year, quarter, weight | no | PMS Weightage |

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Standard weight | 60 / 40 | fixed in code | developer | — | now | per quarter, by the EL |
| Allowed move | ±5 points (55–65) | fixed in code | developer | — | now | No |
| Window after quarter end | 5 days | fixed in code | developer | — | now | No |
| Who may change | EL user type | — | Admin (Access Management) | No | now | No |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| Access Management | user type, team | — | on request |
| Target & Goals | entries (for Goal %, Target %, score preview) | — | on request |
| PMS Dashboard, EPA Review, Performance Report, Appraisal, Variable Pay | — | the weight of each person and quarter | on request |

- **If this module changes:** the quarter's score changes at once in every module above, and so does any longer period
  that includes it.

## 13. Dates, periods and windows
Quarters of a calendar year; open from the first day until 5 days after the end; year filter from 2025 to next year.

## 14. Notifications and reminders
None today.

## 15. Reports, overviews and exports
The list itself (Q1–Q4 weights and PMS Score for all quarters per person). No export.

## 16. Edge cases
Future year or quarter not started → NA and "Not open yet". Quarter with no entries → score "—". EL with no team → own
row only. Person moves team mid-quarter → the new EL sets the rest of the quarter.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| PMS Weightage | EL, Super Admin | year filter, search, list (Employee, Q1–Q4, PMS Score, Action), accordion with quarter inputs and live score | Keep |

## 18. Problems in the old module
To be filled in after talking to 2–3 users.

## 19. Existing data to bring over
Existing custom weights in `PmsQuarterWeight`.

## 20. Out of scope and open questions
- Not in this module: the score calculation itself (shared engine).
- Questions: should the allowed range or window be a setting HR can change? (JB)
