# Module map: EPA Review

How EPA Review connects to the rest of People Hub. Companion to `epa-review.md`.

## Rules applied here
1. **Owns the reviews.** Only EPA Review writes `EpaReview` (self comments, manager feedback, HR feedback).
2. **Asks, never reaches in.** Figures come from the shared engine; team and HR right from Access Management.
3. **Others read through its service.** Appraisal and Variable Pay call `epaRows()` / `epaTotal()` for their
   "Goals and targets by quarter" tables.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **EPA Review** | per person and quarter: self comments, biggest achievement, biggest failure, manager feedback, HR feedback (with who and when) | Access Management (access, team, HR right), Target & Goals and PMS Weightage (figures, through the engine) | Appraisal, Variable Pay (quarter rows and period total) | who wrote each feedback and when; when the self review was updated | built |

## Data flow
```
Target & Goals + PMS Weightage ─► engine ─► quarter Goal % · Target % · PMS Score
                                                  │
Employee ─► self review (only when all three figures exist)
Manager  ─► manager feedback (team only)          ├─► EpaReview
HR       ─► HR feedback (everyone)                │
                                                  ▼
                     Summary · My EPA Review · Team EPA Review (statuses)
                                                  │
                     Appraisal and Variable Pay: "Goals and targets by quarter" + Total
```

## How a change ripples
- **Self review or feedback saved:** the Team list's statuses change at once; Appraisal and Variable Pay show the new
  text in their quarter tables.
- **Entries or weights change:** the figures here change; written text stays.
- **A person moves to another leader:** the new leader can give manager feedback; earlier feedback keeps its author.

## Before building on it, answer
1. **Owns:** the quarter reviews and feedback.
2. **Takes:** figures (engine), team and HR right (Access Management).
3. **Gives:** quarter rows and the period total to Appraisal and Variable Pay.
4. **Records / reacts to:** records authors and times; reacts to nothing.
5. **When a dependency changes:** figures and teams update at the next load.
