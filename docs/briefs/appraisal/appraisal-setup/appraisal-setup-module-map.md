# Module map: Appraisal Setup

How Appraisal Setup connects to the rest of People Hub. Companion to `appraisal-setup.md`.

## Rules applied here
1. **Owns the appraisal fields of a person:** level, current annual CTC, appraisal cycle (stored on the user record,
   written only here).
2. **Only HR writes;** Admin, Super Admin and the Finance Head read.
3. **Saving can start a cycle** when it is due, through the appraisal service (`ensureCycle`).

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **Appraisal Setup** | level, current annual CTC, appraisal cycle per person | Access Management (people, joining date) | My Appraisal (cycle start, level and CTC snapshot), Variable Pay (level, CTC) | CYCLE_CREATED when saving starts a cycle | built |

## Data flow
```
HR ─► level · CTC · cycle (one or bulk) ─► user record
                                              │ due, joined before start, window open
                                              ▼
                                   My Appraisal: EMPLOYEE_OPEN (snapshot: level, variable %, CTC, assessors)
                                              │
                                   Variable Pay: level and CTC for eligibility and amounts
```

## How a change ripples
- **Level changed while the appeal is open:** the open cycle and any typed hike take the new split.
- **Level or CTC changed after submit:** the submitted cycle keeps its snapshot.
- **Cycle month changed:** the next cycle follows it.

## Before building on it, answer
1. **Owns:** level, CTC, cycle month.
2. **Takes:** people and joining dates from Access Management.
3. **Gives:** cycle starts to My Appraisal; level and CTC to Variable Pay.
4. **Records / reacts to:** cycle creation; reacts to nothing.
5. **When a dependency changes:** a deactivated person is no longer listed.
