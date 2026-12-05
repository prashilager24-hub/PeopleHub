# Module map: PMS Dashboard

How the PMS Dashboard connects to the rest of People Hub. Companion to `pms-dashboard.md`.

## Rules applied here
1. **Owns nothing.** The dashboard only reads; it writes no table.
2. **Asks, never reaches in.** Figures come from the shared calculation (`performanceReport()`), access and teams from
   Access Management (`requireModule`, `hierarchyTeamOf`, `teamOrCompany`).
3. **One calculation for everyone.** The same engine serves Target & Goals, PMS Weightage, EPA Review, Performance
   Report, Appraisal and Variable Pay, so a person's score is the same number everywhere.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **PMS Dashboard** | nothing | Target & Goals (entries), PMS Weightage (weights), Access Management (access, team, user type), Department Management (departments) | people (screens and Excel) | nothing | built |

## Data flow
```
Target & Goals entries ─┐
PMS Weightage weights ──┼─► calculation engine (performanceReport.service.ts)
Access Management team ─┘        │
                                  ├─► PMS Dashboard: cards, charts, quarter explanation, tables, Excel
                                  └─► also used by Target & Goals, PMS Weightage, EPA Review, Performance Report,
                                      Appraisal, Variable Pay
```

## How a change ripples
- **An entry is added in Target & Goals:** the day rows refresh, and the dashboard shows it at the next load.
- **A weight changes in PMS Weightage:** that quarter's score changes at once, and so do longer-period scores.
- **A person's manager or EL changes:** they move to the new leader's Team view at once.
- **The calculation changes:** every module above changes together (by design).

## Before building on it, answer
1. **Owns:** nothing.
2. **Takes:** entries, weights, access, teams, departments; all on request.
3. **Gives:** screens and the Excel of entries.
4. **Records / reacts to:** records nothing; reacts to nothing (reads at each load).
5. **When a dependency changes:** shows the new figures at the next load.
