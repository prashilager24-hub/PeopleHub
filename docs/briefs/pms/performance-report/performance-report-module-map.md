# Module map: Performance Report

How the Performance Report connects to the rest of People Hub. Companion to `performance-report.md`.

## Rules applied here
1. **Owns nothing.** Read only.
2. **Asks, never reaches in.** Figures from the shared engine; scope (my / team / company) from Access Management.
3. **One calculation for everyone.** Same engine as the PMS Dashboard, so the numbers match.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **Performance Report** | nothing | Target & Goals (entries), PMS Weightage (weights), day rows (hours), Access Management (access, team), Department Management (departments) | people (screens) | nothing | built |

## Data flow
```
Target & Goals entries ─┐
PMS Weightage weights ──┼─► calculation engine ─► PMS cards · % of Target · % of Goal · entries
Day rows (hours) ───────┤                       ─► working and allocated hours
Access Management scope ┘   (My = self · My Team = Hierarchy · Company = Admins)
```

## How a change ripples
- **An entry or weight changes:** the report shows it at the next load, like the PMS Dashboard.
- **A person's leader changes:** they move to the new leader's My Team report at once.
- **The calculation changes:** this report and every other module using the engine change together.

## Before building on it, answer
1. **Owns:** nothing.
2. **Takes:** entries, weights, hours, access, teams, departments; on request.
3. **Gives:** screens.
4. **Records / reacts to:** nothing.
5. **When a dependency changes:** new figures at the next load.
