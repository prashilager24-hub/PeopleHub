# Module brief: PMS Dashboard

Filled in by: Prashanta Ilager · Business owner: <HR / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes the PMS Dashboard **as built today** (menu **Dashboard › PMS Dashboard**, page `/hub/dashboard/pms`,
> access id `hub_dashboard_pms`). Files: `frontend/src/peoplehub/views/pms/TargetGoals.tsx` (PmsDashboardView),
> `ScoreGuide.tsx`, `nodejs-backend/src/modules/reports/targetGoals.routes.ts`, `performanceReport.service.ts`,
> `modules/pms/pmsScore.ts`. Role tiers: see `docs/briefs/access-management/access-management.md`.

---

## 1. Purpose
- **Problem and for whom:** one place where an employee, a leader or an Admin sees Goal %, Target % and the PMS Score
  for a period, why the score is what it is, and the entries behind it.
- **How we know it works:** the score shown here is the same number shown in Target & Goals, PMS Weightage, EPA Review,
  Appraisal and Variable Pay for the same person and dates.
- **Must / Should / Later:** Must (built): three cards, quarter charts, per-quarter explanation, team and department
  tables, entries with Excel download. Later: trend over years.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Associate / Intern | My PMS Dashboard: own figures, charts, explanation, own entries |
| Lead / Manager / FL / EL | Team PMS Overview: themselves and their team (Hierarchy); pick a person to see their detail |
| Admin / Super Admin | Company PMS Overview: everyone; Team view = the company unless they lead people |

## 3. Hierarchy for this module
- **Chain:** the Access Management Hierarchy (accessor 1 and 2, and everyone below them) decides a leader's team.
- **Special cases:** an Admin who leads nobody sees the company in Team view; an employee always sees only themselves.
- **Moves mid-period:** the team follows the current Hierarchy; entries stay with the person who made them.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | Employee | see my Goal %, Target % and PMS Score for chosen quarters | I know where I stand | Must |
| 2 | Employee | see each quarter's explanation (went well, held back, next step) | I know what to improve | Must |
| 3 | Leader | compare my team's scores and departments | I can coach the right people | Must |
| 4 | Admin | see the whole company by department and sub department | I can review performance overall | Must |
| 5 | Anyone | download the entries behind the figures | I can check them in Excel | Must |
| 6 | Anyone | read how the score is calculated (with a video) | the score is trusted | Must |

## 5. The flow (statuses)
Not applicable: the dashboard only reads. Figures change as soon as entries or weightage change.

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | Lead / Manager / FL | EL | Admin | Super Admin |
|---|---|---|---|---|---|
| Dashboard › PMS Dashboard › view | my | team | team | all | all |
| › My PMS Dashboard tab | my | my | my | my | my |
| › Team PMS Overview tab | none | team | team | all (or team if they lead) | all (or team) |
| › Company PMS Overview tab | none | none | none | all | all |
| › Filters: Department, Sub Department, Associate | none | team | team | all | all |
| › Filters: Year, View by, Period (quarters or custom dates) | my | team | team | all | all |
| › Quarter tabs (Q1–Q4) and "How is My Score Calculated" | my | team (one person picked) | team | all | all |
| › How the score is calculated (guide and video) | yes | yes | yes | yes | yes |
| › Download Goal + Target Excel | my | team | team | all | all |

Default grant: every role has `hub_dashboard_pms` read.

## 7. Who sees what (data)
| Information | Person | Manager | EL | Admin | Super Admin |
|---|---|---|---|---|---|
| Goal %, Target %, PMS Score, weights | full | full (team) | full (team) | full | full |
| Score explanation | full | full (team) | full (team) | full | full |
| Target and goal entries (expected, achieved, remarks) | full | full (team) | full (team) | full | full |

## 8. Overrides
None in this module. Scores change only through entries (Target & Goals) and weights (PMS Weightage).

## 9. Rules and calculations
1. **Entry %** = achieved ÷ expected × 100 (an entry with nothing expected is left out; for a goal, expected 0 → 0 %;
   departments 59–61: 10 points off when over target).
2. **Month** = sum of the month's entry % ÷ number of entries.
3. **Quarter** = (month 1 + month 2 + month 3) ÷ 3. A started month with no entries counts as 0; months not started yet,
   or outside the chosen dates, are not counted.
4. **Half year / year** = average of the quarters that have entries.
5. **PMS Score of a quarter** = Goal^w × Target^(1−w), w = that quarter's Goal weight from PMS Weightage (standard 0.60);
   each side counted between 5 % and 150 %.
6. **PMS Score of several quarters** = average of the quarter scores.
7. **Team, sub department, department, company** = person → sub department → department → company, each the average
   of the level below.

*Worked example (real data, 2026):* Q2 Goal 84.67 %, Target 100 %, weights 60 / 40 → 0.8467^0.6 × 1.0^0.4 = 90.50 %.
Q3 74.65 / 81.23 → 77.22 %. Q4 33.33 / 25.29 at 65 / 35 → 30.26 %. Year: Goal (84.67 + 74.65 + 33.33) ÷ 3 = 64.22 %,
Target 68.84 %, Score (90.50 + 77.22 + 30.26) ÷ 3 = 65.99 %. Rounded to 2 decimals.

## 10. Information we keep
None of its own. Reads target entries, goal entries (Target & Goals), weights (PMS Weightage), people and teams
(Access Management), departments (Department Management).

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Standard Goal / Target weight | 60 / 40 | fixed in code | developer | — | now | yes, per quarter in PMS Weightage |
| Floor and cap of each side | 5 % / 150 % | fixed in code | developer | — | now | no |
| Who sees Team / Company views | by Hierarchy and user type | — | Admin (Access Management) | No | now | yes (grants) |

## 12. Connections to other modules
| Other module | This module **takes** from it | This module **gives** to it | When |
|---|---|---|---|
| Target & Goals | target and goal entries | — | on request |
| PMS Weightage | each person's quarter weights | — | on request |
| Access Management | access, team, user type | — | on request |
| Department Management | departments and sub departments | — | on request |
| EPA Review, Appraisal, Variable Pay, PMS Weightage, Performance Report | — | the same calculation engine (shared) | on request |

- **If this module changes:** a change to the calculation changes every module that uses the engine at once.
- **If another changes:** a new entry or weight shows here at the next load.

## 13. Dates, periods and windows
Year from 2025; Period = any quarters of the year or custom dates; View by day, month, quarter or year.

## 14. Notifications and reminders
None.

## 15. Reports, overviews and exports
Department-wise table and team scores (Team / Company views); Excel of goal and target entries.

## 16. Edge cases
No entries → NA / "—". Goal or target missing in a quarter → no score for that quarter. A month not entered → 0 in its
quarter. Quarter not started → not counted. A person in two sub departments counts in each.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| PMS Dashboard | everyone | views, filters, 3 cards, 3 charts by quarter, quarter tabs, How is My Score Calculated, department and team tables, entries, Excel | Keep |

## 18. Problems in the old module
To be filled in after talking to 2–3 users.

## 19. Existing data to bring over
None of its own.

## 20. Out of scope and open questions
- Not in this module: adding entries (Target & Goals), changing weights (PMS Weightage).
- Questions: should a year with fewer than four quarters show its average of the quarters entered so far (today) or
  divide by four? (JB)
