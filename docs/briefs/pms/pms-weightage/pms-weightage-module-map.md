# Module map: PMS Weightage

How PMS Weightage connects to the rest of People Hub. Companion to `pms-weightage.md`.

## Rules applied here
1. **Owns the weights.** Only PMS Weightage writes `PmsQuarterWeight`.
2. **Asks, never reaches in.** Who may change what comes from Access Management (user type EL, team); figures come from
   the shared calculation engine.
3. **Others read the weight, never set it.** Every score in the app uses the weight of the person and quarter.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **PMS Weightage** | per-person, per-quarter Goal / Target weight | Access Management (user type, team), Target & Goals (entries, through the engine) | PMS Dashboard, EPA Review, Performance Report, Appraisal, Variable Pay (the weight in every score) | each weight with who set it and when | built |

## Data flow
```
EL ─► Update Weightage (row) ─► checks: EL, own or team, 55–65, quarter open
                                    │
                                    ▼
                       PmsQuarterWeight (60 / 40 = no row)
                                    │
                                    ▼
          calculation engine ─► quarter score = Goal^w × Target^(1−w)
                                    │
     PMS Dashboard · EPA Review · Performance Report · Appraisal · Variable Pay
```

## How a change ripples
- **An EL changes a quarter's weight:** that quarter's score changes at once everywhere; half-year and year scores that
  include the quarter change too (average of quarter scores).
- **A quarter's window ends:** the weight is locked; scores keep using it.
- **A person moves to another EL:** the new EL sees and sets their open quarters.
- **A person's user type changes to or from EL:** they gain or lose the page at once.

## Before building on it, answer
1. **Owns:** the Goal / Target weight per person and quarter.
2. **Takes:** user type and team (Access Management); entries through the engine.
3. **Gives:** the weight to every score.
4. **Records / reacts to:** records who set each weight and when; reacts to nothing.
5. **When a dependency changes:** a new team or user type applies at once.
