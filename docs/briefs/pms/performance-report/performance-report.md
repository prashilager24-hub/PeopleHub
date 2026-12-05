# Module brief: Performance Report

Filled in by: Prashanta Ilager · Business owner: <HR / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes the Performance Report **as built today** (menu **Dashboard › Performance Report**, page
> `/dashboard/performance-report`, access id `perf_report`). Files: `frontend/src/pages/performanceReport.tsx`,
> `nodejs-backend/src/modules/reports/reports.routes.ts` (performance-report routes), `performanceReport.service.ts`.

---

## 1. Purpose
- **Problem and for whom:** a detailed view of % of Target and % of Goal achieved, the PMS cards and working and
  allocated hours, for oneself, one's team or the company, with the entries behind them.
- **How we know it works:** its PMS figures equal the PMS Dashboard's for the same person and dates.
- **Must / Should / Later:** Must (built): My / My Team / Company reports, filters, PMS cards, detailed calculated
  performance, charts, entries tables.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Associate / Intern | My Performance Report |
| Lead / Manager / FL / EL | My and My Team Performance Report |
| Admin / Super Admin | My, My Team (the company unless they lead people) and Company Performance Report |

## 3. Hierarchy for this module
Team = the Access Management Hierarchy; Admins without a team see the company in My Team. Company view is for Admins
only.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | Employee | see my % of Target and % of Goal and PMS cards for a period | I can follow my progress | Must |
| 2 | Leader | see my team, filtered by department, sub department or person | I can compare | Must |
| 3 | Admin | see the whole company | I can review overall | Must |
| 4 | Anyone | see how each figure was worked out and the entries behind it | figures are trusted | Must |

## 5. The flow (statuses)
Not applicable: read only.

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | Lead / Manager / FL | EL | Admin | Super Admin |
|---|---|---|---|---|---|
| Dashboard › Performance Report › view | my | my, team | my, team | all | all |
| › My Performance Report tab | my | my | my | my | my |
| › My Team Performance Report tab | none | team | team | all (or team) | all (or team) |
| › Company Performance Report tab | none | none | none | all | all |
| › Filters (dates, period, department, sub department, person) | my | team | team | all | all |
| › Detailed calculated performance | my | team | team | all | all |

Default grant: every role has `perf_report` read.

## 7. Who sees what (data)
| Information | Person | Manager | EL | Admin | Super Admin |
|---|---|---|---|---|---|
| % of Target, % of Goal, PMS cards, hours, entries | full | full (team) | full (team) | full | full |

## 8. Overrides
None.

## 9. Rules and calculations
Same engine as the PMS Dashboard (see that brief, section 9): entry → month → quarter (months ÷ 3, an empty month = 0)
→ half year / year = average of quarters; PMS Score per quarter with its weight; longer periods = average of quarter
scores. Hours = average of the day rows (working and allocated).

## 10. Information we keep
None of its own.

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Who sees which view | by Hierarchy and user type | — | Admin (Access Management) | No | now | Yes (grants) |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| Target & Goals | entries | — | on request |
| PMS Weightage | weights | — | on request |
| Daily day rows | working and allocated hours | — | on request |
| Access Management, Department Management | access, team, departments | — | on request |

## 13. Dates, periods and windows
Any dates; quarters of a year or custom dates.

## 14. Notifications and reminders
None.

## 15. Reports, overviews and exports
The report itself, with its charts and entries tables.

## 16. Edge cases
Same as the PMS Dashboard: no entries → "—"; an empty month → 0 in its quarter; quarters not started are not counted.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| Performance Report | everyone | view tabs, filters, PMS cards, detailed calculated performance, % of Target and % of Goal charts, entries | Keep |

## 18. Problems in the old module
To be filled in after talking to 2–3 users.

## 19. Existing data to bring over
None of its own.

## 20. Out of scope and open questions
- Not in this module: entries, weights.
- Questions: should the Performance Report and the PMS Dashboard become one page? (JB)
